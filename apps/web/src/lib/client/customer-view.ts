import {surfaceFinish, type DesignSnapshot} from '@schubert/contracts';
import {contourBounds, measureValue} from '@schubert/geometry';
import type {Row} from './types.ts';

/** What customers read about their plan, in the portal and behind a customer link. */
export type PlanPart = {id: string; label: string; count: number; stone: string; finish: string | null; size: string | null; material: Row | null; surface: string | null};
export type Lettering = {id: string; lines: string[]};

const measure = (value: string | number | null | undefined) => value ? Number(value).toLocaleString('de-DE', {maximumFractionDigits: 1}) : null;
const plain = (name: unknown) => String(name ?? '').trim();
/** The measures an office writes into a part's name appear only where they are agreed to be shown. */
const called = (label: unknown) => plain(label).replace(/\s*·\s*\d[\d.,]*\s*×.*$/, '') || 'Naturstein';

/** Equal parts appear once with their number, in the words of the plan. */
export function planParts(snapshot: DesignSnapshot | undefined, materials: Row[], sizes = false): PlanPart[] {
  const parts: PlanPart[] = [], named = (id?: string | null) => materials.find(item => item.id === id) ?? null;
  const put = (part: Omit<PlanPart, 'count'>) => { const same = parts.find(other => other.label === part.label && other.stone === part.stone && other.finish === part.finish && other.size === part.size); if (same) same.count += 1; else parts.push({...part, count: 1}); };
  for (const element of snapshot?.elements ?? []) {
    if (element.kind === 'stone_piece') {
      const box = contourBounds(element.finishedContour), material = named(element.materialSpecVersionId), all = [measure(box.width), measure(box.height), measure(measureValue(snapshot!, element.thicknessMeasureId))];
      put({id: element.id, label: called(element.label), material, stone: plain(material?.name) || 'Naturstein', surface: element.surfaceFinish ?? null, finish: surfaceFinish(element.surfaceFinish)?.label ?? null, size: sizes && all.every(Boolean) ? `${all.join(' × ')} mm` : null});
    } else if (element.kind === 'grave_border') {
      const material = named(element.materialSpecVersionId);
      put({id: element.id, label: called(element.label), material, stone: plain(material?.name) || 'Naturstein', surface: null, finish: null, size: null});
    } else if (element.kind === 'surface' || element.kind === 'room') {
      const layer = (element.kind === 'room' ? element.floorLayers : element.layers).at(-1), material = named(layer?.materialSpecVersionId), tile = element.tileLayout;
      if (layer && material) put({id: element.id + layer.id, label: element.kind === 'room' ? 'Bodenbelag' : 'Belag', material, stone: plain(material.name), surface: layer.surfaceFinish ?? null, finish: surfaceFinish(layer.surfaceFinish)?.label ?? null, size: sizes && tile ? `${measure(tile.lengthMm)} × ${measure(tile.widthMm)} mm` : null});
    }
  }
  return parts;
}

/** Furniture and fittings by name; a customer link shows them as plain shapes. */
export const planObjects = (snapshot: DesignSnapshot | undefined): string[] => [...new Set((snapshot?.elements ?? []).filter(element => element.kind === 'catalog_object').map(element => plain(element.label)).filter(Boolean))];

/** Every line on its own, so that a name or a date can be checked without searching for it. */
export const letteringLines = (text: string): string[] => text.replace(/\r\n?/g, '\n').split('\n').map(line => line.trimEnd()).filter((line, index, all) => line || index > 0 && index < all.length - 1);
export const planLettering = (snapshot: DesignSnapshot | undefined): Lettering[] => (snapshot?.elements ?? []).flatMap(element => element.kind === 'inscription' ? [{id: element.id, lines: letteringLines(element.exactText)}] : []).filter(text => text.lines.length);
/** What is ticked off: single lines, and whole texts once there are many of them. */
export function letteringChecks(texts: Lettering[]): {id: string; lines: string[]}[] {
  const lines = texts.flatMap(text => text.lines.map((line, index) => ({id: `${text.id}-${index}`, lines: [line]}))).filter(item => item.lines[0]);
  return lines.length <= 8 ? lines : texts;
}

const dayFormat = new Intl.DateTimeFormat('de-DE', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Berlin'});
export const longDay = (value: unknown): string => { const date = new Date(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T12:00:00Z' : value as string | Date); return value && Number.isFinite(date.getTime()) ? dayFormat.format(date) : ''; };
const clockFormat = new Intl.DateTimeFormat('de-DE', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin'});
/** „24. Dezember 2026, 14:05 Uhr“: the way a customer reads it, without seconds. */
export const longMoment = (value: unknown): string => { const day = longDay(value); return day ? `${day}, ${clockFormat.format(new Date(value as string | Date))} Uhr` : ''; };

const kindNames: Record<string, string> = {quote: 'Angebot', invoice: 'Rechnung', design: 'Entwurf', document: 'Unterlage', delivery: 'Lieferung', acceptance: 'Abnahme'};
/** „Entwurf 2“, „Angebot A-2026-014“, or the title of a plain file. */
export function publicationName(item: Row): string {
  const kind = kindNames[item.entity_type] ?? 'Unterlage';
  if (item.entity_type === 'design') return [kind, item.revision].filter(Boolean).join(' ');
  return item.number ? `${kind} ${item.number}` : plain(item.title) || kind;
}

export type StepKind = 'inscription' | 'design' | 'quote_acceptance' | 'delivery' | 'acceptance';
export type Step = {kind: StepKind; item: Row};
const order: StepKind[] = ['inscription', 'design', 'quote_acceptance', 'delivery', 'acceptance'];
/** What a customer can decide now. A plan with a newer stand is no longer put up for approval. */
export const openSteps = (publications: Row[]): Step[] => order.flatMap(kind => publications.filter(item => !item.superseded && item.allowed_actions?.includes(kind)).map(item => ({kind, item})));

export type InvoiceStand = {state: 'open' | 'part' | 'paid' | 'carried' | 'corrected' | 'credit'; rest: unknown};
/** What a shared invoice still asks of the customer. `rest` is the amount to pay; null means nothing, or a part payment whose rest is not known. */
export function invoiceStand(item: Row): InvoiceStand {
  const total = item.payable_total ?? item.gross_total, open = item.open_amount ?? null;
  // Carried over first: the final invoice asks for this amount, so it must not be asked for here as well.
  if (item.payment_status === 'transferred') return {state: 'carried', rest: null};
  if (Number(total) < 0) return {state: 'credit', rest: null};
  if (item.payment_status === 'paid') return {state: 'paid', rest: null};
  if (open !== null && !(Number(open) > 0)) return {state: 'corrected', rest: null};
  return item.payment_status === 'partially_paid' || open !== null && Number(open) < Number(total) ? {state: 'part', rest: open} : {state: 'open', rest: open ?? total};
}
/** The line under a shared invoice. */
export function invoiceNote(item: Row, money: (value: unknown) => string): string {
  const {state, rest} = invoiceStand(item), until = item.due_date ? `zahlbar bis zum ${longDay(item.due_date)}` : '';
  if (state === 'carried') return 'In der Schlussrechnung berücksichtigt, hier ist nichts mehr zu zahlen.';
  if (state === 'corrected') return 'Berichtigt, hier ist nichts mehr zu zahlen.';
  if (state === 'credit') return item.payment_status === 'paid' ? 'Erledigt' : 'Dieser Betrag ist zu Ihren Gunsten.';
  if (state === 'paid') return 'Bezahlt';
  if (state === 'part') return rest === null ? `Teilweise bezahlt${until ? `, der Rest ist ${until}` : ''}` : [`Rest von ${money(item.payable_total ?? item.gross_total)}`, until].filter(Boolean).join(', ');
  return until ? until[0]!.toUpperCase() + until.slice(1) : '';
}

const joined = (words: string[]) => words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} und ${words.at(-1)}`;
/** One or two sentences at the top that say what is waiting, or that nothing is. */
export function openingLine(publications: Row[], money: (value: unknown) => string): string {
  const steps = openSteps(publications), has = (kind: StepKind) => steps.some(step => step.kind === kind), said: string[] = [];
  const ready = [...(has('inscription') || has('design') ? ['Ihr Entwurf'] : []), ...(has('quote_acceptance') ? ['Ihr Angebot'] : [])];
  if (ready.length) said.push(`${joined(ready)} ${ready.length > 1 ? 'liegen' : 'liegt'} bereit.`);
  if (has('inscription') && has('design')) said.push('Bitte prüfen Sie die Inschrift und geben Sie die Gestaltung frei.');
  else if (has('inscription')) said.push('Bitte prüfen Sie noch die Inschrift.');
  else if (has('design')) said.push(steps.some(step => step.kind === 'design' && step.item.declared?.some((row: Row) => row.kind === 'inscription')) ? 'Die Inschrift ist bestätigt, jetzt fehlt nur noch Ihre Freigabe der Gestaltung.'
    : ready.length > 1 ? 'Gefällt Ihnen der Entwurf, geben Sie ihn hier frei.' : 'Gefällt er Ihnen, geben Sie ihn hier frei.');
  if (!said.length && has('delivery')) said.push('Bitte bestätigen Sie, dass die Lieferung angekommen ist.');
  if (!said.length && has('acceptance')) said.push('Die Arbeit ist fertig. Bitte bestätigen Sie die Abnahme.');
  const due = publications.filter(item => item.entity_type === 'invoice' && ['open', 'part'].includes(invoiceStand(item).state));
  if (!said.length && due.length === 1) {
    const {state, rest} = invoiceStand(due[0]!), until = due[0]!.due_date ? `zahlbar bis zum ${longDay(due[0]!.due_date)}` : '';
    said.push(state === 'part' && rest === null ? `Eine Rechnung ist erst teilweise bezahlt${until ? `, der Rest ist ${until}` : ''}.` : `${state === 'part' ? `Von einer Rechnung sind noch ${money(rest)}` : `Eine Rechnung über ${money(rest)} ist`} offen${until ? `, ${until}` : ''}.`);
  }
  if (!said.length && due.length > 1) said.push(`${due.length} Rechnungen sind offen.`);
  if (said.length) return said.join(' ');
  return publications.length ? 'Zurzeit müssen Sie nichts entscheiden. Hier finden Sie alles zu Ihrem Vorhaben.' : 'Sobald etwas für Sie bereitliegt, steht es hier.';
}

export type PlanChoice = {id: string; name: string; item: Row; earlier: Row[]};
/** The newest stand of each proposal. Two proposals stand side by side, older stands follow their own proposal. */
export function planChoices(publications: Row[]): PlanChoice[] {
  const groups = new Map<string, Row[]>();
  for (const item of publications) if (item.entity_type === 'design') { const key = String(item.variant_id ?? item.entity_id ?? item.id); groups.set(key, [...groups.get(key) ?? [], item]); }
  return [...groups].map(([id, items]) => { const [item, ...earlier] = items.toSorted((a, b) => Number(!!a.superseded) - Number(!!b.superseded) || Number(b.revision ?? 0) - Number(a.revision ?? 0)); return {id, name: plain(item!.variant_name) || publicationName(item!), item: item!, earlier}; });
}
