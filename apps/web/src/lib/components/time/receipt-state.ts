import type {LocalReceipt} from '#lib/client/offline-time.ts';
/** One entry of the clock on its way to the server, in the words of the person who made it. */
export function receiptState(receipt: Pick<LocalReceipt, 'sync_status'>, {syncing, online}: {syncing: boolean; online: boolean}): {text: string; tone: 'success' | 'warning' | 'danger' | 'info'} {
  if (['confirmed', 'resolved'].includes(receipt.sync_status)) return {text: 'Übertragen', tone: 'success'};
  if (receipt.sync_status === 'conflict') return {text: 'Muss geklärt werden', tone: 'danger'};
  if (receipt.sync_status === 'unauthorized') return {text: 'Bitte neu anmelden', tone: 'danger'};
  if (!online) return {text: 'Wartet auf Netz', tone: 'warning'};
  return syncing ? {text: 'Wird gesendet', tone: 'info'} : {text: 'Wird gleich gesendet', tone: 'warning'};
}
