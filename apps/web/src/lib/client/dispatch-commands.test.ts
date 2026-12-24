import {describe, expect, it, vi} from 'vitest';
import {HalfDone, moveDraft, planWork, replanConfirmed} from './dispatch-commands';
import type {Slot} from './dispatch-board';

const slot: Slot = {employeeId: 'jonas', start: {day: '2026-12-29', minutes: 540}, end: {day: '2026-12-29', minutes: 660}};
const place = {employee_id: 'jonas', starts_at: '2026-12-29T08:00:00.000Z', ends_at: '2026-12-29T10:00:00.000Z'};
/** Answers every command with the next version, unless the step is told to fail. */
const server = (refuse = '') => vi.fn(async (name: string, id: string | undefined, _payload: unknown, version = 0) => {
  if (name === refuse) throw new Error('Überschneidung mit „Montage“.');
  return {id: id ?? 'new', version: version + 1, status: name.endsWith('confirmed') ? 'confirmed' : 'draft'};
});
const names = (run: ReturnType<typeof server>) => run.mock.calls.map(call => call[0]);

describe('Planning commands', () => {
  it('plans open work as a draft and confirms only on request', async () => {
    const work = {id: 'w', name: 'Stele aufstellen', order_id: 'o', place: 'Waldfriedhof'}, run = server();
    expect(await planWork(work, slot, false, run)).toMatchObject({id: 'new', status: 'draft'});
    expect(run).toHaveBeenCalledWith('workforce.dispatch.create', undefined, {title: 'Stele aufstellen', order_id: 'o', work_package_id: 'w', location: 'Waldfriedhof', ...place});
    const both = server();
    expect(await planWork(work, slot, true, both)).toMatchObject({status: 'confirmed'});
    expect(names(both)).toEqual(['workforce.dispatch.create', 'workforce.dispatch.confirmed']);
  });
  it('moves a draft in one step with the version it was read with', async () => {
    const run = server();
    await moveDraft({id: 'a', version: 4, status: 'draft'}, slot, false, run);
    expect(run.mock.calls).toEqual([['workforce.dispatch.update', 'a', place, 4]]);
  });
  it('reopens a confirmed assignment with a reason before it moves', async () => {
    const run = server();
    expect(await replanConfirmed({id: 'a', version: 4, status: 'confirmed'}, slot, 'Kunde verhindert', true, run)).toMatchObject({status: 'confirmed', version: 7});
    expect(run.mock.calls).toEqual([['workforce.dispatch.draft', 'a', {reason: 'Kunde verhindert'}, 4], ['workforce.dispatch.update', 'a', place, 5], ['workforce.dispatch.confirmed', 'a', {}, 6]]);
  });
  it('says where the assignment stands when a later step is refused', async () => {
    const stuck = await replanConfirmed({id: 'a', version: 4, status: 'confirmed'}, slot, 'Kunde verhindert', true, server('workforce.dispatch.update')).catch(cause => cause);
    expect(stuck).toBeInstanceOf(HalfDone);
    expect(stuck).toMatchObject({message: 'Der Einsatz ist wieder offen und liegt noch am bisherigen Termin. Überschneidung mit „Montage“.', record: {id: 'a', version: 5, status: 'draft'}});
    const unconfirmed = await moveDraft({id: 'a', version: 1, status: 'draft'}, slot, true, server('workforce.dispatch.confirmed')).catch(cause => cause);
    expect(unconfirmed).toMatchObject({name: 'HalfDone', record: {version: 2, status: 'draft'}});
    // Nothing is saved when the first step fails, so the plain error reaches the person.
    await expect(moveDraft({id: 'a', version: 1, status: 'draft'}, slot, false, server('workforce.dispatch.update'))).rejects.not.toBeInstanceOf(HalfDone);
  });
});
