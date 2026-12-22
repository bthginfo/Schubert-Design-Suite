import type { Contour, DesignSnapshot, TileLayout } from '@schubert/contracts';
import { contourBounds, polygonContour } from './contours.js';
import { mm } from './precision.js';
import { roomClearPoints } from './room-dimensions.js';
import { applyMatrix, surfaceMatrix } from './transforms.js';
import { roomContour } from './validation.js';
import { projectPoint, type DesignView } from './views.js';
import { contourArea, contourPolygon, type Polygon } from './polygon-view.js';

/**
 * Laying plan of slabs on a surface. The pattern starts at the lower left corner
 * of the contour, shifted by the optional offset. Quantities are counted pieces,
 * not an ordering rule: breakage and spare slabs stay a decision of the person.
 */
export type Tile = { corners: [number, number][]; index: number };
export type TilePlan = { tiles: Tile[]; full: number; cut: number; coveredM2: number; limited: boolean; joints: [number, number, number, number][] };
export const TILE_LIMIT = 6000;
const seeded = (n: number) => { const s = Math.sin(n * 91.733 + 7.31) * 24634.6345; return s - Math.floor(s); };

/** Convex window clip; the window must run counter-clockwise. */
export function clipConvex(subject: [number, number][], window: [number, number][]): [number, number][] {
  let output = subject;
  for (let i = 0; i < window.length && output.length; i++) {
    const [ax, ay] = window[i]!, [bx, by] = window[(i + 1) % window.length]!, side = (p: [number, number]) => (bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax), input = output; output = [];
    for (let k = 0; k < input.length; k++) {
      const a = input[k]!, b = input[(k + 1) % input.length]!, da = side(a), db = side(b);
      if (da >= 0) output.push(a);
      if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db); output.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
  }
  return output;
}
const signedArea = (p: [number, number][]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]!; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const areaInside = (polygon: Polygon, window: [number, number][]) => polygon.reduce((sum, part) => sum + Math.abs(signedArea(clipConvex(part.outer, window))) - part.holes.reduce((s, h) => s + Math.abs(signedArea(clipConvex(h, window))), 0), 0);
/** Pieces of a segment inside the contour, by the even-odd rule over all rings. */
function segmentInside(polygon: Polygon, a: [number, number], b: [number, number]): [number, number, number, number][] {
  const cuts = [0, 1], dx = b[0] - a[0], dy = b[1] - a[1], rings = polygon.flatMap(p => [p.outer, ...p.holes]);
  for (const ring of rings) for (let i = 0; i < ring.length; i++) {
    const p = ring[i]!, q = ring[(i + 1) % ring.length]!, ex = q[0] - p[0], ey = q[1] - p[1], det = dx * ey - dy * ex; if (Math.abs(det) < 1e-9) continue;
    const t = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / det, u = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / det; if (t > 0 && t < 1 && u >= 0 && u <= 1) cuts.push(t);
  }
  cuts.sort((x, y) => x - y); const result: [number, number, number, number][] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const t0 = cuts[i]!, t1 = cuts[i + 1]!; if (t1 - t0 < 1e-7) continue; const x = a[0] + dx * (t0 + t1) / 2, y = a[1] + dy * (t0 + t1) / 2; let inside = false;
    for (const ring of rings) for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) { const p = ring[k]!, q = ring[j]!; if ((p[1] > y) !== (q[1] > y) && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) inside = !inside; }
    if (inside) result.push([a[0] + dx * t0, a[1] + dy * t0, a[0] + dx * t1, a[1] + dy * t1]);
  }
  return result;
}
export function layTiles(contour: Contour, layout: TileLayout, options: { joints?: boolean } = {}): TilePlan {
  const polygon = contourPolygon(contour, 1), joint = Math.max(0, Number(layout.jointMm)), L = Number(layout.lengthMm), W = Number(layout.widthMm), empty: TilePlan = { tiles: [], full: 0, cut: 0, coveredM2: 0, limited: false, joints: [] };
  if (!(L > 0) || !(W > 0) || !polygon.length) return empty;
  const all = polygon.flatMap(p => p.outer), minX = Math.min(...all.map(p => p[0])), maxX = Math.max(...all.map(p => p[0])), minY = Math.min(...all.map(p => p[1])), maxY = Math.max(...all.map(p => p[1]));
  const angle = Number(layout.rotationDeg) * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle), ox = minX + Number(layout.offsetXMm ?? 0), oy = minY + Number(layout.offsetYMm ?? 0);
  const toPattern = (x: number, y: number): [number, number] => [(x - ox) * c + (y - oy) * s, -(x - ox) * s + (y - oy) * c], toPlan = (u: number, v: number): [number, number] => [ox + u * c - v * s, oy + u * s + v * c];
  const box = [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]].map(([x, y]) => toPattern(x!, y!)), u0 = Math.min(...box.map(p => p[0])), u1 = Math.max(...box.map(p => p[0])), v0 = Math.min(...box.map(p => p[1])), v1 = Math.max(...box.map(p => p[1]));
  const rects: [number, number, number, number][] = [], stepU = L + joint, stepV = W + joint; let limited = false;
  const push = (u: number, v: number, w: number, h: number) => { if (u + w <= u0 || u >= u1 || v + h <= v0 || v >= v1) return; if (rects.length >= TILE_LIMIT * 2) { limited = true; return; } rects.push([u, v, w, h]); };
  if (layout.pattern === 'herringbone') {
    // Block of the classic herringbone: one slab lying, one standing, shifted by the slab width.
    const n = Math.max(1, Math.round(stepU / stepV)), a = stepV, period = 2 * n * a, long = n * a - joint;
    if ((u1 - u0 + 2 * period) * (v1 - v0 + 2 * period) / (n * a * a) > TILE_LIMIT * 2) return { ...empty, limited: true };
    for (let row = Math.floor(v0 / a) - n; row <= Math.ceil(v1 / a) + n && !limited; row++) for (let k = Math.floor((u0 - row * a) / period) - 1; k <= Math.ceil((u1 - row * a) / period) + 1; k++) { const u = row * a + k * period; push(u, row * a, long, W); push(u - a, row * a, W, long); }
  } else {
    if ((u1 - u0 + stepU) / stepU * ((v1 - v0 + stepV) / stepV) > TILE_LIMIT * 2) return { ...empty, limited: true };
    for (let row = Math.floor(v0 / stepV); row <= Math.ceil(v1 / stepV) && !limited; row++) {
      if (layout.pattern === 'free_lengths') { let u = u0 - stepU * seeded(row * 3.7 + 1), k = 0; while (u < u1) { const length = Math.round(L * (.55 + .45 * seeded(row * 17.3 + k++))); push(u, row * stepV, length, W); u += length + joint; } continue; }
      const shift = layout.pattern === 'half_bond' ? (((row % 2) + 2) % 2) * stepU / 2 : layout.pattern === 'third_bond' ? (((row % 3) + 3) % 3) * stepU / 3 : 0;
      for (let col = Math.floor((u0 - shift) / stepU); col <= Math.ceil((u1 - shift) / stepU); col++) push(col * stepU + shift, row * stepV, L, W);
    }
  }
  const plan: TilePlan = { ...empty, tiles: [], joints: [], limited };
  for (const [u, v, w, h] of rects) {
    const corners = [toPlan(u, v), toPlan(u + w, v), toPlan(u + w, v + h), toPlan(u, v + h)], area = areaInside(polygon, corners); if (area < Math.min(60, w * h * .01)) continue;
    if (plan.tiles.length >= TILE_LIMIT) { plan.limited = true; break; }
    plan.tiles.push({ corners, index: plan.tiles.length }); plan.coveredM2 += area / 1e6; if (area > w * h * .9995) plan.full++; else plan.cut++;
    if (options.joints) for (let i = 0; i < 4; i++) plan.joints.push(...segmentInside(polygon, corners[i]!, corners[(i + 1) % 4]!));
  }
  return plan;
}
/** Wall covering in upright strips: seams touch and one strip reaches over the whole height. */
export function isStripLayout(contour: Contour, layout: TileLayout): boolean {
  if (layout.pattern !== 'grid' || Number(layout.jointMm) !== 0 || Number(layout.rotationDeg) !== 90) return false;
  return Number(layout.lengthMm) >= Number(contourBounds(contour).height);
}
/** Area of the contour not covered by slabs, i.e. the joints (m²). */
export const jointAreaM2 = (contour: Contour, plan: TilePlan) => Math.max(0, contourArea(contour) / 1e6 - plan.coveredM2);
/** The floor a tiler covers: between the finished walls where they are known, otherwise the room outline. */
export function roomFloorContour(snapshot: DesignSnapshot, roomId: string): Contour | null {
  const clear = roomClearPoints(snapshot, roomId); return clear ? polygonContour(clear) : roomContour(snapshot, roomId);
}
/** Joint lines of all laid coverings that this view shows face on. Drawn as fine lines, never as part outlines. */
export function projectTileJoints(snapshot: DesignSnapshot, view: DesignView): Map<string, [number, number, number, number][]> {
  const result = new Map<string, [number, number, number, number][]>();
  for (const element of snapshot.elements) {
    if ((element.kind !== 'room' && element.kind !== 'surface') || element.phase === 'demolition' || !element.tileLayout || (view === 'top' && element.kind === 'surface' && element.surfaceType === 'ceiling')) continue;
    const contour = element.kind === 'room' ? roomFloorContour(snapshot, element.id) : element.contour; if (!contour || (element.kind === 'room' && view !== 'top')) continue;
    const matrix = element.kind === 'room' ? null : surfaceMatrix(snapshot, element.id), at = (x: number, y: number): [number, number] => { if (!matrix) return [x, y]; const p = projectPoint(applyMatrix({ xMm: mm(x), yMm: mm(y), zMm: '0' }, matrix), view); return [Number(p.xMm), Number(p.yMm)]; };
    const [o, u, v] = [at(0, 0), at(1000, 0), at(0, 1000)]; if (Math.abs((u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0])) < 1e5) continue;
    const plan = layTiles(contour, element.tileLayout, { joints: true }); if (plan.limited || plan.joints.length > 12000) continue;
    result.set(element.id, plan.joints.map(([x1, y1, x2, y2]) => [...at(x1, y1), ...at(x2, y2)] as [number, number, number, number]));
  }
  return result;
}
