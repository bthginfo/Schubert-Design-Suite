import { type DesignOperation, type DesignSnapshot } from '@schubert/contracts';
import { describe, expect, it } from 'vitest';
import { applyOperations, bathSets, buildAssembly, buildBathLayout, calculateBOM, contourArea, createDesign, insideOutline, lShapedRoomAxisPoints, projectDesign, projectDimensions, rectangularRoomClearPoints, roomClearEdges, roomClearPoints, roomFloorContour, targetMeasure, validateDesign, wallFace } from './index.js';

/** A closed room from its wall-axis corners; `cores` gives single walls another thickness. */
export function roomFrom(points: { xMm: string; yMm: string; zMm: string }[], cores: Record<number, string> = {}, door?: { wall: number; offset: string }, joinStyle: 'miter' | 'legacy_overlap' = 'miter'): DesignSnapshot {
  const snapshot = createDesign('room_plan'), base = { parentId: snapshot.frames[0]!.id, phase: 'planned' as const, locked: false, sourceEvidenceVersionIds: [] };
  const measurements = { height: targetMeasure('2500'), level: targetMeasure('0'), zero: targetMeasure('0'), doorWidth: targetMeasure('800'), doorHeight: targetMeasure('2000'), offset: targetMeasure(door?.offset ?? '0'), ...Object.fromEntries(points.map((_, i) => ['core' + i, targetMeasure(cores[i] ?? '100')])) };
  return applyOperations(snapshot, [
    ...points.map((point, i): DesignOperation => ({ type: 'add_element', measurements, element: { ...base, id: 'n' + i, label: 'n' + i, kind: 'node', point } })),
    ...points.map((_, i): DesignOperation => ({ type: 'add_element', element: { ...base, id: 'w' + i, label: 'Wand ' + i, kind: 'wall', startNodeId: 'n' + i, endNodeId: 'n' + (i + 1) % points.length, heightMeasureId: 'height', coreThicknessMeasureId: 'core' + i, layers: [], joinStyle } })),
    { type: 'add_element', element: { ...base, id: 'room', label: 'Bad', kind: 'room', roomId: 'r', floorId: 'f', boundary: points.map((_, i) => ({ wallId: 'w' + i, side: 'left' as const })), floorLayers: [{ id: 'layer', materialSpecVersionId: 'stone', productVariantVersionId: null, thicknessMeasureId: 'core0', side: 'bottom' }], finishedFloorLevelMeasureId: 'level' } },
    ...(door ? [{ type: 'add_element', element: { ...base, id: 'door', label: 'Tür', kind: 'opening', wallId: 'w' + door.wall, openingType: 'door', offsetAlongWallMeasureId: 'offset', widthMeasureId: 'doorWidth', heightMeasureId: 'doorHeight', sillHeightMeasureId: 'zero', hingeSide: 'left', openingDirection: 'inward' } } satisfies DesignOperation] : []),
  ]);
}
const origin = { xMm: '0', yMm: '0', zMm: '0' }, at = (x: number, y: number) => ({ xMm: String(x), yMm: String(y), zMm: '0' });
const flat = (points: { xMm: string; yMm: string }[] | null) => points?.map(p => [Number(p.xMm), Number(p.yMm)]);

describe('usable outline of a room', () => {
  for (const [corner, expected] of [
    ['bottom_left', [[0, 800], [1000, 800], [1000, 0], [4000, 0], [4000, 3000], [0, 3000]]], ['bottom_right', [[0, 0], [3000, 0], [3000, 800], [4000, 800], [4000, 3000], [0, 3000]]],
    ['top_right', [[0, 0], [4000, 0], [4000, 2200], [3000, 2200], [3000, 3000], [0, 3000]]], ['top_left', [[0, 0], [4000, 0], [4000, 3000], [1000, 3000], [1000, 2200], [0, 2200]]],
  ] as const) it(`keeps the entered clear sizes of an L with its corner ${corner} left out`, () => {
    const plan = roomFrom(lShapedRoomAxisPoints('4000', '3000', { widthMm: '1000', depthMm: '800', corner }, '100', origin, 'clear'));
    expect(flat(roomClearPoints(plan, 'room'))).toEqual(expected); expect(rectangularRoomClearPoints(plan, 'room')).toBeNull();
    expect(contourArea(roomFloorContour(plan, 'room')!)).toBeCloseTo(11.2e6, 3);
    const layer = calculateBOM(plan).lines.find(line => line.id === 'bom:room:layer')!; expect(Number(layer.quantity)).toBeCloseTo(11.2, 6); expect(layer.notes[0]).toContain('Lichte Raumfläche');
    expect(projectDimensions(plan, 'top').filter(d => d.label.endsWith('Lichtes Innenmaß')).map(d => Number(d.valueMm)).sort((a, b) => a - b)).toEqual([800, 1000, 2200, 3000, 3000, 4000]);
  });
  it('follows a slanted corner and leaves a step between walls of different thickness', () => {
    const slanted = roomClearPoints(roomFrom([at(0, 0), at(4000, 0), at(4000, 2000), at(3000, 3000), at(0, 3000)]), 'room')!;
    expect(slanted).toHaveLength(5); expect(Number(slanted[2]!.yMm)).toBeCloseTo(2000 - 50 * Math.tan(Math.PI / 8), 1);
    const stepped = roomFrom([at(0, 0), at(2000, 0), at(4000, 0), at(4000, 3000), at(0, 3000)], { 1: '300' });
    expect(flat(roomClearPoints(stepped, 'room'))).toEqual([[50, 50], [2000, 50], [2000, 150], [3950, 150], [3950, 2950], [50, 2950]]);
    expect(roomClearEdges(stepped, 'room')!.map(edge => edge.wallId)).toEqual(['w0', 'w1', 'w2', 'w3', 'w4']);
  });
  it('states nothing when walls leave no room, run clockwise or do not close', () => {
    const narrow = roomFrom([at(0, 0), at(4000, 0), at(4000, 90), at(0, 90)], {}, undefined, 'legacy_overlap'); expect(roomClearPoints(narrow, 'room')).toBeNull();
    // Quantities then say openly that they run along the wall axes.
    const layer = calculateBOM(narrow).lines.find(line => line.id === 'bom:room:layer')!; expect(layer.quantity).toBe('0.36'); expect(layer.notes.join()).toContain('Wandachsen');
    expect(roomClearPoints(roomFrom([at(0, 3000), at(4000, 3000), at(4000, 0), at(0, 0)], {}, undefined, 'legacy_overlap'), 'room')).toBeNull();
    // The narrow arm of the L is thinner than its own walls.
    expect(roomClearPoints(roomFrom([at(0, 0), at(4000, 0), at(4000, 80), at(1000, 80), at(1000, 3000), at(0, 3000)], {}, undefined, 'legacy_overlap'), 'room')).toBeNull();
  });
  it('refuses a left-out corner as large as the room', () => {
    expect(() => lShapedRoomAxisPoints('4000', '3000', { widthMm: '4000', depthMm: '800', corner: 'top_right' }, '100', origin, 'clear')).toThrow(/kleiner als der Raum/);
    expect(() => lShapedRoomAxisPoints('4000', '3000', { widthMm: '0', depthMm: '800', corner: 'top_right' }, '100', origin, 'clear')).toThrow(/größer als null/);
  });
  it('covers both faces next to the inner corner in their real width', () => {
    const plan = roomFrom(lShapedRoomAxisPoints('4000', '3000', { widthMm: '1000', depthMm: '800', corner: 'top_right' }, '100', origin, 'clear'));
    const width = (id: string) => { const xs = wallFace(plan, id, 'left')!.contours.flatMap(c => c.outer.flatMap(e => [Number(e.from.xMm), Number(e.to.xMm)])); return Math.max(...xs) - Math.min(...xs); };
    expect(['w0', 'w1', 'w2', 'w3', 'w4', 'w5'].map(width)).toEqual([4000, 2200, 1000, 800, 3000, 3000]);
  });
  it('tells inside from outside in the missing corner', () => {
    const outline = [[0, 0], [4000, 0], [4000, 2200], [3000, 2200], [3000, 3000], [0, 3000]].map(([x, y]) => ({ x: x!, y: y! })), box = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
    expect(insideOutline(outline, box(0, 0, 4000, 2200))).toBe(true); expect(insideOutline(outline, box(2000, 2200, 3000, 3000))).toBe(true);
    expect(insideOutline(outline, box(2000, 2000, 3500, 2900))).toBe(false); expect(insideOutline(outline, box(3000, 2200, 4000, 3000))).toBe(false); expect(insideOutline(outline, box(0, 0, 4000, 3000))).toBe(false);
  });
});

type Box = [number, number, number, number];
/** Every placed piece as its corner points in the plan. */
const pieces = (plan: DesignSnapshot) => { const found = new Map<string, { x: number; y: number }[]>(); for (const shape of projectDesign(plan, 'top').shapes) if (shape.kind === 'catalog_object') found.set(shape.elementId, [...found.get(shape.elementId) ?? [], ...shape.points.map(p => ({ x: Number(p.xMm), y: Number(p.yMm) }))]); return found; };
const turned = (points: { x: number; y: number }[], degrees: number) => { const a = degrees * Math.PI / 180; return points.map(p => ({ x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) })); };
const bounds = (points: { x: number; y: number }[]): Box => [Math.min(...points.map(p => p.x)), Math.min(...points.map(p => p.y)), Math.max(...points.map(p => p.x)), Math.max(...points.map(p => p.y))];

describe('bathrooms and skirting in other room shapes', () => {
  const l = (corner: 'bottom_left' | 'bottom_right' | 'top_right' | 'top_left') => lShapedRoomAxisPoints('4000', '3000', { widthMm: '1500', depthMm: '1200', corner }, '100', origin, 'clear');
  const spin = (points: ReturnType<typeof l>, degrees: number) => turned(points.map(p => ({ x: Number(p.xMm), y: Number(p.yMm) })), degrees).map(p => at(Number(p.x.toFixed(2)), Number(p.y.toFixed(2))));
  const plans: [string, DesignSnapshot, number][] = [
    ...(['bottom_left', 'bottom_right', 'top_right', 'top_left'] as const).map((corner): [string, DesignSnapshot, number] => ['an L without ' + corner, roomFrom(l(corner), {}, { wall: 4, offset: '300' }), 0]),
    ['an L turned by 30°', roomFrom(spin(l('top_right'), 30), {}, { wall: 0, offset: '300' }), 30],
    ['a room with a slanted corner', roomFrom([at(0, 0), at(4000, 0), at(4000, 2000), at(3000, 3000), at(0, 3000)], {}, { wall: 4, offset: '1100' }), 0],
  ];
  for (const [name, plan, degrees] of plans) it(`furnishes ${name} without touching walls or other pieces`, () => {
    const outline = roomClearPoints(plan, 'room')!.map(p => ({ x: Number(p.xMm), y: Number(p.yMm) })); let furnished = 0;
    for (const set of bathSets) {
      let result; try { result = buildBathLayout(plan, { set: set.key, id: 'b', roomId: 'room' }); } catch (error) { expect((error as Error).message).toContain('zu wenig Platz'); continue; }
      furnished++; const next = applyOperations(plan, result.operations), all = [...pieces(next)]; expect(all).toHaveLength(result.pieces); expect(validateDesign(next).blocking).toEqual(validateDesign(plan).blocking);
      const boxes = all.map(([id, points]) => [id.split(':')[1]!, bounds(turned(points, -degrees))] as const), straight = turned(outline, -degrees);
      for (const [, [x0, y0, x1, y1]] of boxes) expect(insideOutline(straight, [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]), `${set.key} ${[x0, y0, x1, y1]}`).toBe(true);
      for (const [a, one] of boxes) for (const [b, two] of boxes) if (a !== b) expect(Math.min(one[2], two[2]) - Math.max(one[0], two[0]) > 1 && Math.min(one[3], two[3]) - Math.max(one[1], two[1]) > 1, `${set.key} ${a}/${b}`).toBe(false);
    }
    expect(furnished).toBeGreaterThanOrEqual(3);
  });
  it('runs the skirting around the inner corner without a gap or an overlap', () => {
    const plan = roomFrom(l('top_right')), values = { height: '60', thickness: '10', maxLength: '5000' }, result = buildAssembly(plan, { kind: 'skirting', id: 's', hostId: 'room', values } as never), next = applyOperations(plan, result.operations);
    const strips = next.elements.flatMap(e => e.kind === 'stone_piece' ? [bounds(projectDesign(next, 'top').shapes.filter(s => s.elementId === e.id).flatMap(s => s.points.map(p => ({ x: Number(p.xMm), y: Number(p.yMm) }))))] : []);
    expect(strips).toHaveLength(6); for (const [i, a] of strips.entries()) for (const b of strips.slice(i + 1)) expect(Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > .1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > .1).toBe(false);
    // Perimeter 14 m times 10 mm, less one square per room corner, plus one at the corner that sticks out.
    expect(strips.reduce((sum, [x0, y0, x1, y1]) => sum + (x1 - x0) * (y1 - y0), 0)).toBeCloseTo(14000 * 10 - 5 * 100 + 100, 0);
  });
});
