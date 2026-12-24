import {describe, expect, it} from 'vitest';
import {absenceOn, axisFor, clockOf, fieldTime, firstGap, instantOf, lengthText, minutesBetween, moveSlot, nationalHolidays, obstacleFor, openingAt, parseTime, placeSlot, plannedMinutes, proposedLength, resizeSlot, slotOf, slotPayload, slotText, stack, stretchOn, timeFromField} from './dispatch-board';

const anna = 'a', jonas = 'j';
const visit = (id: string, employee_id: string, starts_at: string, ends_at: string, more = {}) => ({id, employee_id, starts_at, ends_at, status: 'draft', title: 'Aufmaß', ...more});

describe('Planning board', () => {
  it('reads and writes Berlin wall-clock time on both sides of the clock change', () => {
    expect(clockOf('2026-12-24T08:00:00Z')).toEqual({day: '2026-12-24', minutes: 540});
    expect(clockOf('2026-07-01T22:30:00Z')).toEqual({day: '2026-07-02', minutes: 30});
    expect(instantOf({day: '2026-10-24', minutes: 540}).toISOString()).toBe('2026-10-24T07:00:00.000Z');
    expect(instantOf({day: '2026-10-25', minutes: 540}).toISOString()).toBe('2026-10-25T08:00:00.000Z');
    expect(instantOf({day: '2027-03-28', minutes: 540}).toISOString()).toBe('2027-03-28T07:00:00.000Z');
  });
  it('keeps the planned time of day when a day with another offset is chosen', () => {
    const slot = slotOf(visit('1', anna, '2026-10-24T07:00:00Z', '2026-10-24T10:00:00Z'));
    expect(slotPayload(moveSlot(slot, 1, 0, jonas))).toEqual({employee_id: jonas, starts_at: '2026-10-25T08:00:00.000Z', ends_at: '2026-10-25T11:00:00.000Z'});
  });
  it('moves, places and stretches without losing the length', () => {
    const slot = slotOf(visit('1', anna, '2026-12-24T08:00:00Z', '2026-12-24T10:00:00Z'));
    expect(slotText(moveSlot(slot, 0, 45))).toBe('Do., 24.12., 09:45 bis 11:45');
    expect(minutesBetween(slot.start, moveSlot(slot, 3).start)).toBe(3 * 1440);
    expect(slotText(placeSlot(slot, {day: '2026-12-24', minutes: 1380}))).toBe('Do., 24.12., 23:00 bis Fr., 25.12., 01:00');
    expect(slotText(resizeSlot(slot, -600))).toBe('Do., 24.12., 09:00 bis 09:15');
    expect(slotText(placeSlot(slot, {day: '2026-12-24', minutes: 1320}))).toBe('Do., 24.12., 22:00 bis 24:00');
  });
  it('cuts an assignment to each day and widens the axis to whole hours', () => {
    const long = visit('1', anna, '2026-12-29T07:00:00Z', '2026-12-30T15:00:00Z');
    expect(stretchOn('2026-12-29', long)).toEqual({from: 480, to: 1440, before: false, after: true});
    expect(stretchOn('2026-12-30', long)).toEqual({from: 0, to: 960, before: true, after: false});
    expect(stretchOn('2026-12-31', long)).toBeNull();
    expect(axisFor([{from: 330, to: 400}, {from: 900, to: 1090}])).toMatchObject({from: 300, to: 1140});
    expect(axisFor([]).hours).toEqual([6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
    expect(plannedMinutes(['2026-12-29', '2026-12-30'], [long, visit('2', anna, '2026-12-29T07:00:00Z', '2026-12-29T09:00:00Z', {status: 'cancelled'})])).toBe(960 + 960);
  });
  it('shows overlapping work on its own line and names it', () => {
    const {line, lines, overlaps} = stack([{id: 'a', from: 480, to: 600}, {id: 'b', from: 540, to: 660}, {id: 'c', from: 660, to: 700}]);
    expect(lines).toBe(2);
    expect([line.get('a'), line.get('b'), line.get('c')]).toEqual([0, 1, 0]);
    expect([...overlaps].sort()).toEqual(['a', 'b']);
  });
  it('warns about other work, booked equipment and absence before the server is asked', () => {
    const slot = slotOf(visit('new', anna, '2026-12-24T09:00:00Z', '2026-12-24T11:00:00Z')), away = [{employee_id: anna, status: 'requested', starts_on: '2026-12-24', ends_on: '2026-12-25'}];
    const busy = visit('1', anna, '2026-12-24T08:00:00Z', '2026-12-24T10:00:00Z');
    expect(obstacleFor(slot, [busy], [])).toMatchObject({kind: 'overlap', blocks: true, text: 'Überschneidet sich mit „Aufmaß“, Do., 24.12., 09:00 bis 11:00.'});
    expect(obstacleFor(slot, [busy], [], {id: '1'})).toBeNull();
    expect(obstacleFor(slot, [{...busy, status: 'cancelled'}], [])).toBeNull();
    expect(obstacleFor(slot, [{...busy, employee_id: jonas, equipment_id: 'crane'}], [], {id: 'new', equipment_id: 'crane'})?.kind).toBe('overlap');
    expect(obstacleFor(slot, [], away)).toMatchObject({kind: 'request', blocks: false});
    expect(obstacleFor(slot, [], [{...away[0]!, status: 'approved'}])).toMatchObject({kind: 'absence', blocks: true});
    expect(absenceOn('2026-12-26', anna, away)).toBeNull();
    // An assignment that ends at midnight does not touch the next day.
    expect(obstacleFor({employeeId: anna, start: {day: '2026-12-23', minutes: 1200}, end: {day: '2026-12-24', minutes: 0}}, [], away)).toBeNull();
  });
  it('proposes the planned hours in the first free gap', () => {
    expect(proposedLength('6')).toBe(360);
    expect(proposedLength('40')).toBe(480);
    expect(proposedLength(null)).toBe(120);
    const busy = [visit('1', anna, '2026-12-24T07:00:00Z', '2026-12-24T09:00:00Z'), visit('2', anna, '2026-12-24T10:00:00Z', '2026-12-24T11:00:00Z')];
    expect(firstGap('2026-12-24', anna, 60, busy)).toEqual({day: '2026-12-24', minutes: 600});
    expect(firstGap('2026-12-24', anna, 120, busy)).toEqual({day: '2026-12-24', minutes: 720});
    expect(firstGap('2026-12-24', jonas, 120, busy)).toEqual({day: '2026-12-24', minutes: 480});
    expect(firstGap('2026-12-24', anna, 480, busy)).toEqual({day: '2026-12-24', minutes: 480});
  });
  it('proposes the gap somebody clicked on', () => {
    const at = (from: string, to: string, employee_id = 'jonas') => ({id: from, employee_id, status: 'confirmed', starts_at: `2026-12-24T${from}:00Z`, ends_at: `2026-12-24T${to}:00Z`}), bounds = {from: 360, to: 1080};
    const plan = [at('07:00', '10:30'), at('12:00', '14:00')]; // 8:00–11:30 and 13:00–15:00 in Berlin
    expect(openingAt('2026-12-24', 'jonas', 720, plan, bounds)).toEqual({from: 690, to: 780});
    expect(openingAt('2026-12-24', 'jonas', 1000, plan, bounds)).toEqual({from: 900, to: 1080});
    expect(openingAt('2026-12-24', 'jonas', 600, plan, bounds)).toBeNull();
    // An empty day gives two hours around the pointer, never beyond the shown hours.
    expect(openingAt('2026-12-24', 'mara', 600, plan, bounds)).toEqual({from: 540, to: 660});
    expect(openingAt('2026-12-24', 'mara', 1075, plan, bounds)).toEqual({from: 960, to: 1080});
  });
  it('names only holidays that apply everywhere', () => {
    expect([...nationalHolidays(['2026-12-24', '2026-12-25', '2027-01-01', '2027-01-06', '2027-10-31'])]).toEqual([['2026-12-25', '1. Weihnachtstag'], ['2027-01-01', 'Neujahr']]);
  });
  it('fills and reads date fields in Berlin time, whatever zone the device is set to', () => {
    expect([fieldTime('2026-12-24T06:30:00Z'), fieldTime('2026-07-01T22:15:00Z')]).toEqual(['2026-12-24T07:30', '2026-07-02T00:15']);
    expect([timeFromField('2026-12-24T07:30'), timeFromField('2026-07-02T00:15:00')]).toEqual(['2026-12-24T06:30:00.000Z', '2026-07-01T22:15:00.000Z']);
    expect(() => timeFromField('gestern')).toThrow(RangeError);
  });
  it('accepts only real times and speaks German about lengths', () => {
    expect(parseTime('09:15')).toBe(555);
    expect(parseTime('24:00')).toBeNull();
    expect([lengthText(45), lengthText(120), lengthText(150)]).toEqual(['45 Min.', '2 Std.', '2,5 Std.']);
  });
});
