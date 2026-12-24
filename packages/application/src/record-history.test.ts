import { describe, expect, it } from 'vitest';
import { authorKeys, historyFromDocuments, historyFromLog, historyFromMessages, nameAuthors, spoken, withoutKeys, type LoggedEvent } from './record-history';

const at = (time: string, day = '2026-12-24') => `${day}T${time}:00.000Z`;
const plan = '7e140ebf-5d63-4349-8ba8-1c178e5726ea', person = '4f495fd8-6518-4b60-8142-8bd541102738', gone = 'd5a4211b-1f01-4067-a735-15232594fa1d';
const event = (action: string, time: string, record = 'a', more: Partial<LoggedEvent> = {}): LoggedEvent => ({ id: action + time + record, action, at: at(time), actor: 'Anna', record, name: 'Sache ' + record, href: '/x/' + record, ...more });
const visible = (entries: ReturnType<typeof historyFromLog>) => entries.flatMap(entry => [entry.title, entry.detail, entry.actor, ...(entry.items ?? []).map(item => item.name)]).filter(Boolean).join('\n');

describe('history of a record', () => {
  it('tells finished deeds, newest first, and leaves out what only matters on the record itself', () => {
    const told = historyFromLog([event('projects.package.in_progress', '08:00'), event('projects.package.update', '09:00'), event('projects.package.done', '15:00'), event('never.heard.of', '16:00')]);
    expect(told.map(entry => [entry.title, entry.detail])).toEqual([['Arbeit fertig', 'Sache a'], ['Arbeit begonnen', 'Sache a']]);
  });
  it('tells everything about the record itself, without repeating its name', () => {
    const [entry] = historyFromLog([event('sales.order.update', '09:00', 'a', { own: true })]);
    expect(entry).toMatchObject({ title: 'Angaben zum Auftrag geändert' });
    expect(entry).not.toHaveProperty('detail'); expect(entry).not.toHaveProperty('href');
  });
  it('merges small steps of one person on one thing', () => {
    const steps = ['09:00', '09:20', '10:05'].map(time => event('planning.design.change', time));
    expect(historyFromLog(steps)).toHaveLength(1);
    expect(historyFromLog(steps)[0]).toMatchObject({ title: 'Entwurf bearbeitet', times: 3, at: at('10:05') });
    expect(historyFromLog([...steps, event('planning.design.change', '10:10', 'a', { actor: 'Ben' })])).toHaveLength(2);
  });
  it('takes a correction right after creating as part of creating', () => {
    const own = { own: true };
    expect(historyFromLog([event('sales.order.create', '09:00', 'a', own), event('sales.order.update', '09:04', 'a', own)]).map(entry => entry.title)).toEqual(['Auftrag angelegt']);
    expect(historyFromLog([event('sales.order.create', '09:00', 'a', own), event('sales.order.update', '11:00', 'a', own)])).toHaveLength(2);
  });
  it('counts the same deed on several things in a row and keeps every way there', () => {
    const [entry, ...rest] = historyFromLog([event('projects.package.in_progress', '12:08', 'a'), event('projects.package.in_progress', '12:09', 'b')]);
    expect(rest).toEqual([]);
    expect(entry).toMatchObject({ title: 'Zwei Arbeiten begonnen', at: at('12:09'), actor: 'Anna', items: [{ name: 'Sache b', href: '/x/b' }, { name: 'Sache a', href: '/x/a' }] });
    expect(entry).not.toHaveProperty('detail');
    expect(historyFromLog(['a', 'b', 'c'].map((record, index) => event('projects.defect.create', `10:0${index}`, record)))[0]!.title).toBe('Drei Mängel aufgenommen');
  });
  it('does not count together what other people did, what lies apart or what belongs to different deeds', () => {
    expect(historyFromLog([event('projects.package.done', '12:08', 'a'), event('projects.package.done', '12:09', 'b', { actor: 'Ben' })])).toHaveLength(2);
    expect(historyFromLog([event('projects.package.done', '08:00', 'a'), event('projects.package.done', '12:09', 'b')])).toHaveLength(2);
    expect(historyFromLog([event('projects.package.done', '12:08', 'a'), event('projects.package.in_progress', '12:09', 'b')])).toHaveLength(2);
  });
  it('lays files that arrived together on one line', () => {
    const file = (id: string, time: string) => ({ id, name: id + '.pdf', created_at: at(time) });
    const told = historyFromDocuments([file('a', '10:00'), file('b', '10:02'), file('c', '10:03'), file('d', '10:04'), file('e', '14:00')]);
    expect(told.map(entry => [entry.title, entry.detail, entry.href])).toEqual([['Dokument abgelegt', 'e.pdf', '/documents/e'], ['4 Dokumente abgelegt', 'd.pdf, c.pdf und 2 weitere', '?tab=documents']]);
  });
});

describe('nobody ever reads an internal key', () => {
  const key = /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/i;
  const messages = () => [
    { id: '1', body: 'Bitte ansehen: /studio/' + plan + '?variant=' + gone, sender_name: person, visibility: 'internal', created_at: at('08:00') },
    { id: '2', body: 'Aus /inquiries/' + plan + ' übernommen', sender_name: gone, visibility: 'internal', created_at: at('09:00') },
    { id: '3', body: 'Danke!', sender_name: 'Donaudampfschifffahrtsgesellschaft', from_customer: true, visibility: 'customer', created_at: at('10:00') }
  ];
  it('names the author of a note, and whoever has left stays a person', () => {
    const notes = messages();
    expect(authorKeys(notes)).toEqual([person, gone]);
    nameAuthors(notes, new Map([[person, 'Test Owner']]));
    expect(notes.map(note => note.sender_name)).toEqual(['Test Owner', 'Ehemaliges Teammitglied', 'Donaudampfschifffahrtsgesellschaft']);
  });
  it('leaves no key in a title, a text, a list or an author, whatever arrives', () => {
    // Without names from the user table, and with records that never got a name: the worst case.
    const told = [
      ...historyFromLog([event('projects.package.done', '12:08', 'a', { name: plan, actor: person }), event('projects.package.done', '12:09', 'b', { name: gone, actor: person }), event('sales.quote.publish', '13:00', 'c', { name: 'Angebot ' + plan })]),
      ...historyFromDocuments([{ id: plan, name: plan + '.pdf', created_at: at('07:00') }]),
      ...historyFromMessages(messages(), [{ id: 'm', subject: 'Zu ' + plan, recipient: 'a@example.invalid', sent_at: at('11:00') }], [{ id: 'd', kind: 'design', statement: plan, person_name: gone, received_at: at('11:30') }])
    ].map(spoken);
    expect(told).toHaveLength(8);
    expect(visible(told)).not.toMatch(key);
    expect(told.every(entry => entry.title)).toBe(true);
    expect(told.find(entry => entry.id === 'message:1')).toMatchObject({ detail: 'Bitte ansehen: Planung', actor: 'Ehemaliges Teammitglied' });
  });
  it('keeps ordinary text as it is', () => {
    expect(withoutKeys('Maß 120 × 80 cm, Tel. 030 5550199, AUF-2026-00003')).toBe('Maß 120 × 80 cm, Tel. 030 5550199, AUF-2026-00003');
    expect(withoutKeys('Übernommen aus /inquiries/' + plan + '.')).toBe('Übernommen aus Anfrage.');
  });
});
