import {describe, expect, test} from 'vitest';
import {orderStep} from './next-step.ts';
import {orderDoor} from './record-step.ts';
import type {Action, AppData, Row} from './types.ts';

const o1 = '11111111-1111-4111-8111-111111111111', today = '2026-12-24', all = () => true, none = () => false;
const confirm = {name: 'sales.order.confirm', label: 'Auftrag bestätigen'} as Action;
const order = (values: Row = {}): Row => ({id: o1, status: 'in_progress', planning_status: 'approved', procurement_status: 'no_need', execution_status: 'unplanned', payment_status: 'not_invoiced', business_unit: 'bath', ...values});
const data = (related: Row = {}, orderHandoff: Row = {plans: [{id: 'p1'}]}) => ({related, summary: {orderHandoff}}) as unknown as AppData;
const door = (values: Row, facts: AppData = data(), may: (permission: string) => boolean = all) => { const record = order(values), step = orderStep(record, today, may); return {title: step.title, ...orderDoor(step, {record, data: facts, actions: may('sales') ? [confirm] : [], may, opens: may, canPlan: may('planning')})}; };

describe('the button beside the next step', () => {
  test('confirms a draft with the ordinary action', () => { expect(door({status: 'draft'})).toMatchObject({title: 'Auftrag bestätigen', action: confirm, label: 'Auftrag bestätigen'}); });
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
  test('explains every state, and offers no button to a person who may not act', () => {
    const states: Row[] = [{status: 'draft'}, {status: 'draft', quote_waiting_since: '2026-12-21T09:00:00Z'}, {plan_waiting_since: '2026-12-21T09:00:00Z'}, {planning_status: 'survey_open'}, {work_kind: 'survey', work_status: 'in_progress'}, {planning_status: 'changed_after_release'}, {planning_status: 'in_planning'}, {planning_status: 'not_started'},
      {procurement_status: 'needed'}, {procurement_status: 'order_prepared'}, {procurement_status: 'partially_ordered'}, {procurement_status: 'ordered'}, {procurement_status: 'partially_received'}, {execution_status: 'rework_open'}, {execution_status: 'work_done'}, {status: 'completed'}, {status: 'completed', payment_status: 'open'}, {status: 'completed', payment_status: 'partially_paid'}, {status: 'completed', payment_status: 'disputed'}, {}];
    for (const values of states) {
      expect(door(values).detail, JSON.stringify(values)).toBeTruthy();
      expect(door(values).label, JSON.stringify(values)).toBeTruthy();
      const reader = door(values, data(), none);
      expect(reader.detail, JSON.stringify(values)).toBeTruthy(); expect(reader.href ?? reader.action, JSON.stringify(values)).toBeUndefined();
    }
  });
});
