import { describe, expect, it } from 'vitest';
import type { Contour, DesignOperation, DesignSnapshot, InscriptionElement } from '@schubert/contracts';
import {
  applyOperations, assistantGuardrailIssues, calculateBOM, contourBounds, createDesign, innerCornerAllowance, inverseOperations, mm, movingSnapElementIds,
  projectDesign, projectedBodyBounds, projectDimensions, rectangleContour, renderTechnicalSvg, rectangularRoomAxisPoints, restingConstraint, restingFollowUps,
  roundContourCorner, spatialConflicts, targetMeasure, validateDesign,
} from '@schubert/geometry';
import { reviewPlanningPdf } from '@schubert/documents';
import { normalizePlanningEdits } from '../packages/ai/src/planning-edits.ts';
import { memorialAssemblyOperations } from '../packages/ai/src/memorial-draft.ts';
import { letteringLayout, letteringProjection } from '../apps/web/src/lib/components/studio/lettering-layout.ts';

const reviewer = '11111111-1111-4111-8111-111111111111', at = '2026-12-21T10:00:00.000Z';
const base = (id: string) => ({ id, label: id, parentId: 'root', phase: 'planned' as const, locked: false, sourceEvidenceVersionIds: [] as string[] });
const ops = (...list: unknown[]) => list.flat() as DesignOperation[];
const find = (s: DesignSnapshot, id: string): any => s.elements.find(e => e.id === id);
const transform = (x = 0, y = 0, z = 0, rx = 0) => ({ position: { xMm: String(x), yMm: String(y), zMm: String(z) }, rotationDeg: { x: String(rx), y: '0', z: '0' } });
const target = (measureId: string, valueMm: string) => ops({ type: 'set_design_target', measureId, valueMm });
const confirm = (measureId: string) => ops({ type: 'confirm_design_target', measureId, confirmedBy: reviewer, confirmedAt: at });

function stone(id: string, width: string, height: string, thickness: string, at: number[] = [0, 0, 0], rx = 90, purpose = 'memorial', contour: Contour = rectangleContour(width, height)) {
  return ops({ type: 'add_element', element: { ...base(id), kind: 'stone_piece', transform: transform(at[0], at[1], at[2], rx), purpose, finishedContour: contour, thicknessMeasureId: id + ':thickness',
    materialSpecVersionId: 'unassigned:material', stockItemId: null, grainDirectionDeg: null, edgeTreatments: [], machiningFeatureIds: [] }, measurements: { [id + ':thickness']: targetMeasure(thickness) } },
  (['width', 'height'] as const).map(feature => ({ type: 'add_element', element: { ...base(`${id}:dimension:${feature}`), kind: 'dimension', refs: [{ elementId: id, feature }], measureId: `${id}:${feature}`, mode: 'driving', offsetMm: '30' },
    measurements: { [`${id}:${feature}`]: targetMeasure(feature === 'width' ? width : height) } })));
}
function inscription(host: string, patch: Partial<InscriptionElement> = {}) {
  return ops({ type: 'add_element', element: { ...base('text'), kind: 'inscription', surfaceElementId: host, originUV: { uMm: '300', vMm: '450' }, rotationDeg: '0', exactText: 'Anna\nMuster', fontVariantVersionId: 'unassigned:font',
    previewFontKey: 'cinzel', referenceAssetVersionIds: [], renderingBasis: 'shop_image_reference', requestedHeightMeasureId: 'text:height', requestedLowercaseHeightMeasureId: null, requestedMaxWidthMeasureId: null, lineGapMeasureId: 'text:gap',
    supplyForm: 'individual_letters', materialSpecVersionId: null, materialArticleReference: null, finishSpecVersionId: null, alignment: 'center', glyphPlacements: [], ...patch },
  measurements: { 'text:height': targetMeasure('40'), 'text:gap': targetMeasure('12') } });
}
function room(width = '3000', depth = '2000', wall = '200', floorLayer = false) {
  const points = rectangularRoomAxisPoints(width, depth, wall, { xMm: '0', yMm: '0', zMm: '0' }, 'clear'), measurements = { height: targetMeasure('2500'), core: targetMeasure(wall), level: targetMeasure('0'), layer: targetMeasure('10') };
  return applyOperations(createDesign('room_plan'), ops(
    points.map((point, i) => ({ type: 'add_element', element: { ...base('n' + i), kind: 'node', point } })),
    [0, 1, 2, 3].map(i => ({ type: 'add_element', element: { ...base('w' + i), kind: 'wall', startNodeId: 'n' + i, endNodeId: 'n' + (i + 1) % 4, heightMeasureId: 'height', coreThicknessMeasureId: 'core', layers: [], joinStyle: 'miter' }, measurements })),
    { type: 'add_element', element: { ...base('room'), kind: 'room', roomId: 'unassigned:room', floorId: 'unassigned:floor', boundary: [0, 1, 2, 3].map(i => ({ wallId: 'w' + i, side: 'left' })), finishedFloorLevelMeasureId: 'level',
      floorLayers: floorLayer ? [{ id: 'tiles', materialSpecVersionId: 'unassigned:material', productVariantVersionId: null, thicknessMeasureId: 'layer', side: 'bottom' }] : [] }, measurements }));
}
function opening(id: string, offset: string, patch: Record<string, unknown> = {}, size = { width: '900', height: '2000', sill: '0' }, wallId = 'w0') {
  return ops({ type: 'add_opening', element: { ...base(id), kind: 'opening', wallId, openingType: 'door', offsetAlongWallMeasureId: id + ':offset', widthMeasureId: id + ':width', heightMeasureId: id + ':height', sillHeightMeasureId: id + ':sill',
    hingeSide: 'left', openingDirection: 'inward', ...patch }, measurements: { [id + ':offset']: targetMeasure(offset), [id + ':width']: targetMeasure(size.width), [id + ':height']: targetMeasure(size.height), [id + ':sill']: targetMeasure(size.sill) } });
}
const windowSpec = { openingType: 'window', hingeSide: null, openingDirection: 'none' };
function clearance(patch: Record<string, unknown> = {}, at: number[] = [500, 500, 0], height: string | null = '2000') {
  return ops({ type: 'add_element', element: { ...base('zone'), kind: 'clearance', transform: transform(...(at as [number, number, number])), contour: rectangleContour('600', '600'), heightMeasureId: 'zone:height', hostElementId: null, ruleVersionId: null, ...patch },
    measurements: { 'zone:height': targetMeasure(height) } });
}
/** A plan as an older kernel may have stored it: the same elements, never checked for conflicts. */
const stored = (snapshot: DesignSnapshot, operations: DesignOperation[]) => applyOperations(snapshot, operations, { validate: false });
const memorial = (...operations: DesignOperation[][]) => applyOperations(createDesign('memorial'), operations.flat());
const undo = (before: DesignSnapshot, operations: DesignOperation[]) => { const inverse = inverseOperations(before, operations); expect(inverse).not.toBeNull(); return applyOperations(applyOperations(before, operations), inverse!); };

describe('undo restores the previous plan', () => {
  it.each([['height', '200'], ['thickness', '400']])('after a changed Sockel %s that moved the stone', (measure, value) => {
    const before = applyOperations(memorial(stone('base', '800', '150', '300', [0, 0, 0], 90, 'base'), stone('stele', '600', '900', '140', [100, 80, 150])), [restingConstraint('stele', 'base', 'stack:1')]);
    const change = target('base:' + measure, value), followUps = restingFollowUps(applyOperations(before, change, { validate: false }), change);
    expect(followUps).toHaveLength(1);
    const restored = undo(before, [...change, ...followUps]);
    expect(restored.elements).toEqual(before.elements); expect(restored.measurements).toEqual(before.measurements);
  });
  it('after a deletion although another measure was confirmed in between', () => {
    const before = memorial(stone('a', '600', '900', '140'), stone('b', '300', '400', '100', [1000, 0, 0])), removal = ops({ type: 'remove_element', elementId: 'b', cascade: true });
    const inverse = inverseOperations(before, removal)!, confirmed = applyOperations(applyOperations(before, removal), confirm('a:thickness'));
    const restored = applyOperations(confirmed, inverse);
    expect(restored.elements.map(e => e.id).sort()).toEqual(before.elements.map(e => e.id).sort());
    expect(restored.measurements['a:thickness'].reviewStatus).toBe('confirmed');
  });
  it('step by step for measures proposed by the AI, including their origin', () => {
    const before = structuredClone(memorial(stone('a', '600', '900', '140'), stone('b', '300', '400', '100', [1000, 0, 0]))); for (const measure of Object.values(before.measurements)) measure.origin = 'ai';
    const removal = ops({ type: 'remove_element', elementId: 'b', cascade: true }), without = applyOperations(before, removal), change = target('a:thickness', '160');
    const restored = applyOperations(undo(without, change), inverseOperations(before, removal)!);
    expect(restored.measurements).toEqual(before.measurements); expect(restored.elements).toHaveLength(before.elements.length);
  });
  it('after a new contour, including the treated edges', () => {
    const before = applyOperations(memorial(stone('a', '600', '900', '140')), ops({ type: 'set_stone_spec', elementId: 'a', edgeTreatments: [{ edgeIndex: 0, treatmentVersionId: 'unassigned:t' }, { edgeIndex: 1, treatmentVersionId: 'unassigned:t' }] }));
    const change = ops({ type: 'set_contour', elementId: 'a', contour: rectangleContour('700', '900') });
    expect(calculateBOM(before).totals.treatedEdgeLengthM).toBe('1.5');
    expect(calculateBOM(applyOperations(before, change)).totals.treatedEdgeLengthM).toBe('0');
    const restored = undo(before, change);
    expect(calculateBOM(restored).totals.treatedEdgeLengthM).toBe('1.5'); expect(restored.elements).toEqual(before.elements);
  });
  it('still refuses to apply an inverse that would leave an invalid plan', () => {
    const before = memorial(stone('a', '600', '900', '140')), added = stone('b', '300', '400', '100', [1000, 0, 0]);
    const inverse = inverseOperations(before, added)!;
    expect(applyOperations(applyOperations(before, added), inverse).elements).toEqual(before.elements);
    expect(() => applyOperations(before, target('a:thickness', '0'))).toThrow();
  });
});

describe('openings behind a wall split', () => {
  const split = ops({ type: 'split_wall', elementId: 'w0', newNodeId: 'n-split', newWallId: 'w-split', distanceMm: '1500' }), offsetId = 'w-split:offset:door';
  it('can be moved and measured on the new wall', () => {
    const plan = applyOperations(room(), opening('door', '1900')), after = applyOperations(plan, split);
    expect(after.measurements[offsetId]).toMatchObject({ valueMm: '400', semantic: 'design_target', reviewStatus: 'unreviewed' });
    expect(applyOperations(after, ops({ type: 'move_selection', elementIds: ['door'], deltaWorld: { xMm: '100', yMm: '0', zMm: '0' } })).measurements[offsetId].valueMm).toBe('500');
    expect(applyOperations(after, target(offsetId, '600')).measurements[offsetId].valueMm).toBe('600');
    expect(undo(plan, split).elements).toEqual(plan.elements);
  });
  it('are unlocked in plans split by an older version, while surveyed offsets stay protected', () => {
    const legacy = structuredClone(applyOperations(applyOperations(room(), opening('door', '1900')), split));
    legacy.measurements[offsetId] = { ...legacy.measurements[offsetId], semantic: 'derived', sourceMeasureIds: ['door:offset'], derivedByKernelVersion: legacy.geometryEngineVersion };
    expect(applyOperations(legacy, ops({ type: 'move_element', elementId: 'door', delta: { xMm: '100', yMm: '0', zMm: '0' } })).measurements[offsetId]).toMatchObject({ valueMm: '500', semantic: 'design_target' });
    expect(applyOperations(legacy, target(offsetId, '600')).measurements[offsetId].valueMm).toBe('600');
    legacy.measurements['door:offset'].semantic = 'as_built';
    expect(() => applyOperations(legacy, target(offsetId, '600'))).toThrow('Aufmaß');
  });
});

describe('quantities and shown dimensions', () => {
  it('measures floor layers between the wall faces, not the axes', () => {
    const lines = calculateBOM(room('4000', '3000', '240', true)).lines, layer = lines.find(l => l.category === 'Schichtaufbau')!;
    expect([layer.quantity, layer.netAreaM2, layer.volumeM3]).toEqual(['12', '12', '0.12']);
    expect(lines.find(l => l.category === 'Raumfläche')!.quantity).toBe('13.7376');
  });
  it('keeps the axis area with a note when no rectangular clear area exists', () => {
    const plan = applyOperations(room('4000', '3000', '240', true), ops({ type: 'split_wall', elementId: 'w0', newNodeId: 'x', newWallId: 'wx', distanceMm: '1500' }));
    const layer = calculateBOM(plan).lines.find(l => l.category === 'Schichtaufbau')!;
    expect(layer.quantity).toBe('13.7376'); expect(layer.notes.join()).toContain('Wandachsen');
  });
  it('deducts overlapping openings of a stored plan once', () => {
    const area = (operations: DesignOperation[]) => calculateBOM(stored(room(), operations)).lines.find(l => l.elementId === 'w0')!.netAreaM2;
    expect(area([...opening('a', '500'), ...opening('b', '800')])).toBe('5.6');
    expect(area(['a', 'b', 'c', 'd', 'e'].flatMap(id => opening(id, '500')))).toBe('6.2');
    expect(area([...opening('a', '500'), ...opening('b', '1700')])).toBe('4.4');
  });
  it('prints the overall size of the planned bodies in the customer PDF', async () => {
    const outside = async (snapshot: DesignSnapshot, view: string) => (await reviewPlanningPdf(snapshot, { title: 'Plan', revision: '1', status: 'draft', audience: 'customer' })).views.find(v => v.id === view)!.labels.filter(l => l.id.includes('-outside-')).map(l => l.text);
    const plan = applyOperations(room(), opening('door', '500', { openingDirection: 'outward' }));
    expect(projectDesign(plan, 'top').bounds.height).toBe(3200); expect(projectedBodyBounds(plan, projectDesign(plan, 'top'))).toMatchObject({ minY: -200, maxY: 2200, height: 2400 });
    expect(await outside(plan, 'top')).toEqual(['3.400 mm · Gesamtbreite', '2.400 mm']);
    const demolition = applyOperations(memorial(stone('a', '600', '900', '140'), stone('b', '600', '900', '140', [1000, 0, 0])), ops({ type: 'set_element_phase', elementId: 'b', phase: 'demolition' }));
    expect(await outside(demolition, 'front')).toEqual(['600 mm · Gesamtbreite', '900 mm']);
  });
  it('states the inner corner at the finished wall face like the clear room size', () => {
    const plan = structuredClone(room()); plan.measurements.plaster = targetMeasure('15'); plan.measurements.outside = targetMeasure('60');
    for (const wall of plan.elements) if (wall.kind === 'wall') wall.layers = (['left', 'right'] as const).map(side => ({ id: wall.id + side, materialSpecVersionId: 'unassigned:material', productVariantVersionId: null, thicknessMeasureId: side === 'left' ? 'plaster' : 'outside', side }));
    expect(projectDimensions(plan, 'top').filter(d => d.label.includes('Lichtes')).map(d => d.valueMm)).toEqual(['2970', '1970']);
    expect(innerCornerAllowance(plan, 'w0')).toBe(115); expect(innerCornerAllowance(room(), 'w0')).toBe(100);
    plan.measurements.plaster = targetMeasure(null); expect(innerCornerAllowance(plan, 'w0')).toBeNull();
  });
});

describe('spatial checks', () => {
  it('refuses a new overlap of openings but keeps stored plans editable', () => {
    const plan = applyOperations(room(), opening('a', '500'));
    expect(() => applyOperations(plan, opening('b', '800'))).toThrow('überschneiden sich in derselben Wand');
    expect(() => applyOperations(plan, opening('b', '1400'))).not.toThrow();
    expect(() => applyOperations(plan, opening('b', '500', windowSpec, { width: '900', height: '300', sill: '2100' }))).not.toThrow();
    const legacy = stored(plan, opening('b', '800'));
    expect(validateDesign(legacy).blocking).toEqual([]); expect(validateDesign(legacy).warnings.join()).toContain('überschneiden sich'); expect(validateDesign(legacy, { forRelease: true }).blocking.join()).toContain('überschneiden sich');
    expect(() => applyOperations(legacy, ops({ type: 'rename_element', elementId: 'room', label: 'Bad' }))).not.toThrow();
    expect(spatialConflicts(applyOperations(legacy, target('b:offset', '1500')))).toEqual([]);
    expect(() => applyOperations(legacy, opening('c', '700'))).toThrow('„c“');
  });
  it('allows niches back to back only', () => {
    const niche = (id: string, side: string) => opening(id, '500', { openingType: 'recess', hingeSide: null, openingDirection: 'none', recessDepthMeasureId: 'depth', recessSide: side }).map(op => op.type === 'add_opening' ? { ...op, measurements: { ...op.measurements, depth: targetMeasure('50') } } : op);
    expect(() => applyOperations(room(), [...niche('a', 'left'), ...niche('b', 'right')])).not.toThrow();
    expect(() => applyOperations(room(), [...niche('a', 'left'), ...niche('b', 'left')])).toThrow('überschneiden sich');
  });
  it('compares free zones with bodies at their height and ignores removed zones', () => {
    const zone = applyOperations(room(), clearance());
    expect(() => applyOperations(zone, stone('shelf', '600', '600', '20', [500, 500, 2300], 0, 'other'))).not.toThrow();
    expect(() => applyOperations(zone, stone('slab', '2000', '1500', '20', [0, 0, 20], 0, 'floor'))).not.toThrow();
    expect(() => applyOperations(applyOperations(room(), clearance({ phase: 'demolition' })), stone('shelf', '300', '300', '20', [600, 600, 100], 0, 'other'))).not.toThrow();
    expect(() => applyOperations(zone, stone('bench', '300', '300', '20', [600, 600, 450], 0, 'other'))).toThrow('kollidiert mit „bench“');
    expect(() => applyOperations(applyOperations(room(), clearance({}, [500, 500, 0], null)), stone('bench', '300', '300', '20', [600, 600, 450], 0, 'other'))).toThrow('kollidiert mit „bench“');
  });
  it('sees upright stones in a door swing, but not stones beside it', () => {
    const plan = applyOperations(room(), opening('door', '500')), panel = (at: number[]) => stone('panel', '300', '2000', '30', at, 90, 'other');
    expect(() => applyOperations(plan, panel([700, 400, 0]))).toThrow('Türschwenkbereich „door“ kollidiert mit „panel“');
    // Cladding right next to the hinge touches the sector without entering it.
    expect(() => applyOperations(plan, panel([100, 0, 0]))).not.toThrow();
    expect(() => applyOperations(plan, panel([700, 400, 2100]))).not.toThrow();
    const legacy = stored(plan, panel([700, 400, 0]));
    expect(validateDesign(legacy).blocking).toEqual([]); expect(validateDesign(legacy).warnings.join()).toContain('Türschwenkbereich');
    expect(() => applyOperations(legacy, ops({ type: 'rename_element', elementId: 'room', label: 'Bad' }))).not.toThrow();
  });
  it('points out an opening that starts or ends in the adjoining wall', () => {
    const note = (offset: string) => validateDesign(applyOperations(room(), opening('door', offset))).warnings.filter(w => w.includes('anschließenden Wand'));
    expect(note('0')).toEqual(['„door“: Öffnung liegt 100 mm in der anschließenden Wand „w3“. Den Abstand ab der Innenecke prüfen.']);
    expect(note('2280')).toEqual(['„door“: Öffnung liegt 80 mm in der anschließenden Wand „w1“. Den Abstand ab der Innenecke prüfen.']);
    expect(note('100')).toEqual([]); expect(note('2200')).toEqual([]);
  });
  it('reports lettering that leaves the stone', () => {
    const note = (snapshot: DesignSnapshot) => validateDesign(snapshot).warnings.some(w => w.includes('Beschriftungsfläche hinaus'));
    const plan = memorial(stone('a', '600', '900', '140'), inscription('a'));
    expect(note(plan)).toBe(false); expect(note(applyOperations(plan, target('a:height', '400')))).toBe(true);
    expect(note(applyOperations(plan, ops({ type: 'set_inscription_layout', elementId: 'text', originUV: { uMm: '10', vMm: '450' } })))).toBe(true);
    expect(validateDesign(applyOperations(plan, target('a:height', '400'))).blocking).toEqual([]);
  });
});

describe('placement follows the intended reference', () => {
  it.each([['600', '900', 1], ['600', '900', 8], ['600', '400', 5], ['450', '300', 6]])('fits the AI inscription on %s × %s with %i lines', (widthMm, heightMm, lines) => {
    const draft = memorialAssemblyOperations(createDesign('memorial'), { kind: 'memorial_assembly', label: 'Stein', shape: 'rectangle', widthMm, heightMm, thicknessMm: '140', base: null, inscription: Array(lines).fill('Anna Muster').join('\n'), materialWish: null });
    const plan = applyOperations(createDesign('memorial'), draft), text = plan.elements.find(e => e.kind === 'inscription') as InscriptionElement, layout = letteringLayout(plan, text), v = Number(text.originUV.vMm);
    const below = v - layout.bottom, above = Number(heightMm) - v - layout.top;
    expect(below).toBeGreaterThan(Number(heightMm) * .09); expect(Math.abs(below - above)).toBeLessThan(.1);
    expect(validateDesign(plan).warnings.join()).not.toContain('Beschriftungsfläche hinaus');
  });
  it('keeps centred lettering centred when the stone width changes, and undoes it exactly', () => {
    const plan = memorial(stone('a', '600.01', '900', '140'), inscription('a', { originUV: { uMm: '300', vMm: '450' } })), change = target('a:width', '1000');
    expect(find(applyOperations(plan, change), 'text').originUV).toEqual({ uMm: '500', vMm: '450' });
    expect(undo(plan, change).elements).toEqual(plan.elements);
    const placed = memorial(stone('a', '600', '900', '140'), inscription('a', { originUV: { uMm: '200', vMm: '450' } }));
    expect(find(applyOperations(placed, change), 'text').originUV.uMm).toBe('200');
  });
  it('counts carried lettering as part of the selected stone for AI edits', () => {
    const plan = memorial(stone('a', '600', '900', '140'), inscription('a')), limits = { selectionOnly: true, preserveWording: false, preserveMeasurements: false };
    expect(assistantGuardrailIssues(plan, target('a:width', '1000'), limits, ['a'])).toEqual([]);
    expect(assistantGuardrailIssues(plan, ops({ type: 'set_inscription_layout', elementId: 'text', originUV: { uMm: '100', vMm: '450' } }), limits, ['a'])).not.toEqual([]);
  });
  it('keeps the confirmation of a size that a new corner radius does not change', () => {
    const plan = applyOperations(memorial(stone('a', '600', '900', '140')), confirm('a:width')), contour = roundContourCorner(find(plan, 'a').finishedContour, 0, 2, '20');
    const rounded = applyOperations(plan, ops({ type: 'set_contour', elementId: 'a', contour }));
    expect(contourBounds(contour).width).toBe('600'); expect(rounded.measurements['a:width'].reviewStatus).toBe('confirmed');
    expect(applyOperations(plan, ops({ type: 'set_contour', elementId: 'a', contour: rectangleContour('700', '900') })).measurements['a:width']).toMatchObject({ valueMm: '700', reviewStatus: 'unreviewed' });
  });
  it('moves the free zone and connection of a product with it exactly once', () => {
    const product = ops({ type: 'add_element', element: { ...base('wc'), kind: 'catalog_object', transform: transform(500, 300), productVariantVersionId: 'unassigned:envelope', assetVersionId: null, accuracy: 'approximate', footprint: rectangleContour('400', '600'), heightMeasureId: 'wc:height', connectionElementIds: [], clearanceElementIds: [] }, measurements: { 'wc:height': targetMeasure('400') } });
    const connection = ops({ type: 'add_element', element: { ...base('drain'), kind: 'connection', transform: transform(700, 300), connectionType: 'waste', specificationVersionId: null, diameterMeasureId: null, hostElementId: 'wc' } });
    const plan = applyOperations(room(), [...product, ...connection, ...clearance({ hostElementId: 'wc' }, [400, 900, 0])]), x = (s: DesignSnapshot) => ['wc', 'drain', 'zone'].map(id => find(s, id).transform.position.xMm);
    for (const elementIds of [['wc'], ['wc', 'zone', 'drain']]) {
      const change = ops({ type: 'move_selection', elementIds, deltaWorld: { xMm: '1000', yMm: '0', zMm: '0' } });
      expect(x(applyOperations(plan, change))).toEqual(['1500', '1700', '1400']); expect(undo(plan, change).elements).toEqual(plan.elements);
    }
    const typed = ops({ type: 'set_element_position', elementId: 'wc', position: { xMm: '1500', yMm: '300', zMm: '0' } });
    expect(x(applyOperations(plan, typed))).toEqual(['1500', '1700', '1400']); expect(undo(plan, typed).elements).toEqual(plan.elements);
    expect(x(applyOperations(plan, ops({ type: 'move_selection', elementIds: ['zone'], deltaWorld: { xMm: '50', yMm: '0', zMm: '0' } })))).toEqual(['500', '700', '450']);
    expect([...movingSnapElementIds(plan, 'wc')].sort()).toEqual(['drain', 'wc', 'zone']);
  });
  it.each(['0', '0.2', '0.5', '30', '45'])('draws an inscription turned by %s° true to angle and scale', angle => {
    const plan = memorial(stone('a', '600', '900', '140'), inscription('a', { rotationDeg: angle })), [a, b] = letteringProjection(plan, find(plan, 'text'), 'front')!.slice(7, -1).split(' ').map(Number);
    expect(Math.atan2(-b, a) * 180 / Math.PI).toBeCloseTo(Number(angle), 2); expect(Math.hypot(a, b)).toBeCloseTo(1, 4); expect(mm(find(plan, 'text').originUV.uMm)).toBe('300');
  });
});

describe('undo of a repaired conflict', () => {
  const overlapping = () => stored(applyOperations(room(), opening('a', '500')), opening('b', '800'));
  it.each([['moved', target('b:offset', '1500')], ['removed', ops({ type: 'remove_element', elementId: 'b', cascade: true })]])('brings back exactly the stored conflict of a %s opening, release still blocked', (_name, repair) => {
    const before = overlapping(), repaired = applyOperations(before, repair), inverse = inverseOperations(before, repair)!;
    expect(spatialConflicts(repaired)).toEqual([]);
    const restored = applyOperations(repaired, inverse);
    expect([...restored.elements].sort((x, y) => x.id.localeCompare(y.id))).toEqual([...before.elements].sort((x, y) => x.id.localeCompare(y.id))); expect(restored.constraints).toEqual(before.constraints);
    expect(validateDesign(restored).blocking).toEqual([]); expect(validateDesign(restored).warnings.join()).toContain('überschneiden sich');
    expect(validateDesign(restored, { forRelease: true }).blocking.join()).toContain('überschneiden sich');
    // The server applies the saved base plus everything pending in one batch, and the step can be redone.
    expect(applyOperations(repaired, [...inverse, ...repair, ...inverse]).elements).toEqual(restored.elements);
    expect(spatialConflicts(applyOperations(restored, repair))).toEqual([]);
  });
  it('does not open the way for any other conflict', () => {
    const before = overlapping(), repair = target('b:offset', '1500'), inverse = inverseOperations(before, repair)!;
    expect(() => applyOperations(applyOperations(before, repair), [...inverse, ...opening('c', '700')])).toThrow('„c“');
    expect(() => applyOperations(applyOperations(before, repair), target('b:offset', '800'))).toThrow('überschneiden sich');
    expect(inverseOperations(before, target('a:height', '1900'))).toHaveLength(1);
  });
});

describe('free zones and upright stones', () => {
  const panel = (at: number[], width = '300', height = '1200', patch = 'other') => stone('panel', width, height, '30', at, 90, patch);
  it('refuses an upright stone inside the zone, not one beside, above or around it', () => {
    const plan = applyOperations(room(), clearance());
    expect(() => applyOperations(plan, panel([600, 800, 0]))).toThrow('Freizuhaltende Zone „zone“ kollidiert mit „panel“');
    expect(() => applyOperations(plan, panel([600, 1100, 0]))).not.toThrow();
    expect(() => applyOperations(plan, panel([600, 1099.6, 0]))).not.toThrow();
    expect(() => applyOperations(plan, panel([600, 1090, 0]))).toThrow('kollidiert');
    expect(() => applyOperations(plan, panel([600, 800, 2000]))).not.toThrow();
    // Longer than the zone: no corner lies inside, it still crosses.
    expect(() => applyOperations(plan, panel([200, 800, 0], '1500'))).toThrow('kollidiert');
  });
  it('respects the real outline of the zone, its host and removed stones', () => {
    const l: Contour = { outer: [['0', '0'], ['600', '0'], ['600', '200'], ['200', '200'], ['200', '600'], ['0', '600']].map(([xMm, yMm], i, all) => ({ kind: 'line' as const, from: { xMm, yMm }, to: { xMm: all[(i + 1) % all.length][0], yMm: all[(i + 1) % all.length][1] } })), holes: [] };
    const plan = applyOperations(room(), clearance({ contour: l }));
    expect(() => applyOperations(plan, panel([750, 900, 0]))).not.toThrow();
    expect(() => applyOperations(plan, panel([650, 900, 0]))).toThrow('kollidiert');
    const own = applyOperations(room(), panel([600, 800, 0]));
    expect(() => applyOperations(own, clearance({ hostElementId: 'panel' }))).not.toThrow();
    expect(() => applyOperations(applyOperations(own, ops({ type: 'set_element_phase', elementId: 'panel', phase: 'demolition' })), clearance())).not.toThrow();
  });
  it('keeps stored plans editable and blocks only their release', () => {
    const legacy = stored(room(), [...clearance(), ...panel([600, 800, 0])]);
    expect(validateDesign(legacy).blocking).toEqual([]); expect(validateDesign(legacy).warnings.join()).toContain('Freizuhaltende Zone „zone“'); expect(validateDesign(legacy, { forRelease: true }).blocking.join()).toContain('Freizuhaltende Zone „zone“');
    expect(() => applyOperations(legacy, ops({ type: 'rename_element', elementId: 'room', label: 'Bad' }))).not.toThrow();
  });
});

describe('zones and connections follow every move of their host', () => {
  const spot = (elementId: string, at: number[], phase = 'planned') => ops({ type: 'add_element', element: { ...base(elementId), phase, kind: 'connection', transform: transform(at[0], at[1], at[2]), connectionType: 'waste', specificationVersionId: null, diameterMeasureId: null, hostElementId: 'wc' } });
  const product = ops({ type: 'add_element', element: { ...base('wc'), kind: 'catalog_object', transform: transform(1000, 900), productVariantVersionId: 'unassigned:envelope', assetVersionId: null, accuracy: 'approximate', footprint: rectangleContour('400', '600'), heightMeasureId: 'wc:height', connectionElementIds: [], clearanceElementIds: [] }, measurements: { 'wc:height': targetMeasure('400') } });
  const plan = applyOperations(room(), [...product, ...spot('drain', [1200, 900, 0]), ...clearance({ hostElementId: 'wc', contour: rectangleContour('400', '300') }, [1000, 600, 0])]);
  const at = (s: DesignSnapshot, id: string) => find(s, id).transform.position, by = (elementId: string, x: number, y = 0) => ops({ type: 'move_element', elementId, delta: { xMm: String(x), yMm: String(y), zMm: '0' } });
  const turn = (z: string, elementId = 'wc') => ops({ type: 'rotate_element', elementId, rotationDeg: { x: '0', y: '0', z } });
  it('with a plain move, once, and undoes it exactly', () => {
    const moved = applyOperations(plan, by('wc', 300, 50));
    expect(at(moved, 'zone')).toEqual({ xMm: '1300', yMm: '650', zMm: '0' }); expect(at(moved, 'drain').xMm).toBe('1500');
    expect(undo(plan, by('wc', 300, 50)).elements).toEqual(plan.elements); expect(at(applyOperations(plan, by('zone', 50)), 'wc').xMm).toBe('1000');
  });
  it('with a rotation around the host, also inside another group, and undoes it exactly', () => {
    const turned = applyOperations(plan, turn('90'));
    expect(at(turned, 'drain')).toEqual({ xMm: '1000', yMm: '1100', zMm: '0' }); expect(at(turned, 'zone')).toEqual({ xMm: '1300', yMm: '900', zMm: '0' }); expect(find(turned, 'zone').transform.rotationDeg).toEqual({ x: '0', y: '0', z: '90' });
    for (const angle of ['90', '33.3', '-7.12345678']) expect(undo(plan, turn(angle)).elements).toEqual(plan.elements);
    const grouped = applyOperations(plan, ops({ type: 'add_element', element: { ...base('group'), kind: 'group', transform: { position: { xMm: '200', yMm: '100', zMm: '0' }, rotationDeg: { x: '0', y: '0', z: '30' } } } }, { type: 'reparent_element', elementId: 'zone', parentId: 'group' }));
    const zone = applyOperations(grouped, [...turn('90'), ...ops({ type: 'reparent_element', elementId: 'zone', parentId: 'root' })]);
    expect(Number(at(zone, 'zone').xMm)).toBeCloseTo(1300, 1); expect(Number(at(zone, 'zone').yMm)).toBeCloseTo(900, 1);
    const wallMoved = applyOperations(applyOperations(plan, ops({ type: 'set_connection_spec', elementId: 'drain', connectionType: 'waste', specificationVersionId: null, hostElementId: 'w0' })), by('w0', 0, -100));
    expect(at(wallMoved, 'drain').yMm).toBe('800'); expect(at(wallMoved, 'zone').yMm).toBe('600');
  });
  it('slides the zone of a door along the wall only', () => {
    const withDoor = applyOperations(room(), [...opening('door', '500', windowSpec), ...clearance({ hostElementId: 'door' }, [400, 200, 0])]);
    const dragged = applyOperations(withDoor, ops({ type: 'move_selection', elementIds: ['door'], deltaWorld: { xMm: '200', yMm: '80', zMm: '0' } }));
    expect(at(dragged, 'zone')).toEqual({ xMm: '600', yMm: '200', zMm: '0' }); expect(at(applyOperations(withDoor, by('door', 200)), 'zone')).toEqual({ xMm: '600', yMm: '200', zMm: '0' });
  });
  it('refuses to carry protected parts along and keeps distances bound to a survey', () => {
    const locked = applyOperations(plan, ops({ type: 'set_element_lock', elementId: 'drain', locked: true }));
    for (const change of [by('wc', 300), turn('90')]) expect(() => applyOperations(locked, change)).toThrow('„drain“ ist gesperrt');
    const corner = structuredClone(applyOperations(plan, ops({ type: 'add_constraint', constraint: { id: 'surveyed', kind: 'distance', refs: [{ elementId: 'drain', feature: 'origin' }, { elementId: 'n0', feature: 'point' }], measureId: 'survey', ruleVersionId: null }, measurements: { survey: { ...targetMeasure('1640.12') } } })));
    expect(() => applyOperations(corner, by('wc', 300))).toThrow('Abstand widerspricht'); expect(corner.measurements.survey.valueMm).toBe('1640.12');
  });
  it('counts carried parts as part of the selected host for AI edits', () => {
    const limits = { selectionOnly: true, preserveWording: false, preserveMeasurements: false };
    expect(assistantGuardrailIssues(plan, turn('90'), limits, ['wc'])).toEqual([]); expect(assistantGuardrailIssues(plan, by('wc', 300), limits, ['wc'])).toEqual([]);
    expect(assistantGuardrailIssues(plan, by('zone', 50), limits, ['wc'])).not.toEqual([]);
  });
  it('moves nothing twice when the AI also names the followers', () => {
    const propose = (...list: unknown[]) => applyOperations(plan, normalizePlanningEdits({ snapshot: plan }, list.flat() as unknown[]));
    for (const list of [[by('wc', 300), by('zone', 300)], [by('zone', 300), by('wc', 300)], [ops({ type: 'apply_to_elements', elementIds: ['wc', 'zone', 'drain'], operation: { type: 'move_element', delta: { xMm: '300', yMm: '0', zMm: '0' } } })]]) {
      expect(at(propose(...list), 'zone').xMm).toBe('1300'); expect(at(propose(...list), 'drain').xMm).toBe('1500');
    }
    const placed = ops({ type: 'set_element_position', elementId: 'zone', position: { xMm: '1350', yMm: '600', zMm: '0' } });
    expect(at(propose(placed, by('wc', 300)), 'zone').xMm).toBe('1350'); expect(at(propose(by('wc', 300), by('zone', 50)), 'zone').xMm).toBe('1350');
  });
});

describe('AI proposals', () => {
  it('are refused when they add a conflict the plan would not accept', () => {
    const plan = applyOperations(room(), opening('a', '500')), propose = (snapshot: DesignSnapshot, list: unknown[]) => normalizePlanningEdits({ snapshot }, list);
    const door = (offset: string) => opening('new:b', offset).map(op => op.type === 'add_opening' ? { ...op, measurements: Object.fromEntries(Object.entries(op.measurements!).map(([id, m]) => [id, { valueMm: m.valueMm }])) } : op);
    expect(() => propose(plan, door('800'))).toThrow('überschneiden sich'); expect(() => propose(plan, door('1500'))).not.toThrow();
    const both = applyOperations(plan, opening('b', '1500'));
    expect(() => propose(both, target('b:offset', '800'))).toThrow('überschneiden sich');
    // An old conflict does not block unrelated help, and naming it as restored gives the AI no way in.
    const legacy = stored(plan, opening('b', '800'));
    expect(() => propose(legacy, ops({ type: 'rename_element', elementId: 'room', label: 'Bad' }))).not.toThrow();
    expect(() => propose(both, ops({ type: 'remove_constraint', constraintId: 'restored-conflict:opening:a:b' }, target('b:offset', '800')))).toThrow('überschneiden sich');
  });
});

describe('demolished parts on the sheet', () => {
  it('are dashed and named „Rückbau“, planned parts are not', async () => {
    const plan = memorial(stone('Neue Stele', '600', '900', '140'), stone('Altes Grabmal', '700', '1000', '150', [1100, 0, 0])), sheet = applyOperations(plan, ops({ type: 'set_element_phase', elementId: 'Altes Grabmal', phase: 'demolition' }));
    for (const audience of ['customer', 'internal'] as const) {
      const { views } = await reviewPlanningPdf(sheet, { title: 'Test', revision: '1', status: 'draft', audience });
      for (const view of views) {
        const old = view.outlines.filter(outline => outline.demolition);
        expect(old.length).toBeGreaterThan(0); expect(old.every(outline => outline.dashed)).toBe(true); expect(view.outlines.some(outline => !outline.demolition && !outline.dashed)).toBe(true);
        expect(view.labels.filter(label => label.text.startsWith('Rückbau')).map(label => label.text)).toEqual(['Rückbau: Altes Grabmal']);
      }
    }
    const twin = applyOperations(memorial(stone('Neu', '600', '900', '140'), stone('Alt', '600', '900', '140', [1000, 0, 0])), ops({ type: 'set_element_phase', elementId: 'Alt', phase: 'demolition' }));
    expect((await reviewPlanningPdf(twin, { title: 'Test', revision: '1', status: 'draft' })).views.map(view => view.labels.at(-1)!.text)).toEqual(['Rückbau: Alt', 'Rückbau: Alt (deckungsgleich)', 'Rückbau: Alt']);
    expect((await reviewPlanningPdf(plan, { title: 'Test', revision: '1', status: 'draft' })).views.flatMap(view => view.labels).some(label => label.text.includes('Rückbau'))).toBe(false);
    expect(renderTechnicalSvg(sheet)).toContain('<title>Rückbau: Altes Grabmal</title>'); expect(renderTechnicalSvg(plan)).not.toContain('Rückbau');
  });
});
