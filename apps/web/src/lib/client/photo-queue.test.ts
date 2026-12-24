import {describe, expect, it} from 'vitest';
import {RequestError} from './api.ts';
import {createPhotoQueue, type PhotoState} from './photo-queue.ts';

const photo = (name: string, size = 10) => new File([new Uint8Array(size)], name, {type: 'image/jpeg'});
/** A server that refuses by name, and a connection that can be cut. */
function setup(refuse: Record<string, Error> = {}) {
  const net = {there: true}, sent: string[] = [], place = new EventTarget(); let state: PhotoState = {photos: [], sending: '', delivered: {}};
  const queue = createPhotoQueue(async (file, _type, order) => {
    if (!net.there) throw new RequestError('Der Server ist nicht erreichbar.');
    if (refuse[file.name]) throw refuse[file.name]; sent.push(`${order} ${file.name}`);
  }, () => net.there, place);
  queue.subscribe(next => { state = next; });
  const asks = () => { const event = new Event('beforeunload', {cancelable: true}); place.dispatchEvent(event); return event.defaultPrevented; };
  return {queue, net, sent, refuse, asks, names: () => state.photos.map(item => item.file.name), state: () => state};
}

describe('photos from the field', () => {
  it('a refused photo keeps its reason and never holds up the next one', async () => {
    const run = setup({'b.jpg': new RequestError('Dieser Dateityp ist nicht freigegeben.', {code: 'FILE_TYPE'})});
    run.queue.add('me', 'o1', [photo('a.jpg'), photo('b.jpg'), photo('c.jpg')]); await run.queue.send('me');
    expect(run.sent).toEqual(['o1 a.jpg', 'o1 c.jpg']); expect(run.state().delivered).toEqual({o1: 2});
    expect(run.state().photos).toMatchObject([{refused: 'Dieser Dateityp ist nicht freigegeben.'}]);
    // It is not sent again and again by itself, only when somebody asks for it, and it can be let go.
    run.refuse['b.jpg'] = undefined as never; await run.queue.send('me'); expect(run.sent).toHaveLength(2);
    run.queue.again('me', 'o1'); await run.queue.send('me'); expect(run.sent).toHaveLength(3); expect(run.names()).toEqual([]);
  });
  it('without an answer every photo waits, and all go out with the next connection', async () => {
    const run = setup(); run.net.there = false; run.queue.add('me', 'o1', [photo('a.jpg'), photo('b.jpg')]); run.queue.add('me', 'o2', [photo('c.jpg')]);
    await run.queue.send('me'); expect(run.names()).toEqual(['a.jpg', 'b.jpg', 'c.jpg']); expect(run.state().photos.every(item => !item.refused)).toBe(true);
    run.net.there = true; await run.queue.send('me'); expect(run.sent).toEqual(['o1 a.jpg', 'o1 b.jpg', 'o2 c.jpg']);
  });
  it('a server that does not answer keeps the photo even if the device believes to be connected', async () => {
    const run = setup({'a.jpg': new RequestError('Der Server ist nicht erreichbar.')}); run.queue.add('me', 'o1', [photo('a.jpg'), photo('b.jpg')]);
    await run.queue.send('me'); expect(run.sent).toEqual([]); expect(run.state().photos.map(item => item.refused)).toEqual(['', '']); expect(run.state().sending).toBe('');
    // The next try begins with the other one, so a photo that never gets through does not hold it up.
    await run.queue.send('me'); expect(run.sent).toEqual(['o1 b.jpg']); expect(run.names()).toEqual(['a.jpg']);
  });
  it('a file no server would take is refused at once', async () => {
    const run = setup(); run.queue.add('me', 'o1', [photo('leer.jpg', 0), photo('a.jpg')]); await run.queue.send('me');
    expect(run.sent).toEqual(['o1 a.jpg']); expect(run.state().photos).toMatchObject([{refused: 'Die Datei ist leer oder größer als 40 MB.'}]);
  });
  it('another person on the same device never sends them under their own name', async () => {
    const run = setup(); run.net.there = false; run.queue.add('me', 'o1', [photo('a.jpg')]); run.net.there = true;
    await run.queue.send('you'); expect(run.sent).toEqual([]);
    run.queue.keepFor('you'); expect(run.names()).toEqual([]);
  });
  it('the browser asks before closing only while a photo would be lost', async () => {
    const run = setup(); expect(run.asks()).toBe(false);
    run.net.there = false; run.queue.add('me', 'o1', [photo('a.jpg')]); expect(run.asks()).toBe(true);
    run.net.there = true; await run.queue.send('me'); expect(run.asks()).toBe(false);
    run.queue.add('me', 'o1', [photo('leer.jpg', 0)]); expect(run.asks()).toBe(true); run.queue.remove(run.state().photos[0]!.id); expect(run.asks()).toBe(false);
  });
});
