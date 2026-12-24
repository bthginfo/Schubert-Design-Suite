import { describe, expect, it } from 'vitest';
import type { DesignOperation, DesignSnapshot, Measure } from '@schubert/contracts';
import { applyOperations, createDesign, measureValue, memorialContour, planDimensions, rectangleContour, rectangularRoomSize, targetMeasure } from '@schubert/geometry';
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
  it('draws an arched stone again in its own shape', () => {
    const arch = applyOperations(stele(), [{ type: 'set_contour', elementId: 's', contour: memorialContour('round_arch', '800', '1200') }]), width = planDimensions(arch, 'front').find(item => item.valueMm === '800')!;
    const change = measureChange(arch, measureTarget(arch, width), '900') as { operations: DesignOperation[] }, wider = applyOperations(arch, change.operations), stone = wider.elements.find(item => item.id === 's');
    expect(change.operations[0]!.type).toBe('set_contour'); expect(measureValue(wider, 's:width')).toBe('900'); expect(measureValue(wider, 's:height')).toBe('1200');
    expect(stone?.kind === 'stone_piece' && stone.finishedContour).toEqual(memorialContour('round_arch', '900', '1200'));
    const higher = applyOperations(arch, (measureChange(arch, { kind: 'design', measureId: 's:height' }, '1300') as { operations: DesignOperation[] }).operations);
    expect([measureValue(higher, 's:width'), measureValue(higher, 's:height')]).toEqual(['800', '1300']);
  });
  it('keeps the rise of a flat arch and the radius of rounded corners as they were given', () => {
    const flat = applyOperations(stele(), [{ type: 'set_contour', elementId: 's', contour: memorialContour('segment_arch', '800', '1200', { archRiseMm: '120' }) }]), round = applyOperations(stele(), [{ type: 'set_contour', elementId: 's', contour: memorialContour('rounded', '800', '1200', { radiusMm: '60' }) }]);
    const outline = (snapshot: DesignSnapshot) => { const stone = applyOperations(snapshot, (measureChange(snapshot, { kind: 'design', measureId: 's:width' }, '1000') as { operations: DesignOperation[] }).operations).elements.find(item => item.id === 's'); return stone?.kind === 'stone_piece' ? stone.finishedContour : null; };
    expect(outline(flat)).toEqual(memorialContour('segment_arch', '1000', '1200', { archRiseMm: '120' })); expect(outline(round)).toEqual(memorialContour('rounded', '1000', '1200', { radiusMm: '60' }));
  });
  it('changes both measures of a circle together, but never one that was taken on site', () => {
    const circle = applyOperations(stele(), [{ type: 'set_contour', elementId: 's', contour: memorialContour('circle', '900', '900') }]), target = { kind: 'design' as const, measureId: 's:width' };
    const wider = applyOperations(circle, (measureChange(circle, target, '1000') as { operations: DesignOperation[] }).operations);
    expect([measureValue(wider, 's:width'), measureValue(wider, 's:height')]).toEqual(['1000', '1000']);
    const taken = structuredClone(circle); taken.measurements['s:height'] = { ...targetMeasure('900'), semantic: 'as_built' };
    expect('problem' in measureChange(taken, target, '1000')).toBe(true);
  });
  it('says in plain words when a free outline with arcs takes no single number', () => {
    const free = memorialContour('round_arch', '800', '1200'); free.outer = free.outer.map(edge => edge.kind === 'circular_arc' ? edge : { ...edge });
    const shifted = { ...free, outer: free.outer.map(edge => ({ ...edge, from: { ...edge.from, xMm: String(Number(edge.from.xMm) + 5) }, to: { ...edge.to, xMm: String(Number(edge.to.xMm) + 5) }, ...(edge.kind === 'circular_arc' ? { center: { ...edge.center, xMm: String(Number(edge.center.xMm) + 5) } } : {}) })) } as typeof free;
    const snapshot = applyOperations(stele(), [{ type: 'set_contour', elementId: 's', contour: shifted }]), change = measureChange(snapshot, { kind: 'design', measureId: 's:width' }, '900');
    expect('problem' in change && change.problem).toMatch(/^Diese Form hat einen Bogen/);
  });
  it('never takes a hollow top or a piece in two parts for a basic shape', () => {
    const arch = memorialContour('round_arch', '800', '1200'), hollow = { ...arch, outer: arch.outer.map(edge => edge.kind === 'circular_arc' ? { ...edge, clockwise: !edge.clockwise } : edge) };
    const parts = { ...arch, islands: [{ outer: rectangleContour('100', '100').outer.map(edge => ({ ...edge, from: { xMm: String(Number(edge.from.xMm) + 900), yMm: edge.from.yMm }, to: { xMm: String(Number(edge.to.xMm) + 900), yMm: edge.to.yMm } })), holes: [] }] } as typeof arch;
    for (const contour of [hollow, parts]) { const change = measureChange(applyOperations(stele(), [{ type: 'set_contour', elementId: 's', contour }]), { kind: 'design', measureId: 's:width' }, '900'); expect('problem' in change).toBe(true); }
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
