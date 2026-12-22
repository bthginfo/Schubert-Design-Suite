import { expect, it } from 'vitest';
import type { DesignSnapshot } from '@schubert/contracts';
import { createDesign, edgeSide, partsDxf, rectangleContour, isStripLayout, layTiles, workshopCsv, workshopList } from './index.js';

const base = (id: string, label = id) => ({ id, label, parentId: null, phase: 'planned' as const, locked: false, sourceEvidenceVersionIds: [] });
const measure = (valueMm: string | null) => ({ valueMm, semantic: 'design_target', reviewStatus: 'confirmed', isEstimated: false, origin: 'manual', evidenceVersionId: null, sourceMeasureIds: [], derivedByKernelVersion: null, measurementMethod: null, measuredBy: null, measuredAt: null, tolerancePlusMm: null, toleranceMinusMm: null, confirmedBy: null, confirmedAt: null });
const place = { position: { xMm: '0', yMm: '0', zMm: '0' }, rotationDeg: { x: '0', y: '0', z: '0' } };
const at = (x: number, y: number, w: string, h: string) => { const contour = rectangleContour(w, h), move = (p: any) => ({ xMm: String(Number(p.xMm) + x), yMm: String(Number(p.yMm) + y) }); return { ...contour, outer: contour.outer.map(edge => ({ ...edge, from: move(edge.from), to: move(edge.to) })) }; };
function plan(): DesignSnapshot {
  const circle = { outer: [{ kind: 'circular_arc', from: { xMm: '217.5', yMm: '50' }, to: { xMm: '217.5', yMm: '50' }, center: { xMm: '200', yMm: '50' }, clockwise: false }], holes: [] };
  return { ...createDesign('room_plan', { planningProjectId: 'p', variantId: 'v', revisionId: 'r' }), measurements: { t: measure('30'), d: measure('8'), h: measure('20') }, elements: [
    { ...base('top', '=Küche; Platte'), kind: 'stone_piece', transform: place, purpose: 'countertop', finishedContour: rectangleContour('2000', '600'), thicknessMeasureId: 't', materialSpecVersionId: 'granite', stockItemId: null, grainDirectionDeg: null, edgeTreatments: [], machiningFeatureIds: [], surfaceFinish: 'polished', edgeProfiles: [{ edgeIndex: 0, profile: 'round', sizeMm: '3' }, { edgeIndex: 1, profile: 'chamfer', sizeMm: '2' }] },
    { ...base('sink', 'Becken'), kind: 'machining', hostElementId: 'top', machiningType: 'cutout', contour: at(600, 100, '500', '400'), depthMeasureId: null, minimumWebMeasureId: null, confirmedFasteningAssetVersionId: null },
    { ...base('hole', 'Hahnloch'), kind: 'machining', hostElementId: 'top', machiningType: 'borehole', contour: circle, depthMeasureId: 't', minimumWebMeasureId: null, confirmedFasteningAssetVersionId: null },
    { ...base('floor', 'Boden'), kind: 'surface', transform: place, surfaceType: 'floor', contour: rectangleContour('2000', '1000'), layers: [{ id: 'l', materialSpecVersionId: 'granite', productVariantVersionId: null, thicknessMeasureId: 'd', side: 'top', surfaceFinish: 'flamed' }], substrateVersionId: null, layingDirectionDeg: null, jointWidthMeasureId: null, movementJointElementIds: [], tileLayout: { pattern: 'grid', lengthMm: '500', widthMm: '500', jointMm: '0', rotationDeg: '0' } },
  ] } as any;
}
const materials = { granite: { name: 'Impala · Katalogreferenz', properties: { family: 'granit' } } };

it('lists finished sizes, edges, cutouts and the approximate weight', () => {
  const list = workshopList(plan(), materials), [top, floor] = list.rows;
  expect(top).toMatchObject({ position: 1, use: 'Arbeitsplatte', material: 'Impala', lengthMm: '2000', widthMm: '600', thicknessMm: '30', areaM2: '1.2', finishes: ['Ansicht poliert'], edgeLengthM: '2.6', densityKgM3: 2700, densityDocumented: false });
  expect(top!.edges.map(edge => edge.text)).toEqual(['unten: Gerundet 3 mm (2000 mm)', 'rechts: Gefast 2 mm (600 mm)']);
  expect(top!.machining).toEqual(['Becken: Durchausschnitt 500 × 400 mm durchgehend', 'Hahnloch: Bohrung ⌀ 35 mm, Tiefe 30 mm']);
  // (1.2 − 0.2 m²) × 30 mm × 2700 kg/m³ less one tap hole.
  expect(Number(top!.weightKg)).toBeCloseTo(80.9, 1);
  expect(floor).toMatchObject({ pieces: 8, use: 'Belag', weightKg: '43.2', finishes: ['Geflammt'] }); expect(floor!.notes[1]).toBe('8 ganze Platten, 0 Zuschnitte, ohne Reserve');
  expect(list).toMatchObject({ weightKg: '124.1', withoutWeight: 0, estimatedDensity: true }); expect(workshopList(plan()).withoutWeight).toBeGreaterThan(0);
});
it('writes a spreadsheet that opens in German and never runs text as a formula', () => {
  const csv = workshopCsv(workshopList(plan(), materials)); expect(csv.startsWith('\ufeff"Pos.";"Bauteil"')).toBe(true); expect(csv).toContain('1;"\'=Küche; Platte"'); expect(csv).toContain(';80,9;2700;nein, Richtwert der Gesteinsart;');
});
it('names an edge by its place on the drawing', () => { const contour = rectangleContour('800', '400'); expect([0, 1, 2, 3].map(index => edgeSide(contour, index))).toEqual(['unten', 'rechts', 'oben', 'links']); });
it('draws parts one to one with true circles and separate layers', () => {
  const dxf = partsDxf(plan()), lines = dxf.split('\r\n'); expect(lines.slice(0, 2)).toEqual(['0', 'SECTION']); expect(lines.slice(-3)).toEqual(['0', 'EOF', '']);
  expect(dxf).toContain('0\r\nCIRCLE\r\n8\r\nBOHRUNG\r\n10\r\n200\r\n20\r\n-550\r\n30\r\n0\r\n40\r\n17.5'); expect(dxf).toContain('K\\U+00FCche'); expect(/[^\x00-\x7f]/.test(dxf)).toBe(false);
});
it('hangs wall coverings as touching strips over the whole height', () => {
  const wall = rectangleContour('3000', '2500'), layout = { pattern: 'grid' as const, lengthMm: '2500', widthMm: '940', jointMm: '0', rotationDeg: '90' }, plan = layTiles(wall, layout);
  expect(isStripLayout(wall, layout)).toBe(true); expect(plan.full + plan.cut).toBe(4); expect(plan.coveredM2).toBeCloseTo(7.5, 6);
  expect(Math.min(...plan.tiles.flatMap(tile => tile.corners.map(point => point[0])))).toBeCloseTo(0, 6);
  expect(isStripLayout(wall, { ...layout, jointMm: '3' })).toBe(false); expect(isStripLayout(wall, { ...layout, lengthMm: '1200' })).toBe(false);
});
