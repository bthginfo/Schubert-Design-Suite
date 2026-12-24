import {describe, expect, test} from 'vitest';
import {nextStep, orderFields, orderStep, settledFields} from './next-step.ts';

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
  test('a recorded acceptance names its day', () => { expect(orderFields(order({accepted_on: '2026-12-20'}), today)[4]).toMatchObject({word: 'Am 20. Dezember', state: 'done'}); });
});
