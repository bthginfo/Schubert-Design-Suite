import {display, recordName} from './api.ts';
import {currencyAmount} from './finance.ts';
import {owed} from './next-step.ts';
import {keepDots} from './text.ts';
import {capital, clockText, dayOf, dayWord, daysUntil, momentWord} from './today.ts';
import type {HistoryEntry} from '@schubert/contracts';
import type {AppData, Row} from './types.ts';

/** How a record file reads: its history by days, and the records belonging to it in one line each. */
export type HistoryDay = {key: string; label: string; entries: HistoryEntry[]};
/** What is still to come (nearest first, open work until its day) and what has been (latest day first). A visit counts as coming until it has ended. */
export function historyDays(entries: HistoryEntry[], now: number): {coming: HistoryEntry[]; days: HistoryDay[]} {
  const today = dayOf(now), ahead = (entry: HistoryEntry) => !!entry.due || !!entry.ends && Date.parse(entry.ends) > now;
  const coming = entries.filter(ahead).toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at)), days: HistoryDay[] = [];
  for (const entry of entries.filter(item => !ahead(item)).toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at))) {
    const key = dayOf(entry.at), last = days.at(-1);
    if (last?.key === key) last.entries.push(entry); else days.push({key, label: capital(dayWord(key, today)), entries: [entry]});
  }
  return {coming, days};
}
/** „heute, 12:30 bis 16:30 Uhr“; a visit over several days names both. */
export function spanWord(start: string, end: string | null | undefined, today: string): string {
  const day = dayWord(dayOf(start), today); if (!end) return `${day}, ${clockText(start)} Uhr`;
  return dayOf(start) === dayOf(end) ? `${day}, ${clockText(start)} bis ${clockText(end)} Uhr` : `${day}, ${clockText(start)} Uhr bis ${dayWord(dayOf(end), today)}, ${clockText(end)} Uhr`;
}

/** Records belonging to this one, by the key under which they arrive: heading, one of them, and the area that lists them. */
export const kin: Record<string, {title: string; one: string; slug: string}> = {
  quotes: {title: 'Angebote', one: 'Angebot', slug: 'quotes'}, orders: {title: 'Aufträge', one: 'Auftrag', slug: 'orders'}, inquiries: {title: 'Anfragen', one: 'Anfrage', slug: 'inquiries'}, customers: {title: 'Kunde', one: 'Kunde', slug: 'customers'},
  work_packages: {title: 'Arbeitspakete', one: 'Arbeitspaket', slug: 'work-packages'}, dispatch_assignments: {title: 'Einsätze', one: 'Einsatz', slug: 'dispatch'}, defects: {title: 'Mängel', one: 'Mangel', slug: 'defects'}, work_reports: {title: 'Rückmeldungen von der Arbeit', one: 'Rückmeldung', slug: ''},
  change_orders: {title: 'Nachträge', one: 'Nachtrag', slug: 'change-orders'}, purchase_orders: {title: 'Bestellungen', one: 'Bestellung', slug: 'purchase-orders'}, invoices: {title: 'Rechnungen', one: 'Rechnung', slug: 'invoices'}, supplier_invoices: {title: 'Eingangsrechnungen', one: 'Eingangsrechnung', slug: 'supplier-invoices'},
  delivery_notes: {title: 'Lieferscheine', one: 'Lieferschein', slug: 'deliveries'}, acceptance_reports: {title: 'Abnahmen', one: 'Abnahme', slug: 'acceptances'}, planning_projects: {title: 'Planungen', one: 'Planung', slug: 'studio'}, design_variants: {title: 'Varianten', one: 'Variante', slug: 'studio'},
  goods_receipts: {title: 'Wareneingänge', one: 'Wareneingang', slug: ''}, receivables: {title: 'Offene Forderungen', one: 'Forderung', slug: 'receivables'}, payables: {title: 'Verbindlichkeiten', one: 'Verbindlichkeit', slug: 'payables'}, payments: {title: 'Zahlungen', one: 'Zahlung', slug: 'payments'},
  tasks: {title: 'Aufgaben', one: 'Aufgabe', slug: 'tasks'}, sites: {title: 'Objekte', one: 'Objekt', slug: 'sites'}, graves: {title: 'Grabstätten', one: 'Grabstätte', slug: 'graves'}, grave_plots: {title: 'Grabstätten', one: 'Grabstätte', slug: 'graves'}, employees: {title: 'Team', one: 'Person', slug: 'team'}, stock_items: {title: 'Lagerbestand', one: 'Bestand', slug: 'stock'},
  time_segments: {title: 'Zeitabschnitte', one: 'Zeitabschnitt', slug: ''}, time_allocations: {title: 'Zeiten je Auftrag', one: 'Zeit', slug: ''}, portal_publications: {title: 'Im Kundenportal', one: 'Freigabe', slug: ''}
};
export type RelatedFacts = {title: string; note: string; amount: string; status: string};
const settledStates = ['done', 'completed', 'cancelled', 'confirmed', 'accepted', 'paid', 'settled', 'received', 'closed'];
/** One belonging record in words: what it is, the day or person that matters, its amount and state. */
export function relatedFacts(key: string, row: Row, today: string, data: AppData): RelatedFacts {
  const say = (value: unknown, name: string) => { const text = value ? display(value, name, data) : ''; return text === '—' || text === 'Bezeichnung nicht verfügbar' ? '' : text; };
  const title = key === 'work_reports' ? row.description || 'Rückmeldung' : recordName(row, data), number = row.number && row.number !== title ? String(row.number) : '';
  const settled = key === 'invoices' ? !owed(row) : settledStates.includes(row.status) || row.payment_status === 'paid';
  const due = (day: unknown, word: string) => { if (!day) return ''; const at = String(day).slice(0, 10); return `${word} ${dayWord(at, today)}${!settled && daysUntil(at, today) < 0 ? ', überfällig' : ''}`; };
  const day = (value: unknown) => value ? dayWord(String(value).slice(0, 10), today) : '';
  const notes: Record<string, unknown[]> = {
    dispatch_assignments: [row.starts_at ? spanWord(row.starts_at, row.ends_at, today) : '', say(row.employee_id, 'employee_id')],
    work_packages: [row.assigned_name || say(row.assigned_to, 'assigned_to'), due(row.due_date, 'fällig')],
    work_reports: [say(row.employee_id, 'employee_id'), day(row.performed_on)],
    invoices: [number, due(row.due_date, 'fällig')], purchase_orders: [number, due(row.delivery_date, 'Lieferung')], defects: [due(row.due_date, 'fällig')],
    orders: [number, due(row.due_date, 'fällig')], tasks: [say(row.assigned_to, 'assigned_to'), due(row.due_date, 'fällig')],
    delivery_notes: [number, day(row.delivery_date)], acceptance_reports: [number, day(row.acceptance_date)], customers: [row.city, row.number],
    sites: [row.address], grave_plots: [row.grave_number ? `Grab ${row.grave_number}` : '', row.cemetery_name, row.permit_required ? 'Genehmigung erforderlich' : ''],
    planning_projects: [row.updated_at ? `zuletzt bearbeitet ${momentWord(String(row.updated_at), today)}` : '']
  };
  const created = row.created_at ? dayWord(dayOf(row.created_at), today) : '', note = notes[key] ?? [number, created && (/^(heute|gestern)$/.test(created) ? `von ${created}` : `vom ${created}`)];
  const value = row.gross_total ?? row.amount ?? row.net_total ?? row.amount_net ?? row.open_amount, amount = value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? currencyAmount(value, row.currency) : '';
  const status = key === 'invoices' && !['draft', 'review', 'under_review'].includes(row.status) && row.payment_status ? row.payment_status : row.status || row.legal_status || '';
  return {title: keepDots(String(title)), note: keepDots(note.filter(Boolean).join(', ')), amount, status: ['customers', 'sites', 'grave_plots'].includes(key) && status === 'active' ? '' : status};
}

/** Visits read like a calendar: what is still to come first and the nearest on top, then what has been, called-off ones last. */
export function inOrder(name: string, items: Row[], now: number): Row[] {
  if (name !== 'dispatch_assignments') return items;
  const off = (item: Row) => ['cancelled', 'deleted'].includes(item.status), start = (item: Row) => Date.parse(item.starts_at) || 0, past = (item: Row) => (Date.parse(item.ends_at) || start(item)) < now;
  return items.toSorted((a, b) => Number(off(a)) - Number(off(b)) || Number(past(a)) - Number(past(b)) || (past(a) ? start(b) - start(a) : start(a) - start(b)));
}
