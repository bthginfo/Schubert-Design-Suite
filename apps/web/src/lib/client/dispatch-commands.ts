import {command} from './api.ts';
import {slotPayload, type Slot} from './dispatch-board.ts';
import type {Row} from './types.ts';

type Run = typeof command;
const words = (cause: unknown) => cause instanceof Error ? cause.message : 'Der Server hat die Änderung nicht angenommen.';

/** An earlier step is saved, a later one was refused. The message says where the assignment stands now. */
export class HalfDone extends Error {
  record: Row;
  constructor(stand: string, record: Row, cause: unknown) { super(`${stand} ${words(cause)}`); this.name = 'HalfDone'; this.record = record; }
}
async function confirm(record: Row, stand: string, run: Run) {
  try { return {...record, ...await run('workforce.dispatch.confirmed', record.id, {}, record.version)}; }
  catch (cause) { throw new HalfDone(stand, record, cause); }
}
/** Gives open work a date. The new assignment starts as a draft; confirming it is a step of its own. */
export async function planWork(work: Row, slot: Slot, confirmed: boolean, run: Run = command): Promise<Row> {
  const record = await run('workforce.dispatch.create', undefined, {title: work.name, order_id: work.order_id, work_package_id: work.id, ...slotPayload(slot), ...(work.place ? {location: work.place} : {})});
  return confirmed ? confirm(record, 'Der Einsatz ist als Entwurf eingeplant, aber noch nicht bestätigt.', run) : record;
}
export async function moveDraft(assignment: Row, slot: Slot, confirmed = false, run: Run = command): Promise<Row> {
  const record = {...assignment, ...await run('workforce.dispatch.update', assignment.id, slotPayload(slot), assignment.version)};
  return confirmed ? confirm(record, 'Der Einsatz ist verschoben, aber noch nicht bestätigt.', run) : record;
}
export const confirmDraft = async (assignment: Row, run: Run = command): Promise<Row> => ({...assignment, ...await run('workforce.dispatch.confirmed', assignment.id, {}, assignment.version)});
/** A confirmed assignment is reopened with a reason, moved, and confirmed again only when the person asked for it. */
export async function replanConfirmed(assignment: Row, slot: Slot, reason: string, confirmed: boolean, run: Run = command): Promise<Row> {
  const opened: Row = {...assignment, ...await run('workforce.dispatch.draft', assignment.id, {reason}, assignment.version)};
  let moved: Row;
  try { moved = {...opened, ...await run('workforce.dispatch.update', assignment.id, slotPayload(slot), opened.version)}; }
  catch (cause) { throw new HalfDone('Der Einsatz ist wieder offen und liegt noch am bisherigen Termin.', opened, cause); }
  return confirmed ? confirm(moved, 'Der Einsatz ist verschoben, aber noch nicht bestätigt.', run) : moved;
}
