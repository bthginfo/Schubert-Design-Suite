import {reportList, reportMoney, reportNumber} from './reports.ts';
import type {Row} from './types.ts';

/**
 * Turns the report figures into one sentence and one picture each. Unknown stays unknown: a missing basis is named and
 * never drawn, and a picture needs at least two values to compare.
 */
const at = (day: string) => new Date(day + 'T12:00:00Z');
const iso = (date: Date) => date.toISOString().slice(0, 10);
const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('de-DE', {timeZone: 'UTC', ...options});
const plainDay = format({day: 'numeric', month: 'numeric', year: 'numeric'}), longMonth = format({month: 'long'}), shortMonth = format({month: 'short'});
export const dayText = (day: string) => plainDay.format(at(day));

// --- Money: added in cents, because amounts arrive as decimal text
const cents = (value: unknown): bigint => {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(value ?? '').trim());
  if (!match) return 0n;
  const amount = BigInt(match[2]!) * 100n + BigInt((match[3] ?? '').padEnd(2, '0').slice(0, 2));
  return match[1] ? -amount : amount;
};
const amountOf = (total: bigint) => { const text = String(total < 0n ? -total : total).padStart(3, '0'); return `${total < 0n ? '-' : ''}${text.slice(0, -2)}.${text.slice(-2)}`; };
export const sumMoney = (values: unknown[]) => amountOf(values.reduce<bigint>((total, value) => total + cents(value), 0n));

// --- Period
export type RangeChoice = {key: string; name: string; words: string; from?: string; to?: string};
/** The first choice is what the server shows without any selection. */
export function rangeChoices(today: string): RangeChoice[] {
  const year = Number(today.slice(0, 4)), first = today.slice(0, 7) + '-01', back = at(first);
  back.setUTCMonth(back.getUTCMonth() - 2);
  return [
    {key: 'twelve', name: 'Letzte 12 Monate', words: 'in den letzten zwölf Monaten'},
    {key: 'year', name: 'Dieses Jahr', words: 'in diesem Jahr', from: `${year}-01-01`, to: today},
    {key: 'quarter', name: 'Letzte 3 Monate', words: 'in den letzten drei Monaten', from: iso(back), to: today},
    {key: 'month', name: 'Dieser Monat', words: 'in diesem Monat', from: first, to: today},
    {key: 'last', name: `Jahr ${year - 1}`, words: `im Jahr ${year - 1}`, from: `${year - 1}-01-01`, to: `${year - 1}-12-31`}
  ];
}
export function chosenRange(choices: RangeChoice[], from: string | null, to: string | null): RangeChoice | undefined {
  return choices.find(choice => (choice.from ?? null) === (from || null) && (choice.to ?? null) === (to || null));
}
export const rangeWords = (choice: RangeChoice | undefined, from: string, to: string) => choice?.words ?? `vom ${dayText(from)} bis ${dayText(to)}`;
const upper = (text: string) => text.charAt(0).toLocaleUpperCase('de') + text.slice(1);

// --- Course over the months
export type Month = {key: string; name: string; short: string; year: string; value: number | null; amount: unknown; href: string};
export function monthOf(row: Row, metric: string, href: string): Month {
  const key = String(row.month ?? ''), known = /^\d{4}-\d{2}$/.test(key), date = at((known ? key : '2000-01') + '-01');
  return {key, name: known ? `${longMonth.format(date)} ${key.slice(0, 4)}` : key || 'Zeitraum', short: known ? shortMonth.format(date).replace('.', '') : key, year: known ? key.slice(0, 4) : '', value: reportNumber(row[metric]), amount: row[metric], href};
}
const courses: Record<string, {done: (money: string, period: string) => string; none: string; open: string}> = {
  ordered_net: {done: (money, period) => `${money} wurden ${period} beauftragt`, none: 'wurde noch nichts beauftragt', open: 'Der beauftragte Wert steht noch nicht fest.'},
  invoiced_net: {done: (money, period) => `${money} wurden ${period} berechnet`, none: 'wurde noch nichts berechnet', open: 'Der berechnete Wert steht noch nicht fest.'},
  received_payments: {done: (money, period) => `${money} sind ${period} eingegangen`, none: 'ist noch kein Geld eingegangen', open: 'Die Zahlungseingänge stehen noch nicht fest.'},
  performance_value: {done: money => `${money} Leistung sind bestätigt`, none: 'ist noch keine Leistung bestätigt', open: 'Der Wert der erbrachten Leistung steht noch nicht fest.'}
};
/** One sentence says what the picture shows; without two values there is nothing to compare and no picture. */
export function courseStatement(metric: string, total: unknown, months: Month[], period: string, currency?: string): {text: string; chart: boolean; best: number} {
  const words = courses[metric] ?? courses.invoiced_net!, filled = months.filter(month => month.value), best = months.reduce((top, month, index) => (month.value ?? -Infinity) > (months[top]?.value ?? -Infinity) ? index : top, 0);
  const chart = filled.length > 1;
  if (reportNumber(total) === null) return {text: words.open, chart, best};
  if (!filled.length) return {text: `${upper(period)} ${words.none}.`, chart: false, best};
  const cumulative = metric === 'performance_value', tail = cumulative ? '' : filled.length === 1 ? `, alles im ${filled[0]!.name}` : (months[best]!.value ?? 0) > 0 ? `, am meisten im ${months[best]!.name}` : '';
  return {text: `${words.done(reportMoney(total, currency), period)}${tail}.`, chart, best};
}
/** Round axis steps; the scale always contains zero. */
export function axis(values: (number | null)[]): {low: number; high: number; ticks: number[]} {
  const known = values.filter((value): value is number => value !== null), high = Math.max(0, ...known), low = Math.min(0, ...known), raw = (high - low || 1) / 5, size = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(factor => factor * size).find(candidate => candidate >= raw - 1e-9)!, top = Math.ceil(high / step - 1e-9) * step, bottom = Math.floor(low / step + 1e-9) * step;
  return {low: bottom, high: top || step, ticks: Array.from({length: Math.round(((top || step) - bottom) / step) + 1}, (_, index) => bottom + step * index)};
}

// --- What an order brings in and what it costs
export type CostSpan = {row: Row; name: string; currency: string; value: number; actual: number; committed: number; estimated: number; left: number};
export function costSpans(rows: Row[], currency = 'EUR'): {ready: CostSpan[]; open: Row[]; high: number} {
  const needed = ['ordered_net', 'direct_actual_costs', 'committed_remaining_costs', 'uncommitted_remaining_costs', 'expected_contribution'];
  const ready = rows.filter(row => needed.every(key => reportNumber(row[key]) !== null)).map(row => ({row, name: String(row.title || row.order_number || 'Auftrag'), currency: row.currency || currency, value: Number(row.ordered_net), actual: Number(row.direct_actual_costs), committed: Number(row.committed_remaining_costs), estimated: Number(row.uncommitted_remaining_costs), left: Number(row.expected_contribution)}))
    .sort((a, b) => a.left - b.left);
  return {ready, open: rows.filter(row => !needed.every(key => reportNumber(row[key]) !== null)), high: Math.max(1, ...ready.map(span => Math.max(span.value, span.actual + span.committed + span.estimated)))};
}
export function costStatement(ready: CostSpan[], all: number): string {
  if (!all) return 'In diesem Zeitraum gibt es noch keinen Auftrag.';
  if (!ready.length) return 'Noch lässt sich kein Auftrag durchrechnen.';
  const losing = ready.filter(span => span.left < 0);
  if (losing.length === 1) return `Der Auftrag „${losing[0]!.name}“ kostet voraussichtlich ${reportMoney(-losing[0]!.left, losing[0]!.currency)} mehr, als er einbringt.`;
  if (losing.length) return `${losing.length} Aufträge kosten voraussichtlich mehr, als sie einbringen.`;
  return ready.length === 1 ? `Vom Auftrag „${ready[0]!.name}“ bleiben voraussichtlich ${reportMoney(ready[0]!.left, ready[0]!.currency)}.` : `Alle ${ready.length} durchgerechneten Aufträge bringen mehr ein, als sie kosten.`;
}

// --- Open amounts by age
const ages = ['not_due', 'current', '1_14', '15_30', '31_60', 'over_60', 'unknown'];
export const ageNames: Record<string, string> = {not_due: 'Noch nicht fällig', current: 'Noch nicht fällig', '1_14': '1 bis 14 Tage überfällig', '15_30': '15 bis 30 Tage überfällig', '31_60': '31 bis 60 Tage überfällig', over_60: 'Mehr als 60 Tage überfällig', unknown: 'Ohne Fälligkeitstag'};
export const isLate = (bucket: string) => /^\d|^over/.test(bucket);
export type OpenGroup = {key: string; payable: boolean; currency: string; rows: Row[]; open: string; late: string; disputed: string; high: number};
export function openGroups(rows: Row[], currency = 'EUR'): OpenGroup[] {
  const keys = [...new Set(rows.map(row => `${row.kind || 'receivable'}:${row.currency || currency}`))].sort((a, b) => Number(a.startsWith('payable')) - Number(b.startsWith('payable')) || a.localeCompare(b));
  return keys.map(key => {
    const own = rows.filter(row => `${row.kind || 'receivable'}:${row.currency || currency}` === key).sort((a, b) => Number(!!a.disputed) - Number(!!b.disputed) || ages.indexOf(a.bucket) - ages.indexOf(b.bucket));
    return {key, payable: key.startsWith('payable'), currency: key.split(':')[1]!, rows: own, open: sumMoney(own.map(row => row.amount)), late: sumMoney(own.filter(row => isLate(String(row.bucket)) && !row.disputed).map(row => row.amount)), disputed: sumMoney(own.filter(row => row.disputed).map(row => row.amount)), high: Math.max(1, ...own.map(row => Math.abs(reportNumber(row.amount) ?? 0)))};
  });
}
export function openStatement(group: OpenGroup): string {
  const money = (value: string) => reportMoney(value, group.currency), late = Number(group.late);
  return `${money(group.open)} sind ${group.payable ? 'an Lieferanten' : 'bei Kunden'} offen, ${!late ? 'davon ist nichts überfällig' : group.late === group.open ? 'alles davon überfällig' : `${money(group.late)} davon überfällig`}.`;
}

// --- Working time per week
export type WeekCell = {week: string; available: number | null; planned: number; issue: string};
export type TeamWeeks = {name: string; cells: WeekCell[]; high: number};
/** `planned` and `available` speak of the same weeks of the same teams; `unclear` are the planned hours where nobody knows yet how much time there is. */
export function teamWeeks(rows: Row[]): {weeks: string[]; teams: TeamWeeks[]; over: number; known: number; available: number; planned: number; unclear: number} {
  const weeks = [...new Set(rows.map(row => String(row.week_start)))].sort(), names = [...new Set(rows.map(row => String(row.team_name || 'Team')))].sort((a, b) => a.localeCompare(b, 'de'));
  const cells = rows.map(row => ({team: String(row.team_name || 'Team'), week: String(row.week_start), available: reportNumber(row.available_hours), planned: reportNumber(row.planned_hours) ?? 0, issue: String(reportList(row.issues)[0] ?? '')}));
  const known = cells.filter(cell => cell.available !== null), hoursOf = (list: typeof cells) => list.reduce((sum, cell) => sum + cell.planned, 0);
  return {weeks, teams: names.map(name => { const own = weeks.map(week => cells.find(cell => cell.team === name && cell.week === week) ?? {week, available: null, planned: 0, issue: ''}); return {name, cells: own, high: Math.max(1, ...own.map(cell => Math.max(cell.available ?? 0, cell.planned)))}; }),
    over: known.filter(cell => cell.planned > cell.available! + .01).length, known: known.length, available: known.reduce((sum, cell) => sum + cell.available!, 0), planned: hoursOf(known), unclear: hoursOf(cells.filter(cell => cell.available === null))};
}
const hours = new Intl.NumberFormat('de-DE', {maximumFractionDigits: 1});
export const hoursText = (value: number) => `${hours.format(value)}\u00a0Std.`;
export function weekStatement(view: ReturnType<typeof teamWeeks>): string {
  if (!view.weeks.length) return 'Für diesen Zeitraum gibt es noch keine Wochenplanung.';
  if (!view.known) return view.unclear ? `${hoursText(view.unclear)} sind eingeplant. Wie viel Zeit frei ist, lässt sich noch nicht sagen.` : 'Wie viel Arbeitszeit frei ist, lässt sich noch nicht sagen.';
  if (view.over) return `In ${view.over === 1 ? 'einer Woche' : `${view.over} Wochen`} ist mehr geplant, als Zeit da ist.`;
  return `${hoursText(view.planned)} von ${hoursText(view.available)} sind verplant.`;
}
/** The planned hours the headline leaves out, because they have nothing to be compared with. */
export const unclearHours = (view: ReturnType<typeof teamWeeks>) => view.known && view.unclear ? `Dazu kommen ${hoursText(view.unclear)} ohne Vergleich, weil dort die freie Zeit noch offen ist.` : '';

// --- Expected account balance: one row per day and assumption becomes one sum per assumption
export type Outlook = {key: string; name: string; currency: string; past: boolean; from: string; to: string; opening: unknown; inflows: string; outflows: string; balance: unknown; days: Row[]; accounts: Row[]; excluded: Row[]};
const assumptions: Record<string, string> = {actual: 'Belegter Kontostand', due_dates: 'Wenn alle zum Fälligkeitstag zahlen', no_unconfirmed_receipts: 'Wenn kein Kunde zahlt'};
export function outlooks(rows: Row[], currency = 'EUR'): Outlook[] {
  const keys = [...new Set(rows.map(row => `${row.currency || currency}:${row.scenario || row.scenario_label || ''}`))];
  return keys.map(key => {
    const days = rows.filter(row => `${row.currency || currency}:${row.scenario || row.scenario_label || ''}` === key).toSorted((a, b) => String(a.date).localeCompare(String(b.date))), first = days[0]!, last = days.at(-1)!;
    return {key, name: assumptions[String(first.scenario)] ?? String(first.scenario_label || 'Erwartung'), currency: key.slice(0, key.indexOf(':')), past: first.scenario === 'actual', from: String(first.date ?? ''), to: String(last.date ?? ''), opening: first.opening_balance ?? null, inflows: sumMoney(days.map(day => day.expected_inflows)), outflows: sumMoney(days.map(day => day.expected_outflows)), balance: last.expected_balance ?? null, days, accounts: reportList(last.accounts), excluded: reportList(last.excluded_items)};
  });
}
export function outlookStatement(list: Outlook[]): string {
  const known = list.filter(item => reportNumber(item.opening) !== null && reportNumber(item.balance) !== null);
  if (!known.length) return 'Der Kontostand lässt sich noch nicht vorhersagen.';
  const first = known[0]!, cautious = known.find(item => item.currency === first.currency && item !== first), money = (value: unknown) => reportMoney(value, first.currency);
  if (first.past) return `Am ${dayText(first.to)} waren ${money(first.balance)} auf dem Konto.`;
  if (cautious && Number(cautious.balance) < 0) return `Ohne Kundenzahlungen fehlen am ${dayText(cautious.to)} ${money(-Number(cautious.balance))} auf dem Konto.`;
  return `Am ${dayText(first.to)} sind voraussichtlich ${money(first.balance)} auf dem Konto.`;
}

// --- Material: what is there, what is on its way, what is missing
export type MaterialNeed = {key: string; name: string; unit: string; day: string; needed: number | null; stock: number; supply: number; short: number | null; orders: string; issue: string; href: string};
export function materialNeeds(rows: Row[]): MaterialNeed[] {
  return rows.map((row, index) => ({key: `${row.product_id ?? index}|${row.required_at ?? ''}|${row.unit ?? ''}`, name: String(row.product_name || 'Material'), unit: String(row.unit || ''), day: String(row.required_at ?? ''), needed: reportNumber(row.outstanding_quantity), stock: reportNumber(row.expected_stock) ?? 0, supply: reportNumber(row.confirmed_supply) ?? 0, short: reportNumber(row.shortage), orders: reportList(row.order_names).join(', '), issue: String(reportList(row.issues)[0] ?? ''), href: String(row.href || '')}))
    .filter(need => need.needed !== 0).toSorted((a, b) => urgency(a) - urgency(b) || a.day.localeCompare(b.day));
}
const urgency = (need: MaterialNeed) => need.short === null ? 1 : need.short > 0 ? 0 : 2;
export function materialStatement(needs: MaterialNeed[], amount: (value: number, unit: string) => string): string {
  const short = needs.filter(need => (need.short ?? 0) > 0), open = needs.filter(need => need.short === null);
  if (!needs.length) return 'Zurzeit ist kein Material eingeplant, das noch gebraucht wird.';
  if (short.length === 1) return `${amount(short[0]!.short!, short[0]!.unit)} ${short[0]!.name} fehlen bis zum ${dayText(short[0]!.day)}.`;
  if (short.length) return `Bei ${short.length} Materialien reicht der Bestand nicht.`;
  if (open.length) return open.length === 1 ? `Bei ${open[0]!.name} ist die Menge noch offen.` : `Bei ${open.length} Materialien ist die Menge noch offen.`;
  return 'Das Material reicht für alles, was eingeplant ist.';
}

// --- Handed-in working days
export function timeStatement(rows: Row[]): {text: string; expected: number; reported: number; unclear: number} {
  const sum = (key: string) => rows.reduce((total, row) => total + (reportNumber(row[key]) ?? 0), 0), expected = sum('expected_days'), reported = Math.min(expected, sum('reported_days')), unclear = rows.filter(row => Number(row.missing_basis) > 0).length, missing = expected - reported;
  return {text: !expected ? 'Welche Arbeitszeiten fehlen, lässt sich noch nicht sagen.' : missing > 0 ? `${whole.format(missing)} von ${whole.format(expected)} Arbeitstagen sind noch nicht abgegeben.` : 'Alle erwarteten Arbeitstage sind abgegeben oder begründet.', expected, reported, unclear};
}
const whole = new Intl.NumberFormat('de-DE', {maximumFractionDigits: 1});

// --- What is still missing, grouped by cause instead of by record
const causes: [RegExp, string, string, string?][] = [
  [/Beauftragungszeitpunkt|damaliger Auftragswert/, 'Auftrag ohne bestätigten Wert', 'Im Auftrag den Nettowert eintragen und ihn bestätigen.'],
  [/Restschätzung fehlt/, 'Auftrag ohne Schätzung der restlichen Kosten', 'Unter „Restschätzungen“ eintragen, was noch an Kosten kommt.'],
  [/Restverpflichtung/, 'Bestellung oder Reservierung ohne Preis', 'In der Bestellung Preis und Material ergänzen.'],
  [/Materialverbrauch/, 'Verbrauchtes Material ohne Einkaufspreis', 'Im Lager den Einkaufspreis des Bestands ergänzen.'],
  [/Arbeitskostensatz|Kostensatz fehlt/, 'Arbeitszeit ohne Kostensatz', 'In der Personalverwaltung den internen Kostensatz bestätigen.'],
  [/Kostenart/, 'Lieferantenrechnung ohne Kostenart', 'In der Lieferantenrechnung die Kostenart wählen.'],
  [/Deckungsbeitrag ist negativ/, 'Auftrag kostet voraussichtlich mehr, als er einbringt', 'Kosten und Nachträge im Auftrag prüfen.', 'Auftrag öffnen'],
  [/Technische Planung/, 'Planung noch nicht freigegeben', 'Die Planung öffnen, fertigstellen und freigeben.', 'Planung öffnen'],
  [/Materialbedarf oder Lieferzusage/, 'Material fehlt oder Liefertermin offen', 'Bestand prüfen und den Liefertermin bestätigen lassen.', 'Material prüfen']
];
/** Dates inside sentences of the server read like dates everywhere else; one day is named once. */
export const readable = (text: string) => text.replace(/Zeitraum (\d{4}-\d{2}-\d{2}) bis \1/, (_, day: string) => `Am ${dayText(day)}`).replace(/Zeitraum (\d{4}-\d{2}-\d{2}) bis/, (_, day: string) => `Vom ${dayText(day)} bis`).replace(/\d{4}-\d{2}-\d{2}/g, dayText).replace(/\.$/, '');
export type GapItem = {key: string; name: string; detail: string; href: string; hint?: Row};
export type Gap = {title: string; step: string; /** The word on the way to the missing piece. */ way: string; items: GapItem[]};
const uuid = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i;
/** The form that takes the missing piece where one exists, otherwise the record that lacks it. */
export function fillHref(group: Gap, item: GapItem): string { const order = /^\/orders\//.test(item.href) ? uuid.exec(item.href)?.[0] : undefined; return order && /Schätzung der restlichen Kosten/.test(group.title) ? `/cost-estimates?create=1&order_id=${order}` : item.href; }
/** The same missing piece in many orders reads as one topic. A hint that can be answered replaces the plain notice about the same thing. */
export function gaps(issues: Row[], hints: Row[]): Gap[] {
  const groups = new Map<string, Gap>(), seen = new Set<string>();
  const put = (reason: string, step: string, item: GapItem) => { const cause = causes.find(([pattern]) => pattern.test(reason)), title = cause?.[1] ?? reason.replace(/\.$/, ''); let group = groups.get(title); if (!group) groups.set(title, group = {title, step: cause?.[2] ?? step, way: cause?.[3] ?? 'Eintragen', items: []}); group.items.push(item); };
  const same = (reason: string, name: string) => `${causes.find(([pattern]) => pattern.test(reason))?.[1] ?? reason}|${name}`;
  hints.forEach((hint, index) => { const reason = String(hint.reason || hint.description || hint.title || ''), name = String(hint.title || 'Hinweis'); seen.add(same(reason, name)); put(reason, '', {key: String(hint.id ?? 'hint' + index), name, detail: /: (.+)$/.exec(reason)?.[1] ?? '', href: String(hint.href || ''), hint}); });
  issues.forEach((issue, index) => {
    const reason = String(issue.description || issue.message || issue.title || ''), title = String(issue.title || issue.metric_name || ''), person = /^Kostensatz fehlt · (.+)$/.exec(title)?.[1], name = person ?? (title.includes(' · ') ? title.replace(/^\S*\d\S* · /, '') : title);
    if (seen.has(same(reason, name))) return;
    seen.add(same(reason, name));
    put(person ? 'Kostensatz fehlt' : reason, String(issue.next_step || ''), {key: String(issue.id ?? 'issue' + index), name: name || 'Eintrag', detail: person ? readable(String(issue.description ?? '').replace(/^Interner Kostensatz fehlt\. Auftragsmarge unvollständig\.\s*/, '')) : '', href: String(issue.href || '')});
  });
  return [...groups.values()].sort((a, b) => b.items.length - a.items.length || a.title.localeCompare(b.title, 'de'));
}
/** „TEST · Familie Hartmann · Küche · Aufmaß“ reads as „Familie Hartmann“ and below it „Küche, Aufmaß“. */
export function titleParts(name: string): {lead: string; rest: string} {
  const parts = name.trim().split(/\s+[·–]\s+/).filter(Boolean), lead = parts[0] === 'TEST' && parts.length > 1 ? 2 : 1;
  const first = parts.slice(0, lead).join('\u00a0· '), comma = parts.length === lead ? first.indexOf(', ') : -1;
  return comma > 0 ? {lead: first.slice(0, comma), rest: first.slice(comma + 2)} : {lead: first, rest: parts.slice(lead).join(', ')};
}
const needs: [RegExp, string][] = [[/Beauftragungszeitpunkt|damaliger Auftragswert/, 'bestätigter Auftragswert'], [/Materialverbrauch/, 'Einkaufspreis des Materials'], [/Arbeitskostensatz/, 'Kostensatz für die Arbeitszeit'], [/Kostenart/, 'Kostenart einer Lieferantenrechnung'], [/Restverpflichtung/, 'Preis einer Bestellung'], [/Restschätzung/, 'Schätzung der restlichen Kosten']];
/** „bestätigter Auftragswert, Schätzung der restlichen Kosten“ */
export const missingWords = (issues: string[]) => [...new Set(issues.map(issue => needs.find(([pattern]) => pattern.test(issue))?.[1] ?? issue.replace(/\.$/, '')))].join(', ') || 'eine Angabe zu den Kosten';
