import {describe, expect, it} from 'vitest';
import {amountText} from './amount.ts';
import {axis, chosenRange, costSpans, costStatement, courseStatement, fillHref, gaps, materialNeeds, materialStatement, missingWords, monthOf, openGroups, openStatement, outlooks, outlookStatement, rangeChoices, readable, rangeWords, sumMoney, teamWeeks, unclearHours, timeStatement, titleParts, weekStatement} from './report-view.ts';

const plain = (text: string) => text.replace(/\u00a0/g, ' ');
describe('report view', () => {
  it('adds decimal text without rounding errors', () => {
    expect(sumMoney(['0.10', '0.20', '4200.00'])).toBe('4200.30');
    expect(sumMoney(['10', '-12.55', null, 'x'])).toBe('-2.55');
    expect(sumMoney(Array(3).fill('0.01'))).toBe('0.03');
  });
  it('offers periods and names them in a sentence', () => {
    const choices = rangeChoices('2026-12-24');
    expect(choices.map(choice => [choice.key, choice.from, choice.to])).toEqual([['twelve', undefined, undefined], ['year', '2026-01-01', '2026-12-24'], ['quarter', '2026-10-01', '2026-12-24'], ['month', '2026-12-01', '2026-12-24'], ['last', '2025-01-01', '2025-12-31']]);
    expect(rangeChoices('2027-01-15')[2]!.from).toBe('2026-11-01');
    expect(chosenRange(choices, null, null)?.key).toBe('twelve');
    expect(chosenRange(choices, '2026-10-01', '2026-12-24')?.key).toBe('quarter');
    expect(rangeWords(chosenRange(choices, '2026-10-02', '2026-10-31'), '2026-10-02', '2026-10-31')).toBe('vom 2.10.2026 bis 31.10.2026');
  });
  it('says one thing about the course and draws only what can be compared', () => {
    const months = (values: (string | null)[]) => values.map((value, index) => monthOf({month: `2026-1${index}`, invoiced_net: value}, 'invoiced_net', '/invoices'));
    const many = courseStatement('invoiced_net', '5100.00', months(['1000.00', '4100.00', '0']), 'in diesem Jahr', 'EUR');
    expect(plain(many.text)).toBe('5.100,00 € wurden in diesem Jahr berechnet, am meisten im November 2026.');
    expect([many.chart, many.best]).toEqual([true, 1]);
    const single = courseStatement('invoiced_net', '4100.00', months(['0', '4100.00']), 'in diesem Jahr', 'EUR');
    expect(plain(single.text)).toBe('4.100,00 € wurden in diesem Jahr berechnet, alles im November 2026.');
    expect(single.chart).toBe(false);
    expect(courseStatement('invoiced_net', '0', months(['0', '0']), 'in diesem Jahr', 'EUR')).toMatchObject({text: 'In diesem Jahr wurde noch nichts berechnet.', chart: false});
    expect(courseStatement('ordered_net', null, months([null, null]), 'in diesem Jahr', 'EUR')).toMatchObject({text: 'Der beauftragte Wert steht noch nicht fest.', chart: false});
  });
  it('uses round axis steps that include zero', () => {
    expect(axis([500, 11250, null])).toEqual({low: 0, high: 12500, ticks: [0, 2500, 5000, 7500, 10000, 12500]});
    expect(axis([-300, 900])).toEqual({low: -500, high: 1000, ticks: [-500, -250, 0, 250, 500, 750, 1000]});
    expect(axis([0])).toEqual({low: 0, high: .2, ticks: [0, .2]});
  });
  it('calculates only orders whose costs are complete and puts losses first', () => {
    const row = (title: string, value: string | null, actual: string, left: string | null) => ({title, ordered_net: value, direct_actual_costs: actual, committed_remaining_costs: '100.00', uncommitted_remaining_costs: '50.00', expected_contribution: left, currency: 'EUR'});
    const view = costSpans([row('Lenz', '1000.00', '400.00', '450.00'), row('Bad', '500.00', '600.00', '-250.00'), row('Offen', null, '0.00', null)]);
    expect(view.ready.map(span => span.name)).toEqual(['Bad', 'Lenz']);
    expect([view.open.length, view.high]).toEqual([1, 1000]);
    expect(plain(costStatement(view.ready, 3))).toBe('Der Auftrag „Bad“ kostet voraussichtlich 250,00 € mehr, als er einbringt.');
    expect(plain(costStatement(view.ready.slice(1), 3))).toBe('Vom Auftrag „Lenz“ bleiben voraussichtlich 450,00 €.');
    expect(costStatement([], 3)).toBe('Noch lässt sich kein Auftrag durchrechnen.');
  });
  it('sums open amounts by age and keeps disputed ones apart', () => {
    const [customers, suppliers] = openGroups([{kind: 'payable', bucket: 'not_due', amount: '80.00', currency: 'EUR'}, {kind: 'receivable', bucket: 'over_60', amount: '20.00', currency: 'EUR'}, {kind: 'receivable', bucket: 'over_60', amount: '5.00', currency: 'EUR', disputed: true}, {kind: 'receivable', bucket: 'not_due', amount: '75.00', currency: 'EUR'}]);
    expect(customers!.rows.map(row => row.bucket)).toEqual(['not_due', 'over_60', 'over_60']);
    expect([customers!.open, customers!.late, customers!.disputed]).toEqual(['100.00', '20.00', '5.00']);
    expect(plain(openStatement(customers!))).toBe('100,00 € sind bei Kunden offen, 20,00 € davon überfällig.');
    expect(plain(openStatement(suppliers!))).toBe('80,00 € sind an Lieferanten offen, davon ist nichts überfällig.');
  });
  it('compares planned with free hours only where both are known', () => {
    const week = (team_name: string, week_start: string, available_hours: string | null, planned_hours: string) => ({team_name, week_start, available_hours, planned_hours, issues: available_hours ? [] : ['Kalender fehlt.']});
    expect(plain(weekStatement(teamWeeks([week('Montage', '2026-12-14', '80.00', '90.00'), week('Montage', '2026-12-21', '40.00', '30.00')])))).toBe('In einer Woche ist mehr geplant, als Zeit da ist.');
    expect(plain(weekStatement(teamWeeks([week('Montage', '2026-12-14', '80.00', '20.00')])))).toBe('20 Std. von 80 Std. sind verplant.');
    expect(plain(weekStatement(teamWeeks([week('Montage', '2026-12-14', null, '20.00')])))).toBe('20 Std. sind eingeplant. Wie viel Zeit frei ist, lässt sich noch nicht sagen.');
    expect(teamWeeks([week('Montage', '2026-12-14', null, '0')]).teams[0]!.cells[0]!.issue).toBe('Kalender fehlt.');
    // 20 of the 60 planned hours belong to a team whose free time nobody knows: they are named, never held against the other team's time.
    const mixed = teamWeeks([week('Montage', '2026-12-14', '80.00', '40.00'), week('Werkstatt', '2026-12-14', null, '20.00')]);
    expect([mixed.planned, mixed.available, mixed.unclear]).toEqual([40, 80, 20]);
    expect(plain(weekStatement(mixed))).toBe('40 Std. von 80 Std. sind verplant.');
    expect(plain(unclearHours(mixed))).toBe('Dazu kommen 20 Std. ohne Vergleich, weil dort die freie Zeit noch offen ist.');
    // The same holds for a single week of a team, and there is nothing to add when every hour has its counterpart.
    expect(plain(weekStatement(teamWeeks([week('Montage', '2026-12-14', '40.00', '30.00'), week('Montage', '2026-12-21', null, '30.00')])))).toBe('30 Std. von 40 Std. sind verplant.');
    expect(unclearHours(teamWeeks([week('Montage', '2026-12-14', '80.00', '40.00')]))).toBe('');
    // Without any known free time the headline already names the hours.
    expect(unclearHours(teamWeeks([week('Montage', '2026-12-14', null, '20.00')]))).toBe('');
  });
  it('turns the daily forecast into one sum per assumption', () => {
    const day = (scenario: string, date: string, opening_balance: string | null, expected_inflows: string, expected_outflows: string, expected_balance: string | null) => ({scenario, date, currency: 'EUR', opening_balance, expected_inflows, expected_outflows, expected_balance, accounts: [], excluded_items: []});
    const list = outlooks([day('due_dates', '2026-12-24', '1000.00', '0.00', '0.00', '1000.00'), day('due_dates', '2027-01-10', '1000.00', '500.00', '200.00', '1300.00'), day('no_unconfirmed_receipts', '2026-12-24', '1000.00', '0.00', '0.00', '1000.00'), day('no_unconfirmed_receipts', '2027-01-10', '1000.00', '0.00', '200.00', '800.00')]);
    expect(list.map(item => [item.name, item.opening, item.inflows, item.outflows, item.balance, item.days.length])).toEqual([['Wenn alle zum Fälligkeitstag zahlen', '1000.00', '500.00', '200.00', '1300.00', 2], ['Wenn kein Kunde zahlt', '1000.00', '0.00', '200.00', '800.00', 2]]);
    expect(plain(outlookStatement(list))).toBe('Am 10.1.2027 sind voraussichtlich 1.300,00 € auf dem Konto.');
    expect(plain(outlookStatement(outlooks([day('due_dates', '2027-01-10', '100.00', '900.00', '400.00', '600.00'), day('no_unconfirmed_receipts', '2027-01-10', '100.00', '0.00', '400.00', '-300.00')])))).toBe('Ohne Kundenzahlungen fehlen am 10.1.2027 300,00 € auf dem Konto.');
    expect(outlookStatement(outlooks([day('due_dates', '2027-01-10', null, '0.00', '0.00', null)]))).toBe('Der Kontostand lässt sich noch nicht vorhersagen.');
  });
  it('names the material that does not suffice first', () => {
    const need = (product_name: string, outstanding_quantity: string | null, expected_stock: string, shortage: string | null, required_at = '2027-01-12') => ({product_name, product_id: product_name, unit: 'm2', required_at, outstanding_quantity, expected_stock, confirmed_supply: '0', shortage, order_names: ['Lenz'], issues: []});
    const amount = (value: number, unit: string) => amountText(value, unit), list = materialNeeds([need('Jura', '2', '2', '0'), need('Nero', '4.2', '3', '1.2'), need('Fertig', '0', '0', '0')]);
    expect(list.map(item => item.name)).toEqual(['Nero', 'Jura']);
    expect(plain(materialStatement(list, amount))).toBe('1,2 m² Nero fehlen bis zum 12.1.2027.');
    expect(materialStatement(materialNeeds([need('Jura', '2', '2', '0')]), amount)).toBe('Das Material reicht für alles, was eingeplant ist.');
    expect(materialStatement(materialNeeds([need('Jura', null, '0', null)]), amount)).toBe('Bei Jura ist die Menge noch offen.');
  });
  it('counts missing working days only where they are expected', () => {
    expect(timeStatement([{expected_days: 3, reported_days: 2, missing_basis: 0}, {expected_days: 3, reported_days: 3, missing_basis: 1}])).toEqual({text: '1 von 6 Arbeitstagen sind noch nicht abgegeben.', expected: 6, reported: 5, unclear: 1});
    expect(timeStatement([{expected_days: 0, reported_days: 0, missing_basis: 2}]).text).toBe('Welche Arbeitszeiten fehlen, lässt sich noch nicht sagen.');
  });
  it('splits a long title into who and what', () => {
    expect(titleParts('TEST · Familie Hartmann · Küche · Beratung und Gestaltung')).toEqual({lead: 'TEST\u00a0· Familie Hartmann', rest: 'Küche, Beratung und Gestaltung'});
    expect(titleParts('Familiengrab Lenz – Stein und Inschrift')).toEqual({lead: 'Familiengrab Lenz', rest: 'Stein und Inschrift'});
    expect(titleParts('Bad Bergmann')).toEqual({lead: 'Bad Bergmann', rest: ''});
    expect(titleParts('TEST · Grabmal Freiherr, Doppelgrab mit Einfassung')).toEqual({lead: 'TEST\u00a0· Grabmal Freiherr', rest: 'Doppelgrab mit Einfassung'});
    expect(titleParts('TEST')).toEqual({lead: 'TEST', rest: ''});
  });
  it('names missing pieces in plain words once', () => {
    expect(missingWords(['Bestätigte Restschätzung fehlt.', 'Bestätigter Beauftragungszeitpunkt oder damaliger Auftragswert fehlt.', 'Bestätigte Restschätzung fehlt.'])).toBe('Schätzung der restlichen Kosten, bestätigter Auftragswert');
  });
  it('groups missing pieces by cause and never lists the same one twice', () => {
    const list = gaps([{id: 'a', title: 'AUF-1 · Grabmal Lenz', description: 'Bestätigte Restschätzung fehlt.', href: '/orders/1'}, {id: 'b', title: 'AUF-2 · Bad', description: 'Bestätigte Restschätzung fehlt.', href: '/orders/2'}, {id: 'c', title: 'Kostensatz fehlt · Anna Muster', description: 'Interner Kostensatz fehlt. Auftragsmarge unvollständig. Zeitraum 2026-10-01 bis 2026-10-02.', href: '/cost-rates'}],
      [{id: 'r', version: 1, title: 'Grabmal Lenz', reason: 'Bestätigte Restschätzung fehlt.', href: '/orders/1'}, {id: 's', version: 1, title: 'Bad', reason: 'Materialbedarf oder Lieferzusage ist ungeklärt: Nero Assoluto', href: '/stock'}]);
    expect(list.map(group => [group.title, group.items.map(item => item.name)])).toEqual([['Auftrag ohne Schätzung der restlichen Kosten', ['Grabmal Lenz', 'Bad']], ['Arbeitszeit ohne Kostensatz', ['Anna Muster']], ['Material fehlt oder Liefertermin offen', ['Bad']]]);
    expect(list[0]!.items[0]!.hint?.id).toBe('r');
    expect(list[2]!.items[0]!.detail).toBe('Nero Assoluto');
    expect(list[1]!.items[0]!.detail).toBe('Vom 1.10.2026 bis 2.10.2026');
    expect(readable('Zeitraum 2026-12-21 bis 2026-12-21. AUF-7')).toBe('Am 21.12.2026. AUF-7');
    expect(list.map(group => group.way)).toEqual(['Eintragen', 'Eintragen', 'Material prüfen']);
    const order = '47d3c050-1ba2-4490-b997-6a0f381b6df7', item = {key: 'x', name: 'Lenz', detail: '', href: '/orders/' + order};
    expect(fillHref(list[0]!, item)).toBe('/cost-estimates?create=1&order_id=' + order);
    expect(fillHref(list[1]!, item)).toBe('/orders/' + order);
  });
});
