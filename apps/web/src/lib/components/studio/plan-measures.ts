import { applyOperations, lengthLabel, rectangularRoomSize, resizeRoomOperations, type PlanDimension, type RoomSide } from '@schubert/geometry';
import type { DesignOperation, DesignSnapshot } from '@schubert/contracts';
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

/** Operations for a new number, tried on a copy first. A refusal comes back in plain words with the plan unchanged. */
export function measureChange(snapshot: DesignSnapshot, target: MeasureTarget, valueMm: string): { operations: DesignOperation[] } | { problem: string } {
  if (target.kind === 'fixed') return { problem: target.reason };
  if (!(Number(valueMm) > 0)) return { problem: 'Das Maß muss größer als null sein.' };
  try {
    const operations: DesignOperation[] = target.kind === 'design' ? [{ type: 'set_design_target', measureId: target.measureId, valueMm, isEstimated: false }] : resizeRoomOperations(snapshot, target.roomId, target.side, valueMm);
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
