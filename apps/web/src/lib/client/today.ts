import {jobTroubleMany} from '@schubert/contracts';
import type {Row} from './types.ts';
import {currencyAmount} from './finance.ts';

/**
 * Wording and order of the start page: which matters wait, how urgent they are, and the sentence above them.
 * Pure rules without a page, so the text a person reads in the morning can be tested.
 */
export type Urgency = 'late' | 'today' | 'soon' | 'later' | 'open';
/** A piece of the sentence; with `href` it leads to the matter it names. */
export type Span = {text: string; href?: string};
export type Waiting = {kind: string; id: string; title: string; person: string | null; due: string | null; until: string | null; amount: string | null; currency: string | null; days: number | null; total: number};
export type QueueRow = {key: string; slug: string; href: string; title: string; note: string; when: string; urgency: Urgency; order: string; people: string[]; task: Row | null;
  /** The single matters behind a line that stands for several of one kind. */ parts?: QueueRow[]};

const zone = 'Europe/Berlin';
const dayKey = new Intl.DateTimeFormat('sv-SE', {timeZone: zone});
const clock = new Intl.DateTimeFormat('de-DE', {hour: '2-digit', minute: '2-digit', timeZone: zone});
const hour = new Intl.DateTimeFormat('en-GB', {hour: '2-digit', hourCycle: 'h23', timeZone: zone});
const weekday = new Intl.DateTimeFormat('de-DE', {weekday: 'long', timeZone: 'UTC'});
const dayMonth = new Intl.DateTimeFormat('de-DE', {day: 'numeric', month: 'long', timeZone: 'UTC'});
const dayMonthYear = new Intl.DateTimeFormat('de-DE', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'});
const longDay = new Intl.DateTimeFormat('de-DE', {weekday: 'long', day: 'numeric', month: 'long', timeZone: zone});

export const dayOf = (value: string | number | Date) => dayKey.format(new Date(value));
/** „7:30“, the way people write a time. */
export const clockText = (value: string | number | Date) => clock.format(new Date(value)).replace(/^0(?=\d)/, '');
export const fullDate = (value: string | number | Date) => longDay.format(new Date(value));
export function greeting(now: number) {
  const current = Number(hour.format(now));
  return current >= 4 && current < 11 ? 'Guten Morgen' : current >= 18 || current < 4 ? 'Guten Abend' : 'Guten Tag';
}

const noon = (day: string) => Date.parse(day.slice(0, 10) + 'T12:00:00Z');
export const daysUntil = (day: string, today: string) => Math.round((noon(day) - noon(today)) / 86_400_000);
/** „heute“, „morgen“, „Samstag“ within a week, otherwise the date. */
export function dayWord(day: string, today: string) {
  const distance = daysUntil(day, today);
  if (distance === 0) return 'heute';
  if (distance === 1) return 'morgen';
  if (distance === -1) return 'gestern';
  if (distance > 1 && distance < 7) return weekday.format(noon(day));
  // Within nine months nobody wonders which year is meant.
  return (Math.abs(distance) < 270 ? dayMonth : dayMonthYear).format(noon(day));
}
/** A moment in time: „heute, 10:07 Uhr“; a plain day stays a day. */
export const momentWord = (value: string, today: string) => /T\d|\d \d\d:/.test(value) ? `${dayWord(dayOf(value), today)}, ${clockText(value)} Uhr` : dayWord(value, today);
const small = ['null', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
export const number = (count: number) => small[count] ?? String(count);
/** „eine Zahlung“, „fünf Zahlungen“, „13 Zahlungen“. The singular brings its own article. */
export const counted = (count: number, one: string, many: string) => count === 1 ? one : `${number(count)} ${many}`;
export const capital = (text: string) => text.charAt(0).toLocaleUpperCase('de') + text.slice(1);
/** „Anna, Ben und Clara“ or, with more, „Anna, Ben, Clara und 3 weitere“. */
export function named(names: string[], total = names.length, shown = 3) {
  const list = total > shown ? names.slice(0, shown) : names, rest = total - list.length;
  if (rest > 0) return `${list.join(', ')} und ${rest} weitere`;
  return list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} und ${list.at(-1)}`;
}

type Kind = {
  slug: string; one: string; many: string; list: string;
  /** Whether `due` is the last good day. Other matters simply wait. */
  deadline: boolean;
  /** Why this one waits. */
  reason: (item: Waiting, today: string) => string;
};
const length = (days: number | null) => !days ? '' : `, ${days === 1 ? '1 Tag' : `${String(days).replace('.', ',')} Tage`}`;
const kinds: Record<string, Kind> = {
  leave: {slug: 'leave', one: 'ein Urlaubsantrag', many: 'Urlaubsanträge', list: '/leave?status=requested', deadline: true,
    reason: (item, today) => `Urlaubsantrag für ${dayWord(item.due!, today)}${item.until && item.until !== item.due ? ` bis ${dayWord(item.until, today)}` : ''}${length(item.days)}`},
  time: {slug: 'time', one: 'eine Zeitabgabe', many: 'Zeitabgaben', list: '/time?tab=review', deadline: false, reason: () => 'Arbeitszeit prüfen'},
  quote_review: {slug: 'quotes', one: 'ein Angebot zur Freigabe', many: 'Angebote zur Freigabe', list: '/quotes?status=under_review', deadline: false, reason: () => 'Angebot freigeben'},
  quote_send: {slug: 'quotes', one: 'ein freigegebenes Angebot', many: 'freigegebene Angebote', list: '/quotes?status=approved', deadline: false, reason: () => 'Freigegeben, noch nicht beim Kunden'},
  quote_expiring: {slug: 'quotes', one: 'ein auslaufendes Angebot', many: 'auslaufende Angebote', list: '/quotes?status=published', deadline: true, reason: () => 'Angebot läuft ab'},
  inquiry_new: {slug: 'inquiries', one: 'eine neue Anfrage', many: 'neue Anfragen', list: '/inquiries?status=new', deadline: false, reason: () => 'Neue Anfrage'},
  inquiry_contact: {slug: 'inquiries', one: 'eine Rückmeldung an Kunden', many: 'Rückmeldungen an Kunden', list: '/inquiries', deadline: true, reason: () => 'Beim Kunden melden'},
  supplier_invoice: {slug: 'supplier-invoices', one: 'eine Eingangsrechnung', many: 'Eingangsrechnungen', list: '/supplier-invoices', deadline: true, reason: () => 'Eingangsrechnung prüfen'},
  invoice_issue: {slug: 'invoices', one: 'eine geprüfte Rechnung', many: 'geprüfte Rechnungen', list: '/invoices?status=validated', deadline: false, reason: () => 'Geprüft, noch nicht ausgestellt'},
  overdue: {slug: 'receivables', one: 'eine überfällige Rechnung', many: 'überfällige Rechnungen', list: '/receivables?due=late', deadline: true, reason: () => 'Zahlung steht aus'},
  payment: {slug: 'payments', one: 'eine Zahlung ohne Rechnung', many: 'Zahlungen ohne Rechnung', list: '/payments?status=unallocated', deadline: false, reason: () => 'Noch keiner Rechnung zugeordnet'},
  payment_rest: {slug: 'payments', one: 'eine Zahlung mit offenem Rest', many: 'Zahlungen mit offenem Rest', list: '/payments?status=partially_allocated', deadline: false, reason: () => 'Ein Rest ist noch keiner Rechnung zugeordnet'}
};

export function urgencyOf(due: string | null | undefined, today: string): Urgency {
  if (!due) return 'open';
  const distance = daysUntil(due, today);
  return distance < 0 ? 'late' : distance === 0 ? 'today' : distance < 7 ? 'soon' : 'later';
}
export const urgencyNames: Record<Urgency, string> = {late: 'Überfällig', today: 'Heute', soon: 'Diese Woche', later: 'Später', open: 'Ohne Termin'};
const rank: Record<Urgency, string> = {late: '0', today: '1', soon: '2', later: '3', open: '4'};
/** „bis morgen“, „seit 3 Tagen“, „seit 8. Oktober“ */
export function dueWord(due: string | null | undefined, today: string) {
  if (!due) return '';
  const distance = daysUntil(due, today);
  if (distance < -1 && distance > -14) return `seit ${-distance} Tagen`;
  return distance < 0 ? `seit ${dayWord(due, today)}` : distance === 0 ? 'heute' : `bis ${dayWord(due, today)}`;
}

/** Three or more matters of one kind read as one line; fewer keep their own. */
export function decisionRows(waiting: Waiting[], today: string): QueueRow[] {
  const groups = Map.groupBy(waiting.filter(item => kinds[item.kind]), item => item.kind);
  return [...groups].flatMap(([key, items]) => {
    const kind = kinds[key]!, total = items[0]!.total, person = key === 'leave' || key === 'time';
    const urgent = (item: Waiting): Urgency => kind.deadline ? urgencyOf(item.due, today) : 'today';
    if (total < 3) return items.map(item => ({
      key: `${key}:${item.id}`, slug: kind.slug, href: key === 'time' ? kind.list : `/${kind.slug}/${item.id}`, title: item.title,
      note: [kind.reason(item, today), item.person && !item.title.includes(item.person) ? item.person : '', item.amount === null ? '' : currencyAmount(item.amount, item.currency ?? 'EUR')].filter(Boolean).join(', '),
      when: kind.deadline && key !== 'leave' ? dueWord(item.due, today) : '', urgency: urgent(item), order: rank[urgent(item)] + (item.due ?? ''), people: person ? [item.title] : [], task: null
    }));
    const first = items[0]!, names = [...new Set(items.map(item => person ? item.title : item.person ?? item.title))];
    return [{
      key, slug: kind.slug, href: kind.list, title: capital(counted(total, kind.one, kind.many)), note: named(names, items.length < total ? total : names.length),
      when: !kind.deadline ? '' : key === 'leave' ? `ab ${dayWord(first.due!, today)}` : dueWord(first.due, today), urgency: urgent(first), order: rank[urgent(first)] + (first.due ?? ''), people: person ? names : [], task: null
    }];
  });
}
type JobState = {id?: string; version?: number; status: string; type: string; reason?: string | null; missing?: string | null};
/** Why work of the system stopped, or that it is already on its way again. Without the right to start it, `id` is not there. */
function jobNote(job: JobState) {
  if (['pending', 'retry', 'running'].includes(job.status)) return 'Läuft gerade noch einmal';
  if (job.status === 'completed') return 'Hat inzwischen geklappt';
  if (job.missing) return `${job.missing} fehlt noch${job.id ? '' : ', wartet auf die Einrichtung durch die Administration'}`;
  return job.id ? String(job.reason ?? '').split(/(?<=[.!?])\s/)[0]!.replace(/\.$/, '') : 'Wartet auf die Administration';
}
const stopped = (task: Row) => ['failed', 'unavailable'].includes(task.job?.status);
export function taskRow(task: Row, today: string): QueueRow {
  const due = task.due_date ? String(task.due_date).slice(0, 10) : null, urgency = urgencyOf(due, today), pressing = ['high', 'urgent'].includes(task.priority);
  return {key: `task:${task.id}`, slug: 'tasks', href: `/tasks/${task.id}`, title: task.title || 'Aufgabe',
    note: task.job ? jobNote(task.job) : [pressing ? 'Eilt' : '', task.customer_name || task.order_title || task.source_label, task.mine || !task.assigned_name ? '' : task.assigned_name].filter(Boolean).join(', '),
    when: dueWord(due, today), urgency, order: rank[urgency] + (due ?? '') + (pressing ? '0' : '1'), people: [], task};
}
/** Tasks in the given order. Work of the system that stopped several times for one reason is a single matter, with its parts behind it. */
export function taskRows(tasks: Row[], today: string): QueueRow[] {
  const groups = Map.groupBy(tasks, task => stopped(task) ? `jobs:${jobTroubleMany(task.job.type)}:${task.job.missing ?? jobNote(task.job)}` : `task:${task.id}`);
  return [...groups].flatMap(([key, items]) => {
    const parts = items.map(task => taskRow(task, today));
    if (parts.length < 2) return parts;
    // The common reason stands above; a part only says when it happened.
    for (const [index, part] of parts.entries()) part.note = items[index]!.created_at ? capital(momentWord(items[index]!.created_at, today)) : '';
    const first = parts.toSorted((a, b) => a.order.localeCompare(b.order))[0]!;
    return [{...first, key, href: '', title: `${capital(number(parts.length))} ${jobTroubleMany(items[0]!.job.type)}`, note: jobNote(items[0]!.job), task: null, parts}];
  });
}
/** The most urgent matter first; within a stretch of time decisions come before tasks because others wait for them. */
export const queueOf = (waiting: Waiting[], tasks: Row[], today: string) =>
  [...decisionRows(waiting, today), ...taskRows(tasks, today)].toSorted((a, b) => a.order.charAt(0).localeCompare(b.order.charAt(0)) || Number(!!(a.task || a.parts)) - Number(!!(b.task || b.parts)) || a.order.localeCompare(b.order));

const verb = (count: number, one: string, many: string) => count === 1 ? one : many;
/** „Fünf Urlaubsanträge und eine Zahlung warten auf Sie.“ */
export function waitingSentence(waiting: Waiting[]): Span[] {
  const totals = [...new Map(waiting.filter(item => kinds[item.kind]).map(item => [item.kind, item.total]))];
  if (!totals.length) return [];
  const shown = totals.length > 3 ? totals.slice(0, 2) : totals, rest = totals.slice(shown.length).reduce((sum, [, total]) => sum + total, 0);
  const parts: Span[] = shown.map(([kind, total]) => ({text: counted(total, kinds[kind]!.one, kinds[kind]!.many), href: kinds[kind]!.list}));
  if (rest) parts.push({text: counted(rest, 'eine weitere Sache', 'weitere Sachen'), href: '#wartet'});
  parts[0] = {...parts[0]!, text: capital(parts[0]!.text)};
  const all = totals.reduce((sum, [, total]) => sum + total, 0);
  return [...parts.flatMap((part, index) => index === 0 ? [part] : [{text: index === parts.length - 1 ? ' und ' : ', '}, part]), {text: verb(all, ' wartet auf Sie.', ' warten auf Sie.')}];
}
/** „Zwei Aufgaben sind überfällig, eine ist heute fällig.“ Without pressing ones the next day is named. The server counts more than it lists. */
export function taskSentence(tasks: Row[], total: number, today: string, href = '/tasks?status=active'): Span[] {
  if (!total) return [];
  const due = tasks.map(task => task.due_date ? String(task.due_date).slice(0, 10) : '').filter(Boolean).sort();
  const late = Math.max(due.filter(day => day < today).length, Number(tasks[0]?.late_total) || 0), now = Math.max(due.filter(day => day === today).length, Number(tasks[0]?.today_total) || 0), first = late || now;
  if (first) return [
    {text: capital(counted(first, 'eine Aufgabe', 'Aufgaben')), href},
    {text: (late ? verb(late, ' ist überfällig', ' sind überfällig') : verb(now, ' ist heute fällig', ' sind heute fällig')) + (late && now ? `, ${now === 1 ? 'eine ist' : `${number(now)} sind`} heute fällig` : '') + '.'}
  ];
  const next = due[0] ? dayWord(due[0], today) : '', when = /^\p{Lu}|^\d/u.test(next) ? `am ${next}` : next;
  return [{text: capital(counted(total, 'eine Aufgabe', 'Aufgaben')), href}, {text: verb(total, ' ist offen', ' sind offen') + (next ? total === 1 ? `, fällig ${when}` : `, die nächste ist ${when} fällig` : '') + '.'}];
}

export type Visit = Row & {starts_at: string; ends_at: string};
/** Everything that touches this day, in the order of the clock. */
export const visitsOn = (day: string, visits: Row[]): Visit[] => (visits as Visit[])
  .filter(visit => dayOf(visit.starts_at) <= day && dayOf(Date.parse(visit.ends_at) - 1) >= day)
  .toSorted((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at) || String(a.employee_name).localeCompare(String(b.employee_name), 'de'));
export const phaseOf = (visit: Visit, now: number) => Date.parse(visit.ends_at) <= now ? 'past' : Date.parse(visit.starts_at) <= now ? 'now' : 'next';
/** Position of the line for the current time: in front of the first visit that has not begun. */
export function nowIndex(visits: Visit[], now: number) {
  const index = visits.findIndex(visit => Date.parse(visit.starts_at) > now);
  return index < 0 ? visits.length : index;
}
/** What happens today, in one sentence for people who plan or lead. */
export function daySentence(visits: Visit[], openWork = 0): Span[] {
  const drafts = visits.filter(visit => visit.status === 'draft').length, work: Span[] = openWork ? [{text: capital(counted(openWork, 'eine Arbeit', 'Arbeiten')), href: '#ohne-termin'}, {text: verb(openWork, ' hat', ' haben') + ' noch keinen Termin.'}] : [];
  if (!visits.length) return [{text: 'Heute ist kein Einsatz geplant.' + (work.length ? ' ' : '')}, ...work];
  return [{text: capital(counted(visits.length, 'ein Einsatz', 'Einsätze')), href: '#tagesplanung'},
    {text: ' heute' + (drafts ? `, ${drafts === 1 ? 'einer' : number(drafts)} davon noch nicht bestätigt` : '') + '.' + (work.length ? ' ' : '')}, ...work];
}

/** The state of a plan in the words of the person who drew it. */
export const planStates: Record<string, string> = {
  empty: 'Noch leer', draft: 'In Arbeit', shared: 'Liegt beim Kunden', seen: 'Vom Kunden geöffnet', approved: 'Freigegeben', changed: 'Nach der Freigabe geändert', released: 'Freigegeben für die Werkstatt'
};
export function planSentence(plans: Row[]): Span[] {
  if (!plans.length) return [];
  const of = (state: string) => plans.filter(plan => plan.state === state).length, changed = of('changed'), seen = of('seen'), total = Number(plans[0]!.total ?? plans.length);
  if (changed) return [{text: capital(counted(changed, 'ein Plan', 'Pläne')), href: '#weiterarbeiten'}, {text: verb(changed, ' wurde', ' wurden') + ' nach der Freigabe geändert.'}];
  if (seen) return [{text: capital(counted(seen, 'ein Plan', 'Pläne')), href: '#weiterarbeiten'}, {text: verb(seen, ' wurde', ' wurden') + ' vom Kunden geöffnet.'}];
  return [{text: capital(counted(total, 'eine Planung', 'Planungen')), href: '/studio'}, {text: verb(total, ' ist in Arbeit.', ' sind in Arbeit.')}];
}

/** One piece of work for a person in the workshop or on site: a visit, an open package, or both together. */
export type Job = {key: string; title: string; order_id: string | null; customer: string; order: string; visit: Visit | null; work: Row | null; piece: Row | null; day: string | null};
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
export function jobsOf(visits: Row[], packages: Row[], pieces: Row[], now: number): Job[] {
  const today = dayOf(now), used = new Set<string>(), byOrder = new Map(pieces.map(piece => [piece.order_id, piece]));
  const open = (visits as Visit[]).filter(visit => visit.mine !== false && Date.parse(visit.ends_at) > now && visit.status !== 'draft').toSorted((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const jobs: Job[] = open.map(visit => {
    const work = packages.find(item => item.id === visit.work_package_id) ?? null;
    if (work) used.add(work.id);
    return {key: visit.id, title: text(visit.title) || text(work?.name) || 'Einsatz', order_id: visit.order_id ?? null, customer: text(visit.customer_name), order: text(visit.order_title) || text(visit.order_number), visit, work, piece: byOrder.get(visit.order_id) ?? null, day: dayOf(visit.starts_at)};
  });
  for (const work of packages) if (!used.has(work.id)) jobs.push({key: work.id, title: text(work.name) || 'Arbeitspaket', order_id: work.order_id ?? null, customer: text(work.customer_name), order: text(work.order_title) || text(work.order_number), visit: null, work, piece: byOrder.get(work.order_id) ?? null, day: work.due_date ? String(work.due_date).slice(0, 10) : null});
  // What is running comes first, then today by the clock, then open work, then the days ahead.
  const step = (job: Job) => job.visit && Date.parse(job.visit.starts_at) <= now ? 0 : job.work?.status === 'in_progress' ? 1 : job.visit && job.day === today ? 2 : job.visit ? 4 : 3;
  const sort = (list: Job[], before: (a: Job, b: Job) => number) => list.map((job, index) => ({job, index})).toSorted((a, b) => before(a.job, b.job) || a.index - b.index).map(({job}) => job);
  const [first, ...rest] = sort(jobs, (a, b) => step(a) - step(b));
  // The first one is for now; what follows reads like a calendar, work without a date at the end.
  return first ? [first, ...sort(rest, (a, b) => (a.day ?? '9999').localeCompare(b.day ?? '9999'))] : [];
}
/** What stands below the first job: every visit of today, however many there are, and at least four lines in all. */
export const jobsAfter = (jobs: Job[], now: number) => jobs.slice(1).filter((job, index) => index < 4 || !!job.visit && job.day! <= dayOf(now));
export function jobSentence(jobs: Job[], now: number): Span[] {
  const job = jobs[0], today = dayOf(now);
  if (!job) return [{text: 'Heute ist nichts für Sie eingeplant.'}];
  if (!job.visit) return [{text: `Als Nächstes: ${job.title}.`}];
  const start = Date.parse(job.visit.starts_at);
  if (start <= now) return [{text: `Seit ${dayOf(start) === today ? clockText(start) + ' Uhr' : dayWord(dayOf(start), today)}: ${job.title}.`}];
  return [{text: job.day === today ? `Um ${clockText(start)} Uhr: ${job.title}.` : `Heute ist nichts für Sie eingeplant. Weiter geht es ${dayWord(job.day!, today).replace(/^(?=\p{Lu}|\d)/u, 'am ')} um ${clockText(start)} Uhr.`}];
}

const activities: Record<string, string> = {survey: 'Aufmaß', cutting: 'Bearbeitung / Werkstatt', workshop: 'Bearbeitung / Werkstatt', transport: 'Laden / Transport', assembly: 'Montage', rework: 'Nacharbeit'};
/** Ordinary activity of the time record for this work: from its kind, otherwise from the words of its title. */
export function activityFor(kind: string | null | undefined, title = '') {
  if (kind && activities[kind]) return activities[kind];
  const words = title.toLocaleLowerCase('de');
  if (/aufma(ß|ss)|schablon|ausmess/.test(words)) return 'Aufmaß';
  if (/nacharbeit|mangel|mängel/.test(words)) return 'Nacharbeit';
  if (/liefer|transport|laden|abhol/.test(words)) return 'Laden / Transport';
  if (/montage|montier|verleg|setzen|aufstell|einbau|fundament/.test(words)) return 'Montage';
  if (/zuschn|polier|fertig|werkstatt|kante|schrift|schleif|säge|bohr/.test(words)) return 'Bearbeitung / Werkstatt';
  return 'Allgemeines';
}
/** Opens the way in the map of the device; nothing is sent before the person taps. */
export const routeHref = (address: string, agent = '') => /iPhone|iPad|Macintosh/.test(agent)
  ? 'https://maps.apple.com/?' + new URLSearchParams({daddr: address})
  : 'https://www.google.com/maps/dir/?' + new URLSearchParams({api: '1', destination: address});
