import { applyOperations, contourBounds, lengthLabel, memorialContour, mm, rectangularRoomSize, resizeRoomOperations, type MemorialShape, type PlanDimension, type RoomSide } from '@schubert/geometry';
import type { Contour, DesignOperation, DesignSnapshot } from '@schubert/contracts';
import { describeStudioIssue } from './issues.ts';

/**
 * What a measure in the drawing changes when somebody types another number. Every change runs through the same
 * operations as the form beside the plan; a measure that follows from others says so instead of taking a number.
 */
export type MeasureTarget =
  | { kind: 'design'; measureId: string }
  | { kind: 'room'; roomId: string; side: RoomSide }
  | { kind: 'fixed'; reason: string };

export function measureTarget(snapshot: DesignSnapshot, dimension: Pick<PlanDimension, 'elementId' | 'label' | 'valueMm' | 'a' | 'b'>): MeasureTarget {
  const element = snapshot.elements.find(item => item.id === dimension.elementId);
  if (element?.kind === 'dimension') {
    const measure = snapshot.measurements[element.measureId], stone = snapshot.elements.find(item => item.id === element.refs[0]?.elementId);
    if (stone?.locked || element.locked) return { kind: 'fixed', reason: 'Das Bauteil ist gesperrt.' };
    if (element.mode !== 'driving') return { kind: 'fixed', reason: 'Dieses Maß ergibt sich aus anderen Angaben.' };
    if (measure?.semantic === 'as_built') return { kind: 'fixed', reason: 'Gemessenes Aufmaß. Ein neues Aufmaß erfassen Sie in den Angaben.' };
    if (measure && measure.semantic !== 'design_target') return { kind: 'fixed', reason: 'Dieses Maß gibt der Hersteller vor.' };
    return { kind: 'design', measureId: element.measureId };
  }
  if (element?.kind === 'room') {
    if (element.locked) return { kind: 'fixed', reason: 'Der Raum ist gesperrt.' };
    const size = rectangularRoomSize(snapshot, element.id), wide = Math.abs(Number(dimension.b.xMm) - Number(dimension.a.xMm)), deep = Math.abs(Number(dimension.b.yMm) - Number(dimension.a.yMm));
    const side: RoomSide = wide >= deep ? 'width' : 'depth', known = size ? Number(side === 'width' ? size.widthMm : size.depthMm) : NaN;
    if (dimension.label.endsWith(' · Lichtes Innenmaß') && Math.abs(known - Number(dimension.valueMm)) < .5) return { kind: 'room', roomId: element.id, side };
    return { kind: 'fixed', reason: 'Diese Wand ändern Sie in den Angaben des Raums.' };
  }
  return { kind: 'fixed', reason: 'Dieses Maß folgt aus den Innenmaßen des Raums.' };
}

const arched = (contour: Contour) => contour.outer.some(edge => edge.kind === 'circular_arc');
const near = (a: string, b: string) => Math.abs(Number(a) - Number(b)) < .02;
const samePoint = (a: { xMm: string; yMm: string }, b: { xMm: string; yMm: string }) => near(a.xMm, b.xMm) && near(a.yMm, b.yMm);
const sameOutline = (a: Contour, b: Contour) => a.outer.length === b.outer.length && a.outer.every((edge, index) => { const other = b.outer[index]!; return edge.kind === other.kind && samePoint(edge.from, other.from) && samePoint(edge.to, other.to) && (edge.kind !== 'circular_arc' || other.kind !== 'circular_arc' || edge.clockwise === other.clockwise && samePoint(edge.center, other.center)); });

/**
 * An arch cannot be stretched: it would no longer be an arc of a circle. A stone in one of the basic shapes is drawn
 * again in its shape with the new number, exactly as „Grundform übernehmen“ does. Everything else stays: radius and
 * rise as they were given, the work on its edges, and a centred inscription in the centre.
 */
function redrawArch(snapshot: DesignSnapshot, measureId: string, valueMm: string): DesignOperation[] | null {
  const driving = snapshot.elements.find(item => item.kind === 'dimension' && item.mode === 'driving' && item.measureId === measureId);
  const ref = driving?.kind === 'dimension' ? driving.refs[0] : undefined, stone = snapshot.elements.find(item => item.id === ref?.elementId);
  if (!ref || stone?.kind !== 'stone_piece' || !['width', 'height'].includes(ref.feature)) return null;
  const contour = stone.finishedContour, arc = contour.outer.find(edge => edge.kind === 'circular_arc');
  if (arc?.kind !== 'circular_arc' || contour.holes.length || contour.islands?.length || contour.importProvenance) return null;
  const { width, height } = contourBounds(contour), radiusMm = mm(Math.hypot(Number(arc.from.xMm) - Number(arc.center.xMm), Number(arc.from.yMm) - Number(arc.center.yMm))), archRiseMm = mm(Number(height) - Number(arc.from.yMm));
  const shapes: [MemorialShape, { radiusMm?: string; archRiseMm?: string }][] = [['round_arch', {}], ['segment_arch', { archRiseMm }], ['rounded', { radiusMm }], ['heart', {}], ['circle', {}]];
  const shape = shapes.find(([key, options]) => { try { return sameOutline(contour, memorialContour(key, width, height, options)); } catch { return false; } });
  if (!shape) return null;
  // A circle changes both of its measures at once; one that was taken on site holds it as it is.
  if (shape[0] === 'circle' && snapshot.elements.some(item => item.kind === 'dimension' && item.mode === 'driving' && item.refs.some(other => other.elementId === stone.id && ['width', 'height'].includes(other.feature)) && snapshot.measurements[item.measureId]?.semantic !== 'design_target')) return null;
  const [key, options] = shape, across = ref.feature === 'width', next = memorialContour(key, across || key === 'circle' ? valueMm : width, across && key !== 'circle' ? height : valueMm, options);
  const operations: DesignOperation[] = [{ type: 'set_contour', elementId: stone.id, contour: next }];
  if (stone.edgeTreatments.length) operations.push({ type: 'set_stone_spec', elementId: stone.id, edgeTreatments: stone.edgeTreatments });
  const middle = Number(width) / 2, moved = mm(Number(contourBounds(next).width) / 2);
  for (const text of snapshot.elements) if (text.kind === 'inscription' && text.surfaceElementId === stone.id && text.alignment === 'center' && !text.locked && text.phase !== 'existing' && Math.abs(Number(text.originUV.uMm) - middle) <= .01) operations.push({ type: 'set_inscription_layout', elementId: text.id, originUV: { ...text.originUV, uMm: moved } });
  return operations;
}
function designOperations(snapshot: DesignSnapshot, measureId: string, valueMm: string): DesignOperation[] {
  const driving = snapshot.elements.find(item => item.kind === 'dimension' && item.mode === 'driving' && item.measureId === measureId), stone = driving?.kind === 'dimension' ? snapshot.elements.find(item => item.id === driving.refs[0]?.elementId) : undefined;
  const redrawn = stone?.kind === 'stone_piece' && arched(stone.finishedContour) ? redrawArch(snapshot, measureId, valueMm) : null;
  return redrawn ?? [{ type: 'set_design_target', measureId, valueMm, isEstimated: false }];
}

/** Operations for a new number, tried on a copy first. A refusal comes back in plain words with the plan unchanged. */
export function measureChange(snapshot: DesignSnapshot, target: MeasureTarget, valueMm: string): { operations: DesignOperation[] } | { problem: string } {
  if (target.kind === 'fixed') return { problem: target.reason };
  if (!(Number(valueMm) > 0)) return { problem: 'Das Maß muss größer als null sein.' };
  try {
    const operations: DesignOperation[] = target.kind === 'design' ? designOperations(snapshot, target.measureId, valueMm) : resizeRoomOperations(snapshot, target.roomId, target.side, valueMm);
    if (operations.length) applyOperations(snapshot, operations);
    return { operations };
  } catch (problem) { return { problem: describeStudioIssue(snapshot, (problem as Error).message).message }; }
}

/** Short name over the entry field: „Breite“ instead of the full label of the part. */
export function measureName(snapshot: DesignSnapshot, dimension: Pick<PlanDimension, 'elementId' | 'label' | 'a' | 'b'>): string {
  const element = snapshot.elements.find(item => item.id === dimension.elementId), across = Math.abs(Number(dimension.b.xMm) - Number(dimension.a.xMm)) >= Math.abs(Number(dimension.b.yMm) - Number(dimension.a.yMm));
  if (element?.kind === 'room') return across ? 'Breite innen' : 'Tiefe innen';
  if (element?.kind !== 'dimension') return dimension.label;
  const stone = snapshot.elements.find(item => item.id === element.refs[0]?.elementId), upright = stone?.kind === 'stone_piece' && ['memorial', 'base'].includes(stone.purpose);
  return element.refs[0]?.feature === 'width' ? (upright ? 'Breite' : 'Länge') : upright || stone?.kind === 'stone_piece' && stone.purpose === 'wall' ? 'Höhe' : 'Tiefe';
}
export const distanceLabel = (valueMm: number, unit: 'mm' | 'cm' | 'm') => lengthLabel(String(Math.round(valueMm * 10) / 10), unit) + ' ' + unit;
