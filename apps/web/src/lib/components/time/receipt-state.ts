import type {LocalReceipt} from '#lib/client/offline-time.ts';
/** One entry of the clock on its way to the server, in the words of the person who made it. */
export function receiptState(receipt: Pick<LocalReceipt, 'sync_status'>, {syncing, online}: {syncing: boolean; online: boolean}): {text: string; tone: 'success' | 'warning' | 'danger' | 'info'} {
  if (['confirmed', 'resolved'].includes(receipt.sync_status)) return {text: 'Übertragen', tone: 'success'};
  if (receipt.sync_status === 'conflict') return {text: 'Muss geklärt werden', tone: 'danger'};
  if (receipt.sync_status === 'unauthorized') return {text: 'Bitte neu anmelden', tone: 'danger'};
  if (!online) return {text: 'Wartet auf Netz', tone: 'warning'};
  return syncing ? {text: 'Wird gesendet', tone: 'info'} : {text: 'Wird von selbst gesendet', tone: 'warning'};
}
/** What still waits on this device: one short word for the head of a page and one sentence. A case that needs a person comes first. */
export function waitingTimes(receipts: Pick<LocalReceipt, 'sync_status'>[], online: boolean): {kind: 'settle' | 'offline' | 'sending'; word: string; text: string} | null {
  const open = receipts.filter(item => !['confirmed', 'resolved'].includes(item.sync_status)), settle = open.filter(item => ['conflict', 'unauthorized'].includes(item.sync_status)).length;
  if (settle) return {kind: 'settle', word: 'Zeit klären', text: settle === 1 ? 'Eine Zeitangabe muss geklärt werden' : `${settle} Zeitangaben müssen geklärt werden`};
  if (!open.length) return null;
  return online ? {kind: 'sending', word: 'Noch nicht gesendet', text: 'Ihre Zeit liegt noch auf diesem Gerät und wird von selbst gesendet'} : {kind: 'offline', word: 'Wartet auf Netz', text: 'Ihre Zeit wartet auf Netz'};
}
/** The same in one breath for the page on site. Times are safe on the device; photos live only as long as the suite is open. */
export function waitingLine(time: boolean, photos: number, online: boolean): string {
  if (!time && !photos) return '';
  const pictures = photos === 1 ? 'Ein Foto' : `${photos} Fotos`, start = online ? 'Noch nicht gesendet.' : 'Kein Netz.';
  if (!photos) return `${start} Ihre Zeit ist gespeichert und wird später von selbst gesendet.`;
  return `${start} ${time ? `Ihre Zeit und ${pictures.replace('Ein Foto', 'ein Foto')} werden` : `${pictures} ${photos === 1 ? 'wird' : 'werden'}`} später von selbst gesendet. Lassen Sie die Suite dafür offen.`;
}
