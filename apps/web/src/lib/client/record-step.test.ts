import {describe, expect, test} from 'vitest';
import {orderStep} from './next-step.ts';
import {orderDoor} from './record-step.ts';
import type {Action, AppData, Row} from './types.ts';

const o1 = '11111111-1111-4111-8111-111111111111', today = '2026-12-24', all = () => true, none = () => false;
const confirm = {name: 'sales.order.confirm', label: 'Auftrag bestätigen'} as Action, complete = {name: 'sales.order.complete', label: 'Auftrag abschließen'} as Action;
const order = (values: Row = {}): Row => ({id: o1, status: 'in_progress', planning_status: 'approved', procurement_status: 'no_need', execution_status: 'unplanned', payment_status: 'not_invoiced', business_unit: 'bath', ...values});
const data = (related: Row = {}, orderHandoff: Row = {plans: [{id: 'p1'}]}) => ({related, summary: {orderHandoff}}) as unknown as AppData;
const door = (values: Row, facts: AppData = data(), may: (permission: string) => boolean = all) => { const record = order(values), step = orderStep(record, today, may); return {title: step.title, ...orderDoor(step, {record, data: facts, actions: may('sales') ? [confirm, complete] : [], may, opens: may, canPlan: may('planning')})}; };

describe('the button beside the next step', () => {
  test('confirms a draft with the ordinary action', () => { expect(door({status: 'draft'})).toMatchObject({title: 'Auftrag bestätigen', action: confirm, label: 'Auftrag bestätigen'}); });
  test('closes an order once everything is done and paid', () => {
    const finished = {execution_status: 'work_done', accepted_on: '2026-12-20', payment_status: 'paid'};
    expect(door(finished)).toMatchObject({title: 'Auftrag abschließen', action: complete, label: 'Auftrag abschließen', detail: 'Alles erledigt und bezahlt.'});
    expect(door({...finished, payment_status: 'not_invoiced', free_of_charge: true})).toMatchObject({action: complete, detail: 'Alles erledigt, zu berechnen ist nichts.'});
    // Who may not see payments learns nothing about them.
    expect(door({...finished, payment_status: null}, data(), none)).toMatchObject({title: 'Abschluss durch das Büro', detail: 'Die Arbeit ist erledigt und abgenommen.'});
  });
  test('opens the one plan, or the choice when there are several or none', () => {
    expect(door({work_kind: 'survey', work_status: 'open'})).toMatchObject({title: 'Aufmaß offen', label: 'Plan öffnen', href: '/studio/p1'});
    expect(door({planning_status: 'in_planning'}, data({}, {plans: [{id: 'p1'}, {id: 'p2'}]}))).toMatchObject({label: 'Planungen ansehen', href: '/studio?order=' + o1});
    expect(door({planning_status: 'not_started'}, data({}, {plans: []}))).toMatchObject({title: 'Planung beginnen', label: 'Planung beginnen', href: '/studio?order=' + o1});
  });
  test('takes the order along when something new begins', () => {
    for (const [values, slug] of [[{procurement_status: 'needed'}, 'purchase-orders'], [{}, 'dispatch'], [{execution_status: 'work_done'}, 'acceptances'], [{status: 'completed'}, 'invoices']] as const)
      expect(door(values).href).toSatisfy((href: string) => href.startsWith(`/${slug}?`) && href.includes('create=1') && href.includes('order_id=' + o1));
  });
  test('names the visit and the person who drives', () => {
    expect(door({visit_at: '2026-12-24T11:30:00Z', visit_status: 'confirmed'}, data({}, {plans: [], assignment: {id: 'v1', title: 'Fundament setzen', status: 'confirmed', employee_name: 'Anna'}}))).toMatchObject({title: 'Einsatz', detail: 'Fundament setzen', owner: 'Anna', href: '/assignments/v1'});
  });
  test('opens a draft that already lies there instead of an empty form', () => {
    const finished = {execution_status: 'work_done', accepted_on: '2026-12-20'}, invoices = (...items: Row[]) => data({invoices: items});
    expect(door({execution_status: 'work_done'}, data({acceptance_reports: [{id: 'a2', status: 'draft'}]}))).toMatchObject({title: 'Abnahme vereinbaren', label: 'Entwurf der Abnahme öffnen', href: '/acceptances/a2'});
    expect(door(finished, invoices({id: 'r1', status: 'draft', kind: 'normal'}))).toMatchObject({title: 'Rechnung schreiben', label: 'Entwurf der Rechnung öffnen', href: '/invoices/r1'});
    expect(door(finished, invoices({id: 'r1', status: 'validated', kind: 'normal'}))).toMatchObject({label: 'Geprüfte Rechnung öffnen', href: '/invoices/r1'});
    expect(door({...finished, payment_status: 'rest_unbilled'}, invoices({id: 'r2', status: 'draft', kind: 'normal'}, {id: 'r1', status: 'issued', kind: 'normal'}))).toMatchObject({title: 'Rest berechnen', href: '/invoices/r2'});
    // A correction is no invoice for the order, and an advance no final one.
    expect(door({...finished, payment_status: 'corrected'}, invoices({id: 'r2', status: 'draft', kind: 'correction'})).href).toContain('/invoices?');
    expect(door({...finished, payment_status: 'billed_paid'}, invoices({id: 'r2', status: 'draft', kind: 'advance'})).href).toContain('/invoices?');
    expect(door({...finished, payment_status: 'billed_paid'}, invoices({id: 'r2', status: 'draft', kind: 'final'}))).toMatchObject({title: 'Schlussrechnung schreiben', href: '/invoices/r2'});
    // Opened as a normal invoice, the form would bill what the paid advances already cover.
    const settle = door({...finished, payment_status: 'billed_paid'}, invoices({id: 'r3', status: 'issued', kind: 'advance'}));
    expect(settle).toMatchObject({title: 'Schlussrechnung schreiben', label: 'Schlussrechnung anlegen'}); expect(settle.href).toMatch(/^\/invoices\?create=1&.*&kind=final$/);
    expect(door({...finished, payment_status: 'not_invoiced'}, invoices()).href).not.toContain('kind=');
  });
  test('leads to the open defect', () => {
    const finished = {execution_status: 'work_done', open_defects: 1};
    expect(door(finished, data({defects: [{id: 'm2', title: 'Kante bestoßen', status: 'in_progress'}, {id: 'm1', title: 'Fuge', status: 'done'}]}))).toMatchObject({title: 'Mangel beheben', detail: '„Kante bestoßen“ ist noch offen.', label: 'Mangel öffnen', href: '/defects/m2'});
    expect(door({...finished, open_defects: 2}, data({defects: [{id: 'm2', title: 'A', status: 'open'}, {id: 'm1', title: 'B', status: 'open'}]}))).toMatchObject({title: 'Mängel beheben', detail: 'Zwei Mängel sind noch offen.', href: '?tab=services'});
  });
  test('opens the visit the step speaks of, not another one', () => {
    const planned = data({}, {plans: [], assignment: {id: 'later', title: 'Montage', status: 'confirmed', employee_name: 'Anna'}});
    expect(door({visit_id: 'first', visit_at: '2026-12-24T11:30:00Z', visit_status: 'draft', visit_title: 'Aufmaß', visit_person: 'Ben'}, planned)).toMatchObject({title: 'Einsatz bestätigen', detail: 'Aufmaß', owner: 'Ben', href: '/dispatch/first'});
  });
  test('explains every state, and offers no button to a person who may not act', () => {
    const states: Row[] = [{status: 'draft'}, {status: 'draft', quote_waiting_since: '2026-12-21T09:00:00Z'}, {plan_waiting_since: '2026-12-21T09:00:00Z'}, {planning_status: 'survey_open'}, {work_kind: 'survey', work_status: 'in_progress'}, {planning_status: 'changed_after_release'}, {planning_status: 'in_planning'}, {planning_status: 'not_started'},
      {procurement_status: 'needed'}, {procurement_status: 'order_prepared'}, {procurement_status: 'partially_ordered'}, {procurement_status: 'ordered'}, {procurement_status: 'partially_received'}, {execution_status: 'rework_open'}, {execution_status: 'work_done'}, {status: 'completed'}, {status: 'completed', payment_status: 'open'}, {status: 'completed', payment_status: 'partially_paid'}, {status: 'completed', payment_status: 'disputed'},
      {status: 'completed', payment_status: 'billed_paid'}, {execution_status: 'work_done', accepted_on: '2026-12-20', payment_status: 'paid'}, {execution_status: 'work_done', accepted_on: '2026-12-20', payment_status: 'rest_unbilled'}, {execution_status: 'work_done', accepted_on: '2026-12-20', payment_status: 'corrected'}, {execution_status: 'work_done', open_defects: 1}, {execution_status: 'work_done', open_defects: 2}, {execution_status: 'work_done', accepted_on: '2026-12-20', free_of_charge: true}, {}];
    for (const values of states) {
      expect(door(values).detail, JSON.stringify(values)).toBeTruthy();
      expect(door(values).label, JSON.stringify(values)).toBeTruthy();
      const reader = door(values, data(), none);
      expect(reader.detail, JSON.stringify(values)).toBeTruthy(); expect(reader.href ?? reader.action, JSON.stringify(values)).toBeUndefined();
    }
  });
});
