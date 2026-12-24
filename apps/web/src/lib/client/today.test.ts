import {describe, expect, it} from 'vitest';
import {activityFor, clockText, daySentence, dayWord, decisionRows, dueWord, greeting, jobsAfter, jobsOf, jobSentence, named, nowIndex, planSentence, queueOf, taskRows, taskSentence, visitsOn, waitingSentence, type Span, type Waiting} from './today.ts';

const today = '2026-12-24', at = (time: string, day = today) => Date.parse(`${day}T${time}:00+01:00`);
const read = (parts: Span[]) => parts.map(part => part.text).join('');
const waiting = (kind: string, id: string, extra: Partial<Waiting> = {}): Waiting => ({kind, id, title: 'Anna Beispiel', person: null, due: null, until: null, amount: null, currency: null, days: null, total: 1, ...extra});

describe('Words for days and numbers', () => {
  it('greets by the clock in Berlin, not by the clock of the server', () => {
    expect(greeting(Date.parse('2026-12-24T09:59:00Z'))).toBe('Guten Morgen');
    expect(greeting(Date.parse('2026-12-24T10:00:00Z'))).toBe('Guten Tag');
    expect(greeting(Date.parse('2026-07-24T16:00:00Z'))).toBe('Guten Abend');
  });
  it('names near days in words and others by date', () => {
    expect(['2026-12-23', today, '2026-12-25', '2026-12-26', '2027-01-08', '2027-11-08'].map(day => dayWord(day, today))).toEqual(['gestern', 'heute', 'morgen', 'Samstag', '8. Januar', '8. November 2027']);
    expect(['2026-12-20', '2026-12-23', '2026-10-08', '2026-12-25'].map(day => dueWord(day, today))).toEqual(['seit 4 Tagen', 'seit gestern', 'seit 8. Oktober', 'bis morgen']);
    expect(clockText(at('07:30'))).toBe('7:30');
  });
  it('lists names without counting anyone twice', () => {
    expect(named(['Anna'])).toBe('Anna');
    expect(named(['Anna', 'Ben', 'Clara'])).toBe('Anna, Ben und Clara');
    expect(named(['Anna', 'Ben', 'Clara', 'David', 'Eva'])).toBe('Anna, Ben, Clara und 2 weitere');
    expect(named(['Anna', 'Ben'], 7)).toBe('Anna, Ben und 5 weitere');
  });
});

describe('What waits for a person', () => {
  const leave = ['Anna', 'Ben', 'Clara', 'David', 'Eva'].map((title, index) => waiting('leave', String(index), {title, due: '2026-12-25', until: '2026-12-25', days: 1, total: 5}));
  it('leads overdue invoices to the overdue ones, not to everything that is open', () => {
    const late = Array.from({length: 4}, (_, index) => waiting('overdue', 'r' + index, {title: 'RE-' + index, due: '2026-12-10', total: 4}));
    expect(decisionRows(late, today)).toMatchObject([{title: 'Vier überfällige Rechnungen', href: '/receivables?due=late', urgency: 'late'}]);
  });
  it('turns many requests of one kind into one line and keeps single ones', () => {
    expect(decisionRows(leave, today)).toMatchObject([{title: 'Fünf Urlaubsanträge', note: 'Anna, Ben, Clara und 2 weitere', when: 'ab morgen', href: '/leave?status=requested', urgency: 'soon'}]);
    const [row] = decisionRows([waiting('leave', 'a1', {due: '2026-12-28', until: '2026-12-30', days: 3})], today);
    expect(row).toMatchObject({title: 'Anna Beispiel', note: 'Urlaubsantrag für Montag bis Mittwoch, 3 Tage', href: '/leave/a1'});
  });
  it('tells several stopped jobs of one kind as a single matter', () => {
    const job = (id: string, type: string, more = {}) => ({id, title: type, created_at: `2026-12-24T0${id}:30:00+00:00`, job: {id, version: 1, type, status: 'unavailable', reason: 'Privater Dateispeicher ist noch nicht eingerichtet. Die übrigen Funktionen bleiben verfügbar.', missing: 'Dateispeicher', ...more}});
    const tasks = [job('1', 'reports.export'), {id: 't', title: 'Muster anfragen'}, job('2', 'reports.export'), job('3', 'reports.export'), job('4', 'business.pdf'), job('5', 'dunning.pdf')];
    const rows = taskRows(tasks, today);
    expect(rows.map(row => row.title)).toEqual(['Drei Auswertungen wurden nicht exportiert', 'Muster anfragen', 'Zwei PDFs wurden nicht erstellt']);
    expect(rows[0]).toMatchObject({note: 'Dateispeicher fehlt noch', task: null, parts: [{href: '/tasks/1', note: 'Heute, 2:30 Uhr'}, {}, {}]});
    // Another reason is another matter, and work that already runs again is none.
    expect(taskRows([job('1', 'reports.export'), job('2', 'reports.export', {missing: null, reason: 'Der Bericht wurde gelöscht.'}), job('3', 'reports.export', {status: 'running'})], today).map(row => row.note)).toEqual(['Dateispeicher fehlt noch', 'Der Bericht wurde gelöscht', 'Läuft gerade noch einmal']);
  });
  it('tells people who cannot start work again whom it waits for', () => {
    const [row] = taskRows([{id: 'a', title: 'Auswertung wurde nicht exportiert', job: {type: 'reports.export', status: 'unavailable', missing: 'Dateispeicher'}}], today);
    expect(row!.note).toBe('Dateispeicher fehlt noch, wartet auf die Einrichtung durch die Administration');
    expect(taskRows([{id: 'b', title: 'x', job: {type: 'email.send', status: 'failed', missing: null}}], today)[0]!.note).toBe('Wartet auf die Administration');
  });
  it('puts what is late first and decisions before tasks', () => {
    const rows = queueOf([waiting('payment', 'p', {title: 'Rechnung 12', due: '2026-12-20', amount: '500', currency: 'EUR'})], [
      {id: 't1', title: 'Morgen', due_date: '2026-12-25'}, {id: 't2', title: 'Alt', due_date: '2026-12-20'}, {id: 't3', title: 'Heute', due_date: today}, {id: 't4', title: 'Offen'}
    ], today);
    expect(rows.map(row => row.title)).toEqual(['Alt', 'Rechnung 12', 'Heute', 'Morgen', 'Offen']);
    expect(rows[1]!.note).toMatch(/^Noch keiner Rechnung zugeordnet, 500,00\s€$/);
    expect(rows[1]!.when).toBe('');
  });
  it('says it in one sentence with a way to each matter', () => {
    const parts = waitingSentence([...leave, waiting('payment', 'p')]);
    expect(read(parts)).toBe('Fünf Urlaubsanträge und eine Zahlung ohne Rechnung warten auf Sie.');
    expect(parts.filter(part => part.href).map(part => part.href)).toEqual(['/leave?status=requested', '/payments?status=unallocated']);
    expect(read(waitingSentence([waiting('inquiry_new', 'i')]))).toBe('Eine neue Anfrage wartet auf Sie.');
    expect(waitingSentence([waiting('payment', 'p'), waiting('payment_rest', 'r')]).filter(part => part.href)).toEqual([
      {text: 'Eine Zahlung ohne Rechnung', href: '/payments?status=unallocated'}, {text: 'eine Zahlung mit offenem Rest', href: '/payments?status=partially_allocated'}]);
    expect(read(waitingSentence(['inquiry_new', 'payment', 'overdue', 'quote_send'].map(kind => waiting(kind, kind))))).toBe('Eine neue Anfrage, eine Zahlung ohne Rechnung und zwei weitere Sachen warten auf Sie.');
    expect(waitingSentence([])).toEqual([]);
  });
  it('names overdue tasks before those of today and otherwise the next day', () => {
    expect(read(taskSentence([{due_date: '2026-12-20'}, {due_date: '2026-12-22'}, {due_date: today}], 3, today))).toBe('Zwei Aufgaben sind überfällig, eine ist heute fällig.');
    expect(read(taskSentence([{due_date: '2026-12-26'}], 1, today))).toBe('Eine Aufgabe ist offen, fällig am Samstag.');
    expect(read(taskSentence([{due_date: '2026-12-25'}, {}], 5, today))).toBe('Fünf Aufgaben sind offen, die nächste ist morgen fällig.');
    expect(read(taskSentence([{}], 1, today))).toBe('Eine Aufgabe ist offen.');
    // The page lists a dozen, the server has counted all of them.
    expect(read(taskSentence([{due_date: '2026-12-20', late_total: 19, today_total: 2}], 40, today))).toBe('19 Aufgaben sind überfällig, zwei sind heute fällig.');
    expect(read(taskSentence([{due_date: '2026-12-26', late_total: 0, today_total: 0}], 1, today))).toBe('Eine Aufgabe ist offen, fällig am Samstag.');
  });
});

describe('The day in the company', () => {
  const visit = (id: string, from: string, to: string, extra = {}) => ({id, title: id, starts_at: new Date(at(from)).toISOString(), ends_at: new Date(at(to)).toISOString(), status: 'confirmed', ...extra});
  it('sorts by the clock and keeps night work of the day before', () => {
    const night = {...visit('Nacht', '00:00', '05:00'), starts_at: new Date(at('22:00', '2026-12-23')).toISOString()}, next = {...visit('Morgen', '08:00', '09:00'), starts_at: new Date(at('08:00', '2026-12-25')).toISOString(), ends_at: new Date(at('09:00', '2026-12-25')).toISOString()};
    const visits = visitsOn(today, [visit('Spät', '13:00', '15:00'), next, night, visit('Früh', '07:30', '12:00')]);
    expect(visits.map(item => item.id)).toEqual(['Nacht', 'Früh', 'Spät']);
    expect(nowIndex(visits, at('11:12'))).toBe(2); expect(nowIndex(visits, at('16:00'))).toBe(3);
    // Work that ends at midnight does not belong to the next day.
    expect(visitsOn('2026-12-25', [{...visit('Bis Mitternacht', '20:00', '23:00'), ends_at: new Date(at('00:00', '2026-12-25')).toISOString()}])).toEqual([]);
  });
  it('tells how many visits there are and what still lacks a date', () => {
    expect(read(daySentence([visit('a', '08:00', '09:00'), visit('b', '08:00', '09:00', {status: 'draft'})] as never, 7))).toBe('Zwei Einsätze heute, einer davon noch nicht bestätigt. Sieben Arbeiten haben noch keinen Termin.');
    expect(read(daySentence([], 1))).toBe('Heute ist kein Einsatz geplant. Eine Arbeit hat noch keinen Termin.');
    expect(read(daySentence([]))).toBe('Heute ist kein Einsatz geplant.');
  });
  it('speaks about plans only from their real state', () => {
    expect(read(planSentence([{state: 'draft', total: 9}, {state: 'draft', total: 9}]))).toBe('Neun Planungen sind in Arbeit.');
    expect(read(planSentence([{state: 'draft', total: 2}, {state: 'changed', total: 2}]))).toBe('Ein Plan wurde nach der Freigabe geändert.');
  });
  it('gives a person in the workshop one next piece and never a draft', () => {
    const packages = [{id: 'w1', name: 'Zuschneiden', status: 'open', order_id: 'o1'}, {id: 'w2', name: 'Polieren', status: 'in_progress', order_id: 'o2'}];
    const visits = [visit('Entwurf', '08:00', '18:00', {status: 'draft'}), visit('Vorbei', '07:00', '08:00'), visit('Später', '13:00', '15:00', {order_id: 'o1', work_package_id: 'w1'}), visit('Fremd', '08:00', '18:00', {mine: false})];
    const jobs = jobsOf(visits, packages, [{order_id: 'o1', material: 'Impala'}], at('11:00'));
    expect(jobs.map(job => job.title)).toEqual(['Polieren', 'Später']);
    expect(jobs[1]).toMatchObject({work: {id: 'w1'}, piece: {material: 'Impala'}});
    // What follows reads like a calendar, whether it is a visit or work with a date.
    const later = [{id: 'w3', name: 'Gravieren', status: 'open', due_date: '2027-01-06'}, {id: 'w4', name: 'Ohne Termin', status: 'open', due_date: null}, {id: 'w5', name: 'Zuschneiden', status: 'open', due_date: '2026-12-29'}];
    expect(jobsOf(visits, [...packages, ...later], [], at('11:00')).map(job => job.title)).toEqual(['Polieren', 'Später', 'Zuschneiden', 'Gravieren', 'Ohne Termin']);
    expect(read(jobSentence(jobs, at('11:00')))).toBe('Als Nächstes: Polieren.');
    expect(read(jobSentence(jobsOf(visits, [], [], at('13:30')), at('13:30')))).toBe('Seit 13:00 Uhr: Später.');
    // A visit over several days began on a day, not at a time of today.
    const long = [visit('Montage', '07:00', '16:00', {starts_at: '2026-12-22T06:00:00.000Z', ends_at: '2026-12-25T15:00:00.000Z'})];
    expect(read(jobSentence(jobsOf(long, [], [], at('11:00')), at('11:00')))).toBe('Seit 22. Dezember: Montage.');
    expect(read(jobSentence([], at('11:00')))).toBe('Heute ist nichts für Sie eingeplant.');
  });
  it('lists every visit of today below the next piece, however many there are', () => {
    const today = ['08', '09', '10', '11', '12', '13'].map(hour => visit(`Um ${hour}`, `${hour}:00`, `${hour}:30`));
    const morning = at('07:00'), tomorrow = visit('Morgen', '08:00', '09:00', {starts_at: '2026-12-25T07:00:00.000Z', ends_at: '2026-12-25T08:00:00.000Z'});
    const work = [{id: 'w9', name: 'Ohne Termin', status: 'open', due_date: null}];
    expect(jobsAfter(jobsOf([...today, tomorrow], work, [], morning), morning).map(job => job.title)).toEqual(['Um 09', 'Um 10', 'Um 11', 'Um 12', 'Um 13']);
    // On a quiet day the days ahead fill the list up to four lines.
    expect(jobsAfter(jobsOf([today[0]!, today[1]!, tomorrow], work, [], morning), morning).map(job => job.title)).toEqual(['Um 09', 'Morgen', 'Ohne Termin']);
    expect(jobsAfter([], morning)).toEqual([]);
  });
  it('proposes an ordinary activity for the time record', () => {
    expect([activityFor('cutting'), activityFor('assembly', 'Platte zuschneiden'), activityFor(null, 'Kanten polieren'), activityFor(null, 'Aufmaß Bad Bergmann'), activityFor('', 'Fundament Grabmal'), activityFor('planning', 'Gespräch')])
      .toEqual(['Bearbeitung / Werkstatt', 'Montage', 'Bearbeitung / Werkstatt', 'Aufmaß', 'Montage', 'Allgemeines']);
  });
});
