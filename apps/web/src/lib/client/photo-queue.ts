import {uploadOriginal} from './uploads.ts';

/** `refused` carries the server's reason; an empty one means that the photo still waits for its turn. */
export type FieldPhoto = {id: string; userId: string; orderId: string; file: File; refused: string};
export type PhotoState = {photos: FieldPhoto[]; sending: string; delivered: Record<string, number>};
type Upload = (file: File, type: string, id: string) => Promise<unknown>;
/** No answer is not a no: a cut or slow connection says nothing about the photo. Everything else is the server's own word on it. */
const unanswered = (cause: unknown) => !(cause instanceof Error) || cause instanceof TypeError || ['REQUEST_FAILED', 'UPLOAD_TIMEOUT', 'UPLOAD_ABORTED'].includes((cause as {code?: string}).code ?? '');

/**
 * Photos taken on site, kept while the suite is open: somebody without a network can go on to the next job, and they are sent from any page.
 * They live only in this window, never on the device's storage, so the browser asks before it is closed.
 */
export function createPhotoQueue(upload: Upload = uploadOriginal, connected = () => navigator.onLine, place: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | undefined = globalThis.window) {
  let state: PhotoState = {photos: [], sending: '', delivered: {}}, running: Promise<void> | undefined;
  const listeners = new Set<(state: PhotoState) => void>(), ask = (event: Event) => event.preventDefault();
  function set(change: Partial<PhotoState>) {
    const before = state.photos.length; state = {...state, ...change};
    if (!before && state.photos.length) place?.addEventListener('beforeunload', ask); else if (before && !state.photos.length) place?.removeEventListener('beforeunload', ask);
    for (const listener of listeners) listener(state);
  }
  const keep = (test: (item: FieldPhoto) => boolean) => set({photos: state.photos.filter(test)});
  async function deliver(userId: string) {
    for (let next; connected() && (next = state.photos.find(item => item.userId === userId && !item.refused));) {
      const {id, orderId, file} = next; set({sending: id});
      try { await upload(file, 'orders', orderId); set({photos: state.photos.filter(item => item.id !== id), delivered: {...state.delivered, [orderId]: (state.delivered[orderId] ?? 0) + 1}}); }
      catch (cause) {
        // It goes to the back, so that one photo that never gets through does not hold up the others either.
        if (unanswered(cause)) { set({photos: [...state.photos.filter(item => item.id !== id), next]}); return; }
        set({photos: state.photos.map(item => item.id === id ? {...item, refused: (cause as Error).message || 'Das Foto wurde nicht angenommen.'} : item)});
      }
    }
  }
  return {
    subscribe(listener: (state: PhotoState) => void) { listeners.add(listener); listener(state); return () => { listeners.delete(listener); }; },
    add(userId: string, orderId: string, files: Iterable<File>) { set({photos: [...state.photos, ...[...files].map(file => ({id: crypto.randomUUID(), userId, orderId, file, refused: file.size && file.size <= 40 * 1024 * 1024 ? '' : 'Die Datei ist leer oder größer als 40 MB.'}))]}); },
    remove(id: string) { keep(item => item.id !== id); },
    /** Somebody asks for another try with what was refused. */
    again(userId: string, orderId: string) { set({photos: state.photos.map(item => item.userId === userId && item.orderId === orderId ? {...item, refused: ''} : item)}); },
    /** Whoever signs in next on this device never sends them under their own name. */
    keepFor(userId: string) { if (state.photos.some(item => item.userId !== userId)) keep(item => item.userId === userId); },
    waits: (userId: string) => state.photos.some(item => item.userId === userId && !item.refused),
    send(userId: string) { return running ??= deliver(userId).finally(() => { running = undefined; set({sending: ''}); }); }
  };
}
export const photoQueue = createPhotoQueue();
