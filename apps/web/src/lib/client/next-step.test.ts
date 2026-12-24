import {describe, expect, test} from 'vitest';
import {nextStep, orderFields, orderStep, owed, settledFields} from './next-step.ts';

const today = '2026-12-24';
const order = (values: Record<string, unknown> = {}) => ({status: 'in_progress', planning_status: 'approved', procurement_status: 'no_need', execution_status: 'unplanned', payment_status: 'not_invoiced', business_unit: 'bath', ...values});
const nobody = () => false;

describe('the next step of an order', () => {
  test('a draft waits for its confirmation, or for the customer once the quote is out', () => {
    expect(orderStep(order({status: 'draft'}), today)).toMatchObject({title: 'Auftrag bestätigen', kind: 'act'});
    expect(orderStep(order({status: 'draft'}), today, nobody)).toMatchObject({title: 'Noch nicht bestätigt', kind: 'wait'});
    expect(orderStep(order({status: 'draft', quote_waiting_since: '2026-12-21T09:00:00Z'}), today)).toMatchObject({title: 'Angebot beim Kunden', kind: 'wait', note: 'seit 21. Dezember'});
  });
  test('a visit today comes before the unfinished plan, a later one after it', () => {
    const facts = {planning_status: 'in_planning', visit_status: 'confirmed'};
    expect(orderStep(order({...facts, visit_at: '2026-12-24T11:30:00Z'}), today)).toEqual({title: 'Einsatz', kind: 'run', field: 'work', note: 'heute, 12:30 Uhr'});
    expect(orderStep(order({...facts, visit_at: '2026-12-29T07:00:00Z'}), today)).toMatchObject({title: 'Planung fertigstellen', field: 'planning'});
  });
  test('material is ordered before the work is planned', () => {
    expect(orderStep(order({procurement_status: 'needed'}), today)).toMatchObject({title: 'Material bestellen', field: 'material'});
    expect(orderStep(order({procurement_status: 'ordered'}), today)).toMatchObject({title: 'Material ist bestellt', kind: 'wait'});
    expect(orderStep(order(), today)).toMatchObject({title: 'Einsatz einteilen', field: 'work'});
  });
  test('after the work comes the acceptance, then the invoice, then the payment', () => {
    expect(orderStep(order({execution_status: 'work_done'}), today)).toMatchObject({title: 'Abnahme vereinbaren'});
    expect(orderStep(order({execution_status: 'work_done', accepted_on: '2026-12-20'}), today)).toMatchObject({title: 'Rechnung schreiben'});
    expect(orderStep(order({status: 'completed', payment_status: 'open'}), today)).toMatchObject({title: 'Zahlung des Kunden', kind: 'wait'});
    expect(orderStep(order({status: 'completed', payment_status: 'paid'}), today)).toEqual({title: 'Abgeschlossen', kind: 'done', field: null});
  });
  test('an order with everything done and paid still has to be closed, by the office', () => {
    const finished = order({execution_status: 'work_done', accepted_on: '2026-12-20', payment_status: 'paid'});
    expect(orderStep(finished, today)).toEqual({title: 'Auftrag abschließen', kind: 'act', field: 'invoice'});
    expect(orderStep(finished, today, nobody)).toMatchObject({title: 'Abschluss durch das Büro', kind: 'wait'});
    expect(orderStep({...finished, payment_status: null}, today, nobody)).toMatchObject({title: 'Abschluss durch das Büro', kind: 'wait'});
    expect(orderStep({...finished, payment_status: 'not_invoiced', free_of_charge: true}, today)).toMatchObject({title: 'Auftrag abschließen'});
    expect(orderStep({...finished, payment_status: 'open'}, today)).toMatchObject({title: 'Zahlung des Kunden'});
  });
  test('paid advances alone ask for the final invoice', () => {
    expect(orderStep(order({execution_status: 'work_done', accepted_on: '2026-12-20', payment_status: 'billed_paid'}), today)).toMatchObject({title: 'Schlussrechnung schreiben', kind: 'act'});
    expect(orderStep(order({status: 'completed', payment_status: 'billed_paid'}), today, nobody)).toMatchObject({title: 'Schlussrechnung offen', kind: 'wait'});
  });
  test('an open defect comes before the acceptance, the invoice and the closing', () => {
    const finished = {execution_status: 'work_done', open_defects: 1};
    for (const facts of [{}, {accepted_on: '2026-12-20'}, {accepted_on: '2026-12-20', payment_status: 'paid'}, {status: 'completed', payment_status: 'paid'}])
      expect(orderStep(order({...finished, ...facts}), today), JSON.stringify(facts)).toEqual({title: 'Mangel beheben', kind: 'act', field: 'work'});
    expect(orderStep(order({...finished, open_defects: 3}), today)).toMatchObject({title: 'Mängel beheben'});
    expect(orderStep(order(finished), today, nobody)).toMatchObject({title: 'Mangel offen', kind: 'wait'});
    // Work that has only begun stays the first thing to name.
    expect(orderStep(order({execution_status: 'in_progress', open_defects: 1, open_work: 1}), today)).toMatchObject({title: 'Arbeiten laufen'});
  });
  test('a paid invoice below the value of the order asks for the rest', () => {
    const finished = order({execution_status: 'work_done', accepted_on: '2026-12-20', payment_status: 'rest_unbilled'});
    expect(orderStep(finished, today)).toEqual({title: 'Rest berechnen', kind: 'act', field: 'invoice'});
    expect(orderStep(finished, today, nobody)).toMatchObject({title: 'Rest noch nicht berechnet', kind: 'wait'});
    // Whoever closed the order has decided about it; the file still names the difference.
    expect(orderStep({...finished, status: 'completed'}, today)).toEqual({title: 'Abgeschlossen', kind: 'done', field: null, note: 'Rest nicht berechnet'});
  });
  test('a completely corrected invoice asks for a new one, never for a final invoice', () => {
    const finished = order({execution_status: 'work_done', accepted_on: '2026-12-20', payment_status: 'corrected'});
    expect(orderStep(finished, today)).toMatchObject({title: 'Rechnung schreiben', kind: 'act'});
    expect(orderStep({...finished, free_of_charge: true}, today)).toMatchObject({title: 'Auftrag abschließen'});
    expect(orderStep({...finished, status: 'completed'}, today)).toEqual({title: 'Abgeschlossen', kind: 'done', field: null, note: 'Rechnung berichtigt'});
  });
  test('an order without work packages goes on after its acceptance', () => {
    const plain = {execution_status: 'unplanned', planning_status: 'not_started', open_work: 0, accepted_on: '2026-12-20'};
    for (const facts of [{}, {planning_status: 'changed_after_release'}, {procurement_status: 'needed'}, {execution_status: 'scheduled'}, {quote_waiting_since: '2026-12-21T09:00:00Z'}]) {
      expect(orderStep(order({...plain, ...facts}), today), JSON.stringify(facts)).toMatchObject({title: 'Rechnung schreiben'});
      expect(orderStep(order({...plain, ...facts, payment_status: 'open'}), today), JSON.stringify(facts)).toMatchObject({title: 'Zahlung des Kunden'});
      expect(orderStep(order({...plain, ...facts, payment_status: 'paid'}), today), JSON.stringify(facts)).toMatchObject({title: 'Auftrag abschließen'});
    }
  });
  test('after the only visit a service order without work packages asks for the acceptance', () => {
    const over = order({execution_status: 'scheduled', planning_status: 'not_started', business_unit: 'service', open_work: 0});
    expect(orderStep(over, today)).toMatchObject({title: 'Abnahme vereinbaren'});
    expect(orderStep({...over, visit_at: '2026-12-29T07:00:00Z', visit_status: 'confirmed'}, today)).toMatchObject({title: 'Einsatz'});
    // Who only sees the own visits cannot know that there is no other one.
    expect(orderStep(over, today, nobody)).toMatchObject({title: 'Einsatz noch offen'});
    // Where a plan belongs to the work, the first visit was the survey.
    expect(orderStep({...over, business_unit: 'bath'}, today)).toMatchObject({title: 'Planung beginnen'});
    expect(orderStep({...over, business_unit: 'bath', planning_status: 'approved'}, today)).toMatchObject({title: 'Einsatz einteilen'});
  });
  test('a visit that is still to come keeps a paid order open', () => {
    const paid = order({execution_status: 'scheduled', open_work: 0, accepted_on: '2026-12-20', payment_status: 'paid', visit_at: '2026-12-29T07:00:00Z', visit_status: 'confirmed'});
    expect(orderStep(paid, today)).toMatchObject({title: 'Einsatz'});
    expect(orderStep({...paid, payment_status: 'not_invoiced'}, today)).toMatchObject({title: 'Rechnung schreiben'});
  });
  test('with work still open an acceptance of one part only brings its invoice forward', () => {
    const part = {execution_status: 'in_progress', open_work: 2, accepted_on: '2026-12-20', work_name: 'Einfassung setzen'};
    expect(orderStep(order(part), today)).toMatchObject({title: 'Rechnung schreiben'});
    for (const payment_status of ['open', 'paid']) expect(orderStep(order({...part, payment_status}), today)).toMatchObject({title: 'Einfassung setzen', kind: 'run'});
  });
  test('without the right to act the list names the state, never an instruction', () => {
    for (const facts of [{planning_status: 'in_planning'}, {procurement_status: 'needed'}, {planning_status: 'not_started'}, {}, {status: 'completed'}]) expect(orderStep(order(facts), today, nobody).kind).not.toBe('act');
  });
});

describe('other lists', () => {
  test('a quote past its day asks to follow up', () => {
    expect(nextStep('quotes', {status: 'published', valid_until: '2026-12-31'}, today)).toMatchObject({title: 'Antwort des Kunden', kind: 'wait', note: 'bis 31. Dezember'});
    expect(nextStep('quotes', {status: 'published', valid_until: '2026-12-01'}, today)).toMatchObject({title: 'Nachfassen', kind: 'act', note: 'abgelaufen am 1. Dezember'});
  });
  test('an inquiry follows the agreed contact day', () => {
    expect(nextStep('inquiries', {status: 'planning', next_contact: '2026-12-24'}, today)).toMatchObject({kind: 'act', note: 'heute'});
    expect(nextStep('inquiries', {status: 'new'}, today)).toMatchObject({title: 'Kunden zurückrufen'});
  });
  test('an overdue invoice asks for a reminder, a paid one for nothing', () => {
    expect(nextStep('invoices', {status: 'issued', payment_status: 'open', due_date: '2026-12-10'}, today)).toMatchObject({title: 'An die Zahlung erinnern', note: 'fällig seit dem 10. Dezember'});
    expect(nextStep('invoices', {status: 'issued', payment_status: 'paid', due_date: '2026-12-10'}, today)).toMatchObject({kind: 'done'});
  });
  test('only an issued invoice that still stands can be owed', () => {
    const issued = {status: 'issued', payment_status: 'open', kind: 'normal'};
    expect(owed(issued)).toBe(true); expect(owed({...issued, payment_status: 'partially_paid'})).toBe(true); expect(owed({status: 'issued', payment_status: 'open'})).toBe(true);
    for (const facts of [{status: 'draft'}, {status: 'validated'}, {status: 'cancelled'}, {payment_status: 'paid'}, {payment_status: 'transferred'}, {kind: 'correction'}, {kind: 'credit'}, {corrected: true}]) expect(owed({...issued, ...facts}), JSON.stringify(facts)).toBe(false);
  });
  test('nobody is reminded of an invoice that was taken back, and a correction waits for the office', () => {
    const late = {status: 'issued', payment_status: 'open', due_date: '2026-12-10', kind: 'normal'};
    expect(nextStep('invoices', {...late, corrected: true}, today)).toEqual({title: 'Vollständig berichtigt', kind: 'done', field: null});
    expect(nextStep('invoices', {...late, corrected: false}, today)).toMatchObject({title: 'An die Zahlung erinnern'});
    expect(nextStep('invoices', {...late, kind: 'correction'}, today)).toMatchObject({title: 'Verrechnen oder erstatten', kind: 'act'});
    expect(nextStep('invoices', {...late, kind: 'correction'}, today, nobody)).toMatchObject({title: 'Noch nicht verrechnet', kind: 'wait'});
    expect(nextStep('invoices', {...late, kind: 'credit', payment_status: 'paid'}, today)).toMatchObject({title: 'Verrechnet', kind: 'done'});
  });
  test('lists without steps have none', () => { expect(nextStep('customers', {status: 'active'}, today)).toBeNull(); });
});

describe('the six parts', () => {
  test('each carries its own word, several can run at once', () => {
    const facts = orderFields(order({planning_status: 'in_planning', procurement_status: 'ordered', execution_status: 'scheduled'}), today);
    expect(facts.map(fact => `${fact.name}: ${fact.word}`)).toEqual(['Angebot: Bestätigt', 'Planung: In Arbeit', 'Material: Bestellt', 'Ausführung: Eingeplant', 'Abnahme: Offen', 'Rechnung: Noch keine']);
    expect(facts.filter(fact => fact.state === 'run')).toHaveLength(3);
    expect(settledFields(facts)).toBe(1);
  });
  test('without the right to see payments the sixth part is missing instead of empty', () => { expect(orderFields(order({payment_status: null}), today)).toHaveLength(5); });
  test('after the acceptance nothing reads as if it had not begun', () => {
    const facts = orderFields(order({execution_status: 'unplanned', planning_status: 'not_started', open_work: 0, accepted_on: '2026-12-20', payment_status: 'rest_unbilled'}), today);
    expect(facts.map(fact => `${fact.name}: ${fact.word}`)).toEqual(['Angebot: Bestätigt', 'Planung: Ohne Planung', 'Material: Kein Bedarf', 'Ausführung: Erledigt', 'Abnahme: Am 20. Dezember', 'Rechnung: Rest nicht berechnet']);
    expect(orderFields(order({execution_status: 'work_done', open_defects: 1}), today)[3]).toMatchObject({word: 'Mangel offen', state: 'stop'});
  });
  test('a closed order names a difference or a corrected invoice, but counts nothing as missing', () => {
    const closed = {status: 'completed', planning_status: 'approved', procurement_status: 'received', execution_status: 'done', accepted_on: '2026-12-20'};
    for (const [payment, word] of [['rest_unbilled', 'Rest nicht berechnet'], ['corrected', 'Berichtigt']]) {
      const facts = orderFields(order({...closed, payment_status: payment}), today);
      expect(facts[5]).toMatchObject({word, state: 'none'}); expect(settledFields(facts)).toBe(6);
      expect(orderFields(order({payment_status: payment}), today)[5]).toMatchObject({word, state: 'open'});
    }
    expect(orderFields(order({...closed, payment_status: 'billed_paid'}), today)[5]).toMatchObject({state: 'run'});
  });
  test('a recorded acceptance names its day', () => { expect(orderFields(order({accepted_on: '2026-12-20'}), today)[4]).toMatchObject({word: 'Am 20. Dezember', state: 'done'}); });
});
