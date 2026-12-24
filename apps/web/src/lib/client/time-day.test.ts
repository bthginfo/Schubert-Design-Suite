import {describe, expect, it} from 'vitest';
import {addPause, changeText, choicesOf, clampEdge, correctionPayload, draftOf, dropPiece, edgeProblems, edgesOf, gapsOf, instantOn, lastDays, minuteOn, moveEdge, nearestInstant, onDay, pauseHint, piecesOf, reviewHints, splitPiece, strikePiece, totalsOf, type Piece} from './time-day.ts';

const at = (time: string, day = '2026-12-24') => Date.parse(`${day}T${time}:00+01:00`);
const iso = (time: string, day?: string) => new Date(at(time, day)).toISOString();
const work = (from: string, to: string | null, orderId: string | null = 'a', activity = 'Montage'): Piece => ({id: from, kind: 'work', from: at(from), to: to ? at(to) : null, orderId, activity, assigned: true});
const pause = (from: string, to: string): Piece => ({id: from, kind: 'break', from: at(from), to: at(to), orderId: null, activity: '', assigned: true});

describe('pieces of a day', () => {
  it('cuts work where the order changes and leaves pauses whole', () => {
    const pieces = piecesOf([
      {id: 's1', kind: 'work', started_at: iso('07:00'), ended_at: iso('12:00')},
      {id: 's2', kind: 'break', started_at: iso('12:00'), ended_at: iso('12:30')},
      {id: 's3', kind: 'work', started_at: iso('12:30'), ended_at: null}
    ], [
      {started_at: iso('07:00'), ended_at: iso('10:00'), order_id: 'a', activity: 'Aufmaß'},
      {started_at: iso('10:00'), ended_at: iso('12:00'), order_id: 'b', activity: 'Montage'},
      {started_at: iso('12:30'), ended_at: null, order_id: 'b', activity: 'Montage'}
    ]);
    expect(pieces.map(piece => [piece.kind, piece.orderId, piece.from, piece.to])).toEqual([
      ['work', 'a', at('07:00'), at('10:00')], ['work', 'b', at('10:00'), at('12:00')], ['break', null, at('12:00'), at('12:30')], ['work', 'b', at('12:30'), null]
    ]);
    expect(totalsOf(pieces, at('13:00'))).toEqual({work: 5.5 * 3600, rest: 1800});
  });
  it('shows work without an assignment instead of hiding it', () => {
    const pieces = piecesOf([{id: 's1', kind: 'work', started_at: iso('07:00'), ended_at: iso('09:00')}], [{started_at: iso('07:30'), ended_at: iso('08:00'), order_id: 'a'}]);
    expect(pieces.map(piece => piece.assigned)).toEqual([false, true, false]);
    expect(pieces.at(-1)).toMatchObject({from: at('08:00'), to: at('09:00')});
  });
  it('takes the order from recordings of this device', () => {
    expect(piecesOf([{id: 'x', kind: 'work', start_at: iso('07:00'), end_at: null, order_id: 'a', activity: 'Montage'}])).toEqual([{id: 'x', kind: 'work', from: at('07:00'), to: null, orderId: 'a', activity: 'Montage', assigned: true}]);
  });
  it('names time nobody recorded, but not a few minutes', () => {
    expect(gapsOf([work('07:00', '09:00'), work('09:03', '11:00'), work('11:45', '12:00')])).toEqual([{from: at('11:00'), to: at('11:45')}]);
  });
  it('asks about a missing pause at the same limits as the review', () => {
    expect(pauseHint({work: 6 * 3600, rest: 0})).toBe('');
    expect(pauseHint({work: 6.5 * 3600, rest: 0})).toContain('30 Minuten Pause üblich, erfasst ist noch keine');
    expect(pauseHint({work: 9.5 * 3600, rest: 1800})).toContain('45 Minuten Pause üblich, erfasst sind 30 Minuten');
  });
  it('places work past midnight on the day it began', () => {
    expect(minuteOn('2026-12-24', at('00:30', '2026-12-25'))).toBe(1470);
    expect(instantOn('2026-12-24', 1470)).toBe(at('00:30', '2026-12-25'));
  });
});

describe('correcting a session', () => {
  const day = [work('07:00', '12:00'), pause('12:00', '12:30'), work('12:30', '16:00', 'b')];
  it('covers the session without a hole', () => {
    const draft = draftOf([work('07:10', '12:00'), work('12:30', '16:00')], at('07:00'), at('16:00'));
    expect(edgesOf(draft)).toEqual([at('07:00'), at('07:10'), at('12:00'), at('12:30'), at('16:00')]);
    expect(draft.map(piece => piece.assigned)).toEqual([false, true, false, true]);
  });
  it('moves one time for both neighbours', () => {
    const moved = moveEdge(day, 1, at('12:15'));
    expect(moved[0]!.to).toBe(at('12:15')); expect(moved[1]!.from).toBe(at('12:15')); expect(moved[2]).toEqual(day[2]);
    expect(clampEdge(day, 1, at('13:00'))).toBe(at('12:29')); expect(clampEdge(day, 3, at('18:00'), at('17:00'))).toBe(at('17:00'));
  });
  it('reads a typed time as the nearest one', () => {
    expect(nearestInstant(at('23:30'), 15)).toBe(at('00:15', '2026-12-25'));
    expect(nearestInstant(at('08:02'), 7 * 60 + 45)).toBe(at('07:45'));
  });
  it('adds a pause in the middle and takes it out again', () => {
    const added = addPause([work('07:00', '12:00')], 0, 30, 'p')!;
    expect(added.map(piece => [piece.kind, piece.from, piece.to])).toEqual([['work', at('07:00'), at('09:15')], ['break', at('09:15'), at('09:45')], ['work', at('09:45'), at('12:00')]]);
    expect(dropPiece(added, 1)).toMatchObject([{kind: 'work', from: at('07:00'), to: at('12:00')}]);
    expect(addPause([work('07:00', '07:20')], 0, 30, 'p')).toBeNull();
  });
  it('gives the time of a removed piece to its neighbour', () => {
    expect(dropPiece(day, 0).map(piece => piece.from)).toEqual([at('07:00'), at('12:30')]);
    expect(dropPiece(day, 1).map(piece => [piece.orderId, piece.to])).toEqual([['a', at('12:30')], ['b', at('16:00')]]);
  });
  it('cuts work in two for a change of order', () => {
    expect(splitPiece([work('08:00', '12:00')], 0, 'n')!.map(piece => [piece.id, piece.from, piece.to])).toEqual([['08:00', at('08:00'), at('10:00')], ['n', at('10:00'), at('12:00')]]);
    expect(splitPiece(day, 1, 'n')).toBeNull();
  });
  it('strikes the last piece with the pause before it', () => {
    expect(strikePiece(day, 2)).toEqual([day[0]]); expect(strikePiece(day, 0)).toEqual([day[2]]); expect(strikePiece(day, 1)).toEqual(day);
  });
  it('names what a reviewer should look at', () => {
    expect(reviewHints({work: 8.25 * 3600, rest: 900})).toEqual(['Nur 15 Minuten Pause bei 8:15 Stunden Arbeit']);
    expect(reviewHints({work: 10.5 * 3600, rest: 2700})).toEqual(['10:30 Stunden Arbeit, mehr als zehn']);
    expect(reviewHints({work: 4 * 3600, rest: 0}, ['Vom Server'])).toEqual(['Vom Server']); expect(reviewHints({work: 4 * 3600, rest: 0})).toEqual([]);
  });
  it('sums up a correction in one line', () => {
    expect(changeText({work: 9000, rest: 0}, {work: 7200, rest: 1800})).toBe('30 Min. weniger Arbeit, 30 Min. mehr Pause');
    expect(changeText({work: 3600, rest: 0}, {work: 9000, rest: 0})).toBe('1 Std. 30 Min. mehr Arbeit'); expect(changeText({work: 1, rest: 0}, {work: 1, rest: 0})).toBe('Gleiche Dauer');
  });
  it('keeps an older day that came back with a question in sight', () => {
    expect(lastDays([], [{starts_on: '2026-12-01', status: 'returned'}, {starts_on: '2026-12-02', status: 'approved'}], at('12:00')).map(item => [item.day, item.state])).toEqual([['2026-12-01', 'returned']]);
  });
  it('says which time is out of order', () => {
    expect(edgeProblems(moveEdge(day, 1, at('06:00')), at('18:00'))).toEqual({1: 'Liegt nicht nach der Zeit darüber.'});
    expect(edgeProblems(day, at('15:00'))).toEqual({3: 'Liegt in der Zukunft.'});
  });
  it('sends pauses and gapless work', () => {
    expect(correctionPayload(day)).toEqual({
      started_at: iso('07:00'), ended_at: iso('16:00'), breaks: [{started_at: iso('12:00'), ended_at: iso('12:30')}],
      allocations: [{started_at: iso('07:00'), ended_at: iso('12:00'), order_id: 'a', activity: 'Montage'}, {started_at: iso('12:30'), ended_at: iso('16:00'), order_id: 'b', activity: 'Montage'}]
    });
  });
  it('moves the whole session to another day', () => {
    expect(onDay(day, '2026-12-22').map(piece => piece.from)).toEqual([at('07:00', '2026-12-22'), at('12:00', '2026-12-22'), at('12:30', '2026-12-22')]);
  });
});

describe('choosing the work', () => {
  const name = (id: string) => id.toUpperCase();
  it('puts what is planned for today before what was done last', () => {
    const choices = choicesOf([
      {order_id: 'b', starts_at: iso('13:00'), ends_at: iso('15:30')}, {order_id: 'a', starts_at: iso('08:00'), ends_at: iso('12:00')}, {order_id: 'z', starts_at: iso('08:00', '2026-12-28'), ends_at: iso('09:00', '2026-12-28')}
    ], [
      {order_id: 'c', activity: 'Montage', started_at: iso('08:00', '2026-12-23')}, {order_id: 'b', activity: 'Aufmaß', started_at: iso('08:00', '2026-12-22')}, {order_id: 'd', started_at: iso('08:00', '2026-12-18')}
    ], {today: '2026-12-24', name});
    expect(choices.map(choice => [choice.orderId, choice.why, choice.activity])).toEqual([
      ['a', 'Heute geplant, 8 bis 12 Uhr', ''], ['b', 'Heute geplant, 13 bis 15:30 Uhr', 'Aufmaß'], ['c', 'Zuletzt gestern', 'Montage'], ['d', 'Zuletzt am 18.12.', '']
    ]);
  });
});

describe('last days', () => {
  it('says where each day stands', () => {
    const days = lastDays([
      {id: '1', pieces: [work('07:00', '12:00')]}, {id: '2', pieces: [work('13:00', null)]},
      {id: '3', pieces: [{...work('07:00', '15:00'), from: at('07:00', '2026-12-23'), to: at('15:00', '2026-12-23')}]}
    ], [{starts_on: '2026-12-23', ends_on: '2026-12-23', status: 'submitted'}], at('14:00'));
    expect(days.map(day => [day.day, day.work / 3600, day.state])).toEqual([['2026-12-24', 6, 'running'], ['2026-12-23', 8, 'submitted']]);
  });
});
