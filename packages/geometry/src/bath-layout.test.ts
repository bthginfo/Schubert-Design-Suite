import { designSnapshotSchema, type DesignOperation, type DesignSnapshot } from '@schubert/contracts';
import { describe, expect, it } from 'vitest';
import { applyOperations, bathSets, buildBathLayout, createDesign, furnishableRooms, projectDesign, rectangularRoomAxisPoints, targetMeasure, validateDesign } from './index.js';

function room(width: string, depth: string, door: { wall: number; offset: string }, window?: { wall: number; offset: string }) {
  const snapshot = createDesign('room_plan'), base = { parentId: snapshot.frames[0]!.id, phase: 'planned' as const, locked: false, sourceEvidenceVersionIds: [] };
  const measurements = { height: targetMeasure('2500'), core: targetMeasure('100'), level: targetMeasure('0'), offset: targetMeasure(door.offset), door: targetMeasure('800'), doorHeight: targetMeasure('2000'), zero: targetMeasure('0'), windowOffset: targetMeasure(window?.offset ?? '0'), sill: targetMeasure('900') };
  const points = rectangularRoomAxisPoints(width, depth, '100', { xMm: '0', yMm: '0', zMm: '0' }, 'clear');
  return applyOperations(snapshot, [
    ...points.map((point, i): DesignOperation => ({ type: 'add_element', measurements, element: { ...base, id: 'n' + i, label: 'n' + i, kind: 'node', point } })),
    ...points.map((_, i): DesignOperation => ({ type: 'add_element', element: { ...base, id: 'w' + i, label: 'Wand ' + i, kind: 'wall', startNodeId: 'n' + i, endNodeId: 'n' + (i + 1) % 4, heightMeasureId: 'height', coreThicknessMeasureId: 'core', layers: [], joinStyle: 'miter' } })),
    { type: 'add_element', element: { ...base, id: 'room', label: 'Bad', kind: 'room', roomId: 'r', floorId: 'f', boundary: points.map((_, i) => ({ wallId: 'w' + i, side: 'left' as const })), floorLayers: [], finishedFloorLevelMeasureId: 'level' } },
    { type: 'add_element', element: { ...base, id: 'door', label: 'Tür', kind: 'opening', wallId: 'w' + door.wall, openingType: 'door', offsetAlongWallMeasureId: 'offset', widthMeasureId: 'door', heightMeasureId: 'doorHeight', sillHeightMeasureId: 'zero', hingeSide: 'left', openingDirection: 'inward' } },
    ...(window ? [{ type: 'add_element', element: { ...base, id: 'window', label: 'Fenster', kind: 'opening', wallId: 'w' + window.wall, openingType: 'window', offsetAlongWallMeasureId: 'windowOffset', widthMeasureId: 'door', heightMeasureId: 'door', sillHeightMeasureId: 'sill', hingeSide: null, openingDirection: 'none' } } satisfies DesignOperation] : []),
  ]);
}
const boxes = (snapshot: DesignSnapshot) => { const found = new Map<string, number[]>(); for (const shape of projectDesign(snapshot, 'top').shapes) { if (shape.kind !== 'catalog_object') continue; const box = found.get(shape.elementId) ?? [Infinity, Infinity, -Infinity, -Infinity]; for (const p of shape.points) { box[0] = Math.min(box[0]!, Number(p.xMm)); box[1] = Math.min(box[1]!, Number(p.yMm)); box[2] = Math.max(box[2]!, Number(p.xMm)); box[3] = Math.max(box[3]!, Number(p.yMm)); } found.set(shape.elementId, box); } return found; };
const part = (id: string) => id.split(':')[1];

describe('ready-made bathrooms', () => {
  const plans: [string, DesignSnapshot, number, number][] = [['3 × 2,4 m', room('3000', '2400', { wall: 0, offset: '1900' }, { wall: 2, offset: '1000' }), 3000, 2400], ['4 × 3 m', room('4000', '3000', { wall: 3, offset: '300' }, { wall: 1, offset: '1200' }), 4000, 3000]];
  for (const [name, plan, width, depth] of plans) for (const set of bathSets.filter(item => item.key !== 'family' || width > 3500)) it(`${set.label} stays inside ${name}, off the door and free of collisions`, () => {
    const result = buildBathLayout(plan, { set: set.key, id: 'b', roomId: 'room' }), next = applyOperations(plan, result.operations), all = [...boxes(next)];
    expect(() => designSnapshotSchema.parse(next)).not.toThrow(); expect(all).toHaveLength(result.pieces); expect(result.ids).toHaveLength(set.groups.length);
    for (const [, box] of all) { expect(box[0]).toBeGreaterThanOrEqual(-1); expect(box[1]).toBeGreaterThanOrEqual(-1); expect(box[2]).toBeLessThanOrEqual(width + 1); expect(box[3]).toBeLessThanOrEqual(depth + 1); }
    for (const [a, one] of all) for (const [b, two] of all) if (part(a) !== part(b)) expect(Math.min(one[2]!, two[2]!) - Math.max(one[0]!, two[0]!) > 1 && Math.min(one[3]!, two[3]!) - Math.max(one[1]!, two[1]!) > 1).toBe(false);
    expect(validateDesign(next).blocking).toEqual(validateDesign(plan).blocking);
  });
  it('keeps the space behind the door free', () => {
    const plan = room('3000', '2400', { wall: 0, offset: '1100' }), next = applyOperations(plan, buildBathLayout(plan, { set: 'shower', id: 'b', roomId: 'room' }).operations);
    // The wall axis starts half a wall before the clear corner, so the door reaches from 1050 to 1850.
    for (const box of boxes(next).values()) expect(Math.min(box[2]!, 1850) - Math.max(box[0]!, 1050) > 1 && Math.min(box[3]!, 800) - box[1]! > 1).toBe(false);
  });
  it('says plainly when a room is too small and which rooms cannot be furnished', () => {
    expect(() => buildBathLayout(room('1500', '1400', { wall: 0, offset: '300' }), { set: 'family', id: 'b', roomId: 'room' })).toThrow(/zu wenig Platz/);
    expect(furnishableRooms(createDesign('room_plan'))).toEqual([]);
  });
  it('leaves what already stands in the room alone', () => {
    const plan = room('4000', '3000', { wall: 3, offset: '300' }), first = applyOperations(plan, buildBathLayout(plan, { set: 'guest', id: 'a', roomId: 'room' }).operations), second = applyOperations(first, buildBathLayout(first, { set: 'shower', id: 'b', roomId: 'room' }).operations), all = [...boxes(second)];
    for (const [a, one] of all.filter(([id]) => id.startsWith('a'))) for (const [b, two] of all.filter(([id]) => id.startsWith('b'))) expect(Math.min(one[2]!, two[2]!) - Math.max(one[0]!, two[0]!) > 1 && Math.min(one[3]!, two[3]!) - Math.max(one[1]!, two[1]!) > 1, a + b).toBe(false);
  });
});
