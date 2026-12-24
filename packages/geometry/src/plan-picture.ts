import { assumedFinish, detectObjectShape, objectShape, resolveStoneLook, surfaceFinishSchema, type Contour, type DesignElement, type DesignSnapshot, type SurfaceFinishKey } from '@schubert/contracts';
import { contourBounds } from './contours.js';
import { layerSlices } from './layers.js';
import { hostMachining, stoneDepthSlices } from './machining.js';
import { measureValue } from './model.js';
import { doorSwingContour, openingPlanGap } from './openings.js';
import { contourPolygon, insetRing } from './polygon-view.js';
import { projectTileJoints } from './tiles.js';
import { surfaceMatrix } from './transforms.js';
import { roomContour } from './validation.js';
import { wallCoreFootprint, wallLayerFootprints } from './walls.js';

/**
 * Small picture of a plan for lists, records and choices: what a person would see from the front of a memorial
 * or from above into a room, reduced to whole millimetres. It is a likeness only. Dimensions, checks, drawings,
 * PDF and exports always read the plan itself and never this picture.
 *
 * All paths are relative, in millimetres, with y pointing down. Light falls from the upper left.
 */
export type PictureMatrix = [number, number, number, number, number, number];
/** Brightness against the face towards the viewer in percent (negative is darker) and the outline of the face. */
export type PictureFace = [shade: number, path: string];
export type PicturePart =
  /** Body of stone; the last face is the one turned towards the viewer. */
  | { as: 'stone'; stone: number; faces: PictureFace[]; shadow?: string }
  | { as: 'floor'; stone: number | null; d: string; joints?: string }
  /** Cut wall, opening in it, glass of a window, leaf and swing of a door, planted or gravelled bed. */
  | { as: 'wall' | 'gap' | 'glass' | 'leaf' | 'swing' | 'bed'; d: string }
  /** Neutral symbol inside its real outline: `w` × `h` seen from the front, `w` × `d` seen from above. */
  | { as: 'object'; shape: string; at: PictureMatrix; w: number; h: number; color?: string; shadow?: string };
/** Lettering: `words` counts letters per word and line, `rows` carries the text and is only set where the plan itself is open. */
export type PictureText = { at: PictureMatrix; heightMm: number; gapMm: number; maxMm: number; align: 'left' | 'center' | 'right'; color: string | null; font: string | null; words: number[][]; rows?: string[] };
/** Which stone a part shows. The appearance is added by whoever knows the material record. */
export type PictureStone = { materialId: string | null; finish: string | null; purpose: string | null };
export type PlanPicture = {
  kind: DesignSnapshot['kind']; view: 'front' | 'top';
  /** Extent of the bodies: x, y, width, height. */
  box: [number, number, number, number];
  /** Shadow of everything that stands on the ground, and the narrow strip where it touches it. */
  shadow: string; contact: string;
  parts: PicturePart[]; texts: PictureText[]; stones: PictureStone[];
};

/** What a stone of the picture looks like: prepared preview by key, otherwise its colour. `known` is false while no colour is on record. */
export type PictureLook = { key: string | null; color: string; structure: string; scale: number; finish: SurfaceFinishKey; known: boolean };
/** Picture as it travels to the browser: plan, revision and stones by appearance instead of record. */
export type PlanCard = Omit<PlanPicture, 'stones'> & { id: string; rev: string; n: number; stones: PictureLook[] };

/** The same rule as in the 3D view: chosen finish, then that of the material record, then the usual one for this kind of stone. */
export function pictureStone(stone: PictureStone, material: any): PictureLook {
  const { known, key, look, color } = resolveStoneLook(material), chosen = surfaceFinishSchema.safeParse(stone.finish ?? material?.properties?.surfaceFinish);
  return { key, color, structure: look.structure, scale: look.scale, finish: chosen.success ? chosen.data : assumedFinish(String(material?.properties?.family ?? '').toLowerCase(), stone.purpose), known };
}
/** Card from a plan that is at hand in the browser, for drafts, choices and the drawing surface. */
export function localPlanCard(snapshot: DesignSnapshot, materials: any[], options: { text?: boolean; joints?: number } = {}): PlanCard | null {
  const picture = planPicture(snapshot, options); if (!picture) return null;
  return { ...picture, id: snapshot.planningProjectId, rev: snapshot.revisionId, n: 0, stones: picture.stones.map(stone => pictureStone(stone, materials.find(material => material.id === stone.materialId))) };
}

type P2 = [number, number];
type P3 = [number, number, number];
type Body = { part: PicturePart; order: [number, number]; outline: P2[] };

const unit = (v: P3): P3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** From the piece to the window: left, in front, above. Seen from above the light comes from the upper left as well. */
const LIGHT = { front: unit([-.5, -.72, .62]), top: unit([-.5, .5, .7]) };
/** Cabinet projection: depth recedes to the upper right, so front, top and right side of a stone are visible. */
const RECEDE: P2 = [.3, .17];
const VIEWER = { front: unit([RECEDE[0], -1, RECEDE[1]]), top: [0, 0, 1] as P3 };
const project = (p: P3, view: 'front' | 'top'): P2 => view === 'front' ? [p[0] + RECEDE[0] * p[1], -(p[2] + RECEDE[1] * p[1])] : [p[0], -p[1]];
const brightness = (n: P3, view: 'front' | 'top') => .5 + .14 * n[2] + .55 * Math.max(0, dot(n, LIGHT[view]));
const shadeOf = (n: P3, view: 'front' | 'top') => Math.max(-72, Math.min(36, Math.round((brightness(n, view) / brightness(view === 'front' ? [0, -1, 0] : [0, 0, 1], view) - 1) * 100 / 4) * 4));

/** Relative path of closed rings in whole millimetres. Rounding never adds up along the ring. */
function pathOf(rings: P2[][], closed = true): string {
  let out = '';
  for (const ring of rings) {
    const points: P2[] = [];
    for (const [px, py] of ring) { const x = Math.round(px), y = Math.round(py), last = points.at(-1); if (!last || last[0] !== x || last[1] !== y) points.push([x, y]); }
    if (points.length < (closed ? 3 : 2)) continue;
    let [x, y] = points[0]!; out += `M${x} ${y}l`;
    for (let i = 1; i < points.length; i++) { const dx = points[i]![0] - x, dy = points[i]![1] - y; out += `${i > 1 && dx >= 0 ? ' ' : ''}${dx}${dy >= 0 ? ' ' : ''}${dy}`; x += dx; y += dy; }
    if (closed) out += 'z';
  }
  return out;
}
/** Drops points that do not change the outline visibly at the size of a picture. */
function simplify(ring: P2[], tolerance: number): P2[] {
  if (ring.length < 9) return ring;
  const keep = new Uint8Array(ring.length), far = ring.reduce((best, p, i) => Math.hypot(p[0] - ring[0]![0], p[1] - ring[0]![1]) > Math.hypot(ring[best]![0] - ring[0]![0], ring[best]![1] - ring[0]![1]) ? i : best, 0);
  keep[0] = keep[far] = 1;
  const reduce = (from: number, to: number) => {
    const stack: P2[] = [[from, to]];
    while (stack.length) {
      const [a, b] = stack.pop()!, p = ring[a]!, q = ring[b % ring.length]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; let worst = tolerance, at = -1;
      for (let i = a + 1; i < b; i++) { const d = Math.abs((q[0] - p[0]) * (p[1] - ring[i]![1]) - (p[0] - ring[i]![0]) * (q[1] - p[1])) / l; if (d > worst) { worst = d; at = i; } }
      if (at > 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
    }
  };
  reduce(0, far); reduce(far, ring.length);
  return ring.filter((_, i) => keep[i]);
}
const area = (ring: P2[]) => ring.reduce((sum, a, i) => { const b = ring[(i + 1) % ring.length]!; return sum + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
/** Same walking direction for every ring, so overlapping pieces of one shadow do not cancel each other out. */
const oriented = (ring: P2[]) => area(ring) < 0 ? [...ring].reverse() : ring;
export const convexHull = (points: P2[]): P2[] => {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cross = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: P2[]) => { const out: P2[] = []; for (const p of list) { while (out.length > 1 && cross(out.at(-2)!, out.at(-1)!, p) <= 0) out.pop(); out.push(p); } out.pop(); return out; };
  return [...half(sorted), ...half(sorted.reverse())];
};
const isConvex = (ring: P2[]) => { let sign = 0; for (let i = 0; i < ring.length; i++) { const a = ring[i]!, b = ring[(i + 1) % ring.length]!, c = ring[(i + 2) % ring.length]!, turn = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (Math.abs(turn) < 1) continue; if (sign && Math.sign(turn) !== sign) return false; sign = Math.sign(turn); } return true; };
/** Area covered while the outline moves by `v`. */
export function swept(ring: P2[], v: P2): P2[][] {
  const moved = ring.map(([x, y]) => [x + v[0], y + v[1]] as P2);
  if (isConvex(ring)) return [convexHull([...ring, ...moved])];
  return [oriented(ring), oriented(moved), ...ring.map((p, i) => { const k = (i + 1) % ring.length; return oriented([p, ring[k]!, moved[k]!, moved[i]!]); })];
}
const apply = (m: number[], x: number, y: number, z: number): P3 => [m[0]! * x + m[1]! * y + m[2]! * z + m[3]!, m[4]! * x + m[5]! * y + m[6]! * z + m[7]!, m[8]! * x + m[9]! * y + m[10]! * z + m[11]!];
const turn = (m: number[], x: number, y: number, z: number): P3 => unit([m[0]! * x + m[1]! * y + m[2]! * z, m[4]! * x + m[5]! * y + m[6]! * z, m[8]! * x + m[9]! * y + m[10]! * z]);

/**
 * Where a neutral object stands and how its symbol lies in the drawing: `at` maps symbol millimetres (x right, y away
 * from the front edge or upwards) to the picture. `known` is false while the height comes from the usual size only.
 */
export type ObjectFrame = { shape: string; at: PictureMatrix; w: number; h: number; height: number; known: boolean; corners: P3[]; flat: P2[]; color: string | null };
export function objectFrame(snapshot: DesignSnapshot, element: Extract<DesignElement, { kind: 'catalog_object' }>, view: 'front' | 'side' | 'top', flat: (p: P3) => P2): ObjectFrame | null {
  const shape = element.displayShape ?? detectObjectShape(element.label).key, usual = objectShape(shape), m = surfaceMatrix(snapshot, element.id), bounds = contourBounds(element.footprint), w = Number(bounds.width), d = Number(bounds.height), x = Number(bounds.minX), y = Number(bounds.minY);
  const own = measureValue(snapshot, element.heightMeasureId ?? null), height = Number(own ?? (usual && usual.key !== 'envelope' ? usual.sizeMm[2] : 0)); if (!(w > 0 && d > 0)) return null;
  const corners = [[x, y], [x + w, y], [x + w, y + d], [x, y + d]].flatMap(([px, py]) => [apply(m, px!, py!, 0), apply(m, px!, py!, height)]);
  const origin = view === 'top' ? flat(apply(m, x, y, 0)) : flat(apply(m, x, y + d / 2, 0)), zero = flat([0, 0, 0]), direction = (v: P3): P2 => { const p = flat(v); return [p[0] - zero[0], p[1] - zero[1]]; }, right = direction(turn(m, 1, 0, 0)), up = view === 'top' ? direction(turn(m, 0, 1, 0)) : [0, -1] as P2, r = (value: number) => Math.round(value * 1e4) / 1e4;
  return { shape, at: [r(right[0]), r(right[1]), r(up[0]), r(up[1]), Math.round(origin[0]), Math.round(origin[1])], w: Math.round(w), h: Math.round(view === 'top' ? d : height), height, known: own !== null, corners, flat: corners.map(flat), color: element.displayColor ?? null };
}

export function planPicture(snapshot: DesignSnapshot, options: { text?: boolean; joints?: number } = {}): PlanPicture | null {
  const view = snapshot.kind === 'memorial' ? 'front' as const : 'top' as const, stones: PictureStone[] = [], bodies: Body[] = [], floors: PicturePart[] = [], openings: PicturePart[] = [], texts: PictureText[] = [];
  const planned = snapshot.elements.filter(element => element.phase !== 'demolition'), byId = new Map(snapshot.elements.map(element => [element.id, element]));
  const outlines: P2[][] = [], ground: { ring: P3[]; height: number }[] = [], touching: P3[][] = [], shadowPaths: P2[][] = [];
  const stoneIndex = (materialId: string | null | undefined, finish: string | null | undefined, purpose: string | null) => {
    const known = stones.findIndex(stone => stone.materialId === (materialId ?? null) && stone.finish === (finish ?? null) && stone.purpose === purpose);
    return known >= 0 ? known : stones.push({ materialId: materialId ?? null, finish: finish ?? null, purpose }) - 1;
  };
  const extent = (element: DesignElement): number => 'finishedContour' in element ? span(element.finishedContour) : 'contour' in element ? span(element.contour) : 0, span = (contour: Contour) => { const b = contourBounds(contour); return Math.max(Number(b.width), Number(b.height)); };
  const scale = Math.max(400, ...planned.map(element => { try { return extent(element); } catch { return 0; } })), tolerance = view === 'top' && planned.some(element => element.kind === 'wall') ? 5 : scale / 640;
  const rings = (contour: Contour) => contourPolygon(contour, tolerance / 2).map(part => ({ outer: simplify(oriented(part.outer), tolerance), holes: part.holes.map(hole => simplify(oriented(hole).reverse() as P2[], tolerance)) }));

  /** Visible faces of a body between two parallel planes, far ones first. */
  function solid(parts: { outer: P2[]; holes: P2[][] }[], m: number[], topMm: number, bottomMm: number): { faces: PictureFace[]; outline: P2[] } {
    const grouped = new Map<number, P2[][]>(), outline: P2[] = [], viewer = VIEWER[view], put = (n: P3, ring: P3[]) => { if (dot(n, viewer) <= .004) return; const flat = ring.map(p => project(p, view)); outline.push(...flat); if (Math.abs(area(flat)) < 1) return; const shade = shadeOf(n, view); grouped.set(shade, [...grouped.get(shade) ?? [], oriented(flat)]); };
    if (topMm - bottomMm > .5) for (const part of parts) for (const ring of [part.outer, ...part.holes]) for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!, b = ring[(i + 1) % ring.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .01) continue;
      put(turn(m, (b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0), [apply(m, ...a, topMm), apply(m, ...b, topMm), apply(m, ...b, bottomMm), apply(m, ...a, bottomMm)]);
    }
    const faces: PictureFace[] = [...grouped].map(([shade, quads]) => [shade, pathOf(quads)]);
    for (const [z, sign] of [[bottomMm, -1], [topMm, 1]] as const) {
      const n = turn(m, 0, 0, sign); if (dot(n, viewer) <= .004) continue;
      // Every outer ring runs like the side faces, holes the other way round, so one path can hold the whole body.
      const flat = parts.map(part => { const all = [part.outer, ...part.holes].map(ring => ring.map(([x, y]) => project(apply(m, x, y, z), view))); return area(all[0]!) < 0 ? all.map(ring => ring.reverse()) : all; }); outline.push(...flat.flat(2));
      faces.push([shadeOf(n, view), pathOf(flat.flat())]);
    }
    return { faces: faces.filter(face => face[1]), outline };
  }
  /** Remembers what throws a shadow on the ground. */
  const shade = (points: P3[]) => { const low = Math.min(...points.map(p => p[2])), high = Math.max(...points.map(p => p[2])); ground.push({ ring: points, height: high }); if (high > low) touching.push(points); };
  const cast = (outline: P2[], heightMm: number) => pathOf(swept(convexHull(outline), [Math.min(260, heightMm * .35), Math.min(260, heightMm * .35)]));

  for (const element of planned) {
    try {
      if (element.kind === 'stone_piece') {
        const m = surfaceMatrix(snapshot, element.id), thickness = Number(measureValue(snapshot, element.thicknessMeasureId) ?? 0);
        const front = hostMachining(snapshot, element.id).length ? stoneDepthSlices(snapshot, element).slices.find(slice => Number(slice.topMm) === 0)?.contour ?? element.finishedContour : element.finishedContour, parts = rings(front);
        const { faces, outline } = solid(parts, m, 0, -thickness); if (!faces.length) continue;
        const corners = parts.flatMap(part => part.outer.flatMap(([x, y]) => [apply(m, x, y, 0), apply(m, x, y, -thickness)])), low = Math.min(...corners.map(p => p[2])), high = Math.max(...corners.map(p => p[2]));
        shade(corners); outlines.push(outline);
        bodies.push({ part: { as: 'stone', stone: stoneIndex(element.materialSpecVersionId, element.surfaceFinish, element.purpose), faces, ...(view === 'top' && low > 250 ? { shadow: cast(outline, 700) } : {}) }, order: view === 'front' ? [-Math.max(...corners.map(p => p[1])), low] : [high, low], outline });
      }
      if (element.kind === 'grave_border') {
        const m = surfaceMatrix(snapshot, element.id), width = Number(measureValue(snapshot, element.widthMeasureId) ?? 0), height = Number(measureValue(snapshot, element.heightMeasureId) ?? 0), part = rings(element.contour)[0]!, inner = width > 0 ? insetRing(part.outer, width) : null;
        if (!inner || !(height > 0)) continue;
        const { faces, outline } = solid([{ outer: part.outer, holes: [oriented(inner).reverse() as P2[]] }], m, height, 0), corners = part.outer.flatMap(([x, y]) => [apply(m, x, y, 0), apply(m, x, y, height)]);
        shade(corners); outlines.push(outline); floors.push({ as: 'bed', d: pathOf([inner.map(([x, y]) => project(apply(m, x, y, height * .6), view))]) });
        bodies.push({ part: { as: 'stone', stone: stoneIndex(element.materialSpecVersionId, null, 'base'), faces }, order: view === 'front' ? [-Math.max(...corners.map(p => p[1])) + .5, Math.min(...corners.map(p => p[2]))] : [height, 0], outline });
      }
      if (element.kind === 'catalog_object') {
        const frame = objectFrame(snapshot, element, view, p => project(p, view)); if (!frame || view === 'top' && frame.shape === 'ceiling_light') continue;
        const { shape, at, w, h, height, corners, flat } = frame, low = Math.min(...corners.map(p => p[2]));
        shade(corners); outlines.push(flat);
        bodies.push({ part: { as: 'object', shape, at, w, h, ...(frame.color ? { color: frame.color } : {}), ...(view === 'top' && low > 250 ? { shadow: cast(flat, Math.max(120, height)) } : {}) }, order: view === 'front' ? [-Math.max(...corners.map(p => p[1])), low] : [low + height, low], outline: flat });
      }
      if (element.kind === 'surface' && (view === 'front' ? element.surfaceType !== 'ceiling' : ['floor', 'shower', 'inscription'].includes(element.surfaceType))) {
        const m = surfaceMatrix(snapshot, element.id), layer = element.layers.filter(item => item.side === 'top').at(-1) ?? element.layers.at(-1), flat = rings(element.contour).flatMap(part => [part.outer, ...part.holes]).map(ring => ring.map(([x, y]) => project(apply(m, x, y, 0), view)));
        if (Math.abs(area(flat[0] ?? [])) < 100) continue;
        outlines.push(flat[0]!); floors.push({ as: 'floor', stone: layer ? stoneIndex(layer.materialSpecVersionId, layer.surfaceFinish, element.surfaceType === 'wall' ? 'wall' : 'floor') : null, d: pathOf(flat) });
      }
      if (view === 'top' && element.kind === 'room') {
        const contour = roomContour(snapshot, element.id), upper = layerSlices(snapshot, element).layers[0] ?? element.floorLayers[0]; if (!contour) continue;
        const layer = upper && element.floorLayers.find(item => item.materialSpecVersionId === upper.materialSpecVersionId), flat = rings(contour).flatMap(part => [part.outer, ...part.holes]).map(ring => ring.map(([x, y]) => [x, -y] as P2));
        outlines.push(flat[0]!); floors.unshift({ as: 'floor', stone: upper ? stoneIndex(upper.materialSpecVersionId, layer?.surfaceFinish, 'floor') : null, d: pathOf(flat) });
      }
      if (view === 'top' && element.kind === 'wall') {
        const shapes = [wallCoreFootprint(snapshot, element.id), ...wallLayerFootprints(snapshot, element.id).map(layer => layer.contour)].filter((contour): contour is Contour => !!contour).flatMap(contour => rings(contour).map(part => part.outer.map(([x, y]) => [x, -y] as P2))); if (!shapes.length) continue;
        outlines.push(shapes.flat()); shadowPaths.push(...shapes.flatMap(ring => swept(ring, [260, 260])));
        openings.unshift({ as: 'wall', d: pathOf(shapes.map(oriented)) });
      }
      if (view === 'top' && element.kind === 'opening') {
        const gap = openingPlanGap(snapshot, element); if (!gap) continue;
        const ring = gap.outer.map(edge => [Number(edge.from.xMm), -Number(edge.from.yMm)] as P2), middle = (a: P2, b: P2, t = .5): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], swing = doorSwingContour(snapshot, element);
        openings.push({ as: 'gap', d: pathOf([ring]) });
        if (element.openingType === 'window') openings.push({ as: 'glass', d: pathOf([[middle(ring[0]!, ring[3]!, .38), middle(ring[1]!, ring[2]!, .38), middle(ring[1]!, ring[2]!, .62), middle(ring[0]!, ring[3]!, .62)]]) });
        if (swing) {
          const hinge = swing.outer[0]!.from, opened = swing.outer[2]!.from, arc = contourPolygon(swing, 4)[0]!.outer.map(([x, y]) => [x, -y] as P2), a: P2 = [Number(hinge.xMm), -Number(hinge.yMm)], b: P2 = [Number(opened.xMm), -Number(opened.yMm)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n: P2 = [-(b[1] - a[1]) / l * 20, (b[0] - a[0]) / l * 20];
          openings.push({ as: 'swing', d: pathOf([arc]) }, { as: 'leaf', d: pathOf([[[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]]]) });
        }
      }
      if (element.kind === 'inscription') {
        const host = byId.get(element.surfaceElementId); if (!host || host.phase === 'demolition') continue;
        const m = surfaceMatrix(snapshot, element.surfaceElementId); if (dot(turn(m, 0, 0, 1), VIEWER[view]) < .1) continue;
        const angle = Number(element.rotationDeg) * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle), u = Number(element.originUV.uMm), v = Number(element.originUV.vMm), at = (x: number, y: number) => project(apply(m, u + x * c - y * s, v + x * s + y * c, 0), view), o = at(0, 0), x = at(1000, 0), y = at(0, 1000), r = (value: number) => Math.round(value * 10) / 1e4;
        const height = Number(measureValue(snapshot, element.requestedHeightMeasureId) ?? 40), rows = element.exactText.split(/\r?\n/);
        texts.push({ at: [r(x[0] - o[0]), r(x[1] - o[1]), r(o[0] - y[0]), r(o[1] - y[1]), Math.round(o[0]), Math.round(o[1])], heightMm: height, gapMm: Number(measureValue(snapshot, element.lineGapMeasureId) ?? height * .35), maxMm: Number(measureValue(snapshot, element.requestedMaxWidthMeasureId) ?? 0), align: element.alignment, color: element.previewColor ?? null, font: element.previewFontKey ?? null, words: rows.map(row => row.split(/\s+/).filter(Boolean).map(word => Array.from(word).length)), ...(options.text ? { rows } : {}) });
      }
    } catch { /* A part that cannot be drawn stays out of the picture; the plan itself names what is missing. */ }
  }
  const extents = outlines.flat(); if (!extents.length) return null;
  const minX = Math.min(...extents.map(p => p[0])), minY = Math.min(...extents.map(p => p[1])), maxX = Math.max(...extents.map(p => p[0])), maxY = Math.max(...extents.map(p => p[1]));

  // Bodies throw their shadow away from the window: on the ground behind a memorial, on the floor of a room.
  const zero = ground.length ? Math.min(...ground.flatMap(item => item.ring.map(p => p[2]))) : 0, contact: P2[][] = [];
  for (const { ring } of ground) {
    if (view === 'front') shadowPaths.push(oriented(convexHull(ring.map(([x, y, z]) => project([x + (z - zero) * .34, y + (z - zero) * .5, zero], view)))));
    else { const low = Math.min(...ring.map(p => p[2])), high = Math.max(...ring.map(p => p[2])), reach = Math.min(320, (high - zero) * .3); if (reach > 4) shadowPaths.push(...swept(convexHull(ring.map(p => project(p, view))), [reach, reach]).map(oriented)); if (low - zero > 250) continue; }
    const foot = ring.filter(p => p[2] - zero < 12); if (foot.length > 2) contact.push(oriented(convexHull(foot.map(p => project(p, view)))));
  }
  if (options.joints !== 0) for (const [id, lines] of view === 'top' ? projectTileJoints(snapshot, 'top') : []) {
    const element = byId.get(id), part = floors.find(item => item.as === 'floor' && element?.kind === 'room') as Extract<PicturePart, { as: 'floor' }> | undefined; if (!part || lines.length > (options.joints ?? 160) || part.joints) continue;
    part.joints = lines.map(([x1, y1, x2, y2]) => pathOf([[[x1, -y1], [x2, -y2]]], false)).join('');
  }
  bodies.sort((a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1]);
  return { kind: snapshot.kind, view, box: [Math.round(minX), Math.round(minY), Math.max(1, Math.round(maxX - minX)), Math.max(1, Math.round(maxY - minY))], shadow: pathOf(shadowPaths), contact: pathOf(contact), parts: [...floors, ...bodies.map(body => body.part), ...openings], texts, stones };
}
