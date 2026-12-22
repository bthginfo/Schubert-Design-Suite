import { objectShape, type DesignElement, type DesignOperation, type DesignSnapshot, type Measure } from '@schubert/contracts';
import { rectangleContour } from './contours.js';
import { measureValue } from './model.js';
import { mm, targetMeasure } from './precision.js';
import { roomFloorLevel, slopeClearance } from './ceiling.js';
import { insideOutline, roomClearEdges } from './room-dimensions.js';
import { openingPlanGap } from './openings.js';
import { projectDesign } from './views.js';

/**
 * Ready-made bathroom arrangements from neutral shapes. The search only knows the plan: walls, doors,
 * windows and what already stands there. Supply lines, falls and regulations stay a matter of planning.
 */
export type BathSetKey = 'guest' | 'shower' | 'tub' | 'family';
export type BathSet = { key: BathSetKey; label: string; hint: string; groups: GroupKey[] };
type GroupKey = 'shower' | 'tub' | 'wash' | 'wash_small' | 'wash_double' | 'wc' | 'radiator';
export const bathSets: BathSet[] = [
  { key: 'guest', label: 'Gäste-WC', hint: 'Kleiner Waschtisch mit Spiegel und WC', groups: ['wash_small', 'wc'] },
  { key: 'shower', label: 'Duschbad', hint: 'Offene Dusche, Waschplatz, WC und Handtuchheizkörper', groups: ['shower', 'wash', 'wc', 'radiator'] },
  { key: 'tub', label: 'Wannenbad', hint: 'Badewanne, Waschplatz, WC und Handtuchheizkörper', groups: ['tub', 'wash', 'wc', 'radiator'] },
  { key: 'family', label: 'Familienbad', hint: 'Dusche und Wanne, Doppelwaschtisch, WC und Handtuchheizkörper', groups: ['shower', 'tub', 'wash_double', 'wc', 'radiator'] },
];
/** Free floor kept in front of every piece; a usual starting value, not a certified movement area. */
export const BATH_FRONT_MM = 600;
/** Height kept free where people stand under a sloped ceiling; a usual starting value as well. */
export const BATH_HEAD_MM = 1900;

/** Local position: x along the wall seen from inside, y from the wall into the room, z above the floor. */
type Piece = { shape: string; x: number; y: number; z: number; w: number; d: number; h: number; label?: string; across?: boolean };
type Variant = { w: number; d: number; side: number; front: number; tall: boolean; corner: boolean; pieces: Piece[] };
const washplace = (w: number, d: number, basin: string): Variant => ({ w, d, side: 50, front: BATH_FRONT_MM, tall: true, corner: false, pieces: [
  { shape: 'cabinet', label: 'Waschtischunterschrank', x: 0, y: 0, z: 290, w, d: d - 20, h: 420 }, { shape: basin, x: 0, y: 0, z: 710, w, d, h: 140 },
  ...(basin === 'washbasin_double' ? [w * .27, w * .73] : [w / 2]).map((center): Piece => ({ shape: 'faucet', label: 'Waschtischarmatur', x: center - 25, y: 15, z: 850, w: 50, d: Math.min(170, d * .45), h: 170 })),
  { shape: 'mirror', x: 0, y: 0, z: 1150, w, d: 25, h: 800 }] });
const variants: Record<GroupKey, Variant[]> = {
  wash: [washplace(800, 480, 'washbasin'), washplace(650, 480, 'washbasin'), washplace(600, 460, 'washbasin')],
  wash_double: [washplace(1300, 480, 'washbasin_double'), washplace(1200, 480, 'washbasin_double'), washplace(800, 480, 'washbasin')],
  wash_small: [washplace(500, 360, 'washbasin'), washplace(450, 320, 'washbasin'), washplace(400, 250, 'washbasin')],
  wc: [200, 200, 150].map(side => ({ w: 370, d: 540, side, front: BATH_FRONT_MM, tall: false, corner: false, pieces: [{ shape: 'wc', x: 0, y: 0, z: 60, w: 370, d: 540, h: 360 }] })),
  radiator: [[600, 1500], [500, 1500], [500, 1200]].map(([w, h]) => ({ w: w!, d: 90, side: 50, front: 300, tall: true, corner: false, pieces: [{ shape: 'radiator', x: 0, y: 0, z: 350, w: w!, d: 90, h: h! }] })),
  shower: [[1200, 900], [1000, 900], [900, 800]].map(([w, d]) => ({ w: w!, d: d!, side: 0, front: BATH_FRONT_MM, tall: true, corner: true, pieces: [
    { shape: 'shower_tray', x: 0, y: 0, z: 0, w: w!, d: d!, h: 30 }, { shape: 'rain_shower', x: w! / 2 - 150, y: 0, z: 1000, w: 300, d: 460, h: 1100 }, { shape: 'shower_screen', x: w! - 10, y: 0, z: 30, w: 10, d: d!, h: 2000, across: true }] })),
  tub: [[1800, 800], [1700, 750], [1600, 700]].map(([w, d]) => ({ w: w!, d: d!, side: 0, front: BATH_FRONT_MM, tall: false, corner: true, pieces: [
    { shape: 'bathtub_rect', x: 0, y: 0, z: 0, w: w!, d: d!, h: 570 }, { shape: 'faucet_wall', label: 'Wannenarmatur', x: w! / 2 - 100, y: 0, z: 700, w: 200, d: 190, h: 80 }] })),
};
const names: Record<GroupKey, string> = { shower: 'Dusche', tub: 'Badewanne', wash: 'Waschplatz', wash_small: 'Waschplatz', wash_double: 'Waschplatz', wc: 'WC', radiator: 'Handtuchheizkörper' };

type Box = { x0: number; y0: number; x1: number; y1: number };
/** `open` marks an end where the room steps back: nothing stands against a corner there. */
type Wall = { x: number; y: number; ux: number; uy: number; long: number; openStart: boolean; openEnd: boolean };
type Spot = { group: GroupKey; variant: Variant; wall: Wall; start: number; mirrored: boolean; body: Box; zone: Box; front: Box };
const hits = (a: Box, b: Box) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 1;
const cornersOf = (box: Box) => [{ x: box.x0, y: box.y0 }, { x: box.x1, y: box.y0 }, { x: box.x1, y: box.y1 }, { x: box.x0, y: box.y1 }];
const span = (points: { x: number; y: number }[]): Box => ({ x0: Math.min(...points.map(p => p.x)), y0: Math.min(...points.map(p => p.y)), x1: Math.max(...points.map(p => p.x)), y1: Math.max(...points.map(p => p.y)) });
const at = (wall: Wall, along: number, away: number) => ({ x: wall.x + wall.ux * along - wall.uy * away, y: wall.y + wall.uy * along + wall.ux * away });
const area = (wall: Wall, from: number, to: number, near: number, far: number) => span([at(wall, from, near), at(wall, to, far)]);
const angle = (degrees: number) => { const value = Number(degrees.toFixed(6)); return Object.is(value, -0) ? '0' : String(value); };

export type BathLayout = { operations: DesignOperation[]; ids: string[]; pieces: number; notes: string[] };
/** Closed rooms with straight walls and known thicknesses. Pieces stand along the walls that run parallel or square to the longest one. */
export const furnishableRooms = (snapshot: DesignSnapshot) => snapshot.elements.filter(item => item.kind === 'room' && !!roomClearEdges(snapshot, item.id));

export function buildBathLayout(snapshot: DesignSnapshot, input: { set: BathSetKey; id: string; roomId: string }): BathLayout {
  const set = bathSets.find(item => item.key === input.set), edges = roomClearEdges(snapshot, input.roomId);
  if (!set) throw new Error('Diese Einrichtung ist unbekannt.');
  if (!edges) throw new Error('Die Einrichtung braucht einen geschlossenen Raum mit bekannten Wandstärken.');
  // Everything is measured along the longest wall, so rooms that stand askew in the plan work the same way.
  const flat = edges.map(({ from, to }) => ({ from: { x: Number(from.xMm), y: Number(from.yMm) }, to: { x: Number(to.xMm), y: Number(to.yMm) } })), size = (edge: typeof flat[number]) => Math.hypot(edge.to.x - edge.from.x, edge.to.y - edge.from.y), main = flat.reduce((best, edge) => size(edge) > size(best) + .5 ? edge : best);
  const heading = Math.atan2(main.to.y - main.from.y, main.to.x - main.from.x), quarter = Math.PI / 2, skew = heading - Math.round(heading / quarter) * quarter, turn = Math.abs(skew) < 1e-5 ? 0 : skew, cos = Math.cos(turn), sin = Math.sin(turn);
  const local = (p: { x: number; y: number }) => ({ x: p.x * cos + p.y * sin, y: p.y * cos - p.x * sin }), world = (p: { x: number; y: number }) => ({ x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos });
  const sides = flat.map(edge => ({ from: local(edge.from), to: local(edge.to) })), outline = sides.flatMap(edge => [edge.from, edge.to]), floor = Number(edges[0]!.from.zMm) + snapshot.elements.reduce((level, item) => item.kind === 'room' && item.id === input.roomId ? roomFloorLevel(snapshot, item) : level, 0);
  const direction = (edge: typeof sides[number]) => { const long = Math.hypot(edge.to.x - edge.from.x, edge.to.y - edge.from.y); return { ux: (edge.to.x - edge.from.x) / long, uy: (edge.to.y - edge.from.y) / long, long }; };
  const inwards = (index: number) => { const a = direction(sides[(index + sides.length - 1) % sides.length]!), b = direction(sides[index]!); return a.ux * b.uy - a.uy * b.ux > .001; };
  const walls = sides.flatMap((edge, i): Wall[] => { const { ux, uy, long } = direction(edge); return Math.abs(ux) > .001 && Math.abs(uy) > .001 ? [] : [{ ...edge.from, ux: Math.round(ux), uy: Math.round(uy), long, openStart: !inwards(i), openEnd: !inwards((i + 1) % sides.length) }]; });
  const doors: Box[] = [], windows: Box[] = [], taken: Box[] = [];
  for (const opening of snapshot.elements) {
    if (opening.kind !== 'opening' || opening.phase === 'demolition') continue;
    const gap = openingPlanGap(snapshot, opening); if (!gap) continue;
    const box = span(gap.outer.map(edge => local({ x: Number(edge.from.xMm), y: Number(edge.from.yMm) }))), width = Number(measureValue(snapshot, opening.widthMeasureId)), lying = box.x1 - box.x0 >= box.y1 - box.y0;
    const reach = opening.openingType === 'window' ? 200 : Math.max(width, 700), grown = lying ? { ...box, y0: box.y0 - reach, y1: box.y1 + reach } : { ...box, x0: box.x0 - reach, x1: box.x1 + reach };
    (opening.openingType === 'window' ? windows : doors).push(grown);
  }
  const standing = new Set(snapshot.elements.filter(item => (item.kind === 'stone_piece' && item.purpose !== 'floor' && item.purpose !== 'wall') || item.kind === 'catalog_object').filter(item => item.phase !== 'demolition').map(item => item.id)), found = new Map<string, { x: number; y: number }[]>();
  for (const shape of projectDesign(snapshot, 'top').shapes) if (standing.has(shape.elementId)) found.set(shape.elementId, [...found.get(shape.elementId) ?? [], ...shape.points.map(p => local({ x: Number(p.xMm), y: Number(p.yMm) }))]);
  for (const all of found.values()) if (all.length) taken.push(span(all));

  // Under a slope every piece needs its own height, and in front of it somebody has to stand upright.
  const clearance = slopeClearance(snapshot, input.roomId), heightAt = (p: { x: number; y: number }) => { const q = world(p); return clearance ? (clearance.at(q.x, q.y) ?? Infinity) - clearance.floor : Infinity; };
  const upright = (group: GroupKey, variant: Variant, wall: Wall, start: number, mirrored: boolean) => !clearance || variant.pieces.every(piece => {
    const from = start + (mirrored ? variant.w - piece.x - piece.w : piece.x); return [[from + 1, piece.y + 1], [from + piece.w - 1, piece.y + 1], [from + 1, piece.y + piece.d - 1], [from + piece.w - 1, piece.y + piece.d - 1]].every(([along, away]) => heightAt(at(wall, along!, away!)) >= piece.z + piece.h);
  }) && (group === 'tub' || heightAt(at(wall, start + variant.w / 2, variant.d + variant.front / 2)) >= BATH_HEAD_MM);

  const spots = (group: GroupKey, variant: Variant): Spot[] => walls.flatMap(wall => {
    const last = wall.long - variant.w; if (last < -.5) return [];
    const starts = variant.corner ? [...(wall.openStart ? [] : [0]), ...(wall.openEnd ? [] : [last])] : [last / 2, variant.side, last - variant.side, ...Array.from({ length: Math.floor(last / 100) }, (_, i) => (i + 1) * 100)];
    return [...new Set(starts.map(value => Math.round(value)))].filter(start => start >= 0 && start <= last + 1).flatMap(start => {
      const spot: Spot = { group, variant, wall, start, mirrored: variant.corner && start > last / 2, body: area(wall, start, start + variant.w, 0, variant.d), zone: area(wall, Math.max(0, start - variant.side), Math.min(wall.long, start + variant.w + variant.side), 0, variant.d), front: area(wall, start, start + variant.w, variant.d, variant.d + variant.front) };
      return start - variant.side < -1 && !variant.corner || start + variant.w + variant.side > wall.long + 1 && !variant.corner || !insideOutline(outline, cornersOf(spot.front)) || !insideOutline(outline, cornersOf(spot.body)) || [...doors, ...taken].some(box => hits(box, spot.body)) || taken.some(box => hits(box, spot.front)) || variant.tall && windows.some(box => hits(box, spot.body)) || !upright(group, variant, wall, start, spot.mirrored) ? [] : [spot];
    });
  });
  const fits = (a: Spot, b: Spot) => !hits(a.zone, b.body) && !hits(a.body, b.zone) && !hits(a.body, b.front) && !hits(a.front, b.body);
  let chosen: Spot[] | null = null;
  for (let level = 0; level < 3 && !chosen; level++) {
    const options = set.groups.map(group => spots(group, variants[group][level]!)); let steps = 0;
    const search = (index: number, placed: Spot[]): Spot[] | null => { if (index === options.length) return placed; for (const spot of options[index]!) { if (++steps > 60000) return null; if (placed.every(other => fits(other, spot))) { const done = search(index + 1, [...placed, spot]); if (done) return done; } } return null; };
    chosen = search(0, []);
  }
  if (!chosen) throw new Error(`Für „${set.label}“ ist neben Türen${taken.length ? ', vorhandener Ausstattung' : ''}${clearance ? ', Dachschräge' : ''} und Bewegungsflächen zu wenig Platz. Eine kleinere Einrichtung wählen oder einzeln planen.`);

  const parent = snapshot.frames[0]!.id, base = { phase: 'planned' as const, locked: false, sourceEvidenceVersionIds: [] as string[] }, operations: DesignOperation[] = [], ids: string[] = []; let pieces = 0;
  chosen.forEach((spot, index) => {
    const { variant, wall } = spot, grouped = variant.pieces.length > 1, id = `${input.id}:${index}`, turned = (Math.atan2(-wall.uy, -wall.ux) + turn) * 180 / Math.PI;
    // Back edge on the wall, front edge towards the room: local x runs against the wall direction, local y to the wall.
    const corner = world(at(wall, spot.start + variant.w, variant.d)), origin = { xMm: mm(corner.x), yMm: mm(corner.y), zMm: mm(floor) };
    if (grouped) { const group: DesignElement = { ...base, id, parentId: parent, label: names[spot.group], kind: 'group', transform: { position: origin, rotationDeg: { x: '0', y: '0', z: angle(turned) } } }; operations.push({ type: 'add_element', element: group }); }
    variant.pieces.forEach((piece, number) => {
      const along = spot.mirrored ? variant.w - piece.x - piece.w : piece.x, x = variant.w - along - piece.w, y = variant.d - piece.y - piece.d, elementId = grouped ? `${id}:${number}` : id, heightId = `${elementId}:height`, measurements: Record<string, Measure> = { [heightId]: targetMeasure(mm(piece.h)) };
      const place = piece.across ? { x: x + piece.w, y, turn: 90 } : { x, y, turn: 0 };
      operations.push({ type: 'add_element', measurements, element: { ...base, id: elementId, parentId: grouped ? id : parent, label: piece.label ?? objectShape(piece.shape)!.label, kind: 'catalog_object', transform: grouped ? { position: { xMm: mm(place.x), yMm: mm(place.y), zMm: mm(piece.z) }, rotationDeg: { x: '0', y: '0', z: angle(place.turn) } } : { position: { ...origin, zMm: mm(floor + piece.z) }, rotationDeg: { x: '0', y: '0', z: angle(turned) } }, productVariantVersionId: 'unassigned:envelope', assetVersionId: null, accuracy: 'approximate', displayShape: piece.shape as never, footprint: piece.across ? rectangleContour(mm(piece.d), mm(piece.w)) : rectangleContour(mm(piece.w), mm(piece.d)), heightMeasureId: heightId, connectionElementIds: [], clearanceElementIds: [] } });
      pieces++;
    });
    ids.push(id);
  });
  return { operations, ids, pieces, notes: [`Vor jedem Teil bleiben mindestens ${BATH_FRONT_MM / 10} cm frei, vor dem Heizkörper 30 cm.`, ...(clearance ? [`Unter der Dachschräge ist vor den Teilen mindestens ${(BATH_HEAD_MM / 1000).toLocaleString('de-DE', { minimumFractionDigits: 2 })} m Höhe frei, vor der Wanne nicht geprüft.`] : []), 'Anschlüsse, Gefälle und Vorwände sind nicht berücksichtigt.'] };
}
