import type {Row} from './types.ts';
import {clockText, dayOf, dayWord, daysUntil} from './today.ts';

/**
 * What comes next for a record and how far each part of an order is. Pure rules over facts the server has read from
 * the records themselves; the same words stand in the list, the preview and the file.
 *
 * `act` somebody of us has to do something, `wait` it is with somebody else, `run` work goes on, `done` nothing open,
 * `stop` something is wrong.
 */
export type StepKind = 'act' | 'wait' | 'run' | 'done' | 'stop';
export type OrderField = 'offer' | 'planning' | 'material' | 'work' | 'acceptance' | 'invoice';
export type Step = {title: string; kind: StepKind; field: OrderField | null; /** Date that belongs to the step, already worded. */ note?: string};
/** Whether the person may do the step; others read the state instead of an instruction. */
export type May = (permission: string) => boolean;

const anybody: May = () => true;
const since = (value: string | Date | null | undefined, today: string) => value ? `seit ${dayWord(dayOf(value), today)}` : undefined;
/** „heute, 12:30 Uhr“, „Dienstag, 8:00 Uhr“ */
export const visitWord = (at: string | Date, today: string) => `${dayWord(dayOf(at), today)}, ${clockText(at)} Uhr`;
const until = (day: string | null | undefined, today: string) => day ? `bis ${dayWord(day, today)}` : undefined;

export function orderStep(row: Row, today: string, may: May = anybody): Step {
  const step = (field: OrderField | null, kind: StepKind, title: string, note?: string): Step => ({title, kind, field, ...(note ? {note} : {})});
  const paid = row.payment_status, planning = row.planning_status, buying = row.procurement_status, work = row.execution_status;
  if (row.status === 'draft') return row.quote_waiting_since
    ? step('offer', 'wait', 'Angebot beim Kunden', since(row.quote_waiting_since, today))
    : may('sales') ? step('offer', 'act', 'Auftrag bestätigen') : step('offer', 'wait', 'Noch nicht bestätigt');
  if (row.status === 'cancelled') return step(null, 'done', 'Storniert');
  const defects = Number(row.open_defects ?? 0), unfinished = Number(row.open_work ?? 0) > 0;
  const repair = () => may('orders') ? step('work', 'act', defects > 1 ? 'Mängel beheben' : 'Mangel beheben') : step('work', 'wait', defects > 1 ? 'Mängel offen' : 'Mangel offen');
  /** What is still missing on the money side; null once nothing is. */
  const billing = (): Step | null => {
    const invoice = (title: string, state: string) => may('billing') ? step('invoice', 'act', title) : step('invoice', 'wait', state);
    // Paid advances alone do not settle an order: the final invoice is still missing.
    if (paid === 'billed_paid') return invoice('Schlussrechnung schreiben', 'Schlussrechnung offen');
    if (paid === 'disputed') return step('invoice', 'stop', 'Rechnung klären');
    if (paid === 'open' || paid === 'partially_paid') return step('invoice', 'wait', paid === 'open' ? 'Zahlung des Kunden' : 'Restzahlung des Kunden');
    if (paid === 'not_invoiced') return row.free_of_charge ? null : invoice('Rechnung schreiben', 'Rechnung offen');
    // Whoever closed the order has decided about a difference or a corrected invoice; it is named, but asks for nothing.
    if (row.status === 'completed' || row.free_of_charge) return null;
    return paid === 'rest_unbilled' ? invoice('Rest berechnen', 'Rest noch nicht berechnet') : paid === 'corrected' ? invoice('Rechnung schreiben', 'Rechnung offen') : null;
  };
  // Nothing is left to do, but only the closing itself releases what is still reserved for the order.
  const closing = () => row.status === 'completed' ? step(null, 'done', 'Abgeschlossen', paid === 'rest_unbilled' ? 'Rest nicht berechnet' : paid === 'corrected' ? 'Rechnung berichtigt' : undefined)
    : may('sales') ? step('invoice', 'act', 'Auftrag abschließen') : step('invoice', 'wait', 'Abschluss durch das Büro');
  if (row.status === 'completed') return defects ? repair() : billing() ?? closing();

  const visit = row.visit_at ? step('work', row.visit_status === 'draft' ? may('dispatch') ? 'act' : 'wait' : 'run',
    row.visit_status === 'draft' ? may('dispatch') ? 'Einsatz bestätigen' : 'Einsatz noch nicht bestätigt' : 'Einsatz', visitWord(row.visit_at, today)) : null;
  if (work === 'rework_open') return step('work', 'act', 'Nacharbeit erledigen');
  // Somebody drives out today or tomorrow: that is what everybody looks for first.
  if (visit && daysUntil(dayOf(row.visit_at), today) < 2) return visit;
  // After the acceptance the money comes next; a plan, a purchase or a quote that was left open no longer hides it.
  if (row.accepted_on) {
    if (defects) return repair();
    const money = billing();
    if (!unfinished) return money ?? visit ?? closing();
    // One part was accepted while work goes on: its invoice is due, waiting for the payment is not what comes next.
    if (money && money.kind !== 'wait' && ['not_invoiced', 'corrected', 'disputed'].includes(paid)) return money;
  }
  if (row.quote_waiting_since) return step('offer', 'wait', 'Angebot beim Kunden', since(row.quote_waiting_since, today));
  if (row.plan_waiting_since) return step('planning', 'wait', 'Plan beim Kunden', since(row.plan_waiting_since, today));
  if (row.work_kind === 'survey' || planning === 'survey_open') return row.work_status === 'in_progress' ? step('planning', 'run', 'Aufmaß in Arbeit') : step('planning', 'act', 'Aufmaß offen');
  if (planning === 'changed_after_release') return step('planning', 'act', may('planning') ? 'Geänderten Plan freigeben' : 'Plan geändert');
  if (planning === 'in_planning') return may('planning') ? step('planning', 'act', 'Planung fertigstellen') : step('planning', 'run', 'Planung läuft');
  if (buying === 'needed' || buying === 'order_prepared' || buying === 'partially_ordered') return may('purchasing')
    ? step('material', 'act', buying === 'needed' ? 'Material bestellen' : buying === 'order_prepared' ? 'Bestellung absenden' : 'Restliches Material bestellen')
    : step('material', 'wait', 'Material noch nicht bestellt');
  if (visit) return visit;
  if (work === 'in_progress') return step('work', 'run', row.work_name || 'Arbeiten laufen');
  if (buying === 'ordered' || buying === 'partially_received') return step('material', 'wait', buying === 'ordered' ? 'Material ist bestellt' : 'Restlieferung fehlt');
  if (defects) return repair();
  if (work === 'work_done') return step('acceptance', 'act', 'Abnahme vereinbaren');
  if (planning === 'not_started' && row.business_unit !== 'service') return may('planning') ? step('planning', 'act', 'Planung beginnen') : step('planning', 'wait', 'Planung noch offen');
  // A service order often has no work packages: once its visits are over, the work is done. Only who sees all visits can know that.
  if (work === 'scheduled' && planning === 'not_started' && row.open_work === 0 && may('dispatch')) return step('acceptance', 'act', 'Abnahme vereinbaren');
  return may('dispatch') ? step('work', 'act', 'Einsatz einteilen') : step('work', 'wait', 'Einsatz noch offen');
}

const quoteStep = (row: Row, today: string): Step => {
  const step = (kind: StepKind, title: string, note?: string): Step => ({title, kind, field: null, ...(note ? {note} : {})});
  switch (row.status) {
    case 'draft': return step('act', 'Fertig schreiben');
    case 'under_review': return step('act', 'Prüfen und freigeben');
    case 'approved': return step('act', 'An den Kunden geben');
    case 'published': return row.valid_until && String(row.valid_until).slice(0, 10) < today
      ? step('act', 'Nachfassen', `abgelaufen ${dayWord(row.valid_until, today)}`.replace('abgelaufen ', /^\d/.test(dayWord(row.valid_until, today)) ? 'abgelaufen am ' : 'abgelaufen '))
      : step('wait', 'Antwort des Kunden', until(row.valid_until, today));
    case 'accepted': return step('done', 'Angenommen');
    case 'rejected': return step('done', 'Abgelehnt');
    default: return step('done', 'Nichts offen');
  }
};
const inquiryStep = (row: Row, today: string): Step => {
  const step = (kind: StepKind, title: string, note?: string): Step => ({title, kind, field: null, ...(note ? {note} : {})});
  if (['won', 'lost', 'cancelled', 'closed'].includes(row.status)) return step('done', 'Nichts offen');
  if (row.next_contact) return step(String(row.next_contact).slice(0, 10) <= today ? 'act' : 'wait', 'Beim Kunden melden', dayWord(row.next_contact, today));
  return ({new: step('act', 'Kunden zurückrufen'), qualifying: step('act', 'Wünsche klären'), planning: step('act', 'Entwurf und Angebot erstellen'), quoted: step('wait', 'Antwort des Kunden')} as Record<string, Step>)[row.status] ?? step('done', 'Nichts offen');
};
/** Whether a customer can still owe something on this invoice; everything else is never late, however old its day is. */
export const owed = (row: Row) => row.status === 'issued' && !['paid', 'transferred'].includes(row.payment_status) && !['correction', 'credit'].includes(row.kind) && !row.corrected;
const invoiceStep = (row: Row, today: string, may: May): Step => {
  const step = (kind: StepKind, title: string, note?: string): Step => ({title, kind, field: null, ...(note ? {note} : {})});
  if (row.status === 'draft') return step('act', 'Prüfen');
  if (row.status === 'validated') return step('act', 'Ausstellen');
  if (row.status === 'cancelled' || row.payment_status === 'transferred') return step('done', 'Nichts offen');
  // A correction is money of the customer; an invoice it takes back completely asks nobody to pay, also before both are cleared.
  if (['correction', 'credit'].includes(row.kind)) return row.payment_status === 'paid' ? step('done', 'Verrechnet') : may('finance') ? step('act', 'Verrechnen oder erstatten') : step('wait', 'Noch nicht verrechnet');
  if (row.corrected) return step('done', 'Vollständig berichtigt');
  if (row.payment_status === 'paid') return step('done', 'Bezahlt');
  if (row.due_date && String(row.due_date).slice(0, 10) < today) return step('act', 'An die Zahlung erinnern', `fällig ${/^\d/.test(dayWord(row.due_date, today)) ? 'seit dem ' : 'seit '}${dayWord(row.due_date, today)}`);
  return step('wait', row.payment_status === 'partially_paid' ? 'Restzahlung' : 'Zahlung', until(row.due_date, today));
};
const purchaseStep = (row: Row, today: string): Step => {
  const step = (kind: StepKind, title: string, note?: string): Step => ({title, kind, field: null, ...(note ? {note} : {})});
  const arrival = row.confirmed_delivery_date || row.delivery_date, coming = arrival ? dayWord(arrival, today) : undefined;
  switch (row.status) {
    case 'draft': return step('act', 'Prüfen und freigeben');
    case 'approved': return step('act', 'An den Lieferanten geben');
    case 'sent': return step('wait', 'Zusage des Lieferanten');
    case 'supplier_confirmed': return arrival && String(arrival).slice(0, 10) < today ? step('act', 'Lieferung nachfragen', `zugesagt ${coming}`) : step('wait', 'Lieferung', coming);
    case 'partially_received': return step('wait', 'Restlieferung', coming);
    case 'received': return step('done', 'Vollständig da');
    default: return step('done', 'Nichts offen');
  }
};
const supplierInvoiceStep = (row: Row, today: string): Step => {
  const step = (kind: StepKind, title: string, note?: string): Step => ({title, kind, field: null, ...(note ? {note} : {})});
  if (['received', 'needs_review'].includes(row.status)) return step('act', 'Prüfen und freigeben');
  if (row.payment_blocked) return step('stop', 'Zahlung ist gesperrt');
  if (row.payment_status === 'paid') return step('done', 'Bezahlt');
  if (['approved_for_accounting', 'approved'].includes(row.status)) return step('act', 'Bezahlen', until(row.due_date, today));
  return step('done', 'Nichts offen');
};
const rules: Record<string, (row: Row, today: string, may: May) => Step> = {orders: orderStep, quotes: quoteStep, inquiries: inquiryStep, invoices: invoiceStep, 'purchase-orders': purchaseStep, 'supplier-invoices': supplierInvoiceStep};
/** Lists whose entries move through steps and therefore show „Als Nächstes“. */
export const hasSteps = (slug: string) => slug in rules;
export const nextStep = (slug: string, row: Row, today: string, may: May = anybody): Step | null => rules[slug]?.(row, today, may) ?? null;

export const fieldNames: Record<OrderField, string> = {offer: 'Angebot', planning: 'Planung', material: 'Material', work: 'Ausführung', acceptance: 'Abnahme', invoice: 'Rechnung'};
/** `none` does not apply to this order, `open` has not begun, `run` goes on, `wait` is with somebody else, `done`, `stop`. */
export type FieldState = 'none' | 'open' | 'run' | 'wait' | 'done' | 'stop';
export type FieldFact = {key: OrderField; name: string; word: string; state: FieldState};
type Words = Record<string, [word: string, state: FieldState]>;
const planningWords: Words = {approved: ['Freigegeben', 'done'], changed_after_release: ['Nach Freigabe geändert', 'stop'], in_planning: ['In Arbeit', 'run'], survey_open: ['Aufmaß offen', 'open'], not_started: ['Nicht begonnen', 'open']};
const materialWords: Words = {received: ['Vollständig da', 'done'], partially_received: ['Teilweise da', 'run'], partially_ordered: ['Teilweise bestellt', 'run'], ordered: ['Bestellt', 'run'], order_prepared: ['Bestellung vorbereitet', 'open'], reserved: ['Reserviert', 'done'], needed: ['Zu bestellen', 'open'], no_need: ['Kein Bedarf', 'none']};
const workWords: Words = {done: ['Erledigt', 'done'], work_done: ['Erledigt', 'done'], in_progress: ['In Arbeit', 'run'], rework_open: ['Nacharbeit offen', 'stop'], scheduled: ['Eingeplant', 'run'], unplanned: ['Nicht geplant', 'open']};
const invoiceWords: Words = {not_invoiced: ['Noch keine', 'open'], open: ['Zahlung offen', 'wait'], partially_paid: ['Teilweise bezahlt', 'run'], billed_paid: ['Bisher alles bezahlt', 'run'], rest_unbilled: ['Rest nicht berechnet', 'open'], corrected: ['Berichtigt', 'open'], paid: ['Bezahlt', 'done'], disputed: ['Strittig', 'stop']};

/** The six parts of an order side by side. Several run at the same time, so none of them is „the“ stage. */
export function orderFields(row: Row, today: string): FieldFact[] {
  const over = row.status === 'completed', gone = row.status === 'cancelled';
  // What the customer has accepted is done, also without a plan and without work packages.
  const defects = Number(row.open_defects ?? 0), accepted = !!row.accepted_on && !Number(row.open_work ?? 0) && !gone;
  const planned = accepted && row.planning_status === 'not_started' ? null : row.planning_status, worked = accepted && ['unplanned', 'scheduled'].includes(row.execution_status) ? 'work_done' : row.execution_status;
  const pick = (key: OrderField, words: Words, value: string | null | undefined, absent: [string, FieldState]): FieldFact => { const [word, state] = words[value ?? ''] ?? absent; return {key, name: fieldNames[key], word, state}; };
  const facts: FieldFact[] = [
    {key: 'offer', name: fieldNames.offer, ...(gone ? {word: 'Storniert', state: 'none' as const} : row.quote_waiting_since ? {word: 'Beim Kunden', state: 'wait' as const} : row.status === 'draft' ? {word: 'Nicht bestätigt', state: 'open' as const} : {word: 'Bestätigt', state: 'done' as const})},
    row.plan_waiting_since && !over && !gone ? {key: 'planning', name: fieldNames.planning, word: 'Beim Kunden', state: 'wait'} : pick('planning', planningWords, planned, ['Ohne Planung', 'none']),
    pick('material', materialWords, row.procurement_status, ['Kein Bedarf', 'none']),
    defects && ['done', 'work_done'].includes(worked) ? {key: 'work', name: fieldNames.work, word: defects > 1 ? 'Mängel offen' : 'Mangel offen', state: 'stop'} : pick('work', workWords, worked, ['Entfällt', 'none']),
    {key: 'acceptance', name: fieldNames.acceptance, ...(row.accepted_on ? {word: `Am ${dayWord(row.accepted_on, today)}`.replace(/^Am (heute|gestern)$/, (_, day: string) => day[0]!.toUpperCase() + day.slice(1)), state: 'done' as const} : gone ? {word: 'Entfällt', state: 'none' as const} : over ? {word: 'Ohne Protokoll', state: 'none' as const} : {word: 'Offen', state: 'open' as const})}
  ];
  // People without the right to see payments get five parts, not an empty sixth.
  if (row.payment_status) facts.push(row.free_of_charge && ['not_invoiced', 'corrected'].includes(row.payment_status) ? {key: 'invoice', name: fieldNames.invoice, word: 'Entfällt', state: 'none'} : {...pick('invoice', invoiceWords, row.payment_status, ['Noch keine', 'open']), ...(over && ['rest_unbilled', 'corrected'].includes(row.payment_status) ? {state: 'none' as const} : {})});
  return facts;
}
/** „3 von 6 erledigt“; parts that do not apply count as settled. */
export const settledFields = (facts: FieldFact[]) => facts.filter(fact => fact.state === 'done' || fact.state === 'none').length;
