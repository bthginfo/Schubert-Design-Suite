import { describe, expect, it } from 'vitest';
import { applyOperations, createDesign, localPlanCard, rectangleContour, targetMeasure } from '@schubert/geometry';
import type { DesignElement, DesignSnapshot } from '@schubert/contracts';
import { outerMeasure, sharedSections, variantDifferences, variantFigures } from './variant-compare.ts';

const names = { stone: (id: string) => ({ impala: 'Impala', nero: 'Nero Assoluto' })[id] ?? null, product: (id: string) => ({ vase: 'Vase Rund' })[id] ?? null, font: (id: string) => ({ antiqua: 'Antiqua' })[id] ?? null };
const base = (id: string, label: string) => ({ id, label, parentId: null, phase: 'planned', locked: false, sourceEvidenceVersionIds: [] });
function stele(widthMm: string, heightMm: string, change: Partial<Record<string, unknown>> = {}): DesignElement {
  return { ...base('stele', `Stele · ${widthMm} × ${heightMm} × 160 mm`), kind: 'stone_piece', purpose: 'memorial', transform: { position: { xMm: '0', yMm: '0', zMm: '0' }, rotationDeg: { x: '90', y: '0', z: '0' } }, finishedContour: rectangleContour(widthMm, heightMm), thicknessMeasureId: 'thick', materialSpecVersionId: 'unassigned-material', stockItemId: null, grainDirectionDeg: null, edgeTreatments: [], machiningFeatureIds: [], ...change } as unknown as DesignElement;
}
function plan(elements: DesignElement[], measurements: Record<string, unknown> = { thick: targetMeasure('160') }): DesignSnapshot {
  const snapshot = createDesign('memorial', { planningProjectId: crypto.randomUUID(), variantId: crypto.randomUUID(), revisionId: crypto.randomUUID() });
  const frame = snapshot.frames[0]!.id; return { ...snapshot, elements: elements.map(element => ({ ...element, parentId: element.parentId ?? frame }) as DesignElement), measurements: measurements as DesignSnapshot['measurements'] };
}
const texts = (parts: ReturnType<typeof variantDifferences>) => parts.map(part => `${part.part}: ${part.rows.map(row => row.text + (row.values ? ` (${row.values})` : '')).join('; ')}`);

describe('Variantenvergleich', () => {
  it('nennt Maß und Stein in Sätzen, aus Sicht der anderen Variante', () => {
    expect(texts(variantDifferences(plan([stele('800', '1200')]), plan([stele('920', '1200', { materialSpecVersionId: 'impala', surfaceFinish: 'polished' })]), names, 'cm'))).toEqual(['Stele: 12 cm breiter (92 statt 80 cm); Stein: Impala statt offen; Oberfläche: poliert statt offen']);
  });
  it('spricht beim stehenden Stein von der Höhe und beim liegenden von der Tiefe', () => {
    const lying = { transform: { position: { xMm: '0', yMm: '0', zMm: '0' }, rotationDeg: { x: '0', y: '0', z: '0' } } };
    expect(texts(variantDifferences(plan([stele('800', '1200')]), plan([stele('800', '1100')]), names, 'mm'))).toEqual(['Stele: 100 mm niedriger (1.100 statt 1.200 mm)']);
    expect(texts(variantDifferences(plan([stele('800', '600', lying)]), plan([stele('800', '650', lying)]), names, 'mm'))).toEqual(['Stele: 50 mm tiefer (650 statt 600 mm)']);
  });
  it('meldet ein Verschieben, aber nicht das Wachsen von einer Kante aus', () => {
    const moved = { transform: { position: { xMm: '30', yMm: '0', zMm: '0' }, rotationDeg: { x: '90', y: '0', z: '0' } } };
    expect(texts(variantDifferences(plan([stele('800', '1200')]), plan([stele('800', '1200', moved)]), names, 'mm'))).toEqual(['Stele: 30 mm weiter rechts']);
    expect(variantDifferences(plan([stele('800', '1200')]), plan([stele('860', '1200')]), names, 'mm')[0]!.rows).toHaveLength(1);
  });
  it('stellt Neues und Entfallenes ans Ende und merkt, was im offenen Plan fehlt', () => {
    const vase = { ...stele('200', '200'), id: 'vase', label: 'Vase' } as DesignElement, lamp = { ...stele('150', '300'), id: 'lamp', label: 'Laterne' } as DesignElement;
    const parts = variantDifferences(plan([lamp, stele('800', '1200')]), plan([vase, stele('820', '1200')]), names, 'mm');
    expect(parts.map(part => [part.part, part.rows[0]!.text, part.here])).toEqual([['Stele', '20 mm breiter', true], ['Vase', 'Kommt dazu', false], ['Laterne', 'Entfällt', true]]);
  });
  it('nennt eine Baugruppe einmal, die ganz dazukommt oder entfällt, und darin nur noch die Inschrift', () => {
    const flat = { position: { xMm: '0', yMm: '0', zMm: '0' }, rotationDeg: { x: '0', y: '0', z: '0' } }, group = { ...base('cover', 'Grababdeckung'), kind: 'group', transform: flat } as unknown as DesignElement;
    const slab = (id: string) => ({ ...stele('900', '950', { transform: flat }), id, label: 'Abdeckplatte', parentId: 'cover' }) as DesignElement, words = { ...base('words', 'Inschrift'), parentId: 'slab-1', kind: 'inscription', exactText: 'In Liebe', surfaceElementId: 'slab-1' } as unknown as DesignElement;
    const bare = plan([stele('800', '1200')]), covered = plan([stele('800', '1200'), group, slab('slab-1'), slab('slab-2'), words]);
    expect(texts(variantDifferences(covered, bare, names, 'mm')).sort()).toEqual(['Grababdeckung: Entfällt', 'Inschrift: Entfällt: „In Liebe“']);
    expect(texts(variantDifferences(bare, covered, names, 'mm')).sort()).toEqual(['Grababdeckung: Kommt dazu', 'Inschrift: Kommt dazu: „In Liebe“']);
    // A group that stays still names the stone that left it.
    expect(texts(variantDifferences(covered, plan([stele('800', '1200'), group, slab('slab-1'), words]), names, 'mm'))).toEqual(['Abdeckplatte: Entfällt']);
  });
  it('sagt bei gleichen Plänen nichts und verschweigt keine sonstige Änderung', () => {
    expect(variantDifferences(plan([stele('800', '1200')]), plan([stele('800', '1200')]), names, 'mm')).toEqual([]);
    expect(texts(variantDifferences(plan([stele('800', '1200')]), plan([stele('800', '1200', { locked: true })]), names, 'mm'))).toEqual(['Stele: Gegen Ändern gesperrt']);
  });
  it('fasst alles zu einem Bauteil unter einem Namen zusammen', () => {
    const line = (widthId: string) => ({ ...base('line', 'Stele · 800 × 1200 × 160 mm · Breite'), kind: 'dimension', refs: [{ elementId: 'stele', feature: 'width' }], measureId: widthId, mode: 'driving', offsetMm: '40' }) as unknown as DesignElement, hole = (depthId: string) => ({ ...base('hole', 'Bohrung'), kind: 'machining', hostElementId: 'stele', machiningType: 'borehole', contour: rectangleContour('12', '12'), depthMeasureId: depthId, minimumWebMeasureId: null, confirmedFasteningAssetVersionId: null }) as unknown as DesignElement;
    const measures = { thick: targetMeasure('160'), a: targetMeasure('800'), b: targetMeasure('920'), c: targetMeasure('60'), d: targetMeasure('80') };
    expect(texts(variantDifferences(plan([stele('800', '1200'), line('a'), hole('c')], measures), plan([stele('920', '1200'), line('b'), hole('d')], measures), names, 'mm'))).toEqual(['Stele: 120 mm breiter (920 statt 800 mm); Bohrung: 20 mm tiefer gearbeitet (80 statt 60 mm)']);
  });
  it('schätzt kein Gewicht, solange der Stein offen ist', () => {
    const figures = variantFigures(plan([stele('800', '1200')]), plan([stele('920', '1200', { materialSpecVersionId: 'impala' })]), [{ id: 'impala', name: 'Impala', density_kg_m3: 2900 }]);
    expect(figures.changed[0]).toMatchObject({ name: 'Gewicht', text: 'Jetzt bekannt' }); expect(figures.changed[0]!.values).toMatch(/^\d+ kg statt offen$/); expect(figures.changed[1]).toEqual({ name: 'Steinfläche', text: '0,14 m² mehr', values: '1,1 statt 0,96 m²' });
    expect(figures.same).toEqual(expect.arrayContaining(['keine bearbeitete Kante', '1 Bauteil', 'keine Produkte']));
    const open = [...figures.changed.map(row => row.values), ...figures.same].join(' · '); expect(open).toMatch(/\d+ (offene Punkte|statt \d+)/); expect(open).not.toMatch(/\d+ offenen Punkte/);
  });
  it('zeichnet beide Steine im selben Maßstab auf einer Bodenlinie', () => {
    const a = plan([stele('800', '1200')]), b = plan([stele('920', '1000')]), cards = [localPlanCard(a, [])!, localPlanCard(b, [])!] as [any, any], margin = { side: 40, top: 20, bottom: 50 }, [left, right] = sharedSections(cards, 600, 400, margin);
    expect(left.w).toBeCloseTo(right.w); expect(left.h).toBeCloseTo(right.h); const ground = (section: typeof left, card: any) => (card.box[1] + card.box[3] - section.y) / section.h; expect(ground(left, cards[0])).toBeCloseTo(ground(right, cards[1]));
    expect(outerMeasure(a)).toMatchObject({ width: 800, height: 1200 }); expect(outerMeasure(b)).toMatchObject({ width: 920, height: 1000 });
  });
  it('misst die Höhe am Stein, auch wenn eine Einfassung davor liegt', () => {
    const at = (xMm: string, yMm: string, zMm: string, x: string) => ({ transform: { position: { xMm, yMm, zMm }, rotationDeg: { x, y: '0', z: '0' } } });
    const border = { ...stele('900', '80', at('0', '-1900', '120', '0')), id: 'front', label: 'Vorderer Querstein' } as DesignElement;
    const alone = outerMeasure(plan([stele('720', '1150', at('90', '0', '0', '90'))]))!, both = outerMeasure(plan([stele('720', '1150', at('90', '0', '0', '90')), border]))!;
    expect(alone.rise).toEqual({ x: alone.x0, y0: alone.y0, y1: alone.y1 });
    // The stone keeps its place in the picture, the width line belongs to the nearer surround.
    expect(both).toMatchObject({ width: 900, height: 1190 }); expect(both.rise.x).toBeCloseTo(alone.rise.x); expect(both.rise.y0).toBeCloseTo(alone.y0); expect(both.x0).toBeLessThan(both.rise.x);
  });
  it('übernimmt eine über die Planbefehle geänderte Variante', () => {
    const open = plan([stele('800', '1200')]), other = applyOperations(open, [{ type: 'set_stone_spec', elementId: 'stele', materialSpecVersionId: 'nero' } as any]);
    expect(texts(variantDifferences(open, other, names, 'mm'))).toEqual(['Stele: Stein: Nero Assoluto statt offen']);
  });
});
