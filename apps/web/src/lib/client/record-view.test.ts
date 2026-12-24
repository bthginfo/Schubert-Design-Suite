import {describe, expect, it} from 'vitest';
import type {HistoryEntry} from '@schubert/contracts';
import {historyDays, inOrder, kin, relatedFacts, spanWord} from './record-view';
import type {AppData, Row} from './types';

const now = Date.parse('2026-12-24T10:00:00.000Z'), today = '2026-12-24';
const entry = (id: string, at: string, more: Partial<HistoryEntry> = {}): HistoryEntry => ({id, at, kind: 'work', title: id, ...more});
const data = {lookups: {team: [{id: 'e1', name: 'Anna Beispiel'}]}, settings: {currency: 'EUR'}} as unknown as AppData;
const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const facts = (key: string, row: Row) => { const read = relatedFacts(key, row, today, data); return {...read, title: plain(read.title), note: plain(read.note), amount: plain(read.amount)}; };

describe('history by days', () => {
  it('separates what comes from what has been, nearest first and latest first', () => {
    const {coming, days} = historyDays([
      entry('alt', '2026-12-10T09:00:00.000Z', {ends: '2026-12-10T11:00:00.000Z'}), entry('januar', '2027-01-12T07:00:00.000Z', {ends: '2027-01-12T15:00:00.000Z'}),
      entry('mittag', '2026-12-24T11:30:00.000Z', {ends: '2026-12-24T15:00:00.000Z'}), entry('morgens', '2026-12-24T08:00:00.000Z'), entry('gestern', '2026-12-23T08:00:00.000Z')
    ], now);
    expect(coming.map(item => item.id)).toEqual(['mittag', 'januar']);
    expect(days.map(day => [day.label, day.entries.map(item => item.id)])).toEqual([['Heute', ['morgens']], ['Gestern', ['gestern']], ['10. Dezember', ['alt']]]);
  });
  it('keeps a visit that is under way among what comes, until it has ended', () => {
    const visit = entry('jetzt', '2026-12-24T09:00:00.000Z', {ends: '2026-12-24T11:00:00.000Z'});
    expect(historyDays([visit], now).coming).toHaveLength(1);
    expect(historyDays([visit], Date.parse('2026-12-24T11:00:01.000Z')).days[0]!.entries).toHaveLength(1);
  });
  it('lists open work with its day before everything else, even when the day has passed', () => {
    const {coming, days} = historyDays([entry('offen', '2026-12-20T12:00:00.000Z', {due: true}), entry('termin', '2026-12-28T08:00:00.000Z', {ends: '2026-12-28T09:00:00.000Z'})], now);
    expect(coming.map(item => item.id)).toEqual(['offen', 'termin']);
    expect(days).toEqual([]);
  });
  it('sorts an entry shortly after midnight into the day of the company, not of Greenwich', () => {
    expect(historyDays([entry('nachts', '2026-12-23T23:30:00.000Z')], now).days[0]!.label).toBe('Heute');
  });
  it('says a stretch of time with one day or with both', () => {
    expect(plain(spanWord('2026-12-24T11:30:00.000Z', '2026-12-24T15:30:00.000Z', today))).toBe('heute, 12:30 bis 16:30 Uhr');
    expect(plain(spanWord('2027-01-12T07:00:00.000Z', '2027-01-13T15:00:00.000Z', today))).toBe('12. Januar, 8:00 Uhr bis 13. Januar, 16:00 Uhr');
    expect(plain(spanWord('2026-12-24T11:30:00.000Z', null, today))).toBe('heute, 12:30 Uhr');
  });
});

describe('a belonging record in one line', () => {
  it('names the day that matters and says when it has passed', () => {
    expect(facts('invoices', {id: '1', number: 'RE-1', title: 'Schlussrechnung', status: 'issued', payment_status: 'open', due_date: '2026-12-20', gross_total: '1190', currency: 'EUR'}))
      .toEqual({title: 'Schlussrechnung', note: 'RE-1, fällig 20. Dezember, überfällig', amount: '1.190,00 €', status: 'open'});
    expect(facts('invoices', {id: '1', number: 'RE-1', title: 'Schlussrechnung', status: 'issued', payment_status: 'paid', due_date: '2026-12-20'}).note).toBe('RE-1, fällig 20. Dezember');
  });
  it('tells a visit by its time and person', () => {
    expect(facts('dispatch_assignments', {id: '1', title: 'Stein setzen', status: 'confirmed', employee_id: 'e1', starts_at: '2026-12-24T11:30:00.000Z', ends_at: '2026-12-24T15:30:00.000Z'}).note).toBe('heute, 12:30 bis 16:30 Uhr, Anna Beispiel');
  });
  it('tells a place by its address and a grave by what has to be observed', () => {
    expect(facts('sites', {id: '1', name: 'Haus am See', address: 'Seestraße 1, 14467 Potsdam', status: 'active'})).toMatchObject({note: 'Seestraße 1, 14467 Potsdam', status: ''});
    expect(facts('grave_plots', {id: '1', name: 'Doppelgrab', grave_number: '12 b', cemetery_name: 'Waldfriedhof, Berlin', permit_required: true, status: 'active'}).note).toBe('Grab 12 b, Waldfriedhof, Berlin, Genehmigung erforderlich');
  });
  it('never repeats the number that is already the name', () => {
    expect(facts('quotes', {id: '1', number: 'ANG-7', title: null, status: 'draft', created_at: '2026-12-24T07:00:00.000Z'}).note).toBe('von heute');
  });
  it('lists visits like a calendar: the nearest one first, past ones after it, called-off ones last', () => {
    const visit = (id: string, start: string, status = 'confirmed') => ({id, status, starts_at: start + ':00:00.000Z', ends_at: start.slice(0, 11) + String(Number(start.slice(11)) + 2).padStart(2, '0') + ':00:00.000Z'}) as Row;
    const items = [visit('abgesagt', '2026-12-25T08', 'cancelled'), visit('januar', '2027-01-12T07'), visit('vorgestern', '2026-12-22T07'), visit('gestern', '2026-12-23T07'), visit('heute', '2026-12-24T09')];
    expect(inOrder('dispatch_assignments', items, now).map(item => item.id)).toEqual(['heute', 'januar', 'gestern', 'vorgestern', 'abgesagt']);
    expect(inOrder('tasks', items, now)).toBe(items);
  });
  it('has a German heading and a singular for every kind of record', () => {
    for (const [key, {title, one}] of Object.entries(kin)) { expect(title, key).toMatch(/^[A-ZÄÖÜ]/); expect(one, key).toMatch(/^[A-ZÄÖÜ]/); }
  });
});
