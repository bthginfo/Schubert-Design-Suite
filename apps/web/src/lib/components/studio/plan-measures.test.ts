import { describe, expect, it } from 'vitest';
import type { DesignOperation, DesignSnapshot, Measure } from '@schubert/contracts';
import { applyOperations, createDesign, measureValue, planDimensions, rectangleContour, rectangularRoomSize, targetMeasure } from '@schubert/geometry';
import { planningDraftOperations } from '../../../../../../packages/ai/src/planning-draft.ts';
import { measureChange, measureName, measureTarget } from './plan-measures.ts';

function stele(locked = false): DesignSnapshot {
  const snapshot = createDesign('memorial'), base = { parentId: snapshot.frames[0]!.id, phase: 'planned' as const, locked, sourceEvidenceVersionIds: [] };
  const measurements: Record<string, Measure> = { 's:width': targetMeasure('800'), 's:height': targetMeasure('1200'), 's:thickness': targetMeasure('160') };
  return applyOperations(snapshot, [
    ...(['width', 'height'] as const).map(feature => ({ type: 'add_element' as const, element: { ...base, id: 's:dimension:' + feature, label: 'Stele · ' + (feature === 'width' ? 'Breite' : 'Höhe'), kind: 'dimension' as const, refs: [{ elementId: 's', feature }], measureId: 's:' + feature, mode: 'driving' as const, offsetMm: '30' }, measurements })),
    { type: 'add_element', element: { ...base, id: 's', label: 'Stele', kind: 'stone_piece', purpose: 'memorial', transform: { position: { xMm: '0', yMm: '0', zMm: '0' }, rotationDeg: { x: '90', y: '0', z: '0' } }, finishedContour: rectangleContour('800', '1200'), thicknessMeasureId: 's:thickness', materialSpecVersionId: 'unassigned:material', stockItemId: null, grainDirectionDeg: null, edgeTreatments: [], machiningFeatureIds: [] }, measurements },
  ] as DesignOperation[]);
}
const room = () => { const snapshot = createDesign('room_plan'); return applyOperations(snapshot, planningDraftOperations({ snapshot }, { kind: 'rectangular_room', label: 'Bad', clearWidthMm: '4000', clearDepthMm: '3000', heightMm: '2600', wallThicknessMm: '200' })); };

describe('measures typed in the drawing', () => {
  it('changes the measure of the stone with the same operation as the form', () => {
    const snapshot = stele(), height = planDimensions(snapshot, 'front').find(item => item.valueMm === '1200')!, target = measureTarget(snapshot, height);
    expect(target).toEqual({ kind: 'design', measureId: 's:height' }); expect(measureName(snapshot, height)).toBe('Höhe');
    const change = measureChange(snapshot, target, '1250');
    expect(change).toEqual({ operations: [{ type: 'set_design_target', measureId: 's:height', valueMm: '1250', isEstimated: false }] });
    expect(measureValue(applyOperations(snapshot, (change as { operations: DesignOperation[] }).operations), 's:height')).toBe('1250');
    expect(measureValue(snapshot, 's:height')).toBe('1200');
  });
  it('refuses a number the plan cannot carry, in plain words', () => {
    const snapshot = stele(), target = measureTarget(snapshot, planDimensions(snapshot, 'front')[0]!);
    expect(measureChange(snapshot, target, '0')).toEqual({ problem: 'Das Maß muss größer als null sein.' });
  });
  it('says why a locked part takes no number', () => {
    const snapshot = stele(true), target = measureTarget(snapshot, planDimensions(snapshot, 'front')[0]!);
    expect(target).toEqual({ kind: 'fixed', reason: 'Das Bauteil ist gesperrt.' }); expect(measureChange(snapshot, target, '900')).toEqual({ problem: 'Das Bauteil ist gesperrt.' });
  });
  it('changes a room by its clear width and depth and leaves derived wall axes alone', () => {
    const snapshot = room(), all = planDimensions(snapshot, 'top', { axes: true }), clear = all.filter(item => item.label.endsWith(' · Lichtes Innenmaß')), width = clear.find(item => item.valueMm === '4000')!, id = snapshot.elements.find(item => item.kind === 'room')!.id;
    expect(measureTarget(snapshot, width)).toEqual({ kind: 'room', roomId: id, side: 'width' }); expect(measureName(snapshot, width)).toBe('Breite innen');
    const change = measureChange(snapshot, measureTarget(snapshot, width), '4200') as { operations: DesignOperation[] };
    expect(Number(rectangularRoomSize(applyOperations(snapshot, change.operations), id)!.widthMm)).toBe(4200);
    const axis = all.find(item => item.label.endsWith(' · Wandachse')); if (axis) expect(measureTarget(snapshot, axis).kind).toBe('fixed');
  });
});
