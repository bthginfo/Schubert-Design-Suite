import type { Contour, DesignSnapshot, Transform } from '@schubert/contracts';
import { ceilingAlong, ceilingFaces, ceilingPlanes, ceilingPolyline } from './ceiling.js';
import { contourBounds, polygonContour } from './contours.js';
import { measureValue } from './model.js';
import { decimalString, mm } from './precision.js';
import { roomClearEdges } from './room-dimensions.js';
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
 * The finished face of a wall towards a closed room, seen from inside the room: x runs to the
 * right, y upwards, z into the room. Doors, windows and niches with known sizes are left out.
 */
export function wallFace(snapshot: DesignSnapshot, wallId: string, side: 'left' | 'right'): WallFace | null {
  const wall = snapshot.elements.find(e => e.id === wallId); if (wall?.kind !== 'wall' || wall.phase === 'demolition') return null;
  const room = snapshot.elements.find(e => e.kind === 'room' && e.phase !== 'demolition' && e.boundary.some(b => b.wallId === wallId && b.side === side)), edges = room && roomClearEdges(snapshot, room.id), height = Number(measureValue(snapshot, wall.heightMeasureId) ?? 0);
  if (room?.kind !== 'room' || !edges || !(height > 0)) return null;
  const { from: to, to: from } = edges[room.boundary.findIndex(b => b.wallId === wallId && b.side === side)]!, dx = Number(to.xMm) - Number(from.xMm), dy = Number(to.yMm) - Number(from.yMm), width = Math.hypot(dx, dy), ux = dx / width, uy = dy / width;
  const floor = Math.max(0, Number(measureValue(snapshot, room.finishedFloorLevelMeasureId) ?? 0)); if (height - floor < 1) return null;
  const start = worldPoint(snapshot, wall.startNodeId), end = worldPoint(snapshot, wall.endNodeId), length = Math.hypot(Number(end.xMm) - Number(start.xMm), Number(end.yMm) - Number(start.yMm)), sx = (Number(end.xMm) - Number(start.xMm)) / length, sy = (Number(end.yMm) - Number(start.yMm)) / length;
  const along = (distance: number) => (Number(start.xMm) + sx * distance - Number(from.xMm)) * ux + (Number(start.yMm) + sy * distance - Number(from.yMm)) * uy, cuts: Rect[] = [], openingIds: string[] = [], unresolvedOpenings: string[] = [];
  for (const opening of snapshot.elements) {
    if (opening.kind !== 'opening' || opening.wallId !== wallId || opening.phase === 'demolition' || (opening.openingType === 'recess' && opening.recessSide && opening.recessSide !== side)) continue;
    const [offset, w, h, sill] = [opening.offsetAlongWallMeasureId, opening.widthMeasureId, opening.heightMeasureId, opening.sillHeightMeasureId].map(id => measureValue(snapshot, id));
    if (offset == null || w == null || h == null || sill == null) { unresolvedOpenings.push(opening.label); continue; }
    const a = along(Number(offset)), b = along(Number(offset) + Number(w)); cuts.push([Math.min(a, b), Number(sill) - floor, Math.max(a, b), Number(sill) + Number(h) - floor]); openingIds.push(opening.id);
  }
  let contours = rectangleWithout(width, height - floor, cuts);
  const planes = ceilingPlanes(snapshot, room.id); if (planes.length) contours = underCeiling(contours, ceilingPolyline(ceilingAlong(planes, height, Number(from.xMm), Number(from.yMm), ux, uy), 0, width).map(([x, h]) => [x, h - floor]));
  if (!contours.length) return null;
  return { transform: { position: { xMm: from.xMm, yMm: from.yMm, zMm: mm(Number(from.zMm) + floor) }, rotationDeg: { x: '90', y: '0', z: decimalString(Math.atan2(uy, ux) * 180 / Math.PI, 8) } }, contours, openingIds, unresolvedOpenings };
}
/** Wall parts cut along the sloped ceiling. Openings lie below it, so only the upper rim changes. */
function underCeiling(contours: Contour[], top: [number, number][]): Contour[] {
  const at = (x: number) => { const i = Math.max(1, top.findIndex(p => p[0] >= x - .001)), a = top[i - 1]!, b = top[i] ?? a; return b[0] - a[0] < .001 ? Math.min(a[1], b[1]) : a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))); };
  const ring = (edges: Contour['outer']): Contour['outer'] | null => {
    const points = edges.flatMap(({ from, to }) => { const x0 = Number(from.xMm), y0 = Number(from.yMm), x1 = Number(to.xMm), y1 = Number(to.yMm), kinks = Math.abs(y1 - y0) < .001 ? top.map(p => p[0]).filter(x => (x - x0) * (x - x1) < -1e-4).sort((a, b) => (a - b) * Math.sign(x1 - x0)) : []; return [[x0, y0], ...kinks.map(x => [x, y0])] as [number, number][]; })
      .map(([x, y]) => [x, Math.max(0, Math.min(y, at(x)))] as [number, number]);
    const open = points.filter((p, i) => { const q = points[(i + points.length - 1) % points.length]!; return Math.hypot(p[0] - q[0], p[1] - q[1]) > .01; });
    const corners = open.filter((p, i) => { const a = open[(i + open.length - 1) % open.length]!, b = open[(i + 1) % open.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); return l < .01 || Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l > .005; });
    return corners.length < 3 ? null : polygonContour(corners.map(([x, y]) => ({ xMm: mm(x), yMm: mm(y) }))).outer;
  };
  return contours.flatMap(contour => { const outer = ring(contour.outer); return outer ? [{ outer, holes: contour.holes.flatMap(hole => ring(hole) ?? []).length ? contour.holes.flatMap(hole => { const cut = ring(hole); return cut ? [cut] : []; }) : [] }] : []; });
}
/** The finished lower side of a sloped ceiling, seen from the room: x runs to the right, y up the slope. */
export function slopeFace(snapshot: DesignSnapshot, roomId: string, wallId: string): WallFace | null {
  const face = ceilingFaces(snapshot, roomId).find(item => item.wallId === wallId), edge = roomClearEdges(snapshot, roomId)?.find(item => item.wallId === wallId); if (!face?.plane || !edge) return null;
  const { plane } = face, { ux, uy, length } = plane.along, x = plane.along.x + ux * length, y = plane.along.y + uy * length, stretch = Math.hypot(1, plane.rise);
  // Seen from the room the knee wall runs from the end of its edge to the start.
  const contours = face.polygons.map(polygon => { const points = polygon.map(([px, py]) => ({ xMm: mm(-(px - x) * ux - (py - y) * uy), yMm: mm(Math.max(0, plane.nx * px + plane.ny * py - plane.offset) * stretch) })), turn = points.reduce((sum, a, i) => { const b = points[(i + 1) % points.length]!; return sum + Number(a.xMm) * Number(b.yMm) - Number(b.xMm) * Number(a.yMm); }, 0); return polygonContour(turn < 0 ? points.reverse() : points); });
  return { transform: { position: { xMm: mm(x), yMm: mm(y), zMm: mm(Number(edge.from.zMm) + plane.base) }, rotationDeg: { x: decimalString(180 - plane.pitchDeg, 8), y: '0', z: decimalString(Math.atan2(-uy, -ux) * 180 / Math.PI, 8) } }, contours, openingIds: [], unresolvedOpenings: [] };
}
/** Whether a covering with the same direction really shares area with the face; a neighbour in the same row does not. */
function overlapsFace(face: WallFace, surface: { transform: Transform; contour: Contour }): boolean {
  const p = face.transform.position, q = surface.transform.position, tilt = Number(face.transform.rotationDeg.x) * Math.PI / 180, turn = Number(face.transform.rotationDeg.z) * Math.PI / 180;
  const dx = Number(q.xMm) - Number(p.xMm), dy = Number(q.yMm) - Number(p.yMm), dz = Number(q.zMm) - Number(p.zMm), u = dx * Math.cos(turn) + dy * Math.sin(turn), v = (-dx * Math.sin(turn) + dy * Math.cos(turn)) * Math.cos(tilt) + dz * Math.sin(tilt), own = contourBounds(surface.contour);
  return face.contours.some(contour => { const b = contourBounds(contour); return Math.min(Number(b.maxX), Number(own.maxX) + u) - Math.max(Number(b.minX), Number(own.minX) + u) > 5 && Math.min(Number(b.maxY), Number(own.maxY) + v) - Math.max(Number(b.minY), Number(own.minY) + v) > 5; });
}
/** Coverings that already lie on this slope, wherever they start on it. */
export function surfacesOnSlope(snapshot: DesignSnapshot, face: WallFace) {
  const p = face.transform.position, r = face.transform.rotationDeg, tilt = Number(r.x) * Math.PI / 180, turn = Number(r.z) * Math.PI / 180, n = [Math.sin(tilt) * Math.sin(turn), -Math.sin(tilt) * Math.cos(turn), Math.cos(tilt)] as const;
  return snapshot.elements.filter(e => e.kind === 'surface' && e.surfaceType === 'ceiling' && e.phase !== 'demolition' && Math.abs(Number(e.transform.rotationDeg.x) - Number(r.x)) < .05 && Math.abs(Math.sin((Number(e.transform.rotationDeg.z) - Number(r.z)) * Math.PI / 360)) < .001
    && Math.abs((Number(e.transform.position.xMm) - Number(p.xMm)) * n[0] + (Number(e.transform.position.yMm) - Number(p.yMm)) * n[1] + (Number(e.transform.position.zMm) - Number(p.zMm)) * n[2]) < 60 && overlapsFace(face, e));
}
/** Wall covering surfaces that already lie on this face. */
export function surfacesOnFace(snapshot: DesignSnapshot, face: WallFace) {
  const near = (a: string, b: string, limit: number) => Math.abs(Number(a) - Number(b)) < limit, p = face.transform.position, turn = Number(face.transform.rotationDeg.z) * Math.PI / 180;
  return snapshot.elements.filter(e => {
    if (e.kind !== 'surface' || e.phase === 'demolition' || !near(e.transform.rotationDeg.x, '90', .01) || Math.abs(Math.sin((Number(e.transform.rotationDeg.z) * Math.PI / 180 - turn) / 2)) > .001) return false;
    // Distance from the wall face; coverings may start anywhere along it.
    return Math.abs((Number(e.transform.position.xMm) - Number(p.xMm)) * Math.sin(turn) - (Number(e.transform.position.yMm) - Number(p.yMm)) * Math.cos(turn)) < 60 && overlapsFace(face, e);
  });
}
