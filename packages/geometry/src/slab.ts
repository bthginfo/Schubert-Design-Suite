import type { DesignSnapshot, SlabPhoto, StonePieceElement } from '@schubert/contracts';
import { decimalString } from './precision.js';
import { contourPolygon } from './polygon-view.js';

/**
 * Cutting plan on the photographed slab: which part of the slab every stone is taken from.
 * Slab coordinates start at the lower left corner of the photo, in millimetres. A placement moves and
 * turns the local outline of the stone. Stones nobody placed yet are arranged automatically.
 */
export type SlabPlacement = { xMm: string; yMm: string; rotationDeg: string };
export type SlabPiece = { elementId: string; label: string; locked: boolean; placement: SlabPlacement; automatic: boolean; outline: [number, number][]; holes: [number, number][][];
  box: { x0: number; y0: number; x1: number; y1: number }; inside: boolean; overlaps: string[] };
export type SlabLayout = { photo: SlabPhoto; widthMm: number; heightMm: number; pieces: SlabPiece[]; usedPercent: number };
/** Usual width of a saw cut plus a little room for the edge. */
const CUT_MM = 10;

export const slabPhotoOf = (snapshot: DesignSnapshot, materialId: string) => snapshot.slabPhotos?.find(photo => photo.materialSpecVersionId === materialId) ?? null;
const mmText = (value: number) => decimalString(value.toFixed(2));
export function onSlab(placement: SlabPlacement, x: number, y: number): [number, number] {
  const angle = Number(placement.rotationDeg) * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
  return [x * c - y * s + Number(placement.xMm), x * s + y * c + Number(placement.yMm)];
}
/** Turns a stone around its middle, so it stays where it is on the slab. */
export function turnOnSlab(piece: SlabPiece, stone: StonePieceElement, degrees: number): SlabPlacement {
  const ring = contourPolygon(stone.finishedContour, 1).flatMap(part => part.outer), mid = [(piece.box.x0 + piece.box.x1) / 2, (piece.box.y0 + piece.box.y1) / 2] as const;
  const next = { xMm: '0', yMm: '0', rotationDeg: String(((Number(piece.placement.rotationDeg) + degrees) % 360 + 360) % 360) }, box = bounds(ring.map(([x, y]) => onSlab(next, x, y)));
  return { ...next, xMm: mmText(mid[0] - (box.x0 + box.x1) / 2), yMm: mmText(mid[1] - (box.y0 + box.y1) / 2) };
}
const bounds = (points: [number, number][]) => ({ x0: Math.min(...points.map(p => p[0])), y0: Math.min(...points.map(p => p[1])), x1: Math.max(...points.map(p => p[0])), y1: Math.max(...points.map(p => p[1])) });
type Ring = [number, number][];
const area = (ring: Ring) => Math.abs(ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]!; return sum + x * v - u * y; }, 0) / 2);
function contains(ring: Ring, [x, y]: [number, number]) { let inside = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside; } return inside; }
/** Outlines that share area. Touching edges are allowed. */
function overlapping(a: Ring, b: Ring) {
  const side = (p: number[], q: number[], r: number[]) => (q[0]! - p[0]!) * (r[1]! - p[1]!) - (q[1]! - p[1]!) * (r[0]! - p[0]!), tolerance = 1;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
    const p = a[i]!, q = a[(i + 1) % a.length]!, r = b[j]!, s = b[(j + 1) % b.length]!, d = [side(p, q, r), side(p, q, s), side(r, s, p), side(r, s, q)];
    if (d.every(value => Math.abs(value) > tolerance) && d[0]! > 0 !== d[1]! > 0 && d[2]! > 0 !== d[3]! > 0) return true;
  }
  const middle = (ring: Ring): [number, number] => { const box = bounds(ring); return [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2]; };
  return contains(a, middle(b)) || contains(b, middle(a));
}

export function slabLayout(snapshot: DesignSnapshot, materialId: string): SlabLayout | null {
  const photo = slabPhotoOf(snapshot, materialId); if (!photo) return null;
  const width = Number(photo.widthMm), height = Number(photo.heightMm);
  const stones = snapshot.elements.filter((element): element is StonePieceElement => element.kind === 'stone_piece' && element.phase !== 'demolition' && element.materialSpecVersionId === materialId);
  const shapes = new Map(stones.map(stone => [stone.id, contourPolygon(stone.finishedContour, 1)])), pieces: SlabPiece[] = [];
  const put = (stone: StonePieceElement, placement: SlabPlacement, automatic: boolean) => {
    const parts = shapes.get(stone.id)!, place = (ring: Ring) => ring.map(([x, y]) => onSlab(placement, x, y)), largest = [...parts].sort((a, b) => area(b.outer) - area(a.outer))[0]; if (!largest) return;
    const box = bounds(parts.flatMap(part => place(part.outer))); pieces.push({ elementId: stone.id, label: stone.label, locked: stone.locked, placement, automatic, outline: place(largest.outer), holes: largest.holes.map(place), box, inside: box.x0 > -.5 && box.y0 > -.5 && box.x1 < width + .5 && box.y1 < height + .5, overlaps: [] });
  };
  for (const stone of stones) if (stone.slabPlacement) put(stone, stone.slabPlacement, false);
  const free = (box: SlabPiece['box']) => box.x0 > -.5 && box.y0 > -.5 && box.x1 < width + .5 && box.y1 < height + .5 && pieces.every(other => box.x0 >= other.box.x1 + CUT_MM - .1 || box.x1 <= other.box.x0 - CUT_MM + .1 || box.y0 >= other.box.y1 + CUT_MM - .1 || box.y1 <= other.box.y0 - CUT_MM + .1);
  const open = stones.filter(stone => !stone.slabPlacement).map(stone => { const size = bounds(shapes.get(stone.id)!.flatMap(part => part.outer)); return { stone, area: (size.x1 - size.x0) * (size.y1 - size.y0) }; }).sort((a, b) => b.area - a.area || a.stone.id.localeCompare(b.stone.id));
  for (const { stone } of open) {
    const ring = shapes.get(stone.id)!.flatMap(part => part.outer); let best = null as { placement: SlabPlacement; score: number } | null;
    for (const rotationDeg of ['0', '90']) {
      const local = bounds(ring.map(([x, y]) => onSlab({ xMm: '0', yMm: '0', rotationDeg }, x, y))), w = local.x1 - local.x0, h = local.y1 - local.y0;
      const xs = [0, ...pieces.map(piece => piece.box.x1 + CUT_MM)], ys = [0, ...pieces.map(piece => piece.box.y1 + CUT_MM)];
      for (const y of ys) for (const x of xs) if (free({ x0: x, y0: y, x1: x + w, y1: y + h })) { const score = (y + h) * 1e5 + x + w; if (!best || score < best.score) best = { score, placement: { xMm: mmText(x - local.x0), yMm: mmText(y - local.y0), rotationDeg } }; }
      // Keep the direction of the stone whenever it fits that way.
      if (best) break;
    }
    // More stones than one slab holds: these are shown on the same picture again and marked in the plan.
    const own = bounds(ring); put(stone, best?.placement ?? { xMm: mmText(-own.x0), yMm: mmText(-own.y0), rotationDeg: '0' }, true); if (!best) pieces.at(-1)!.inside = false;
  }
  for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) { const a = pieces[i]!, b = pieces[j]!; if (Math.min(a.box.x1, b.box.x1) - Math.max(a.box.x0, b.box.x0) > .5 && Math.min(a.box.y1, b.box.y1) - Math.max(a.box.y0, b.box.y0) > .5 && overlapping(a.outline, b.outline)) { a.overlaps.push(b.elementId); b.overlaps.push(a.elementId); } }
  const used = pieces.filter(piece => piece.inside && !(piece.automatic && piece.overlaps.length)).reduce((sum, piece) => sum + area(piece.outline), 0);
  return { photo, widthMm: width, heightMm: height, pieces, usedPercent: Math.round(used / (width * height) * 100) };
}

/** Matrix (row major, 3x3) that maps the unit square of a flat picture to four marked corners of a photo. */
export function cornerMapping(corners: [[number, number], [number, number], [number, number], [number, number]]): number[] {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corners, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, det = dx1 * dy2 - dx2 * dy1;
  const turns = [0, 1, 2, 3].map(i => { const [a, b, c] = [corners[i]!, corners[(i + 1) % 4]!, corners[(i + 2) % 4]!]; return Math.sign((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])); });
  if (!det || turns.some(turn => !turn || turn !== turns[0])) throw new Error('Die vier Ecken müssen die Platte der Reihe nach umfassen.');
  const g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}
