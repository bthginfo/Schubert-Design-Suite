import {describe, expect, test} from 'vitest';
import {activeStatusGroup, modules} from '@schubert/contracts';
import {activeName, commonStatus, dueWordsFor, leadText, looksFor, overdue, resultSentence, roundAmount, rowNote, runningWork, stateNames, visibleColumns} from './list-view.ts';
import type {AppData, Module, Row} from './types.ts';

const module = (slug: string, keys: string[]): Module => ({slug, label: slug, singular: 'Auftrag', description: '', commandPrefix: '', columns: ['number', ...keys, 'status'], fields: keys.map(key => ({key, label: key, type: key.endsWith('date') ? 'date' : 'text'})), actions: []});
const orders = module('orders', ['title', 'customer_id', 'due_date', 'budget_net']);
const data = {lookups: {}} as unknown as AppData;
const row = (values: Row = {}): Row => ({id: '1', title: 'Grabmal', customer_name: 'K-12 · Familie Lenz', status: 'in_progress', due_date: null, ...values});

describe('columns', () => {
  test('a column nobody fills takes no space, one filled cell is enough to keep it', () => {
    expect(visibleColumns(orders, [row(), row()], data)).toEqual([]);
    expect(visibleColumns(orders, [row(), row({due_date: '2026-12-30'})], data)).toEqual(['due_date']);
  });
  test('amounts the person may not see leave no empty column behind', () => { expect(visibleColumns(orders, [row({due_date: '2026-12-30'})], data)).not.toContain('budget_net'); });
  test('a list filtered by one status does not repeat it in every row', () => {
    const tasks = module('tasks', ['title', 'due_date']);
    expect(visibleColumns(tasks, [row()], data, 'in_progress')).not.toContain('status');
    expect(visibleColumns(tasks, [row()], data, 'active')).toContain('status');
  });
  test('a state all entries share stands once above the list, not in every row', () => {
    const tasks = module('tasks', ['title', 'due_date']);
    expect(visibleColumns(tasks, [row({status: 'open'}), row({status: 'open'})], data)).not.toContain('status');
    expect(visibleColumns(tasks, [row({status: 'open'}), row({status: 'done'})], data)).toContain('status');
    expect(commonStatus([row({status: 'open'}), row({status: 'open'})])).toBe('open');
    expect(commonStatus([row({status: 'open'}), row({status: 'done'})])).toBeNull();
    expect(resultSentence('tasks', 7, 7, false, {status: 'open', quick: {week: 5}})).toBe('7 Aufgaben offen, 5 davon diese Woche fällig.');
  });
  test('where „Als Nächstes“ stands, the state is not told twice', () => { expect(visibleColumns(orders, [row()], data)).not.toContain('status'); });
  test('the second line names the customer without the number', () => { expect(rowNote(row(), orders, data)).toBe('Familie Lenz'); expect(leadText(row(), orders, data)).toBe('Grabmal'); });
  test('running work of a customer reads as a phrase', () => { expect(runningWork({running_orders: 1, running_quotes: 2})).toBe('1 Auftrag, 2 Angebote'); expect(runningWork({running_orders: 0})).toBe('—'); });
});
describe('the sentence above the list', () => {
  test('names what is shown', () => {
    expect(resultSentence('orders', 13, 13, false, {})).toBe('13 Aufträge.');
    expect(resultSentence('orders', 12, 12, false, {status: 'active', due: 'week'})).toBe('12 laufende Aufträge sind diese Woche fällig.');
    expect(resultSentence('orders', 1, 1, false, {status: 'active'})).toBe('1 laufender Auftrag.');
    expect(resultSentence('quotes', 1, 1, false, {waiting: true})).toBe('1 Angebot wartet auf den Kunden.');
    expect(resultSentence('orders', 2, 2, false, {query: 'Lenz', mine: true})).toBe('2 Aufträge zu „Lenz“ sind Ihnen zugeteilt.');
    expect(resultSentence('orders', 2, 2, false, {due: 'week', mine: true})).toBe('2 Aufträge sind diese Woche fällig und Ihnen zugeteilt.');
    expect(resultSentence('tasks', 5, 5, false, {status: 'open', due: 'week'})).toBe('5 offene Aufgaben sind diese Woche fällig.');
    expect(resultSentence('defects', 1, 1, false, {status: 'open', mine: true})).toBe('1 offener Mangel ist Ihnen zugeteilt.');
    expect(resultSentence('orders', 4, 4, false, {status: 'in_progress', due: 'week'})).toBe('4 Aufträge in Arbeit sind diese Woche fällig.');
  });
  test('without a filter for the day it says what presses, the overdue first', () => {
    expect(resultSentence('orders', 13, 13, false, {quick: {week: 4, late: 0}})).toBe('13 Aufträge, 4 davon diese Woche fällig.');
    expect(resultSentence('tasks', 6, 6, false, {status: 'active', quick: {week: 4, late: 1}})).toBe('6 offene Aufgaben, 1 davon überfällig.');
    expect(resultSentence('quotes', 5, 5, false, {quick: {week: 1}})).toBe('5 Angebote, 1 davon läuft diese Woche ab.');
    expect(resultSentence('orders', 3, 3, false, {quick: {late: 3}})).toBe('3 Aufträge, alle überfällig.');
  });
  test('nothing found keeps its grammar', () => {
    expect(resultSentence('inquiries', 0, 0, false, {status: 'new'})).toBe('Keine Anfrage neu eingegangen.');
    expect(resultSentence('orders', 0, 0, false, {})).toBe('Noch kein Auftrag.');
    expect(resultSentence('orders', 0, 0, false, {status: 'active'})).toBe('Kein laufender Auftrag.');
    expect(resultSentence('orders', 0, 0, false, {waiting: true})).toBe('Kein Auftrag wartet auf den Kunden.');
    expect(resultSentence('tasks', 0, 0, false, {mine: true})).toBe('Ihnen ist keine Aufgabe zugeteilt.');
    expect(resultSentence('orders', 0, 0, false, {status: 'draft', due: 'late'})).toBe('Kein Auftrag passt zu dieser Auswahl.');
  });
  test('lists without a total say so', () => { expect(resultSentence('audit', undefined, 25, true, {})).toBe('Mehr als 25 Einträge.'); });
});
describe('dates', () => {
  test('only open entries can be late', () => {
    expect(overdue({due_date: '2026-12-01', status: 'in_progress'}, 'due_date', 'orders', '2026-12-24')).toBe(true);
    expect(overdue({due_date: '2026-12-01', status: 'completed'}, 'due_date', 'orders', '2026-12-24')).toBe(false);
    expect(overdue({due_date: '2026-12-01', status: 'draft'}, 'due_date', 'invoices', '2026-12-24')).toBe(false);
  });
});
test('orders are compared by size, invoices to the cent', () => {
  expect(roundAmount('7.180,00\u00a0€', 'orders')).toBe('7.180\u00a0€');
  expect(roundAmount('7.180,50\u00a0€', 'orders')).toBe('7.180,50\u00a0€');
  expect(roundAmount('7.180,00\u00a0€', 'invoices')).toBe('7.180,00\u00a0€');
});
test('a separating dot never starts a line', () => { expect(leadText(row({title: 'Empfang · Aufmaß und Umsetzung'}), orders, data)).toBe('Empfang\u00a0· Aufmaß und Umsetzung'); });
describe('marks above a list', () => {
  test.each(modules.map(item => [item.slug, item] as const))('%s: no two marks carry the same name', (slug, item) => {
    const values = [...new Set([...(item.states ?? []), ...item.actions.flatMap(action => [...(action.statuses ?? []), ...(action.targetStatus ? [action.targetStatus] : [])])])];
    const names = ['Alle', ...Object.values(stateNames(slug, values)), ...(activeStatusGroup(slug) ? [activeName(slug)] : []), 'Meine', dueWordsFor(slug).week.mark, dueWordsFor(slug).late.mark, 'Wartet auf Kunden', 'Archiv'];
    expect(names.filter((name, index) => names.indexOf(name) !== index)).toEqual([]);
  });
  test('two states with one name are numbered in the order of the work', () => { expect(Object.values(stateNames('orders', ['in_progress', 'running', 'done'])).length).toBe(3); });
});
test('every area has at least the plain list', () => { expect(looksFor('audit')).toEqual(['list']); expect(looksFor('orders')).toHaveLength(3); });
