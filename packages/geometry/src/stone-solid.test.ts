import { describe, expect, it } from 'vitest';
import type { EdgeProfileUse } from '@schubert/contracts';
import { buildStoneSolid, keptEdgeProfiles, solidVolumeMm3, type Triangulate } from './stone-solid.js';
import { contourAreaMm2, rectangleContour } from './contours.js';
import { memorialContour } from './presets.js';
import { layTiles } from './tiles.js';

// Ear clipping is supplied by the renderer; a fan is enough for the convex test shapes.
const fan: Triangulate = outer => outer.slice(2).map((_, i) => [0, i + 1, i + 2]);
const all = (profile: EdgeProfileUse['profile'], sizeMm: string, bothSides = false): EdgeProfileUse[] => [0, 1, 2, 3].map(edgeIndex => ({ edgeIndex, profile, sizeMm, bothSides }));
const slab = (profiles: EdgeProfileUse[]) => buildStoneSolid({ contour: rectangleContour('1000', '600'), bottomMm: 0, topMm: 100, heightMm: 100, profiles, triangulate: fan });
const extent = (solid: ReturnType<typeof slab>, axis: number) => { const v = [solid.face, solid.side, solid.rough, solid.back].flatMap(m => m.positions.filter((_, i) => i % 3 === axis)); return [Math.min(...v), Math.max(...v)].map(n => Math.round(n * 1e6) / 1e6 + 0); };

describe('stone solid', () => {
  it('keeps the finished outer dimensions with every profile', () => {
    for (const profile of ['arris', 'sharp', 'chamfer', 'round', 'half_round', 'ogee', 'cove', 'stepped'] as const) {
      const solid = slab(all(profile, profile === 'sharp' ? '0' : '12'));
      expect(extent(solid, 0)).toEqual([0, 1000]); expect(extent(solid, 1)).toEqual([0, 600]); expect(extent(solid, 2)).toEqual([0, 100]);
      expect(solidVolumeMm3(solid)).toBeLessThanOrEqual(60_000_000 + 1); expect(solidVolumeMm3(solid)).toBeGreaterThan(54_000_000);
    }
  });
  it('removes exactly the wedge of a chamfer', () => {
    // Frustum rule: 88 mm full slab plus 12 mm with a face reduced by 12 mm on each side.
    const a = 1000 * 600, b = 976 * 576, middle = 988 * 588;
    expect(solidVolumeMm3(slab(all('chamfer', '12')))).toBeCloseTo(a * 88 + 12 * (a + b + 4 * middle) / 6, 0);
    expect(solidVolumeMm3(slab(all('stepped', '10')))).toBeCloseTo(a * 90 + 980 * 580 * 10, 0);
    expect(solidVolumeMm3(slab(all('sharp', '0')))).toBeCloseTo(60_000_000, 0);
  });
  it('mixes different profiles at a corner and stays closed', () => {
    const solid = slab([{ edgeIndex: 0, profile: 'round', sizeMm: '20' }, { edgeIndex: 1, profile: 'rock_face', sizeMm: '15' }, { edgeIndex: 2, profile: 'ogee', sizeMm: '25' }]);
    expect(solidVolumeMm3(solid)).toBeGreaterThan(57_000_000); expect(solidVolumeMm3(solid)).toBeLessThan(60_000_000);
    expect(solid.side.positions.every(Number.isFinite) && solid.side.normals.every(Number.isFinite)).toBe(true);
  });
  it('follows arched stones and never fails on an oversized profile', () => {
    const contour = memorialContour('round_arch', '600', '900'), solid = buildStoneSolid({ contour, bottomMm: 0, topMm: 140, heightMm: 140, profiles: contour.outer.map((_, edgeIndex) => ({ edgeIndex, profile: 'chamfer' as const, sizeMm: '15' })), triangulate: fan });
    const full = Number(contourAreaMm2(contour)) * 140; expect(solidVolumeMm3(solid)).toBeLessThan(full); expect(solidVolumeMm3(solid)).toBeGreaterThan(full * .97);
    expect(solidVolumeMm3(slab(all('round', '5000')))).toBeGreaterThan(0);
  });
  it('keeps edge assignments when only the size changes', () => {
    const profiles = all('chamfer', '8');
    expect(keptEdgeProfiles(rectangleContour('1000', '600'), rectangleContour('800', '600'), profiles)).toEqual(profiles);
    expect(keptEdgeProfiles(rectangleContour('1000', '600'), memorialContour('round_arch', '600', '900'), profiles)).toHaveLength(memorialContour('round_arch', '600', '900').outer.length);
    expect(keptEdgeProfiles(rectangleContour('1000', '600'), memorialContour('round_arch', '600', '900'), profiles.slice(0, 1))).toEqual([]);
  });
});
describe('laying plan', () => {
  const layout = { lengthMm: '600', widthMm: '600', jointMm: '3', rotationDeg: '0', pattern: 'grid' as const };
  it('counts whole and cut slabs', () => {
    const plan = layTiles(rectangleContour('3015', '1809'), layout, { joints: true });
    expect(plan).toMatchObject({ full: 15, limited: false }); expect(plan.cut).toBe(0); expect(plan.coveredM2).toBeCloseTo(5.4, 5); expect(plan.joints.length).toBe(60);
    expect(layTiles(rectangleContour('3100', '1809'), layout)).toMatchObject({ full: 15, cut: 3 });
  });
  it('covers the area without overlap in every pattern', () => {
    const contour = rectangleContour('4000', '3000');
    for (const pattern of ['grid', 'half_bond', 'third_bond', 'free_lengths', 'herringbone'] as const) for (const rotationDeg of ['0', '45']) {
      const plan = layTiles(contour, { ...layout, lengthMm: '600', widthMm: '150', jointMm: '0', pattern, rotationDeg }); expect(plan.limited).toBe(false); expect(plan.coveredM2, pattern + rotationDeg).toBeCloseTo(12, 1);
    }
  });
  it('leaves out cutouts and refuses endless mosaics', () => {
    const contour = { ...rectangleContour('2000', '2000'), holes: [rectangleContour('600', '600').outer.map(e => ({ ...e, from: { xMm: String(Number(e.from.xMm) + 700), yMm: String(Number(e.from.yMm) + 700) }, to: { xMm: String(Number(e.to.xMm) + 700), yMm: String(Number(e.to.yMm) + 700) } }))] };
    expect(layTiles(contour, { ...layout, jointMm: '0' }).coveredM2).toBeCloseTo(3.64, 2);
    expect(layTiles(rectangleContour('9000', '9000'), { ...layout, lengthMm: '10', widthMm: '10' }).limited).toBe(true);
  });
});
