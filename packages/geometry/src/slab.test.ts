import { describe, expect, it } from 'vitest';
import type { DesignSnapshot, StonePieceElement } from '@schubert/contracts';
import { applyOperations, buildAssembly, cornerMapping, createDesign, inverseOperations, onSlab, slabLayout, turnOnSlab } from './index.js';

const material = '00000000-0000-4000-8000-0000000000aa', photo = { sourceDocumentVersionId: '00000000-0000-4000-8000-0000000000bb', widthMm: '2800', heightMm: '1600' };
const empty = () => createDesign('memorial');
const plan = (steps = '3') => { const start = empty(); return applyOperations(start, [...buildAssembly(start, { kind: 'stairs', id: 'a', values: { steps, rise: String(170 * Number(steps)) }, materialId: material }).operations, { type: 'set_slab_photo', materialSpecVersionId: material, photo }]); };
const stone = (snapshot: DesignSnapshot, id: string) => snapshot.elements.find((e): e is StonePieceElement => e.id === id && e.kind === 'stone_piece')!;

describe('cutting plan on the photographed slab', () => {
  it('arranges all stones on the slab without overlap', () => {
    const layout = slabLayout(plan(), material)!; expect(layout.pieces).toHaveLength(6);
    expect(layout.pieces.every(piece => piece.inside && piece.automatic && !piece.overlaps.length)).toBe(true); expect(layout.usedPercent).toBeGreaterThan(20);
    expect(slabLayout(empty(), material)).toBeNull();
  });
  it('keeps a chosen place, reports overlaps and stones that do not fit', () => {
    let snapshot = plan(); const first = slabLayout(snapshot, material)!.pieces[0]!, second = slabLayout(snapshot, material)!.pieces[1]!;
    const operations = [{ type: 'set_stone_spec' as const, elementId: second.elementId, slabPlacement: first.placement }, { type: 'set_stone_spec' as const, elementId: first.elementId, slabPlacement: first.placement }], before = snapshot;
    snapshot = applyOperations(snapshot, operations); expect(slabLayout(snapshot, material)!.pieces.find(piece => piece.elementId === second.elementId)!.overlaps).toEqual([first.elementId]);
    expect(slabLayout(applyOperations(snapshot, inverseOperations(before, operations)!), material)).toEqual(slabLayout(before, material));
    expect(slabLayout(plan('30'), material)!.pieces.some(piece => !piece.inside)).toBe(true);
  });
  it('turns a stone around its middle', () => {
    const snapshot = plan(), piece = slabLayout(snapshot, material)!.pieces[0]!, next = turnOnSlab(piece, stone(snapshot, piece.elementId), 90);
    const middle = (p: typeof piece.placement) => onSlab(p, 600, Number(piece.box.y1 - piece.box.y0) / 2).map(Math.round); expect(middle(next)).toEqual(middle(piece.placement)); expect(next.rotationDeg).toBe('90');
  });
  it('removes and restores the photo', () => {
    const snapshot = plan(), remove = [{ type: 'set_slab_photo' as const, materialSpecVersionId: material, photo: null }], without = applyOperations(snapshot, remove);
    expect(without.slabPhotos).toBeUndefined(); expect(applyOperations(without, inverseOperations(snapshot, remove)!).slabPhotos).toEqual(snapshot.slabPhotos);
  });
  it('maps the unit square to the marked corners', () => {
    const corners: Parameters<typeof cornerMapping>[0] = [[10, 20], [410, 60], [380, 300], [40, 260]], m = cornerMapping(corners);
    for (const [i, [u, v]] of ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).entries()) { const d = m[6]! * u + m[7]! * v + 1; expect((m[0]! * u + m[1]! * v + m[2]!) / d).toBeCloseTo(corners[i]![0], 6); expect((m[3]! * u + m[4]! * v + m[5]!) / d).toBeCloseTo(corners[i]![1], 6); }
    expect(() => cornerMapping([[0, 0], [1, 1], [1, 0], [0, 1]])).toThrow('Ecken');
  });
});
