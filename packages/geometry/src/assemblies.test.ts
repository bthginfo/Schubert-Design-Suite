import { designSnapshotSchema, type DesignOperation, type DesignSnapshot } from '@schubert/contracts';
import { describe, expect, it } from 'vitest';
import { applyOperations, inverseOperations, assemblyPlace, buildAssembly, createDesign, measureValue, partsDxf, projectDimensions, projectTileJoints, rectangularRoomAxisPoints, renderTechnicalSvg, targetMeasure, validateDesign, workshopList, worldPoint, type AssemblyInput } from './index.js';

const empty = (kind: 'memorial' | 'room_plan' = 'room_plan') => createDesign(kind);
const add = (snapshot: DesignSnapshot, input: Partial<AssemblyInput> & Pick<AssemblyInput, 'kind'>) => { const result = buildAssembly(snapshot, { id: 'a', values: {}, ...input }), next = applyOperations(snapshot, result.operations); expect(() => designSnapshotSchema.parse(next)).not.toThrow(); return { ...result, snapshot: next }; };
const at = (snapshot: DesignSnapshot, id: string, x = 0, y = 0, z = 0) => { const p = worldPoint(snapshot, id, { xMm: String(x), yMm: String(y), zMm: String(z) }); return [p.xMm, p.yMm, p.zMm].map(Number); };
function room() {
  const base = { parentId: '', phase: 'planned' as const, locked: false, sourceEvidenceVersionIds: [] }, snapshot = empty(); base.parentId = snapshot.frames[0]!.id;
  const measurements = { height: targetMeasure('2500'), core: targetMeasure('100'), level: targetMeasure('0'), offset: targetMeasure('1050'), door: targetMeasure('900'), doorHeight: targetMeasure('2000'), zero: targetMeasure('0'), windowOffset: targetMeasure('1050'), sill: targetMeasure('900') };
  const points = rectangularRoomAxisPoints('3000', '2000', '100', { xMm: '0', yMm: '0', zMm: '0' }, 'clear');
  const list: DesignOperation[] = [
    ...points.map((point, i): DesignOperation => ({ type: 'add_element', measurements, element: { ...base, id: 'n' + i, label: 'n' + i, kind: 'node' as const, point } })),
    ...points.map((_, i): DesignOperation => ({ type: 'add_element', element: { ...base, id: 'w' + i, label: 'Wand ' + i, kind: 'wall' as const, startNodeId: 'n' + i, endNodeId: 'n' + (i + 1) % 4, heightMeasureId: 'height', coreThicknessMeasureId: 'core', layers: [], joinStyle: 'miter' as const } })),
    { type: 'add_element', element: { ...base, id: 'room', label: 'Bad', kind: 'room', roomId: 'r', floorId: 'f', boundary: points.map((_, i) => ({ wallId: 'w' + i, side: 'left' as const })), floorLayers: [], finishedFloorLevelMeasureId: 'level' } },
    { type: 'add_element', element: { ...base, id: 'door', label: 'Tür', kind: 'opening', wallId: 'w0', openingType: 'door', offsetAlongWallMeasureId: 'offset', widthMeasureId: 'door', heightMeasureId: 'doorHeight', sillHeightMeasureId: 'zero', hingeSide: 'left', openingDirection: 'inward' } },
    { type: 'add_element', element: { ...base, id: 'window', label: 'Fenster', kind: 'opening', wallId: 'w2', openingType: 'window', offsetAlongWallMeasureId: 'windowOffset', widthMeasureId: 'door', heightMeasureId: 'door', sillHeightMeasureId: 'sill', hingeSide: null, openingDirection: 'none' } },
  ];
  return applyOperations(snapshot, list);
}

describe('stonework assemblies', () => {
  it('builds stairs whose equal parts follow one shared measure and can be undone', () => {
    const start = empty(), { snapshot, operations, pieces, notes } = add(start, { kind: 'stairs', values: { steps: '3', rise: '510', going: '290' }, edge: 'chamfer' });
    expect(pieces).toBe(6); expect(notes[0]).toContain('63 cm'); expect(at(snapshot, 'a:tread3')[2]).toBe(510); expect(at(snapshot, 'a:riser2')).toEqual([0, 290, 170]);
    // The next riser stands on the tread: tread top 170, riser from 170 up to the underside of the next tread.
    expect(at(snapshot, 'a:riser2', 0, 140)[2]).toBe(310);
    expect(projectDimensions(snapshot, 'top').filter(item => item.label==='Laufbreite')).toHaveLength(1);
    const wider = applyOperations(snapshot, [{ type: 'set_design_target', measureId: 'a:step-width', valueMm: '1400' }]);
    expect(workshopList(wider, {}).rows.every(row => row.lengthMm === '1400')).toBe(true);
    expect(applyOperations(snapshot, inverseOperations(start, operations)!).elements).toEqual(start.elements);
  });
  it('places block steps on each other and rejects impossible treads', () => {
    const { snapshot, pieces } = add(empty(), { kind: 'stairs', values: { steps: '4', rise: '680', style: 'block' } });
    expect(pieces).toBe(4); expect(at(snapshot, 'a:tread2')).toEqual([0, 290, 340]); expect(measureValue(snapshot, 'a:thickness')).toBe('170');
    expect(() => buildAssembly(empty(), { kind: 'stairs', id: 'a', values: { steps: '40', rise: '400' } })).toThrow('dicker als die Steigung');
  });
  it('fits a window sill into its opening on the room side or outside with a drip groove', () => {
    const plan = room(), inside = add(plan, { kind: 'window_sill', hostId: 'window', values: { width: '900', depth: '140', front: '40', ears: '30' } });
    // Wall 2 runs from right to left above the room; the front edge lies 40 mm inside the room.
    expect(at(inside.snapshot, 'a:sill')).toEqual([Math.min(...[at(inside.snapshot, 'a:sill')[0]!, at(inside.snapshot, 'a:sill', 960)[0]!]), 1960, 930]);
    expect(at(inside.snapshot, 'a:sill', 0, 140)[1]).toBe(2100);
    const outside = add(plan, { kind: 'window_sill', hostId: 'window', values: { style: 'outside', width: '900' } });
    expect(at(outside.snapshot, 'a:sill')[1]).toBe(2140); expect(partsDxf(outside.snapshot)).toContain('TROPFNUT');
    expect(() => buildAssembly(plan, { kind: 'window_sill', id: 'a', hostId: 'window', values: { style: 'outside', front: '20' } })).toThrow('Tropfnut');
  });
  it('cuts basin, tap and hob into a worktop and warns about thin webs', () => {
    const { snapshot, notes, pieces } = add(empty(), { kind: 'worktop', values: { hob: 'cutout', cheek: 'both', basinDepth: '460', tap: '0' }, materialId: 'stone' });
    expect(pieces).toBe(4); expect(notes.join(' ')).not.toContain('schmalste'); const row = workshopList(snapshot, { stone: { name: 'Granit', density_kg_m3: 2700, properties: {} } }).rows[0]!;
    expect(Number(row.areaM2)).toBeCloseTo(1.44, 3); expect(Math.abs(Number(row.weightKg) - (1.44 - .5 * .46 - .56 * .49) * .03 * 2700)).toBeLessThan(.2);
    expect(at(snapshot, 'a:cheek-left')).toEqual([0, 600, 0]); expect(at(snapshot, 'a:cheek-left', 600)).toEqual([0, 0, 0]); expect(at(snapshot, 'a:cheek-right', 600)).toEqual([2400, 600, 0]);
    expect(validateDesign(snapshot).blocking.filter(text => !/Material|Maß|bestätig/i.test(text))).toEqual([]);
    expect(buildAssembly(empty(), { kind: 'worktop', id: 'a', values: { basinCenter: '280' } }).notes.join(' ')).toContain('schmalste Steg hat nur 30 mm');
    expect(() => buildAssembly(empty(), { kind: 'worktop', id: 'a', values: { basinCenter: '100' } })).toThrow('nicht vollständig');
  });
  it('runs skirting round the room and leaves the door free', () => {
    const { snapshot, notes } = add(room(), { kind: 'skirting', values: { maxLength: '5000' } }), strips = snapshot.elements.filter(item => item.kind === 'stone_piece');
    expect(strips).toHaveLength(5); expect(notes[0]).toContain('5 Leisten');
    const total = workshopList(snapshot, {}).rows.reduce((sum, row) => sum + Number(row.lengthMm), 0); expect(total).toBe(2 * 3000 + 2 * 2000 - 900 - 4 * 10);
    for (const strip of strips) for (const x of [0, 50]) { const [px, py] = at(snapshot, strip.id, x, 0, -10); expect(px! >= -.01 && px! <= 3000.01 && py! >= -.01 && py! <= 2000.01).toBe(true); }
  });
  it('starts at a free wall, otherwise beside the plan', () => {
    const plan = room(), free = assemblyPlace(plan, { width: 1200, depth: 600 }, true), placed = add(plan, { kind: 'worktop', values: { width: '1200', basinCenter: '600' }, position: free.position, rotationDeg: free.rotationDeg });
    for (const [x, y] of [[0, 0], [1200, 0], [1200, 600], [0, 600]] as const) { const [px, py] = at(placed.snapshot, 'a:top', x, y); expect(px! >= -.1 && px! <= 3000.1 && py! >= -.1 && py! <= 2000.1).toBe(true); }
    const next = assemblyPlace(placed.snapshot, { width: 1200, depth: 600 }, true); expect(next.position).not.toEqual(free.position); expect(next.beside).toBe(false);
    expect(assemblyPlace(plan, { width: 5000, depth: 600 }, true)).toMatchObject({ beside: true, position: { xMm: '3600' } });
    expect(assemblyPlace(empty(), { width: 100, depth: 100 }, false).position.xMm).toBe('0');
  });
  it('splits coping and grave covers into transportable slabs', () => {
    const coping = add(empty(), { kind: 'coping', values: { width: '3000', maxLength: '1000', joint: '5' } }); expect(coping.pieces).toBe(3); expect(coping.snapshot.elements.filter(item => item.kind === 'machining')).toHaveLength(6);
    expect(at(coping.snapshot, 'a:slab3', 996.67)[0]).toBeCloseTo(3000, 1);
    const cover = add(empty('memorial'), { kind: 'grave_cover', values: { split: '2', opening: 'circle' } }); expect(cover.pieces).toBe(2); expect(cover.snapshot.elements.filter(item => item.kind === 'machining')).toHaveLength(1);
    expect(() => buildAssembly(empty('memorial'), { kind: 'grave_cover', id: 'a', values: { opening: 'circle', openingWidth: '780' } })).toThrow('mindestens 5 cm');
  });
});
describe('joints in the drawing', () => {
  it('starts the pattern at the finished wall and stays inside the room', () => {
    const plan = applyOperations(room(), [{ type: 'set_room_spec', elementId: 'room', tileLayout: { pattern: 'grid', lengthMm: '597', widthMm: '597', jointMm: '3', rotationDeg: '0' } }]), lines = projectTileJoints(plan, 'top').get('room')!;
    expect(lines.length).toBeGreaterThan(20); expect(lines.every(([x1, y1, x2, y2]) => [x1, x2].every(x => x >= -.01 && x <= 3000.01) && [y1, y2].every(y => y >= -.01 && y <= 2000.01))).toBe(true);
    expect(lines.some(([x1, , x2]) => x1 === 597 && x2 === 597)).toBe(true); expect(projectTileJoints(plan, 'front').size).toBe(0);
    expect(renderTechnicalSvg(plan, 'top', 20, projectTileJoints(plan, 'top')).match(/data-joints/g)).toHaveLength(1);
  });
});
