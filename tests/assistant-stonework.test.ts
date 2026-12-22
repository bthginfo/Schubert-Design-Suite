import { describe, it, expect } from 'vitest';
import { applyOperations, createDesign, rectangleContour, workshopList } from '@schubert/geometry';
import { assemblies } from '@schubert/geometry';
import { normalizePlanningEdits, planningEditInstructions } from '../packages/ai/src/planning-edits.js';
import { planChanges } from '../apps/web/src/lib/client/proposal-review.ts';

const slab = () => { const empty = createDesign('memorial'); return applyOperations(empty, normalizePlanningEdits({ snapshot: empty }, [{ type: 'add_element', element: { id: 'new:s', kind: 'stone_piece', label: 'Stein', widthMm: '600', heightMm: '900', thicknessMm: '140' } }])); };
describe('stonework proposals of the assistant', () => {
  it('builds a whole staircase from one wish and marks every measure as an unchecked AI target', () => {
    const snapshot = createDesign('room_plan'), ops = normalizePlanningEdits({ snapshot }, [{ type: 'add_assembly', id: 'new:treppe', assembly: 'stairs', values: { steps: '4', rise: 680, style: 'block' }, surfaceFinish: 'flamed', edge: 'round', edgeMm: '5' }, { type: 'rename_element', elementId: 'new:treppe', label: 'Eingangstreppe' }]);
    const after = applyOperations(snapshot, ops), stones = after.elements.filter(e => e.kind === 'stone_piece');
    expect(stones).toHaveLength(4);
    expect(stones.every(e => e.kind === 'stone_piece' && e.surfaceFinish === 'flamed' && e.edgeProfiles?.some(use => use.profile === 'round'))).toBe(true);
    expect(after.elements.find(e => e.kind === 'group')?.label).toBe('Eingangstreppe');
    expect(Object.values(after.measurements).every(m => m.origin === 'ai' && m.reviewStatus !== 'confirmed')).toBe(true);
    expect(workshopList(after).rows).toHaveLength(4);
  });
  it('builds every assembly with its defaults in a plan it belongs to', () => {
    for (const item of assemblies) {
      let snapshot = createDesign(item.context === 'memorial' ? 'memorial' : 'room_plan');
      if (item.key === 'skirting') { expect(() => normalizePlanningEdits({ snapshot }, [{ type: 'add_assembly', assembly: item.key }])).toThrow(/Raum/); continue; }
      snapshot = applyOperations(snapshot, normalizePlanningEdits({ snapshot }, [{ type: 'add_assembly', assembly: item.key }]));
      expect(snapshot.elements.some(e => e.kind === 'stone_piece'), item.key).toBe(true);
    }
    expect(() => normalizePlanningEdits({ snapshot: createDesign('memorial') }, [{ type: 'add_assembly', assembly: 'worktop' }])).toThrow(/Baugruppe/);
    expect(() => normalizePlanningEdits({ snapshot: createDesign('room_plan') }, [{ type: 'add_assembly', assembly: 'stairs', values: { unsinn: 1 } }])).toThrow(/Angaben/);
  });
  it('sets an edge by its side, keeps the other edges and names it in plain words for the review', () => {
    const before = slab(), id = before.elements.find(e => e.kind === 'stone_piece')!.id;
    const first = applyOperations(before, normalizePlanningEdits({ snapshot: before }, [{ type: 'set_edges', elementId: id, profile: 'chamfer', sizeMm: '5' }]));
    const second = applyOperations(first, normalizePlanningEdits({ snapshot: first }, [{ type: 'set_edges', elementId: id, profile: 'rock_face', sides: ['top'] }, { type: 'set_stone_spec', elementId: id, surfaceFinish: 'honed' }]));
    const stone = second.elements.find(e => e.id === id);
    expect(stone?.kind === 'stone_piece' && stone.edgeProfiles?.map(use => use.profile)).toEqual(['chamfer', 'chamfer', 'rock_face', 'chamfer']);
    const fields = planChanges(first, second).flatMap(change => change.fields);
    expect(fields.find(field => field.label === 'Oberfläche')?.after).toBe('Geschliffen');
    expect(fields.find(field => field.label === 'Kantenprofile')?.after).toContain('Bossiert');
    expect(() => normalizePlanningEdits({ snapshot: before }, [{ type: 'set_edges', elementId: id, profile: 'gibt-es-nicht' }])).toThrow(/Kantenprofil/);
  });
  it('lays a pattern on a surface and places neutral equipment without a product claim', () => {
    const empty = createDesign('room_plan');
    const plan = applyOperations(empty, [{ type: 'add_element', element: { id: 'f', label: 'Belag', parentId: empty.frames[0]!.id, phase: 'planned', locked: false, sourceEvidenceVersionIds: [], kind: 'surface', transform: { position: { xMm: '0', yMm: '0', zMm: '0' }, rotationDeg: { x: '0', y: '0', z: '0' } }, surfaceType: 'floor', contour: rectangleContour('3000', '2000'), layers: [], substrateVersionId: null, layingDirectionDeg: null, jointWidthMeasureId: 'j', movementJointElementIds: [] } as any, measurements: { j: { ...Object.values(slab().measurements)[0]!, valueMm: '3' } } }]);
    const after = applyOperations(plan, normalizePlanningEdits({ snapshot: plan }, [{ type: 'set_covering', elementId: 'f', pattern: 'third_bond', lengthMm: '900', widthMm: '300', thicknessMm: '20', surfaceFinish: 'satin' }, { type: 'add_object', shape: 'bathtub_oval', label: 'Wanne', widthMm: '1710', depthMm: '726', heightMm: '635' }]));
    const floor = after.elements.find(e => e.id === 'f'), tub = after.elements.find(e => e.kind === 'catalog_object');
    expect(floor?.kind === 'surface' && floor.tileLayout).toMatchObject({ pattern: 'third_bond', lengthMm: '900', widthMm: '300' });
    expect(floor?.kind === 'surface' && floor.layers[0]?.surfaceFinish).toBe('satin');
    expect(tub?.kind === 'catalog_object' && [tub.accuracy, tub.displayShape, tub.productVariantVersionId.startsWith('unassigned:')]).toEqual(['approximate', 'bathtub_oval', true]);
  });
  it('leaves the slab photo to the person and explains the short forms', () => {
    expect(() => normalizePlanningEdits({ snapshot: slab() }, [{ type: 'set_slab_photo', materialSpecVersionId: 'm', photo: null }])).toThrow(/Fachaktion/);
    for (const word of ['add_assembly', 'set_edges', 'set_covering', 'add_object', 'grave_cover', 'half_bond', 'bush_hammered']) expect(planningEditInstructions).toContain(word);
    expect(planningEditInstructions).not.toContain('set_slab_photo');
  });
});
