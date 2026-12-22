import { expect, it } from 'vitest';
import type { DesignOperation } from '@schubert/contracts';
import { applyMatrix, applyOperations, contourAreaMm2, createDesign, rectangleWithout, rectangularRoomAxisPoints, surfacesOnFace, targetMeasure, transformMatrix, wallFace, measureValue } from './index.js';

const base = (id: string, label = id) => ({ id, label, parentId: null, phase: 'planned' as const, locked: false, sourceEvidenceVersionIds: [] });
function room() {
  const nodes = rectangularRoomAxisPoints('3000', '2000', '100', { xMm: '0', yMm: '0', zMm: '0' }, 'clear'), measurements = { h: targetMeasure('2500'), t: targetMeasure('100'), f: targetMeasure('0'), o: targetMeasure('550'), w: targetMeasure('800'), dh: targetMeasure('2000'), s: targetMeasure('0') };
  const ops: DesignOperation[] = nodes.map((point, i) => ({ type: 'add_element', measurements: i ? {} : measurements, element: { ...base('n' + i), kind: 'node', point } }) as DesignOperation);
  nodes.forEach((_, i) => ops.push({ type: 'add_element', measurements: {}, element: { ...base('w' + i), kind: 'wall', startNodeId: 'n' + i, endNodeId: 'n' + (i + 1) % 4, heightMeasureId: 'h', coreThicknessMeasureId: 't', layers: [] } } as DesignOperation));
  ops.push({ type: 'add_element', measurements: {}, element: { ...base('r', 'Bad'), kind: 'room', roomId: 'r1', floorId: 'f1', boundary: nodes.map((_, i) => ({ wallId: 'w' + i, side: 'left' })), floorLayers: [], finishedFloorLevelMeasureId: 'f' } } as DesignOperation);
  return applyOperations(createDesign('room_plan'), ops, { validate: false });
}
it('cuts doors, windows and full-height openings out of a rectangle', () => {
  const area = (parts: ReturnType<typeof rectangleWithout>) => parts.reduce((sum, part) => sum + Number(contourAreaMm2(part)), 0);
  const door = rectangleWithout(3000, 2500, [[500, 0, 1300, 2000]]); expect(door).toHaveLength(1); expect(door[0]!.holes).toHaveLength(0); expect(door[0]!.outer).toHaveLength(8); expect(area(door)).toBe(3000 * 2500 - 800 * 2000);
  const window = rectangleWithout(3000, 2500, [[500, 900, 1300, 2000]]); expect(window[0]!.holes).toHaveLength(1); expect(area(window)).toBe(3000 * 2500 - 800 * 1100);
  const passage = rectangleWithout(3000, 2500, [[500, -10, 1300, 2600]]); expect(passage).toHaveLength(2); expect(area(passage)).toBe(2200 * 2500);
  const corner = rectangleWithout(3000, 2500, [[-50, 0, 700, 2000], [600, 0, 900, 1000]]); expect(corner).toHaveLength(1); expect(area(corner)).toBe(3000 * 2500 - 700 * 2000 - 200 * 1000);
  expect(rectangleWithout(3000, 2500, [[0, 0, 3000, 2500]])).toHaveLength(0);
  // Two windows meeting at a corner stay one valid part.
  const touching = rectangleWithout(3000, 2500, [[500, 500, 1000, 1000], [1000, 1000, 1500, 1500]]); expect(touching).toHaveLength(1); expect(area(touching)).toBe(3000 * 2500 - 2 * 250000);
});
it('stands on the finished wall face and looks into the room', () => {
  const snapshot = room();
  for (const wall of ['w0', 'w1', 'w2', 'w3']) {
    const face = wallFace(snapshot, wall, 'left')!, matrix = transformMatrix(face.transform), at = (x: number, y: number, z: number) => { const p = applyMatrix({ xMm: String(x), yMm: String(y), zMm: String(z) }, matrix); return [Number(p.xMm), Number(p.yMm), Number(p.zMm)]; };
    const width = wall === 'w0' || wall === 'w2' ? 3000 : 2000, centre = [1500, 1000];
    expect(contourAreaMm2(face.contours[0]!)).toBe(String(width * 2500)); expect(at(0, 2500, 0)[2]).toBeCloseTo(2500, 1);
    const distance = (p: number[]) => Math.hypot(p[0]! - centre[0]!, p[1]! - centre[1]!); expect(distance(at(width / 2, 0, 20))).toBeCloseTo(distance(at(width / 2, 0, 0)) - 20, 1);
    for (const p of [at(0, 0, 0), at(width, 0, 0)]) expect([0, 3000].some(x => Math.abs(p[0]! - x) < .1) && [0, 2000].some(y => Math.abs(p[1]! - y) < .1)).toBe(true);
  }
  expect(wallFace(snapshot, 'w0', 'right')).toBeNull();
});
it('leaves out the door where it stands and recognises a covering already there', () => {
  let snapshot = applyOperations(room(), [{ type: 'add_opening', measurements: {}, element: { ...base('door', 'Tür'), kind: 'opening', wallId: 'w0', openingType: 'door', offsetAlongWallMeasureId: 'o', widthMeasureId: 'w', heightMeasureId: 'dh', sillHeightMeasureId: 's', hingeSide: 'left', openingDirection: 'inward' } } as DesignOperation], { validate: false });
  expect(measureValue(snapshot, 'o')).toBe('550'); const face = wallFace(snapshot, 'w0', 'left')!;
  // 550 mm along the axis is 500 mm from the inner corner; seen from inside it is on the right hand side.
  expect(face.openingIds).toEqual(['door']); expect(face.contours[0]!.outer.map(edge => Number(edge.from.xMm))).toEqual(expect.arrayContaining([1700, 2500])); expect(surfacesOnFace(snapshot, face)).toHaveLength(0);
  snapshot = applyOperations(snapshot, [{ type: 'add_element', measurements: {}, element: { ...base('belag'), kind: 'surface', surfaceType: 'wall', transform: face.transform, contour: face.contours[0]!, layers: [], substrateVersionId: null, layingDirectionDeg: null, jointWidthMeasureId: null, movementJointElementIds: [] } } as DesignOperation], { validate: false });
  expect(surfacesOnFace(snapshot, face).map(e => e.id)).toEqual(['belag']); expect(surfacesOnFace(snapshot, wallFace(snapshot, 'w1', 'left')!)).toHaveLength(0); expect(surfacesOnFace(snapshot, wallFace(snapshot, 'w2', 'left')!)).toHaveLength(0);
});
