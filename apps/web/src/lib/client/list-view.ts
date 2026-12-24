import {isStatusKey, listColumns} from '@schubert/contracts';
import {display, label, recordName, statuses} from './api.ts';
import {currencyAmount} from './finance.ts';
import {hasSteps, owed} from './next-step.ts';
import {amountText} from './amount.ts';
import {keepDots} from './text.ts';
import type {AppData, Module, Row} from './types.ts';

/**
 * What a list shows and how it says it: the looks an area offers, the columns worth their space, the text of a cell
 * and the sentence that names the current selection. No page and no request in here, so all of it can be tested.
 */
export type Look = 'list' | 'pictures' | 'board';
export const lookNames: Record<Look, {name: string; icon: string}> = {list: {name: 'Liste', icon: 'list'}, pictures: {name: 'Bilder', icon: 'grid'}, board: {name: 'Tafel', icon: 'board'}};
const looks: Record<string, Look[]> = {
  orders: ['list', 'pictures', 'board'], quotes: ['list', 'pictures', 'board'], inquiries: ['list', 'board'], tasks: ['list', 'board'],
  'work-packages': ['list', 'board'], defects: ['list', 'board'], 'purchase-orders': ['list', 'board']
};
export const looksFor = (slug: string): Look[] => looks[slug] ?? ['list'];
/** Records with a plan show it; elsewhere a picture would only be decoration. */
export const picturedLists = new Set(['orders', 'quotes', 'inquiries', 'work-packages', 'dispatch', 'customers', 'suppliers', 'team']);

const moneyKey = /amount|price|total|value_net|budget_net/;
export const isMoney = (key: string) => moneyKey.test(key);
export const isNumeric = (key: string) => isMoney(key) || ['quantity', 'days', 'weekly_hours', 'days_effect'].includes(key);
export const isDay = (key: string) => /_at$|_date$|date$|_until$|_on$|_due$|^next_/.test(key);
/** Lists name the person or company; the number stays searchable and visible in the record. */
export const partyName = (value: string) => value.replace(/^\S*\d\S* · /, '');

export function cellValue(record: Row, key: string, module: Module, data: AppData): string {
  if (key === 'amount_net' || isMoney(key)) return currencyAmount(record[key], record.currency);
  if (key === 'invoice_number') return record.invoice_number || record.document_number || 'Beleg';
  if (['party_name', 'customer_name', 'supplier_name'].includes(key)) { const id = key.replace(/_name$/, '_id'); return partyName(record[key] || display(record[id], id, data)); }
  if (key.endsWith('_name') && record[key] === undefined) return display(record[key.replace(/_name$/, '_id')], key.replace(/_name$/, '_id'), data);
  if (key === 'quantity' && record.unit) return amountText(record.quantity, record.unit);
  if (key === 'running') return runningWork(record);
  return display(record[key], module.fields.find(field => field.key === key)?.type === 'date' ? 'date' : key, data);
}
/** „2 Aufträge, 1 Angebot“ */
export function runningWork(record: Row) {
  const part = (count: unknown, one: string, many: string) => Number(count) > 0 ? `${count} ${Number(count) === 1 ? one : many}` : '';
  return [part(record.running_orders, 'Auftrag', 'Aufträge'), part(record.running_quotes, 'Angebot', 'Angebote'), part(record.running_purchases, 'Bestellung', 'Bestellungen')].filter(Boolean).join(', ') || '—';
}
const settled = ['done', 'completed', 'cancelled', 'closed', 'paid', 'won', 'lost', 'accepted', 'rejected', 'archived', 'superseded', 'expired', 'consumed', 'received'];
export const isSettled = (status: string | null | undefined) => !!status && settled.includes(status);
const deadlines = ['due_date', 'next_contact', 'inspection_due', 'next_due_date', 'required_on'];
export function overdue(record: Row, key: string, slug: string, today: string) {
  if (!deadlines.includes(key) || !record[key] || isSettled(record.status) || record.payment_status === 'paid' || (record.open_amount !== undefined && Number(record.open_amount) === 0)) return false;
  if (slug === 'invoices' && !owed(record)) return false;
  return String(record[key]).slice(0, 10) < today;
}
const columnNames: Record<string, string> = {customer_name: 'Kunde', supplier_name: 'Lieferant', party_name: 'Geschäftspartner', valid_until: 'Gültig bis', net_total: 'Netto', gross_total: 'Brutto', budget_net: 'Wert netto', running: 'Laufend', due_date: 'Fällig', assigned_to: 'Zuständig', created_at: 'Angelegt', updated_at: 'Geändert'};
export const columnLabel = (key: string, module: Module) => columnNames[key] || module.fields.find(field => field.key === key)?.label.replace(/ \(z\. B\..*\)$/, '') || label(key);

/** The person or company behind an entry, for its initials. */
export function partyOf(record: Row, module: Module, data: AppData): string {
  const key = record.customer_name || record.customer_id ? 'customer_name' : record.supplier_name || record.supplier_id ? 'supplier_name' : record.party_name ? 'party_name' : '';
  const text = key ? cellValue(record, key, module, data) : '';
  return text === '—' || text === 'Bezeichnung nicht verfügbar' ? '' : text;
}
/** Offers and orders are compared by size, not by cent; documents and payments keep every digit. */
export const roundAmount = (text: string, slug: string) => ['orders', 'quotes', 'purchase-orders', 'change-orders'].includes(slug) ? text.replace(/,00(?=\s)/, '') : text;

/** The one state all shown entries share; the sentence above the list then names it once instead of every row. */
export const commonStatus = (rows: Row[]) => rows.length > 1 && rows[0]!.status && rows.every(row => row.status === rows[0]!.status) ? String(rows[0]!.status) : null;

/** Second line under the name: who or what the entry belongs to. */
export function rowNote(record: Row, module: Module, data: AppData): string {
  const slug = module.slug, value = (key: string) => { const text = cellValue(record, key, module, data); return text === '—' || text === 'Bezeichnung nicht verfügbar' ? '' : text; };
  const parts = slug === 'tasks' ? [String(record.source_label ?? '').replace(/^[A-Z][A-Z0-9-]*-\d+\s*·\s*/, '')]
    : slug === 'customers' || slug === 'suppliers' ? [value('city')]
    : ['work-packages', 'defects', 'deliveries', 'acceptances', 'change-orders'].includes(slug) ? [record.order_title, record.customer_name]
    : slug === 'team' ? [value('team_name')]
    : slug === 'documents' ? [record.original_name !== recordName(record, data) ? record.original_name : '']
    : [partyOf(record, module, data)];
  const text = parts.filter(Boolean).filter((part, index, all) => all.indexOf(part) === index && part !== recordName(record, data)).join(', ');
  return keepDots(text || (record.number && record.number !== recordName(record, data) ? record.number : ''));
}
/** Columns the name, its second line or „Als Nächstes“ already tell. */
const told: Record<string, string[]> = {
  orders: ['customer_name'], quotes: ['customer_name', 'valid_until'], inquiries: ['customer_name', 'next_contact'], invoices: ['customer_name', 'due_date', 'payment_status'],
  'purchase-orders': ['supplier_name', 'delivery_date'], 'supplier-invoices': ['supplier_name', 'due_date'], 'work-packages': ['order_id'], defects: ['order_id'], deliveries: ['order_id'],
  acceptances: ['order_id'], 'change-orders': ['order_id'], customers: ['city'], suppliers: ['city'], team: ['team_name'], documents: [], receivables: ['party_name'], payables: ['party_name']
};
/** Facts the loader adds to a row, in the place where people look for them. */
const added: Record<string, [key: string, before: string][]> = {orders: [['assigned_to', 'budget_net']], customers: [['running', 'status']], suppliers: [['running', 'status']], inquiries: [['assigned_to', 'status']]};

/**
 * The columns after the name. A column in which no row has anything to say takes no space, a status that is the same
 * everywhere (because the list is filtered by it, or because everything is simply active) neither.
 */
export function visibleColumns(module: Module, rows: Row[], data: AppData, status = ''): string[] {
  const names = new Set(['name', 'title', 'invoice_number']), hidden = told[module.slug] ?? [];
  let keys = (listColumns[module.slug] ?? module.columns.filter(key => key !== 'id')).filter(key => !hidden.includes(key));
  // The first column is the name; a list without one keeps it as its first ordinary column.
  const lead = keys.findIndex(key => names.has(key)); keys = keys.filter((_, index) => index !== (lead < 0 ? 0 : lead));
  for (const [key, before] of added[module.slug] ?? []) if (!keys.includes(key)) keys.splice(Math.max(0, keys.indexOf(before)), 0, key);
  if (!rows.length) return keys;
  return keys.filter(key => {
    // „Als Nächstes“ already says where the entry stands; the state itself is on the marks above and in the file.
    if (key === 'status' && hasSteps(module.slug)) return false;
    if (isStatusKey(key) || key === 'status') return !(status && status !== 'active' && key === 'status') && !rows.every(row => ['active', 'available', undefined, null, ''].includes(row[key])) && !(rows.length > 1 && rows.every(row => row[key] === rows[0]![key]));
    return rows.some(row => (key in row || key === 'running' || key.endsWith('_name')) && !['—', 'Bezeichnung nicht verfügbar'].includes(cellValue(row, key, module, data)));
  });
}
/** What stands in the name column. */
export function leadLabel(module: Module) { return hasSteps(module.slug) || module.slug === 'tasks' ? module.singular : columnLabel(listColumns[module.slug]?.[0] ?? 'name', module); }
export const leadText = (record: Row, module: Module, data: AppData) => { const first = listColumns[module.slug]?.[0]; return keepDots(first && !['name', 'title', 'number'].includes(first) ? cellValue(record, first, module, data) : recordName(record, data)); };

const nouns: Record<string, [one: string, many: string, gender: 'm' | 'f' | 'n']> = {
  orders: ['Auftrag', 'Aufträge', 'm'], quotes: ['Angebot', 'Angebote', 'n'], inquiries: ['Anfrage', 'Anfragen', 'f'], customers: ['Kunde', 'Kunden', 'm'], suppliers: ['Lieferant', 'Lieferanten', 'm'],
  invoices: ['Rechnung', 'Rechnungen', 'f'], tasks: ['Aufgabe', 'Aufgaben', 'f'], 'work-packages': ['Arbeitspaket', 'Arbeitspakete', 'n'], documents: ['Dokument', 'Dokumente', 'n'], products: ['Artikel', 'Artikel', 'm'],
  payments: ['Zahlung', 'Zahlungen', 'f'], 'purchase-orders': ['Bestellung', 'Bestellungen', 'f'], 'supplier-invoices': ['Eingangsrechnung', 'Eingangsrechnungen', 'f'], defects: ['Mangel', 'Mängel', 'm'],
  team: ['Person', 'Personen', 'f'], leave: ['Antrag', 'Anträge', 'm'], stock: ['Bestand', 'Bestände', 'm'], dispatch: ['Einsatz', 'Einsätze', 'm'], deliveries: ['Lieferschein', 'Lieferscheine', 'm'],
  acceptances: ['Abnahme', 'Abnahmen', 'f'], 'change-orders': ['Nachtrag', 'Nachträge', 'm'], sites: ['Objekt', 'Objekte', 'n'], cemeteries: ['Friedhof', 'Friedhöfe', 'm'], graves: ['Grabstätte', 'Grabstätten', 'f'],
  receivables: ['Forderung', 'Forderungen', 'f'], payables: ['Verbindlichkeit', 'Verbindlichkeiten', 'f'], resources: ['Gerät', 'Geräte', 'n'], inventory: ['Zählung', 'Zählungen', 'f']
};
export const nounOf = (slug: string) => nouns[slug] ?? ['Eintrag', 'Einträge', 'm'] as const;
const states: Record<string, string> = {
  draft: 'im Entwurf', in_progress: 'in Arbeit', confirmed: 'bestätigt', completed: 'abgeschlossen', cancelled: 'storniert', open: 'offen', done: 'erledigt', under_review: 'in Prüfung', needs_review: 'in Prüfung', approved: 'freigegeben',
  published: 'beim Kunden', accepted: 'angenommen', rejected: 'abgelehnt', validated: 'geprüft', issued: 'ausgestellt', sent: 'gesendet', requested: 'beantragt', new: 'neu eingegangen', qualifying: 'in Klärung', planning: 'in Planung', quoted: 'angeboten',
  won: 'gewonnen', lost: 'verloren', received: 'eingegangen', unallocated: 'ohne Zuordnung', settled: 'beglichen', supplier_confirmed: 'zugesagt', partially_received: 'teilweise geliefert', active: 'aktiv', available: 'verfügbar'
};
/** What „fällig“ means for this kind of entry: on the mark, and in the sentence for one and for several. */
type Due = {mark: string; one: string; many: string};
const dueWords: Record<string, {week: Due; late: Due}> = {
  quotes: {week: {mark: 'Läuft diese Woche ab', one: 'läuft diese Woche ab', many: 'laufen diese Woche ab'}, late: {mark: 'Frist abgelaufen', one: 'ist abgelaufen', many: 'sind abgelaufen'}},
  inquiries: {week: {mark: 'Diese Woche melden', one: 'wartet diese Woche auf Ihre Rückmeldung', many: 'warten diese Woche auf Ihre Rückmeldung'}, late: {mark: 'Rückmeldung überfällig', one: 'wartet überfällig auf Ihre Rückmeldung', many: 'warten überfällig auf Ihre Rückmeldung'}},
  'purchase-orders': {week: {mark: 'Kommt diese Woche', one: 'kommt diese Woche', many: 'kommen diese Woche'}, late: {mark: 'Lieferung überfällig', one: 'ist überfällig', many: 'sind überfällig'}}
};
const dueDefault: {week: Due; late: Due} = {week: {mark: 'Diese Woche fällig', one: 'ist diese Woche fällig', many: 'sind diese Woche fällig'}, late: {mark: 'Überfällig', one: 'ist überfällig', many: 'sind überfällig'}};
export const dueWordsFor = (slug: string) => dueWords[slug] ?? dueDefault;
/** Everything still being worked on. Never the name of a single state, or two marks would read the same. */
export const activeName = (slug: string) => slug === 'tasks' ? 'Nicht erledigt' : 'Laufend';
/** The states of an area under the names of their marks. Two states with one name are told apart by their place in the work. */
export function stateNames(slug: string, values: string[]): Record<string, string> {
  const names: Record<string, string> = {}, taken = new Set([activeName(slug), 'Alle']);
  for (const value of values) {
    let name = value === 'active' ? activeName(slug) : statuses[value] ?? value;
    if (value !== 'active') { for (let next = 2, plain = name; taken.has(name); next += 1) name = `${plain} (${next})`; taken.add(name); }
    names[value] = name;
  }
  return names;
}
const endings = {m: 'r', f: '', n: 's'};

export type Selection = {status?: string | null; due?: string | null; mine?: boolean; waiting?: boolean; query?: string | null; archived?: boolean; other?: boolean; quick?: {week?: number; late?: number}};
/** „3 Aufträge in Arbeit, überfällig.“, the one line above every list. */
export function resultSentence(slug: string, total: number | null | undefined, shown: number, more: boolean, choice: Selection): string {
  const [one, many, gender] = nounOf(slug), count = total ?? shown, query = choice.query?.trim(), words = dueWordsFor(slug);
  const running = choice.status === 'active' && ['orders', 'quotes', 'tasks', 'purchase-orders', 'invoices'].includes(slug) ? slug === 'tasks' ? 'offene' : 'laufende' : '';
  const state = !choice.status || running ? '' : states[choice.status] ?? `mit dem Status „${statuses[choice.status] ?? choice.status}“`;
  const noun = count === 1 || !count ? `${running ? `${running}${endings[gender]} ` : ''}${one}` : `${running ? `${running} ` : ''}${many}`;
  const number = count === 1 ? 'one' : 'many', due = choice.due === 'week' || choice.due === 'late' ? words[choice.due] : null;
  if (!count) {
    const none = `${gender === 'f' ? 'Keine' : 'Kein'} ${noun}`, criteria = [state || running, due, choice.mine, choice.waiting, query, choice.archived, choice.other].filter(Boolean).length;
    if (criteria > 1 || choice.other) return `${gender === 'f' ? 'Keine' : 'Kein'} ${one} passt zu dieser Auswahl.`;
    if (query) return `${none} zu „${query}“ gefunden.`;
    if (choice.waiting) return `${none} wartet auf den Kunden.`;
    if (choice.mine) return `Ihnen ist ${gender === 'f' ? 'keine' : 'kein'} ${one} zugeteilt.`;
    if (choice.archived) return 'Das Archiv ist leer.';
    if (due) return `${none} ${due.one}.`;
    return state || running ? `${none}${state ? ' ' + state : ''}.` : `Noch ${gender === 'f' ? 'keine' : 'kein'} ${one}.`;
  }
  const amount = total === null || total === undefined ? more ? `Mehr als ${shown}` : String(shown) : String(total);
  const says = [due?.[number], choice.mine ? `${count === 1 ? 'ist' : 'sind'} Ihnen zugeteilt` : '', choice.waiting ? count === 1 ? 'wartet auf den Kunden' : 'warten auf den Kunden' : ''].filter((part): part is string => !!part)
    // „sind diese Woche fällig und Ihnen zugeteilt“: the verb is said once.
    .map((part, index, parts) => index && part.split(' ')[0] === parts[index - 1]!.split(' ')[0] ? part.replace(/^\S+ /, '') : part);
  // „5 offene Aufgaben sind diese Woche fällig“: in front of a verb the state belongs to the noun, „in Arbeit“ stays behind it.
  const before = !!state && says.length > 0 && !/^(im|in|beim|ohne|mit) /.test(state);
  const subject = `${amount} ${before ? `${state}e${count === 1 ? endings[gender] : ''} ` : ''}${noun}${state && !before ? ' ' + state : ''}${query ? ` zu „${query}“` : ''}${choice.archived ? ' im Archiv' : ''}`;
  if (says.length) return `${subject} ${says.join(' und ')}.`;
  // Without a filter for the day the sentence still says when something presses.
  const press = choice.archived || count < 2 ? null : choice.quick?.late ? [choice.quick.late, words.late] as const : choice.quick?.week ? [choice.quick.week, words.week] as const : null;
  if (!press) return subject + '.';
  const [pressing, word] = press, tail = (pressing === 1 ? word.one : word.many).replace(/^(ist|sind) /, '');
  return `${subject}, ${pressing === count ? 'alle' : `${pressing} davon`} ${tail}.`;
}
