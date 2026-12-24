import { edgeProfile, layingPatternLabel, surfaceFinishLabel, type Contour, type DesignElement, type DesignSnapshot } from '@schubert/contracts';
import { calculateBOM, contourBounds, lengthLabel, measurementIds, measureValue, rectangularRoomSize, roomClearPoints, sharedRoomHeightMeasureId, workshopList, worldPoint, type LengthUnit, type PlanCard, validateDesign } from '@schubert/geometry';
import { groupStudioIssues } from './issues.ts';

/**
 * What changes when the other variant is taken, told as short sentences a customer understands as well. The list only
 * reads both saved plans; nothing here is calculated for production.
 */
export type DifferenceRow = { text: string; /** Both values behind the sentence, with their unit. */ values?: string };
export type PartDifference = { id: string; part: string; /** False for a part that only the other variant has. */ here: boolean; rows: DifferenceRow[] };
export type CompareNames = { stone: (id: string) => string | null; product: (id: string) => string | null; font: (id: string) => string | null };
type Element<K extends DesignElement['kind']> = Extract<DesignElement, { kind: K }>;
type Size = { name: string; more: string; less: string; value: number | null };
type Box = { min: number[]; max: number[] };

const unset = (id: string | null | undefined) => !id || id.startsWith('unassigned');
const named = (id: string | null | undefined, read: (id: string) => string | null) => unset(id) ? 'offen' : read(id!) ?? 'ohne Namen';
const plain = (label: string) => label.replace(/ · [\d.,]+ × .*$/, '');
const quoted = (text: string) => { const line = text.replace(/\s*\n\s*/g, ' / ').trim(); return line ? `„${line.length > 70 ? line.slice(0, 68).trimEnd() + ' …' : line}“` : 'leer'; };
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const measured = (snapshot: DesignSnapshot, id: string | null | undefined) => { const value = id ? measureValue(snapshot, id) : null; return value === null ? null : Number(value); };

const contourOf = (element: DesignElement): Contour | null => element.kind === 'stone_piece' ? element.finishedContour : element.kind === 'catalog_object' ? element.footprint : 'contour' in element ? element.contour : null;
const thicknessOf = (snapshot: DesignSnapshot, element: DesignElement) => element.kind === 'stone_piece' ? -(measured(snapshot, element.thicknessMeasureId) ?? 0) : element.kind === 'catalog_object' ? measured(snapshot, element.heightMeasureId) ?? 0 : element.kind === 'grave_border' ? measured(snapshot, element.heightMeasureId) ?? 0 : 0;
const point = (snapshot: DesignSnapshot, id: string, x = 0, y = 0, z = 0) => { const p = worldPoint(snapshot, id, { xMm: String(x), yMm: String(y), zMm: String(z) }); return [Number(p.xMm), Number(p.yMm), Number(p.zMm)]; };
/** Reach of a part in the plan: x to the right, y to the back, z upwards. */
function reach(snapshot: DesignSnapshot, element: DesignElement): Box | null {
  const contour = contourOf(element); if (!contour || element.kind === 'machining') return null;
  const box = contourBounds(contour), depth = thicknessOf(snapshot, element), corners = [box.minX, box.maxX].flatMap(x => [box.minY, box.maxY].flatMap(y => [0, depth].map(z => point(snapshot, element.id, Number(x), Number(y), z))));
  return { min: [0, 1, 2].map(axis => Math.min(...corners.map(p => p[axis]!))), max: [0, 1, 2].map(axis => Math.max(...corners.map(p => p[axis]!))) };
}
const upright = (snapshot: DesignSnapshot, element: DesignElement) => { try { const zero = point(snapshot, element.id), up = point(snapshot, element.id, 0, 1000); return Math.abs(up[2]! - zero[2]!) > 700; } catch { return false; } };

function sizes(snapshot: DesignSnapshot, element: DesignElement): Size[] {
  const width = (value: number | null): Size => ({ name: 'Breite', more: 'breiter', less: 'schmaler', value }), high = (value: number | null): Size => ({ name: 'Höhe', more: 'höher', less: 'niedriger', value }), deep = (value: number | null): Size => ({ name: 'Tiefe', more: 'tiefer', less: 'weniger tief', value }), thick = (value: number | null): Size => ({ name: 'Stärke', more: 'stärker', less: 'dünner', value });
  if (element.kind === 'room') { const size = rectangularRoomSize(snapshot, element.id), height = sharedRoomHeightMeasureId(snapshot, element.id); return [width(size ? Number(size.widthMm) : null), deep(size ? Number(size.depthMm) : null), high(measured(snapshot, height))]; }
  if (element.kind === 'wall') { const a = point(snapshot, element.startNodeId), b = point(snapshot, element.endNodeId); return [{ name: 'Länge', more: 'länger', less: 'kürzer', value: Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!) }, high(measured(snapshot, element.heightMeasureId)), thick(measured(snapshot, element.coreThicknessMeasureId))]; }
  if (element.kind === 'opening') return [width(measured(snapshot, element.widthMeasureId)), high(measured(snapshot, element.heightMeasureId)), { name: 'Brüstung', more: 'mehr Brüstung', less: 'weniger Brüstung', value: measured(snapshot, element.sillHeightMeasureId) }];
  if (element.kind === 'inscription') return [{ name: 'Schrifthöhe', more: 'größere Schrift', less: 'kleinere Schrift', value: measured(snapshot, element.requestedHeightMeasureId) }, { name: 'Breite', more: 'mehr Platz in der Breite', less: 'weniger Platz in der Breite', value: measured(snapshot, element.requestedMaxWidthMeasureId) }, { name: 'Zeilenabstand', more: 'mehr Zeilenabstand', less: 'weniger Zeilenabstand', value: measured(snapshot, element.lineGapMeasureId) }];
  const contour = contourOf(element); if (!contour) return [];
  const box = contourBounds(contour), first = width(Number(box.width)), second = upright(snapshot, element) ? high(Number(box.height)) : deep(Number(box.height));
  if (element.kind === 'stone_piece') return [first, second, thick(measured(snapshot, element.thicknessMeasureId))];
  if (element.kind === 'grave_border') return [first, { name: 'Länge', more: 'länger', less: 'kürzer', value: Number(box.height) }, high(measured(snapshot, element.heightMeasureId)), { name: 'Randbreite', more: 'breiterer Rand', less: 'schmalerer Rand', value: measured(snapshot, element.widthMeasureId) }];
  if (element.kind === 'catalog_object') return [first, second, high(measured(snapshot, element.heightMeasureId))];
  if (element.kind === 'machining') return [first, second, { name: 'Bearbeitungstiefe', more: 'tiefer gearbeitet', less: 'weniger tief gearbeitet', value: measured(snapshot, element.depthMeasureId) }];
  return [first, second];
}
/** Edges by their kind: a rounded top against a straight one is another shape, a wider rounded top is not. */
const shapeOf = (contour: Contour | null) => contour ? [contour.outer.map(edge => edge.kind).join(), contour.holes.length, contour.islands?.length ?? 0].join('|') : '';
const layersOf = (element: DesignElement) => 'layers' in element ? element.layers : element.kind === 'room' ? element.floorLayers : [];

/** A new or a dropped inscription is told with its words. */
const wording = (element: DesignElement) => element.kind === 'inscription' && element.exactText.trim() ? `: ${quoted(element.exactText)}` : '';
/** Everything that has no measure and no name of its own, still said by what it is about. */
const leftovers: Record<string, string> = { accuracy: 'Herstellermaße anders belegt', connectionElementIds: 'Andere Anschlüsse', clearanceElementIds: 'Andere Freiflächen', displayShape: 'Anders dargestellt', glyphPlacements: 'Buchstaben anders gesetzt', referenceAssetVersionIds: 'Andere Bildvorlage der Schrift', previewFontKey: 'Andere Leseschrift im Plan', finishSpecVersionId: 'Anderes Oberflächenblatt', substrateVersionId: 'Anderer Untergrund', layingDirectionDeg: 'Andere Verlegerichtung', movementJointElementIds: 'Andere Bewegungsfugen', face: 'Auf der anderen Seite gearbeitet', miter: 'Andere Gehrung', confirmedFasteningAssetVersionId: 'Andere Befestigung', recessSide: 'Nische auf der anderen Seite', joinStyle: 'Ecken anders verbunden', floorId: 'In einem anderen Geschoss', connectionType: 'Anderer Anschluss', specificationVersionId: 'Anderes Datenblatt', category: 'Andere Art von Hinweis' };
function rowsFor(open: DesignSnapshot, now: DesignElement, other: DesignSnapshot, then: DesignElement, names: CompareNames, unit: LengthUnit): DifferenceRow[] {
  const rows: DifferenceRow[] = [], length = (value: number) => lengthLabel(String(Math.round(value * 100) / 100), unit), put = (text: string, values?: string) => rows.push(values ? { text, values } : { text });
  const instead = (label: string, next: string, before: string) => { if (next !== before) put(`${label}: ${next} statt ${before}`); };
  if (then.kind !== now.kind) return [{ text: 'Durch ein anderes Bauteil ersetzt' }];
  const before = sizes(open, now), after = sizes(other, then);
  after.forEach((size, i) => {
    const old = before[i]; if (!old) return;
    if (size.value === null || old.value === null) { if (size.value !== old.value) put(`${size.name}: ${size.value === null ? 'offen' : length(size.value) + ' ' + unit} statt ${old.value === null ? 'offen' : length(old.value) + ' ' + unit}`); return; }
    const change = size.value - old.value; if (Math.abs(change) < .05) return;
    put(`${length(Math.abs(change))} ${unit} ${change > 0 ? size.more : size.less}`, `${length(size.value)} statt ${length(old.value)} ${unit}`);
  });
  const sized = rows.length > 0, contourNow = contourOf(now), contourThen = contourOf(then);
  if (shapeOf(contourNow) !== shapeOf(contourThen) || !sized && !same(contourNow, contourThen)) put('Andere Form');
  // A part that only grows keeps one edge or its middle in place; it has moved when both edges went the same way.
  const from = reach(open, now), to = reach(other, then);
  if (from && to) {
    const parent = now.parentId && now.parentId === then.parentId && open.elements.some(e => e.id === now.parentId && e.kind === 'group') && other.elements.some(e => e.id === now.parentId && e.kind === 'group') ? now.parentId : null, carried = parent ? point(other, parent).map((value, axis) => value - point(open, parent)[axis]!) : [0, 0, 0];
    const words = open.kind === 'memorial' ? [['weiter rechts', 'weiter links'], ['weiter hinten', 'weiter vorn'], ['höher gesetzt', 'tiefer gesetzt']] : [['weiter rechts', 'weiter links'], ['weiter oben im Plan', 'weiter unten im Plan'], ['höher gesetzt', 'tiefer gesetzt']];
    for (const axis of [0, 1, 2]) { const low = to.min[axis]! - from.min[axis]! - carried[axis]!, high = to.max[axis]! - from.max[axis]! - carried[axis]!; if (low * high <= 0) continue; const shift = Math.min(Math.abs(low), Math.abs(high)); if (shift >= .5) put(`${length(shift)} ${unit} ${words[axis]![low > 0 ? 0 : 1]}`); }
  } else if (now.kind === 'group' && then.kind === 'group' || now.kind === 'node' && then.kind === 'node') { const a = point(open, now.id), b = point(other, then.id), shift = Math.hypot(...b.map((value, axis) => value - a[axis]!)); if (shift >= .5) put(`${length(shift)} ${unit} versetzt`); }
  else if (now.kind === 'wall' && then.kind === 'wall') { const shift = Math.min(...([[now.startNodeId, then.startNodeId], [now.endNodeId, then.endNodeId]] as const).map(([a, b]) => { const p = point(open, a), q = point(other, b); return Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!); })); if (shift >= .5) put(`${length(shift)} ${unit} versetzt`); }
  if ('transform' in now && 'transform' in then && !same(now.transform.rotationDeg, then.transform.rotationDeg) && upright(open, now) === upright(other, then)) put('Anders gedreht');
  if (now.kind === 'opening' && then.kind === 'opening') { const a = measured(open, now.offsetAlongWallMeasureId), b = measured(other, then.offsetAlongWallMeasureId); if (a !== null && b !== null && Math.abs(a - b) >= .5) put(`${length(Math.abs(b - a))} ${unit} an der Wand verschoben`); if (now.wallId !== then.wallId) put('In einer anderen Wand'); if (now.hingeSide !== then.hingeSide || now.openingDirection !== then.openingDirection) put('Geht anders auf'); }

  if ('materialSpecVersionId' in now && 'materialSpecVersionId' in then) instead(now.kind === 'inscription' ? 'Werkstoff der Schrift' : 'Stein', named(then.materialSpecVersionId, names.stone), named(now.materialSpecVersionId, names.stone));
  if (now.kind === 'stone_piece' && then.kind === 'stone_piece') {
    const finish = (key: string | null | undefined) => surfaceFinishLabel(key)?.toLowerCase() ?? 'offen';
    instead('Oberfläche', finish(then.surfaceFinish), finish(now.surfaceFinish)); instead('Seiten', finish(then.sideFinish), finish(now.sideFinish)); instead('Rückseite', finish(then.backFinish), finish(now.backFinish));
    if (!same(now.edgeProfiles?.length ? now.edgeProfiles : null, then.edgeProfiles?.length ? then.edgeProfiles : null) || !same(now.edgeTreatments, then.edgeTreatments)) { const list = (element: Element<'stone_piece'>) => [...new Set((element.edgeProfiles ?? []).map(use => edgeProfile(use.profile)?.label).filter(Boolean))].join(', '), next = list(then), old = list(now); put(next === old ? 'Kanten anders bearbeitet' : `Kanten: ${next || 'ohne Profil'} statt ${old || 'ohne Profil'}`); }
    if (!same(now.grainDirectionDeg, then.grainDirectionDeg)) put('Maserung läuft anders'); if (!same(now.slabPlacement, then.slabPlacement)) put('Anderer Ausschnitt der Platte'); if (now.stockItemId !== then.stockItemId) put('Andere Rohplatte'); if (now.purpose !== then.purpose) put('Andere Verwendung');
  }
  if (now.kind === 'catalog_object' && then.kind === 'catalog_object') { instead('Produkt', named(then.productVariantVersionId, names.product), named(now.productVariantVersionId, names.product)); if ((now.displayColor ?? null) !== (then.displayColor ?? null)) put('Andere Farbe'); if (now.assetVersionId !== then.assetVersionId) put('Andere Herstellerdatei'); }
  if (now.kind === 'inscription' && then.kind === 'inscription') {
    if (now.exactText !== then.exactText) put(`Wortlaut: ${quoted(then.exactText)} statt ${quoted(now.exactText)}`);
    instead('Schrift', named(then.fontVariantVersionId, names.font), named(now.fontVariantVersionId, names.font));
    if ((now.previewColor ?? null) !== (then.previewColor ?? null)) put('Andere Schriftfarbe'); if (!same(now.originUV, then.originUV) || now.alignment !== then.alignment || now.rotationDeg !== then.rotationDeg || now.surfaceElementId !== then.surfaceElementId) put('Steht an einer anderen Stelle');
    if (now.supplyForm !== then.supplyForm || (now.previewFinish ?? null) !== (then.previewFinish ?? null) || now.materialArticleReference !== then.materialArticleReference) put('Andere Ausführung der Schrift');
  }
  if (now.kind === 'technical_note' && then.kind === 'technical_note' && now.text !== then.text) put(`Hinweis: ${quoted(then.text)} statt ${quoted(now.text)}`);
  const stack = layersOf(now), nextStack = layersOf(then);
  if (stack.length || nextStack.length) {
    const top = (list: typeof stack) => named(list.at(-1)?.materialSpecVersionId, names.stone), next = top(nextStack), old = top(stack); instead('Belag', next, old);
    if (next === old && !same(stack.map(layer => [layer.materialSpecVersionId, layer.surfaceFinish ?? null, layer.side]), nextStack.map(layer => [layer.materialSpecVersionId, layer.surfaceFinish ?? null, layer.side]))) put('Anderer Aufbau');
    const total = (snapshot: DesignSnapshot, list: typeof stack) => list.reduce((sum, layer) => sum + (measured(snapshot, layer.thicknessMeasureId) ?? 0), 0), change = total(other, nextStack) - total(open, stack); if (Math.abs(change) >= .05) put(`Aufbau ${length(Math.abs(change))} ${unit} ${change > 0 ? 'dicker' : 'dünner'}`);
  }
  if ('tileLayout' in now && 'tileLayout' in then && !same(now.tileLayout, then.tileLayout)) { const words = (layout: typeof now.tileLayout) => layout ? `${length(Number(layout.lengthMm))} × ${length(Number(layout.widthMm))} ${unit}, ${layingPatternLabel(layout.pattern)}` : 'offen', next = words(then.tileLayout), old = words(now.tileLayout); put(next === old ? 'Platten anders verlegt' : `Platten: ${next} statt ${old}`); }
  if (now.kind === 'room' && then.kind === 'room' && !same(now.ceilingSlopes ?? [], then.ceilingSlopes ?? [])) put('Andere Dachschräge');
  if (now.phase !== then.phase) { const words = { planned: 'neu geplant', existing: 'Bestand', demolition: 'Rückbau' }; put(`${words[then.phase][0]!.toUpperCase() + words[then.phase].slice(1)} statt ${words[now.phase]}`); }
  if (plain(now.label) !== plain(then.label)) put(`Heißt „${plain(then.label)}“`);
  const confirmed = (snapshot: DesignSnapshot, element: DesignElement) => measurementIds(element).filter(id => snapshot.measurements[id]?.reviewStatus !== undefined && snapshot.measurements[id]!.reviewStatus !== 'unreviewed').length, checked = confirmed(other, then) - confirmed(open, now); if (checked) put(checked > 0 ? 'Mehr Maße bestätigt' : 'Weniger Maße bestätigt');
  if (!same(now.sourceEvidenceVersionIds, then.sourceEvidenceVersionIds)) put('Andere Unterlage hinterlegt');
  const values = (snapshot: DesignSnapshot, element: DesignElement) => measurementIds(element).map(id => snapshot.measurements[id]?.valueMm ?? null);
  if (now.locked !== then.locked) put(then.locked ? 'Gegen Ändern gesperrt' : 'Nicht mehr gesperrt');
  const rest = Object.keys({ ...now, ...then }).filter(key => key in leftovers && !same((now as any)[key], (then as any)[key])); for (const text of new Set(rest.map(key => leftovers[key]!))) put(text);
  if (!rows.length && (!same({ ...now, label: '' }, { ...then, label: '' }) || !same(values(open, now), values(other, then)))) put('Einzelheiten der Ausführung geändert');
  return rows;
}

/** Order of the list: what the plan is about first, then its company, technical helpers last. */
const weight = (element: DesignElement) => element.kind === 'stone_piece' ? element.purpose === 'memorial' ? 0 : 1 : ({ room: 0, inscription: 2, grave_border: 2, surface: 2, catalog_object: 3, wall: 4, opening: 4, machining: 5 } as Record<string, number>)[element.kind] ?? 6;
export function variantDifferences(open: DesignSnapshot, other: DesignSnapshot, names: CompareNames, unit: LengthUnit): PartDifference[] {
  const before = new Map(open.elements.map(element => [element.id, element])), walls = new Set([...open.elements, ...other.elements].flatMap(element => element.kind === 'wall' ? [element.startNodeId, element.endNodeId] : [])), result: (PartDifference & { order: number })[] = [];
  // The corners of walls are told by the walls themselves, a measure line by the part it stands at.
  const told = (element: DesignElement) => !(element.kind === 'node' && walls.has(element.id)) && !(element.kind === 'dimension' && element.refs.some(ref => ref.elementId !== element.id && (open.elements.some(e => e.id === ref.elementId) || other.elements.some(e => e.id === ref.elementId))));
  const all = new Map([...open.elements, ...other.elements].map(element => [element.id, element]));
  /** A group that comes or goes as a whole stands for its stones; only the words of an inscription are still told. */
  const inWholeGroup = (element: DesignElement, elsewhere: DesignSnapshot) => {
    if (element.kind === 'inscription') return false;
    const there = new Set(elsewhere.elements.map(e => e.id)), seen = new Set<string>();
    for (let parent = all.get(element.parentId ?? ''); parent && !seen.has(parent.id); parent = all.get(parent.parentId ?? '')) { if (parent.kind === 'group' && !there.has(parent.id)) return true; seen.add(parent.id); }
    return false;
  };
  /** A hole belongs to its stone and a measure line to its part: their sentences stand under that name. */
  const home = (element: DesignElement): DesignElement => { const host = 'hostElementId' in element && element.hostElementId ? all.get(element.hostElementId) : undefined; return host ?? element; };
  const add = (element: DesignElement, rows: DifferenceRow[], here: boolean, late: number) => {
    const owner = home(element), hosted = owner !== element, told = hosted ? rows.map(row => ({ ...row, text: `${plain(element.label)}: ${row.text}` })) : rows, name = plain(owner.label);
    // A group and its only stone often carry the same name; for the reader that is one part.
    const known = result.find(part => part.id === owner.id || part.part === name && (all.get(part.id)?.parentId === owner.id || owner.parentId === part.id)); if (known) { known.rows.push(...told.filter(row => !known.rows.some(old => old.text === row.text))); return; }
    result.push({ id: owner.id, part: name, here: hosted ? open.elements.some(e => e.id === owner.id) : here, rows: told, order: weight(owner) + (hosted ? 0 : late) });
  };
  for (const then of other.elements) {
    const now = before.get(then.id); before.delete(then.id); if (!told(then) || !now && inWholeGroup(then, open)) continue;
    const rows = now ? rowsFor(open, now, other, then, names, unit) : [{ text: 'Kommt dazu' + wording(then) }];
    if (rows.length) add(then, rows, !!now, now ? 0 : 10);
  }
  for (const now of before.values()) if (told(now) && !inWholeGroup(now, other)) add(now, [{ text: 'Entfällt' + wording(now) }], true, 20);
  return result.sort((a, b) => a.order - b.order).map(({ order: _order, ...part }) => part);
}

export type CompareFigures = { changed: { name: string; text: string; values: string }[]; /** What both have in common, ready to be read as one sentence. */ same: string[] };
const number = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
/** The sums of both plans: what differs with its difference, the rest in one line. An unknown value stays „offen“ and is never estimated. */
export function variantFigures(open: DesignSnapshot, other: DesignSnapshot, materials: any[]): CompareFigures {
  const byId = Object.fromEntries(materials.map(material => [material.id, material])), sides = [open, other].map(snapshot => ({ bom: calculateBOM(snapshot), work: workshopList(snapshot, byId), open: groupStudioIssues(snapshot, validateDesign(snapshot), validateDesign(snapshot, { forRelease: true })).flatMap(group => group.items).filter(item => item.gate !== 'note').length })), result: CompareFigures = { changed: [], same: [] };
  type Side = (typeof sides)[number];
  const row = (name: string, unit: string, read: (side: Side) => number | null, equal: (value: number | null) => string, about = '') => {
    const [a, b] = sides.map(side => { const value = read(side); return value === null ? null : Math.round(value * 100) / 100; }) as [number | null, number | null], words = (value: number | null) => value === null ? 'offen' : number.format(value), tail = unit ? ' ' + unit : '';
    if (a === b) { result.same.push(equal(a)); return; }
    result.changed.push({ name, text: a === null ? 'Jetzt bekannt' : b === null ? 'Noch offen' : `${about}${number.format(Math.round(Math.abs(b - a) * 100) / 100)}${tail} ${b > a ? 'mehr' : 'weniger'}`, values: a === null ? `${words(b)}${tail} statt offen` : b === null ? `offen statt ${words(a)}${tail}` : `${words(b)} statt ${words(a)}${tail}` });
  };
  const count = (one: string, many: string, none = many) => (value: number | null) => value ? `${number.format(value)} ${value === 1 ? one : many}` : `keine ${none}`, estimated = sides.some(side => side.work.estimatedDensity) ? 'ca. ' : '';
  row('Gewicht', 'kg', side => side.work.rows.length && !side.work.withoutWeight ? Math.round(Number(side.work.weightKg)) : null, value => value === null ? 'Gewicht noch offen' : `${estimated}${number.format(value)} kg`, estimated);
  row('Steinfläche', 'm²', side => Number(side.bom.totals.stoneNetAreaM2), value => value ? `${number.format(value)} m² Stein` : 'keine Steinfläche');
  row('Bearbeitete Kante', 'm', side => Number(side.bom.totals.treatedEdgeLengthM), value => value ? `${number.format(value)} m bearbeitete Kante` : 'keine bearbeitete Kante');
  row('Bauteile', '', side => Number(side.bom.totals.pieces), count('Bauteil', 'Bauteile'));
  row('Produkte', '', side => side.bom.lines.filter(line => line.category === 'Katalogartikel').length, count('Produkt', 'Produkte'));
  row('Offene Punkte', '', side => side.open, count('offener Punkt', 'offene Punkte', 'offenen Punkte'));
  return result;
}

export type Section = { x: number; y: number; w: number; h: number };
/** One scale for both pictures. Memorials stand on one ground line, each in the middle; rooms keep their place in the plan. */
export function sharedSections(cards: [PlanCard, PlanCard], width: number, height: number, margin: { side: number; top: number; bottom: number }): [Section, Section] {
  const [a, b] = cards.map(card => card.box) as [PlanCard['box'], PlanCard['box']], front = cards[0].view === 'front';
  const minX = Math.min(a[0], b[0]), minY = Math.min(a[1], b[1]), wide = front ? Math.max(a[2], b[2]) : Math.max(a[0] + a[2], b[0] + b[2]) - minX, tall = front ? Math.max(a[3], b[3]) : Math.max(a[1] + a[3], b[1] + b[3]) - minY;
  const perPixel = Math.max(wide / Math.max(40, width - margin.side * 2), tall / Math.max(40, height - margin.top - margin.bottom)), w = width * perPixel, h = height * perPixel;
  if (!front) { const section = { x: minX + wide / 2 - w / 2, y: minY + tall / 2 - (h + (margin.top - margin.bottom) * perPixel) / 2, w, h }; return [section, section]; }
  return cards.map(({ box }) => ({ x: box[0] + box[2] / 2 - w / 2, y: box[1] + box[3] + margin.bottom * perPixel - h, w, h })) as [Section, Section];
}

export type OuterMeasure = { x0: number; x1: number; y0: number; y1: number; width: number; height: number; /** Where the height line stands: beside the tallest stone, at its own depth. */ rise: { x: number; y0: number; y1: number } };
/** Overall width and height in the coordinates of the plan picture, for the two measure lines beside it. */
export function outerMeasure(snapshot: DesignSnapshot): OuterMeasure | null {
  try {
    if (snapshot.kind !== 'memorial') {
      const points = snapshot.elements.flatMap(element => element.kind === 'room' && element.phase !== 'demolition' ? roomClearPoints(snapshot, element.id) ?? [] : []); if (points.length < 3) return null;
      const xs = points.map(p => Number(p.xMm)), ys = points.map(p => -Number(p.yMm)), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); return { x0, x1, y0, y1, width: x1 - x0, height: y1 - y0, rise: { x: x0, y0, y1 } };
    }
    const boxes = snapshot.elements.flatMap(element => element.kind === 'stone_piece' && element.phase !== 'demolition' ? [reach(snapshot, element)!] : []); if (!boxes.length) return null;
    const low = (axis: number) => Math.min(...boxes.map(box => box.min[axis]!)), high = (axis: number) => Math.max(...boxes.map(box => box.max[axis]!)), front = low(1);
    // The picture looks from the front with the depth receding to the upper right (see plan-picture.ts); its front edge is the nearest one.
    const x = (value: number, depth = front) => value + .3 * depth, y = (value: number, depth = front) => -(value + .17 * depth);
    // A surround lies before the stone. The height belongs to the stone behind it, together with the Sockel at the same depth.
    const tallest = boxes.reduce((a, b) => b.max[2]! > a.max[2]! ? b : a), standing = boxes.filter(box => box.min[1]! < tallest.max[1]! - 1 && box.max[1]! > tallest.min[1]! + 1), base = Math.min(...standing.map(box => box.min[1]!));
    const rise = { x: x(Math.min(...standing.map(box => box.min[0]!)), base), y0: y(high(2), base), y1: y(low(2), base) };
    return { x0: x(low(0)), x1: x(high(0)), y0: y(high(2)), y1: y(low(2)), width: high(0) - low(0), height: high(2) - low(2), rise };
  } catch { return null; }
}
