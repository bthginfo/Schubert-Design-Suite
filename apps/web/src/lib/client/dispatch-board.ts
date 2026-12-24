import {statutoryHolidays} from '@schubert/domain';
import type {Row} from './types';

/**
 * Pure rules of the planning board. A place on the board is a person and two wall-clock times in the business time zone;
 * it becomes an exact instant only when it is saved. Everything here is a preview: the command checks each change again.
 */
export type Clock = {day: string; minutes: number};
export type Slot = {employeeId: string; start: Clock; end: Clock};
export type Absence = {employee_id: string; status: string; starts_on: string; ends_on: string};
export type Obstacle = {kind: 'overlap' | 'absence' | 'request'; text: string; blocks: boolean};

/** Dragging and arrow keys work in quarters of an hour. */
export const STEP = 15;
export const DAY = 1440;

const zone = 'Europe/Berlin';
const wall = new Intl.DateTimeFormat('en-GB', {timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'});
const dayName = new Intl.DateTimeFormat('de-DE', {weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC'});
const longDay = new Intl.DateTimeFormat('de-DE', {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC'});

function wallClock(instant: number) {
  const part = Object.fromEntries(wall.formatToParts(instant).map(({type, value}) => [type, value]));
  return Date.UTC(Number(part.year), Number(part.month) - 1, Number(part.day), Number(part.hour), Number(part.minute), Number(part.second));
}
/** Day and minutes since midnight in Berlin. */
export function clockOf(value: string | number | Date): Clock {
  const local = new Date(wallClock(new Date(value).getTime()));
  return {day: local.toISOString().slice(0, 10), minutes: local.getUTCHours() * 60 + local.getUTCMinutes()};
}
/** The exact instant of a Berlin wall-clock time. Two passes settle the offset around the clock change. */
export function instantOf({day, minutes}: Clock) {
  const wanted = Date.parse(day + 'T00:00:00Z') + minutes * 60_000;
  let instant = wanted;
  for (let pass = 0; pass < 2; pass++) instant = wanted - (wallClock(instant) - Math.floor(instant / 1000) * 1000);
  return new Date(instant);
}
/** What a field for day and time shows. Times are Berlin times everywhere in the suite, also on a device that is set to another zone. */
export function fieldTime(value: string | number | Date) {
  const {day, minutes} = clockOf(value);
  return `${day}T${timeText(minutes)}`;
}
/** The instant behind what somebody entered in such a field. */
export function timeFromField(text: string) {
  const [, day, hours, minutes] = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::\d{2})?$/.exec(text) ?? [];
  return (day ? instantOf({day, minutes: Number(hours) * 60 + Number(minutes)}) : new Date(text)).toISOString();
}
export function shiftClock(clock: Clock, days: number, minutes = 0): Clock {
  const total = clock.minutes + minutes, carry = Math.floor(total / DAY);
  const date = new Date(clock.day + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + days + carry);
  return {day: date.toISOString().slice(0, 10), minutes: total - carry * DAY};
}
/** Wall-clock minutes between two times. The clock change does not matter for a plan. */
export const minutesBetween = (from: Clock, to: Clock) => (Date.parse(to.day + 'T00:00:00Z') - Date.parse(from.day + 'T00:00:00Z')) / 60_000 + to.minutes - from.minutes;

export const slotOf = (assignment: Row): Slot => ({employeeId: assignment.employee_id, start: clockOf(assignment.starts_at), end: clockOf(assignment.ends_at)});
export const moveSlot = (slot: Slot, days: number, minutes = 0, employeeId = slot.employeeId): Slot => ({employeeId, start: shiftClock(slot.start, days, minutes), end: shiftClock(slot.end, days, minutes)});
/** Moves the end only; the assignment keeps at least one step of length. */
export function resizeSlot(slot: Slot, minutes: number): Slot {
  const length = Math.max(STEP, minutesBetween(slot.start, slot.end) + minutes);
  return {...slot, end: shiftClock(slot.start, 0, length)};
}
/** Places the same length at another start. */
export function placeSlot(slot: Slot, start: Clock, employeeId = slot.employeeId): Slot {
  return {employeeId, start, end: shiftClock(start, 0, minutesBetween(slot.start, slot.end))};
}
export const sameSlot = (a: Slot, b: Slot) => a.employeeId === b.employeeId && a.start.day === b.start.day && a.start.minutes === b.start.minutes && a.end.day === b.end.day && a.end.minutes === b.end.minutes;
export const snap = (minutes: number, step = STEP) => Math.round(minutes / step) * step;
export const slotPayload = (slot: Slot) => ({employee_id: slot.employeeId, starts_at: instantOf(slot.start).toISOString(), ends_at: instantOf(slot.end).toISOString()});

export const timeText = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
export const parseTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : null;
export const shortDay = (day: string) => dayName.format(new Date(day + 'T12:00:00Z'));
export const fullDay = (day: string) => longDay.format(new Date(day + 'T12:00:00Z'));
/** „Fr., 25.12., 09:00 bis 11:00“; two days are both named. */
export function slotText(slot: Slot) {
  const from = `${shortDay(slot.start.day)}, ${timeText(slot.start.minutes)}`;
  // Midnight as an end belongs to the day before.
  if (slot.end.minutes === 0 && minutesBetween(slot.start, slot.end) <= DAY - slot.start.minutes) return `${from} bis 24:00`;
  return slot.start.day === slot.end.day ? `${from} bis ${timeText(slot.end.minutes)}` : `${from} bis ${shortDay(slot.end.day)}, ${timeText(slot.end.minutes)}`;
}
/** „2 Std.“, „2,5 Std.“, „45 Min.“ */
export function lengthText(minutes: number) {
  if (minutes < 60) return `${minutes} Min.`;
  const hours = Math.round(minutes / 60 * 100) / 100;
  return `${hours.toLocaleString('de-DE', {maximumFractionDigits: 2})} Std.`;
}

const live = (assignment: Row) => !['cancelled', 'deleted'].includes(assignment.status);
/** Only drafts can be moved directly; a confirmed one goes back to draft first, with a reason. */
export const movable = (assignment: Row) => ['draft', 'confirmed'].includes(assignment.status);

/** The part of an assignment that falls on this day, in minutes since midnight. */
export function stretchOn(day: string, assignment: Row): {from: number; to: number; before: boolean; after: boolean} | null {
  const {start, end} = slotOf(assignment);
  const from = minutesBetween({day, minutes: 0}, start), to = minutesBetween({day, minutes: 0}, end);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= 0 || from >= DAY || to <= from) return null;
  return {from: Math.max(0, from), to: Math.min(DAY, to), before: from < 0, after: to > DAY};
}
/** Whole hours that show every stretch, never less than an ordinary working day. Work that runs overnight does not widen the day to midnight. */
export function axisFor(stretches: {from: number; to: number; before?: boolean; after?: boolean}[], base = {from: 360, to: 1080}) {
  const from = Math.max(0, Math.min(base.from, ...stretches.filter(item => !item.before).map(item => Math.floor(item.from / 60) * 60)));
  const to = Math.min(DAY, Math.max(base.to, ...stretches.filter(item => !item.after).map(item => Math.ceil(item.to / 60) * 60)));
  return {from, to, hours: Array.from({length: (to - from) / 60 + 1}, (_, index) => from / 60 + index)};
}
/** Overlapping stretches get their own line, so none hides another. */
export function stack<T extends {id: string; from: number; to: number}>(items: T[]) {
  const sorted = [...items].sort((a, b) => a.from - b.from || b.to - a.to || a.id.localeCompare(b.id));
  const ends: number[] = [], line = new Map<string, number>(), overlaps = new Set<string>();
  for (const item of sorted) {
    let row = ends.findIndex(end => end <= item.from);
    if (row < 0) row = ends.push(0) - 1;
    ends[row] = item.to;
    line.set(item.id, row);
    for (const other of sorted) if (other !== item && other.from < item.to && other.to > item.from) overlaps.add(item.id);
  }
  return {line, lines: Math.max(1, ends.length), overlaps};
}

/** What speaks against this place as far as the board knows. The server has the last word. */
export function obstacleFor(slot: Slot, assignments: Row[], absences: Absence[], subject?: {id?: string; equipment_id?: string | null}): Obstacle | null {
  const from = instantOf(slot.start).getTime(), to = instantOf(slot.end).getTime();
  const clash = assignments.find(item => live(item) && item.id !== subject?.id
    && (item.employee_id === slot.employeeId || (!!subject?.equipment_id && item.equipment_id === subject.equipment_id))
    && new Date(item.starts_at).getTime() < to && new Date(item.ends_at).getTime() > from);
  if (clash) return {kind: 'overlap', blocks: true, text: `Überschneidet sich mit „${clash.title || 'Einsatz'}“, ${slotText(slotOf(clash))}.`};
  const last = slot.end.minutes === 0 ? shiftClock(slot.end, 0, -1).day : slot.end.day;
  const away = absences.filter(item => item.employee_id === slot.employeeId && item.starts_on <= last && item.ends_on >= slot.start.day);
  if (away.some(item => item.status === 'approved')) return {kind: 'absence', blocks: true, text: 'Ist an diesem Tag abwesend.'};
  if (away.length) return {kind: 'request', blocks: false, text: 'Hat für diesen Tag Abwesenheit beantragt.'};
  return null;
}
export const absenceOn = (day: string, employeeId: string, absences: Absence[]) => {
  const found = absences.filter(item => item.employee_id === employeeId && item.starts_on <= day && item.ends_on >= day);
  return found.find(item => item.status === 'approved') ?? found[0] ?? null;
};

/** A first proposal for open work: its planned hours, at most one working day, two hours when nobody has estimated it. */
export function proposedLength(plannedHours: unknown) {
  const hours = Number(plannedHours);
  return Number.isFinite(hours) && hours > 0 ? Math.max(STEP, Math.min(480, snap(hours * 60))) : 120;
}
/** The first gap of this length on a day, starting with the working day. Without a gap the working day itself is proposed. */
export function firstGap(day: string, employeeId: string, length: number, assignments: Row[], opening = 480, closing = 1020): Clock {
  const busy = assignments.filter(item => live(item) && item.employee_id === employeeId).map(item => stretchOn(day, item)).filter(item => !!item).sort((a, b) => a.from - b.from);
  let start = opening;
  for (const item of busy) {
    if (item.from >= start + length) break;
    start = Math.max(start, Math.ceil(item.to / STEP) * STEP);
  }
  return {day, minutes: start + length <= Math.max(closing, opening + length) ? start : opening};
}
/**
 * What a click on an open stretch of a day proposes. A gap of up to four hours is taken as a whole; a longer one gets two hours
 * around the chosen time. Null where the person is already planned.
 */
export function openingAt(day: string, employeeId: string, minute: number, assignments: Row[], bounds: {from: number; to: number}): {from: number; to: number} | null {
  const busy = assignments.filter(item => live(item) && item.employee_id === employeeId).map(item => stretchOn(day, item)).filter(item => !!item);
  if (busy.some(item => item.from <= minute && item.to > minute)) return null;
  const from = Math.max(bounds.from, ...busy.filter(item => item.to <= minute).map(item => Math.ceil(item.to / STEP) * STEP)), to = Math.min(bounds.to, ...busy.filter(item => item.from > minute).map(item => Math.floor(item.from / STEP) * STEP));
  if (to - from < STEP) return null;
  // Only a gap between two assignments, or between one and the edge of the day, is meant as a whole.
  if (busy.length && to - from <= 240) return {from, to};
  const start = Math.max(from, Math.min(to - Math.min(120, to - from), snap(minute - 60, 30)));
  return {from: start, to: Math.min(to, start + 120)};
}
/** Planned minutes of one person on the shown days, cancelled work excluded. */
export const plannedMinutes = (days: string[], assignments: Row[]) => assignments.filter(live).reduce((sum, item) => sum + days.reduce((part, day) => { const stretch = stretchOn(day, item); return part + (stretch ? stretch.to - stretch.from : 0); }, 0), 0);
/** Holidays that apply in every German state. Regional ones belong to the approved work calendar of the business. */
export function nationalHolidays(days: string[]) {
  const wanted = new Set(days), found = new Map<string, string>();
  for (const year of new Set(days.map(day => Number(day.slice(0, 4))))) {
    // Two states whose additional holidays do not meet: what both have, all have.
    const other = new Set(statutoryHolidays('SL', year)?.map(item => item.name));
    for (const item of statutoryHolidays('BE', year) ?? []) if (other.has(item.name) && wanted.has(item.on)) found.set(item.on, item.name);
  }
  return found;
}
/** Marks where a long holiday name may break in a narrow column. */
export const breakable = (name = '') => name.replace('Weihnachtstag', 'Weih\u00adnachts\u00adtag').replace('Himmelfahrt', 'Himmel\u00adfahrt').replace('montag', '\u00admontag');
