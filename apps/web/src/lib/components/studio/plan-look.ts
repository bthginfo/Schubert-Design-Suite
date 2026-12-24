import { contourBounds, convexHull, measureValue, planPicture, surfaceMatrix, swept, type DesignView, type ViewShape } from '@schubert/geometry';
import type { DesignElement, DesignSnapshot, InscriptionElement } from '@schubert/contracts';
import { flatStone, isGlossy, paleness, reliefTile, stoneTile, type ReliefTile, type StoneTile } from '#lib/studio3d/stone-tiles.ts';

/**
 * How the plan on the bench looks: which stone a part shows, how thick it is and where its shadow falls. This is
 * appearance only. Outlines, measures, checks, PDF and exports come from the plan itself and never read any of this.
 * Paths are in plan millimetres with y pointing down; the light comes from the upper left.
 */
export type PlanPoint = [number, number];
export type StoneLook = { tile: StoneTile; relief: ReliefTile | null; pale: number; glossy: boolean; /** False while no stone is chosen: then a neutral grey stone stands in for it. */ known: boolean; /** Every part shows its own cut from the slab. */ shift: PlanPoint };
/** Side of a body that is turned away from the viewer: brightness against the front in percent. */
export type DepthFace = { shade: number; d: string };
export type PlanShade = { cast: string; contact: string };
/** How lettering meets the stone: raised metal throws a shadow, everything else is cut in. The same rule as in 3D. */
export function letteringWork(element: InscriptionElement): { raised: boolean; plain: boolean } {
  const finish = element.previewFinish ?? (element.supplyForm === 'engraved' ? 'paint' : 'metal');
  return { raised: element.supplyForm !== 'engraved' && finish === 'metal', plain: finish === 'natural' };
}

/** Which material record and finish a part shows from this side. */
export function shownStone(element: DesignElement | undefined): { materialId: string | null; finish: string | null; purpose: string | null } | null {
  if (element?.kind === 'stone_piece') return { materialId: element.materialSpecVersionId, finish: element.surfaceFinish ?? null, purpose: element.purpose };
  if (element?.kind === 'grave_border') return { materialId: element.materialSpecVersionId ?? null, finish: null, purpose: 'base' };
  if (element?.kind === 'surface') { const layer = element.layers.filter(item => item.side === 'top').at(-1) ?? element.layers.at(-1); return layer ? { materialId: layer.materialSpecVersionId, finish: layer.surfaceFinish ?? null, purpose: element.surfaceType === 'wall' ? 'wall' : 'floor' } : null; }
  if (element?.kind === 'room') { const layer = element.floorLayers[0]; return layer ? { materialId: layer.materialSpecVersionId, finish: layer.surfaceFinish ?? null, purpose: 'floor' } : null; }
  return null;
}
export function stoneLook(id: string, material: any, finish: string | null, purpose: string | null): StoneLook {
  const stone = flatStone(material, finish, purpose), tile = stoneTile(stone); let sum = 7;
  for (let i = 0; i < id.length; i++) sum = (sum * 31 + id.charCodeAt(i)) % 9973;
  return { tile, relief: reliefTile(stone.finish), pale: paleness(stone.finish), glossy: stone.known && isGlossy(stone.finish), known: stone.known, shift: [Math.round(sum % 97 / 97 * tile.tileMm), Math.round(sum % 89 / 89 * tile.tileMm)] };
}

const at = (points: { xMm: string | number; yMm: string | number }[]): PlanPoint[] => points.map(point => [Number(point.xMm), -Number(point.yMm)]);
const area = (ring: PlanPoint[]) => ring.reduce((sum, a, i) => { const b = ring[(i + 1) % ring.length]!; return sum + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const ringPath = (ring: PlanPoint[]) => ring.length > 2 ? 'M' + ring.map(([x, y]) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`).join('L') + 'Z' : '';
/** One direction for every ring, so overlapping shadows add up instead of cancelling out. */
const turned = (ring: PlanPoint[]) => area(ring) < 0 ? [...ring].reverse() : ring;

/**
 * Outline of a stone seen exactly on its edge. The plan draws it as single lines; to look like a body it needs
 * the area between them.
 */
export function edgeOutline(shapes: ViewShape[]): PlanPoint[] | null {
  const lines = shapes.filter(shape => shape.kind === 'stone_piece' && !shape.closed && !shape.secondary && shape.points.length === 2);
  if (lines.length < 3) return null;
  const hull = convexHull(lines.flatMap(line => at(line.points)));
  return hull.length > 2 && Math.abs(area(hull)) > 1 ? hull : null;
}

export const bodyOutline = (ring: PlanPoint[]) => ringPath(turned(ring));
/** Where an upright memorial meets the table, and how wide and high everything on it is. */
export function groundLine(shapes: ViewShape[]): { left: number; width: number; y: number; height: number } | null {
  const points = shapes.filter(shape => ['stone_piece', 'grave_border'].includes(shape.kind) && !shape.demolition).flatMap(shape => at(shape.points)); if (points.length < 3) return null;
  const xs = points.map(point => point[0]), ys = points.map(point => point[1]), left = Math.min(...xs), y = Math.max(...ys), height = y - Math.min(...ys), width = Math.max(...xs) - left;
  return height > 1 ? { left, width, y, height: Math.max(height, width * .6) } : null;
}

/** Real extent of a stone towards the viewer of the front view. */
export function depthOf(snapshot: DesignSnapshot, element: DesignElement): number {
  if (element.kind !== 'stone_piece' && element.kind !== 'grave_border') return 0;
  try {
    const m = surfaceMatrix(snapshot, element.id), box = contourBounds(element.kind === 'stone_piece' ? element.finishedContour : element.contour);
    const high = Number(measureValue(snapshot, element.kind === 'stone_piece' ? element.thicknessMeasureId : element.heightMeasureId) ?? 0) * (element.kind === 'stone_piece' ? -1 : 1), values: number[] = [];
    for (const x of [Number(box.minX), Number(box.maxX)]) for (const y of [Number(box.minY), Number(box.maxY)]) for (const z of [0, high]) values.push(m[4]! * x + m[5]! * y + m[6]! * z);
    return Math.max(...values) - Math.min(...values);
  } catch { return 0; }
}
/** Depth recedes to the upper right as in the pictures of the plan; long covers are shortened, they would hide the rest. */
const recede = (depthMm: number): PlanPoint => { const depth = Math.min(depthMm, 240); return [depth * .3, -depth * .17]; };
/** What the drawn thickness shows beyond the outline of the front, to the right and upwards (mm). */
export function bodyReach(snapshot: DesignSnapshot, view: string): { right: number; top: number } {
  if (view !== 'front' || snapshot.kind !== 'memorial') return { right: 0, top: 0 };
  const [right, up] = recede(Math.max(0, ...snapshot.elements.map(element => depthOf(snapshot, element)))); return { right, top: -up };
}
/** Top and right side of a body behind its exact front. A curved top runs smoothly from bright to dark. */
export function depthFaces(shape: ViewShape, depthMm: number): DepthFace[] {
  if (!shape.closed || shape.points.length < 3 || depthMm < 8) return [];
  const all = at(shape.points), ring = turned(all.filter((point, i) => { const last = all[(i + all.length - 1) % all.length]!; return Math.hypot(point[0] - last[0], point[1] - last[1]) > .05; })), [vx, vy] = recede(depthMm), faces = new Map<number, string>();
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!, length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / length, ny = -(b[0] - a[0]) / length;
    if (nx * vx + ny * vy <= .01) return;
    // Up is bright, right is dark, everything between runs over in steps of four percent.
    const shade = Math.round((-ny * 26 - Math.max(0, nx) * 58) / 4) * 4;
    faces.set(shade, (faces.get(shade) ?? '') + ringPath([a, b, [b[0] + vx, b[1] + vy], [a[0] + vx, a[1] + vy]]));
  });
  return [...faces].map(([shade, d]) => ({ shade, d }));
}

/**
 * Shadow of everything on the bench. A memorial seen from the front stands on the ground and throws its shadow to
 * the right; every other view lies flat and only lifts off a little, further the thicker the part is.
 */
export function planShadow(snapshot: DesignSnapshot, view: DesignView, shapes: ViewShape[]): PlanShade {
  const cast: string[] = [], contact: string[] = [], byId = new Map(snapshot.elements.map(element => [element.id, element]));
  if (view === 'top' && snapshot.kind === 'room_plan' && snapshot.elements.some(element => element.kind === 'wall')) {
    try { const picture = planPicture(snapshot, { joints: 0 }); if (picture) return { cast: picture.shadow, contact: picture.contact }; } catch { /* The plan works without its shadow. */ }
    return { cast: '', contact: '' };
  }
  const bodies: { ring: PlanPoint[]; depth: number }[] = [], seen = new Set<string>();
  for (const shape of shapes) {
    if (shape.secondary || shape.demolition || shape.erase || !['stone_piece', 'grave_border', 'catalog_object', 'surface'].includes(shape.kind)) continue;
    const element = byId.get(shape.elementId); if (!element) continue;
    if (shape.closed && shape.points.length > 2) bodies.push({ ring: turned(at(shape.points)), depth: depthOf(snapshot, element) || 120 });
    else if (!seen.has(shape.elementId)) { seen.add(shape.elementId); const outline = edgeOutline(shapes.filter(item => item.elementId === shape.elementId)); if (outline) bodies.push({ ring: turned(outline), depth: 120 }); }
  }
  if (!bodies.length) return { cast: '', contact: '' };
  const upright = view === 'front' || view === 'side', ground = Math.max(...bodies.flatMap(body => body.ring.map(point => point[1])));
  for (const { ring, depth } of bodies) {
    if (!upright) { const reach = Math.max(10, Math.min(46, depth * .22)); cast.push(...swept(ring, [reach, reach]).map(turned).map(ringPath)); contact.push(ringPath(ring)); continue; }
    const [vx, vy] = view === 'front' ? recede(depth) : [40, -18], low = Math.max(...ring.map(point => point[1]));
    // Lying on the ground behind the piece: half as long as the piece is high, and flat.
    const laid = ring.flatMap(([x, y]) => { const height = ground - y; return [[x + height * .42, ground - height * .075], [x + vx + height * .42, ground + vy - height * .075]] as PlanPoint[]; });
    cast.push(ringPath(turned(convexHull(laid))));
    if (ground - low < 12) { const foot = ring.filter(point => low - point[1] < 12), left = Math.min(...foot.map(point => point[0])), right = Math.max(...foot.map(point => point[0])); if (right - left > 4) contact.push(ringPath(turned([[left, low], [right, low], [right + vx, low + vy], [left + vx, low + vy]]))); }
  }
  return { cast: cast.join(''), contact: contact.join('') };
}
