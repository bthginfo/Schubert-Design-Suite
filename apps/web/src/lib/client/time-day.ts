import {clockOf, instantOf, shiftClock} from './dispatch-board.ts';
import {businessDay, dayText, shiftDay} from './time-format.ts';

/**
 * A working day the way people remember it: pieces that follow each other, and where one ends the next begins.
 * Nothing here saves anything. A changed piece becomes a request that another person decides.
 */
export type Piece = {id: string; kind: 'work' | 'break'; from: number; to: number | null; orderId: string | null; activity: string; assigned: boolean};
type Interval = {id?: string; kind?: string; started_at?: string | null; ended_at?: string | null; start_at?: string | null; end_at?: string | null; order_id?: string | null; activity?: string | null};

const MINUTE = 60_000;
const begin = (item: Interval) => Date.parse(item.started_at ?? item.start_at ?? '');
const finish = (item: Interval) => { const value = item.ended_at ?? item.end_at; return value ? Date.parse(value) : null; };
const byStart = (a: Interval, b: Interval) => begin(a) - begin(b);

/** Work is cut where the order or the activity changes; work without an assignment stays visible as such. */
export function piecesOf(segments: Interval[], allocations: Interval[] = []): Piece[] {
  return segments.filter(item => Number.isFinite(begin(item))).toSorted(byStart).flatMap((segment, index): Piece[] => {
    const from = begin(segment), to = finish(segment), key = segment.id ?? String(index);
    if (segment.kind === 'break') return [{id: key, kind: 'break', from, to, orderId: null, activity: '', assigned: true}];
    const inside = allocations.filter(item => begin(item) < (to ?? Infinity) && (finish(item) ?? Infinity) > from).toSorted(byStart);
    if (!inside.length) return [{id: key, kind: 'work', from, to, orderId: segment.order_id ?? null, activity: segment.activity ?? '', assigned: !!segment.order_id || !!segment.activity}];
    const pieces: Piece[] = [], open = (start: number, end: number | null) => pieces.push({id: `${key}:${pieces.length}`, kind: 'work', from: start, to: end, orderId: null, activity: '', assigned: false});
    let cursor = from;
    for (const item of inside) {
      const start = Math.max(cursor, begin(item)), last = finish(item), end = last === null ? to : to === null ? last : Math.min(to, last);
      if (end !== null && end <= start) continue;
      if (start > cursor) open(cursor, start);
      pieces.push({id: `${key}:${pieces.length}`, kind: 'work', from: start, to: end, orderId: item.order_id ?? null, activity: item.activity ?? '', assigned: true});
      if (end === null) return pieces;
      cursor = end;
    }
    if (to === null || cursor < to) open(cursor, to);
    return pieces;
  });
}

export const secondsOf = (piece: Pick<Piece, 'from' | 'to'>, now: number) => Math.max(0, Math.floor(((piece.to ?? now) - piece.from) / 1000));
export function totalsOf(pieces: Piece[], now: number) {
  const sum = (kind: Piece['kind']) => pieces.filter(piece => piece.kind === kind).reduce((total, piece) => total + secondsOf(piece, now), 0);
  return {work: sum('work'), rest: sum('break')};
}
/** Times on a day that nobody recorded, between two recorded pieces. A few minutes are not worth a line. */
export function gapsOf(pieces: Piece[], least = 5): {from: number; to: number}[] {
  const sorted = pieces.toSorted((a, b) => a.from - b.from), gaps: {from: number; to: number}[] = [];
  let end = sorted[0]?.to ?? Infinity;
  for (const piece of sorted.slice(1)) { if (piece.from - end >= least * MINUTE) gaps.push({from: end, to: piece.from}); end = Math.max(end, piece.to ?? Infinity); }
  return gaps;
}
/** The rest periods the review looks at when a day is handed in. Only a question to the person; the server decides. */
export function pauseHint({work, rest}: {work: number; rest: number}) {
  const wanted = work > 9 * 3600 ? 45 : work > 6 * 3600 ? 30 : 0;
  return wanted && rest < wanted * 60 ? `Bei dieser Arbeitszeit sind ${wanted} Minuten Pause üblich, erfasst ${rest < 60 ? 'ist noch keine' : `sind ${Math.floor(rest / 60)} Minuten`}. Fehlt eine Pause?` : '';
}

/** Position on the day band in minutes since midnight of that day; work past midnight runs on. */
export const minuteOn = (day: string, instant: number) => { const clock = clockOf(instant); return Math.round((Date.parse(clock.day + 'T00:00:00Z') - Date.parse(day + 'T00:00:00Z')) / MINUTE) + clock.minutes; };
export const instantOn = (day: string, minute: number) => instantOf(shiftClock({day, minutes: 0}, 0, minute)).getTime();

/* ---------------------------------------------------------------- Correcting */

/** For a correction the pieces cover the session from its start to its end without a hole. */
export function draftOf(pieces: Piece[], from: number, to: number): Piece[] {
  const inside = pieces.map(piece => ({...piece, from: Math.max(from, piece.from), to: Math.min(to, piece.to ?? to)})).filter(piece => piece.to > piece.from).toSorted((a, b) => a.from - b.from);
  const draft: Piece[] = [], open = (start: number, end: number) => draft.push({id: `open:${start}`, kind: 'work', from: start, to: end, orderId: null, activity: '', assigned: false});
  let cursor = from;
  for (const piece of inside) {
    const start = Math.max(cursor, piece.from);
    if (piece.to <= start) continue;
    if (start > cursor) open(cursor, start);
    draft.push({...piece, from: start});
    cursor = piece.to;
  }
  if (cursor < to) open(cursor, to);
  return draft;
}
/** Every time in the list, first the start, then the end of each piece. */
export const edgesOf = (pieces: Piece[]) => pieces.length ? [pieces[0]!.from, ...pieces.map(piece => piece.to!)] : [];
/** One edge belongs to both neighbours, so moving it never opens a hole. */
export const moveEdge = (pieces: Piece[], edge: number, instant: number): Piece[] => pieces.map((piece, index) => index === edge ? {...piece, from: instant} : index === edge - 1 ? {...piece, to: instant} : piece);
/** Between its neighbours an edge keeps at least a minute on each side. */
export function clampEdge(pieces: Piece[], edge: number, instant: number, latest = Infinity) {
  const edges = edgesOf(pieces), low = edge > 0 ? edges[edge - 1]! + MINUTE : -Infinity, high = Math.min(edge < edges.length - 1 ? edges[edge + 1]! - MINUTE : Infinity, latest);
  return Math.max(low, Math.min(high, instant));
}
/** What someone types is a time of day; meant is the nearest one, also across midnight. */
export function nearestInstant(current: number, minutes: number) {
  const {day} = clockOf(current);
  return [-1, 0, 1].map(days => instantOf({day: shiftDay(day, days), minutes}).getTime()).reduce((best, instant) => Math.abs(instant - current) < Math.abs(best - current) ? instant : best);
}
/** The same times on another day. */
export const onDay = (pieces: Piece[], day: string): Piece[] => {
  if (!pieces.length) return pieces;
  const first = businessDay(pieces[0]!.from), move = (instant: number) => { const clock = clockOf(instant), days = Math.round((Date.parse(day) - Date.parse(first)) / 86_400_000); return instantOf(shiftClock(clock, days)).getTime() + instant % MINUTE; };
  return pieces.map(piece => ({...piece, from: move(piece.from), to: piece.to === null ? null : move(piece.to)}));
};
/** A pause in the middle of a stretch of work, on the full minute. Null when it does not fit. */
export function addPause(pieces: Piece[], index: number, minutes: number, id: string): Piece[] | null {
  const piece = pieces[index];
  if (!piece || piece.kind !== 'work' || piece.to === null || piece.to - piece.from < (minutes + 2) * MINUTE) return null;
  const start = Math.round((piece.from + (piece.to - piece.from - minutes * MINUTE) / 2) / MINUTE) * MINUTE, end = start + minutes * MINUTE;
  return pieces.toSpliced(index, 1, {...piece, to: start}, {id, kind: 'break', from: start, to: end, orderId: null, activity: '', assigned: true}, {...piece, id: `${id}:rest`, from: end});
}
/** The neighbour takes over the time: the one before, or the next one at the very start. */
export function dropPiece(pieces: Piece[], index: number): Piece[] {
  const piece = pieces[index];
  if (!piece || pieces.length < 2) return pieces;
  const rest = pieces.toSpliced(index, 1), neighbour = Math.max(0, index - 1);
  rest[neighbour] = index === 0 ? {...rest[neighbour]!, from: piece.from} : {...rest[neighbour]!, to: piece.to};
  const before = rest[index - 1], after = rest[index];
  // Work on both sides of a removed pause becomes one stretch again.
  if (before && after && before.kind === after.kind && before.orderId === after.orderId && before.activity === after.activity) return rest.toSpliced(index - 1, 2, {...before, to: after.to});
  return rest;
}
/** The same work in two parts, for a change of order that was not stamped. */
export function splitPiece(pieces: Piece[], index: number, id: string): Piece[] | null {
  const piece = pieces[index];
  if (!piece || piece.kind !== 'work' || piece.to === null || piece.to - piece.from < 2 * MINUTE) return null;
  const middle = Math.round((piece.from + piece.to) / 2 / MINUTE) * MINUTE;
  return pieces.toSpliced(index, 1, {...piece, to: middle}, {...piece, id, from: middle});
}
/** Takes away the first or last piece together with its time. A pause that is left at the edge goes with it. */
export function strikePiece(pieces: Piece[], index: number): Piece[] {
  if (pieces.length < 2 || (index !== 0 && index !== pieces.length - 1)) return pieces;
  let rest = pieces.toSpliced(index, 1);
  while (rest.length > 1 && rest.at(index === 0 ? 0 : -1)!.kind === 'break') rest = index === 0 ? rest.slice(1) : rest.slice(0, -1);
  return rest;
}
/** What is wrong with the times, by edge. */
export function edgeProblems(pieces: Piece[], now: number): Record<number, string> {
  const edges = edgesOf(pieces), problems: Record<number, string> = {};
  edges.forEach((instant, index) => {
    if (index > 0 && instant <= edges[index - 1]!) problems[index] = 'Liegt nicht nach der Zeit darüber.';
    else if (instant > now) problems[index] = 'Liegt in der Zukunft.';
  });
  return problems;
}
export const samePieces = (a: Piece[], b: Piece[]) => a.length === b.length && a.every((piece, index) => { const other = b[index]!; return piece.kind === other.kind && piece.from === other.from && piece.to === other.to && piece.orderId === other.orderId && piece.activity === other.activity; });
/** The exact request the server checks: the session, its pauses, and work without a hole between them. */
export function correctionPayload(pieces: Piece[]) {
  const iso = (instant: number) => new Date(instant).toISOString(), breaks: {started_at: string; ended_at: string}[] = [], allocations: {started_at: string; ended_at: string; order_id: string | null; activity: string}[] = [];
  let previous: Piece['kind'] | null = null;
  for (const piece of pieces) {
    const times = {started_at: iso(piece.from), ended_at: iso(piece.to!)};
    if (piece.kind === 'work') allocations.push({...times, order_id: piece.orderId, activity: piece.activity || 'Allgemeines'});
    else if (previous === 'break') breaks.at(-1)!.ended_at = times.ended_at;
    else breaks.push(times);
    previous = piece.kind;
  }
  return {started_at: iso(pieces[0]!.from), ended_at: iso(pieces.at(-1)!.to!), breaks, allocations};
}

/* ------------------------------------------------------------ Choosing the work */

export const activities = ['Aufmaß', 'Bearbeitung / Werkstatt', 'Laden / Transport', 'Anfahrt', 'Montage', 'Nacharbeit', 'Allgemeines'];

export type Choice = {orderId: string; activity: string; why: string; title: string};
type Planned = {order_id?: string | null; starts_at: string; ends_at: string; title?: string; order_title?: string; mine?: boolean; status?: string};
const clock = new Intl.DateTimeFormat('de-DE', {hour: 'numeric', minute: '2-digit', timeZone: 'Europe/Berlin'});
const brief = (value: string) => clock.format(new Date(value)).replace(/^0(?=\d)/, '').replace(/:00$/, '');
export function dayPhrase(day: string, today: string) {
  return day === today ? 'heute' : day === shiftDay(today, -1) ? 'gestern' : `am ${dayText(day).slice(0, 6)}`;
}
/** What is planned for today comes first, then what this person worked on last. Every order once. */
export function choicesOf(planned: Planned[], allocations: Interval[], {today, name, limit = 4}: {today: string; name: (orderId: string) => string; limit?: number}): Choice[] {
  const choices = new Map<string, Choice>();
  const last = new Map<string, Interval>();
  for (const item of allocations.toSorted(byStart).toReversed()) if (item.order_id && !last.has(item.order_id)) last.set(item.order_id, item);
  for (const item of planned.toSorted((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))) {
    if (!item.order_id || choices.has(item.order_id) || item.status === 'cancelled') continue;
    if (businessDay(item.starts_at) > today || businessDay(item.ends_at) < today) continue;
    const oneDay = businessDay(item.starts_at) === today && businessDay(item.ends_at) === today;
    choices.set(item.order_id, {orderId: item.order_id, title: name(item.order_id), activity: last.get(item.order_id)?.activity ?? '', why: oneDay ? `Heute geplant, ${brief(item.starts_at)} bis ${brief(item.ends_at)} Uhr` : 'Heute geplant'});
  }
  for (const [orderId, item] of last) if (!choices.has(orderId)) choices.set(orderId, {orderId, title: name(orderId), activity: item.activity ?? '', why: `Zuletzt ${dayPhrase(businessDay(item.started_at ?? item.start_at), today)}`});
  return [...choices.values()].slice(0, limit);
}

/* ------------------------------------------------------------------ Last days */

export type DaySummary = {day: string; pieces: Piece[]; work: number; rest: number; state: 'open' | 'running' | 'submitted' | 'approved' | 'returned'};
type Submission = {starts_on: string; ends_on?: string | null; status: string};
const sentBack = (status: string | undefined) => !!status && ['returned', 'rejected', 'needs_clarification'].includes(status);
/** The last days with recorded time, newest first, and where each of them stands. A day that came back with a question stays listed, however old it is. */
export function lastDays(sessions: {id: string; pieces: Piece[]}[], submissions: Submission[], now: number, limit = 7): DaySummary[] {
  const days = Map.groupBy(sessions.filter(session => session.pieces.length), session => businessDay(session.pieces[0]!.from));
  const statusOn = (day: string) => submissions.find(item => String(item.starts_on).slice(0, 10) <= day && day <= String(item.ends_on || item.starts_on).slice(0, 10))?.status;
  const recorded = [...days].toSorted(([a], [b]) => b.localeCompare(a)).slice(0, limit).map(([day, list]): DaySummary => {
    const pieces = list.flatMap(session => session.pieces).toSorted((a, b) => a.from - b.from), totals = totalsOf(pieces, now), status = statusOn(day);
    return {day, pieces, ...totals, state: pieces.some(piece => piece.to === null) ? 'running' : status === 'submitted' ? 'submitted' : status === 'approved' ? 'approved' : sentBack(status) ? 'returned' : 'open'};
  });
  const known = new Set(recorded.map(item => item.day)), waiting = [...new Set(submissions.map(item => String(item.starts_on).slice(0, 10)))].filter(day => !known.has(day) && sentBack(statusOn(day)));
  return [...recorded, ...waiting.toSorted((a, b) => b.localeCompare(a)).map((day): DaySummary => ({day, pieces: [], work: 0, rest: 0, state: 'returned'}))];
}

/* ------------------------------------------------------------------ Reviewing */

/** What a reviewer should look at, in figures instead of rule names. The server keeps its own list and asks for a reason whenever it is not empty. */
export function reviewHints({work, rest}: {work: number; rest: number}, warnings: string[] = []) {
  const hours = (seconds: number) => `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds % 3600 / 60)).padStart(2, '0')}`, hints: string[] = [];
  if (work > 10 * 3600) hints.push(`${hours(work)} Stunden Arbeit, mehr als zehn`);
  const wanted = work > 9 * 3600 ? 45 : work > 6 * 3600 ? 30 : 0;
  if (rest < wanted * 60) hints.push(rest < 60 ? `Keine Pause bei ${hours(work)} Stunden Arbeit` : `Nur ${Math.floor(rest / 60)} Minuten Pause bei ${hours(work)} Stunden Arbeit`);
  // Parts of the same day that were handed in separately are counted by the server only.
  return hints.length ? hints : warnings;
}
/** The difference between two states in one short line, for example „30 Min. weniger Arbeit, 30 Min. mehr Pause“. */
export function changeText(before: {work: number; rest: number}, after: {work: number; rest: number}) {
  const part = (seconds: number, name: string) => { const minutes = Math.round(Math.abs(seconds) / 60); if (!minutes) return ''; const hours = Math.floor(minutes / 60), rest = minutes % 60; return `${[hours ? `${hours} Std.` : '', rest ? `${rest} Min.` : ''].filter(Boolean).join(' ')} ${seconds > 0 ? 'mehr' : 'weniger'} ${name}`; };
  return [part(after.work - before.work, 'Arbeit'), part(after.rest - before.rest, 'Pause')].filter(Boolean).join(', ') || 'Gleiche Dauer';
}
