import type { DesignElement, DesignOperation, DesignSnapshot } from '@schubert/contracts';
import { hasCeilingSlopes } from './ceiling.js';
import { contourAreaMm2 } from './contours.js';
import { applyOperations } from './model.js';
import { slopeFace, surfacesOnFace, surfacesOnSlope, wallFace, type WallFace } from './wall-face.js';

type Surface = Extract<DesignElement, { kind: 'surface' }>;
type Face = { roomId: string; wallId: string; side: 'left' | 'right' | null; face: WallFace };
const key = (item: Omit<Face, 'face'>) => [item.roomId, item.wallId, item.side ?? 'slope'].join('|');
function faces(snapshot: DesignSnapshot): Map<string, Face> {
  const found = new Map<string, Face>();
  for (const room of snapshot.elements) {
    if (room.kind !== 'room' || room.phase === 'demolition') continue;
    for (const { wallId, side } of room.boundary) { const face = wallFace(snapshot, wallId, side), item = { roomId: room.id, wallId, side }; if (face) found.set(key(item), { ...item, face }); }
    if (hasCeilingSlopes(room)) for (const { wallId } of room.ceilingSlopes!) { const face = slopeFace(snapshot, room.id, wallId), item = { roomId: room.id, wallId, side: null }; if (face) found.set(key(item), { ...item, face }); }
  }
  return found;
}
const area = (contours: { outer: unknown }[]) => contours.reduce((sum, contour) => sum + Number(contourAreaMm2(contour as Surface['contour'])), 0);

/**
 * Tiles, panels and wallpaper that fill a wall side or a slope completely keep filling it when the room changes:
 * another size, height, pitch or door. Coverings cut by hand, locked ones and those the change names itself stay as they are.
 */
export function followingCoverings(before: DesignSnapshot, operations: DesignOperation[]): DesignOperation[] {
  const named = JSON.stringify(operations), follows = (item: DesignElement): item is Surface => item.kind === 'surface' && (item.surfaceType === 'wall' || item.surfaceType === 'ceiling') && item.phase === 'planned' && !item.locked && !item.parentId && !named.includes(JSON.stringify(item.id));
  if (!before.elements.some(follows)) return [];
  let after: DesignSnapshot; try { after = applyOperations(before, operations, { validate: false }); } catch { return []; }
  const current = faces(after), result: DesignOperation[] = [];
  for (const [id, { roomId, wallId, side, face }] of faces(before)) {
    const lying = side ? surfacesOnFace(before, face) : surfacesOnSlope(before, face); if (!lying.length || !lying.every(follows)) continue;
    const full = area(face.contours); if (Math.abs(area(lying.map(item => (item as Surface).contour)) - full) > full * .01) continue;
    const next = current.get(id)?.face; if (next && JSON.stringify([next.transform, next.contours]) === JSON.stringify([face.transform, face.contours])) continue;
    if (!next) { const room = after.elements.find(item => item.id === roomId); if (!side && room?.kind === 'room' && !room.ceilingSlopes?.some(slope => slope.wallId === wallId)) for (const item of lying) result.push({ type: 'remove_element', elementId: item.id, cascade: true }); continue; }
    next.contours.forEach((contour, at) => {
      const known = lying[at] as Surface | undefined;
      if (known) { result.push({ type: 'set_element_position', elementId: known.id, position: next.transform.position }, { type: 'rotate_element', elementId: known.id, rotationDeg: next.transform.rotationDeg }, { type: 'set_contour', elementId: known.id, contour }); return; }
      const first = lying[0] as Surface; let copy = `${first.id}:${at + 1}`; while (before.elements.some(item => item.id === copy)) copy += 'a';
      result.push({ type: 'add_element', element: { ...structuredClone(first), id: copy, label: `${first.label} ${at + 1}`.slice(0, 120), transform: next.transform, contour, layers: first.layers.map((layer, index) => ({ ...layer, id: `${copy}:layer${index}` })), movementJointElementIds: [] } } as DesignOperation);
    });
    for (const item of lying.slice(next.contours.length)) result.push({ type: 'remove_element', elementId: item.id, cascade: true });
  }
  return result;
}
