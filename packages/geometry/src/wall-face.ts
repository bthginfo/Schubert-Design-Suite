import type { Contour, DesignSnapshot, Transform } from '@schubert/contracts';
import { contourBounds, polygonContour } from './contours.js';
import { measureValue } from './model.js';
import { decimalString, mm } from './precision.js';
import { rectangularRoomClearPoints } from './room-dimensions.js';
import { worldPoint } from './transforms.js';

export type WallFace = { transform: Transform; contours: Contour[]; openingIds: string[]; unresolvedOpenings: string[] };
type Rect = [number, number, number, number];

/** Rectangle minus rectangles, as separate parts with notches at the rim and holes inside. */
export function rectangleWithout(width: number, height: number, cuts: Rect[]): Contour[] {
  const inside = cuts.map(([x0, y0, x1, y1]): Rect => [Math.max(0, x0), Math.max(0, y0), Math.min(width, x1), Math.min(height, y1)]).filter(([x0, y0, x1, y1]) => x1 - x0 > .01 && y1 - y0 > .01);
  const line = (values: number[]) => [...new Set(values.map(value => Number(mm(value))))].sort((a, b) => a - b), xs = line([0, width, ...inside.flatMap(r => [r[0], r[2]])]), ys = line([0, height, ...inside.flatMap(r => [r[1], r[3]])]), nx = xs.length - 1, ny = ys.length - 1;
  const free = (i: number, k: number) => i >= 0 && k >= 0 && i < nx && k < ny && !inside.some(r => (xs[i]! + xs[i + 1]!) / 2 > r[0] && (xs[i]! + xs[i + 1]!) / 2 < r[2] && (ys[k]! + ys[k + 1]!) / 2 > r[1] && (ys[k]! + ys[k + 1]!) / 2 < r[3]);
  const part = new Map<string, number>(), parts: Contour[] = [];
  for (let i = 0; i < nx; i++) for (let k = 0; k < ny; k++) {
    if (!free(i, k) || part.has(`${i},${k}`)) continue;
    const id = parts.length, cells: [number, number][] = [[i, k]]; part.set(`${i},${k}`, id);
    for (const [x, y] of cells) for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) if (free(a, b) && !part.has(`${a},${b}`)) { part.set(`${a},${b}`, id); cells.push([a, b]); }
    // Rim of the part with its area on the left hand side.
    const own = (a: number, b: number) => part.get(`${a},${b}`) === id, edges: { from: [number, number]; to: [number, number] }[] = [];
    for (const [x, y] of cells) { if (!own(x, y - 1)) edges.push({ from: [x, y], to: [x + 1, y] }); if (!own(x + 1, y)) edges.push({ from: [x + 1, y], to: [x + 1, y + 1] }); if (!own(x, y + 1)) edges.push({ from: [x + 1, y + 1], to: [x, y + 1] }); if (!own(x - 1, y)) edges.push({ from: [x, y + 1], to: [x, y] }); }
    let outer: Contour['outer'] = []; const holes: Contour['holes'] = [];
    while (edges.length) {
      const first = edges.pop()!, ring = [first]; let last = first;
      while (last.to[0] !== first.from[0] || last.to[1] !== first.from[1]) {
        const dx = last.to[0] - last.from[0], dy = last.to[1] - last.from[1], next = edges.map((edge, at) => ({ at, edge })).filter(({ edge }) => edge.from[0] === last.to[0] && edge.from[1] === last.to[1]).sort((a, b) => (dx * (b.edge.to[1] - b.edge.from[1]) - dy * (b.edge.to[0] - b.edge.from[0])) - (dx * (a.edge.to[1] - a.edge.from[1]) - dy * (a.edge.to[0] - a.edge.from[0])))[0]!;
        last = next.edge; ring.push(last); edges.splice(next.at, 1);
      }
      const corners = ring.filter((edge, at) => { const before = ring[(at + ring.length - 1) % ring.length]!; return (edge.to[0] - edge.from[0]) * (before.to[1] - before.from[1]) !== (edge.to[1] - edge.from[1]) * (before.to[0] - before.from[0]); }).map(edge => [xs[edge.from[0]]!, ys[edge.from[1]]!] as const);
      const area = corners.reduce((sum, [x, y], at) => { const [u, v] = corners[(at + 1) % corners.length]!; return sum + x * v - u * y; }, 0), path = polygonContour(corners.map(([x, y]) => ({ xMm: mm(x), yMm: mm(y) }))).outer;
      if (area > 0) outer = path; else holes.push(path);
    }
    parts.push({ outer, holes });
  }
  return parts;
}

/**
 * The finished face of a wall towards a rectangular room, seen from inside the room: x runs to the
 * right, y upwards, z into the room. Doors, windows and niches with known sizes are left out.
 */
export function wallFace(snapshot: DesignSnapshot, wallId: string, side: 'left' | 'right'): WallFace | null {
  const wall = snapshot.elements.find(e => e.id === wallId); if (wall?.kind !== 'wall' || wall.phase === 'demolition') return null;
  const room = snapshot.elements.find(e => e.kind === 'room' && e.phase !== 'demolition' && e.boundary.some(b => b.wallId === wallId && b.side === side)), points = room && rectangularRoomClearPoints(snapshot, room.id), height = Number(measureValue(snapshot, wall.heightMeasureId) ?? 0);
  if (room?.kind !== 'room' || !points || !(height > 0)) return null;
  const at = room.boundary.findIndex(b => b.wallId === wallId && b.side === side), from = points[(at + 1) % 4]!, to = points[at]!, dx = Number(to.xMm) - Number(from.xMm), dy = Number(to.yMm) - Number(from.yMm), width = Math.hypot(dx, dy), ux = dx / width, uy = dy / width;
  const floor = Math.max(0, Number(measureValue(snapshot, room.finishedFloorLevelMeasureId) ?? 0)); if (height - floor < 1) return null;
  const start = worldPoint(snapshot, wall.startNodeId), end = worldPoint(snapshot, wall.endNodeId), length = Math.hypot(Number(end.xMm) - Number(start.xMm), Number(end.yMm) - Number(start.yMm)), sx = (Number(end.xMm) - Number(start.xMm)) / length, sy = (Number(end.yMm) - Number(start.yMm)) / length;
  const along = (distance: number) => (Number(start.xMm) + sx * distance - Number(from.xMm)) * ux + (Number(start.yMm) + sy * distance - Number(from.yMm)) * uy, cuts: Rect[] = [], openingIds: string[] = [], unresolvedOpenings: string[] = [];
  for (const opening of snapshot.elements) {
    if (opening.kind !== 'opening' || opening.wallId !== wallId || opening.phase === 'demolition' || (opening.openingType === 'recess' && opening.recessSide && opening.recessSide !== side)) continue;
    const [offset, w, h, sill] = [opening.offsetAlongWallMeasureId, opening.widthMeasureId, opening.heightMeasureId, opening.sillHeightMeasureId].map(id => measureValue(snapshot, id));
    if (offset == null || w == null || h == null || sill == null) { unresolvedOpenings.push(opening.label); continue; }
    const a = along(Number(offset)), b = along(Number(offset) + Number(w)); cuts.push([Math.min(a, b), Number(sill) - floor, Math.max(a, b), Number(sill) + Number(h) - floor]); openingIds.push(opening.id);
  }
  const contours = rectangleWithout(width, height - floor, cuts); if (!contours.length) return null;
  return { transform: { position: { xMm: from.xMm, yMm: from.yMm, zMm: mm(Number(from.zMm) + floor) }, rotationDeg: { x: '90', y: '0', z: decimalString(Math.atan2(uy, ux) * 180 / Math.PI, 8) } }, contours, openingIds, unresolvedOpenings };
}
/** Wall covering surfaces that already lie on this face. */
export function surfacesOnFace(snapshot: DesignSnapshot, face: WallFace) {
  const near = (a: string, b: string, limit: number) => Math.abs(Number(a) - Number(b)) < limit, p = face.transform.position, turn = Number(face.transform.rotationDeg.z) * Math.PI / 180;
  return snapshot.elements.filter(e => {
    if (e.kind !== 'surface' || e.phase === 'demolition' || !near(e.transform.rotationDeg.x, '90', .01) || Math.abs(Math.sin((Number(e.transform.rotationDeg.z) * Math.PI / 180 - turn) / 2)) > .001) return false;
    // Distance from the wall face; coverings may start anywhere along it.
    return Math.abs((Number(e.transform.position.xMm) - Number(p.xMm)) * Math.sin(turn) - (Number(e.transform.position.yMm) - Number(p.yMm)) * Math.cos(turn)) < 60 && Number(contourBounds(e.contour).width) > 0;
  });
}
