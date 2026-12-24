import {keepSending} from './keep-sending.ts';
import {getLocalTime, syncTime, type LocalReceipt} from './offline-time.ts';
import {photoQueue} from './photo-queue.ts';

/** What another try can still bring to the server. A conflict or a missing right needs a person first. */
export const sendable = (times: Pick<LocalReceipt, 'sync_status'>[]) => times.some(item => ['pending', 'retry', 'waiting'].includes(item.sync_status));
/** Sends what was recorded on site and still waits on this device, times and photos, from whatever page is open. */
export function sendFromField(userId: string, {clocked, sync = () => syncTime(userId)}: {clocked: boolean; sync?: () => Promise<unknown>}) {
  photoQueue.keepFor(userId);
  const sender = keepSending(async () => {
    if (navigator.onLine) await Promise.allSettled([clocked ? sync() : null, photoQueue.send(userId)]);
    return photoQueue.waits(userId) || clocked && sendable((await getLocalTime(userId)).commands);
  });
  const leave = photoQueue.subscribe(() => { if (photoQueue.waits(userId)) sender.later(); });
  return {later: sender.later, stop() { leave(); sender.stop(); }};
}
