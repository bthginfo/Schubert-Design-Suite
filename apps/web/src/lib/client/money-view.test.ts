import {describe, expect, test} from 'vitest';
import type {MoneyStage} from '@schubert/contracts';
import {entryAmount, entryDay, stageText, stageView} from './money-view.ts';

const stage = (key: MoneyStage['key'], part: Partial<MoneyStage> = {}): MoneyStage => ({key, slug: 'quotes', href: '/quotes', count: 0, open: 0, sums: [], beside: null, entries: [], ...part});
const entry = {id: 'e', title: 'Küche', number: 'A-1', party: 'Familie Muster', amount: '1200.00', currency: 'EUR', day: '2026-12-20', status: 'published'};

describe('the five sums of the office', () => {
  test('say what they count, and whether tax is in them', () => {
    expect(stageText(stage('offered', {count: 1, sums: [{currency: 'EUR', amount: '10.00'}]}))).toBe('netto, 1 Angebot wartet auf Antwort');
    expect(stageText(stage('paid', {count: 14, sums: [{currency: 'EUR', amount: '10.00'}]}))).toBe('brutto, 14 Zahlungen in diesem Jahr');
    expect(stageText(stage('overdue'))).toBe('Nichts überfällig');
  });
  test('name orders without an amount instead of hiding them', () => {
    expect(stageText(stage('ordered', {count: 3, open: 1, sums: [{currency: 'EUR', amount: '10.00'}]}))).toBe('netto, 3 laufende Aufträge, 1 ohne Betrag');
    expect(stageText(stage('ordered', {count: 2, open: 2}))).toBe('2 laufende Aufträge, ohne Betrag');
  });
  test('keep currencies apart in the way to the drafts', () => {
    expect(stageView(stage('offered')).beside!({href: '', count: 2, open: 0, sums: [{currency: 'EUR', amount: '100.00'}, {currency: 'CHF', amount: '50.00'}]})).toMatch(/^2 Entwürfe ansehen \(100,00\s€ und 50,00\sCHF\)$/);
  });
  test('an entry names the day that counts and whether it has passed', () => {
    expect(entryDay('overdue', entry, '2026-12-24')).toEqual({text: 'Seit 4 Tagen fällig', late: true});
    expect(entryDay('overdue', {...entry, day: '2026-12-23'}, '2026-12-24')).toEqual({text: 'Seit gestern fällig', late: true});
    expect(entryDay('offered', entry, '2026-12-24')).toEqual({text: 'Frist abgelaufen', late: true});
    expect(entryDay('ordered', {...entry, day: null}, '2026-12-24')).toEqual({text: 'Kein Termin', late: false});
    expect(entryDay('paid', entry, '2026-12-24').text).toBe('Eingang am 20. Dezember');
  });
  test('a missing amount is named, not shown as zero', () => { expect(entryAmount({...entry, amount: null})).toBe('Betrag fehlt'); expect(entryAmount({...entry, amount: '0.00'})).toMatch(/^0,00/); });
});
