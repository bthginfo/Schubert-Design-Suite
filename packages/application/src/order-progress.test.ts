import { describe, expect, it } from 'vitest';
import { progressFrom } from './order-progress';

type Facts = Parameters<typeof progressFrom>[0];
const facts = (values: Partial<Facts> = {}): Facts => ({
  id: 'a', status: 'in_progress', plans: 0, released: 0, outdated: 0, survey_open: 0, planning_work: 0,
  po_draft: 0, po_ordered: 0, po_partial: 0, po_received: 0, needs: 0, reserved: 0,
  packages: 2, packages_done: 2, packages_running: 0, rework: 0, appointments: 1, defects: 0,
  claims: 0, claims_open: 0, claims_touched: 0, claims_disputed: 0, standing: 0, advances: 0, settled: 0, unbilled: null, ...values,
});
/** One ordinary invoice, paid, over the whole value of the order. */
const paid = { claims: 1, claims_touched: 1, standing: 1, settled: 1, unbilled: '0.00' };
const payment = (values: Partial<Facts>, commercial = true) => progressFrom(facts(values), commercial).payment_status;

describe('the state of an order', () => {
  it('counts the work and the defects that still keep it from being closed', () => {
    expect(progressFrom(facts({ defects: 2 }), true)).toMatchObject({ execution_status: 'work_done', open_defects: 2, open_work: 0 });
    expect(progressFrom(facts({ packages: 3, packages_done: 1 }), true)).toMatchObject({ open_work: 2 });
    expect(progressFrom(facts({ packages: 0, packages_done: 0 }), true)).toMatchObject({ open_work: 0, open_defects: 0 });
    expect(progressFrom(facts({ status: 'cancelled', defects: 1, packages: 3 }), true)).toMatchObject({ open_work: 0, open_defects: 0 });
  });
  it('is paid once a paid invoice covers the value', () => {
    expect(payment(paid)).toBe('paid');
    // Old orders without a value keep the former rule; differences below one unit come from rounding.
    expect(payment({ ...paid, unbilled: null })).toBe('paid');
    expect(payment({ ...paid, unbilled: '0.40' })).toBe('paid');
    expect(payment({ ...paid, unbilled: '-12.00' })).toBe('paid');
  });
  it('does not take a paid invoice for everything after the value has risen', () => {
    expect(payment({ ...paid, unbilled: '300.00' })).toBe('rest_unbilled');
    expect(payment({ ...paid, claims_open: 1, unbilled: '300.00' })).toBe('partially_paid');
  });
  it('asks for the final invoice after advances, and not after partial invoices over the whole value', () => {
    expect(payment({ ...paid, settled: 0, advances: 1, unbilled: '1000.00' })).toBe('billed_paid');
    expect(payment({ ...paid, settled: 0, unbilled: '1000.00' })).toBe('billed_paid');
    expect(payment({ ...paid, settled: 0, unbilled: null })).toBe('billed_paid');
    expect(payment({ ...paid, settled: 0, unbilled: '0.00' })).toBe('paid');
  });
  it('tells a completely corrected invoice from a missing final invoice', () => {
    expect(payment({ claims: 2, claims_touched: 2, standing: 0, unbilled: '1000.00' })).toBe('corrected');
  });
  it('says nothing about money to people without that right', () => {
    expect(payment(paid, false)).toBeNull();
    expect(payment({ ...paid, unbilled: '300.00' }, false)).toBeNull();
  });
});
