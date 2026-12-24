import {describe, expect, it} from 'vitest';
import {receiptState, waitingLine, waitingTimes} from './receipt-state.ts';

const times = (...states: string[]) => states.map(sync_status => ({sync_status})) as never;
describe('recorded times on their way', () => {
  it('says nothing once everything is on the server', () => {
    expect(waitingTimes(times(), true)).toBeNull(); expect(waitingTimes(times('confirmed', 'resolved'), false)).toBeNull();
  });
  it('names what waits, and promises nothing that does not happen by itself', () => {
    expect(waitingTimes(times('confirmed', 'pending'), false)).toMatchObject({kind: 'offline', word: 'Wartet auf Netz'});
    expect(waitingTimes(times('retry', 'waiting'), true)).toMatchObject({kind: 'sending', word: 'Noch nicht gesendet'});
  });
  it('puts a case that needs a person first', () => {
    expect(waitingTimes(times('pending', 'conflict'), false)).toMatchObject({kind: 'settle', word: 'Zeit klären', text: 'Eine Zeitangabe muss geklärt werden'});
    expect(waitingTimes(times('conflict', 'unauthorized', 'pending'), true)).toMatchObject({kind: 'settle', text: '2 Zeitangaben müssen geklärt werden'});
  });
  it('says on site in one breath what waits, and to keep the suite open only for photos', () => {
    expect(waitingLine(true, 3, false)).toBe('Kein Netz. Ihre Zeit und 3 Fotos werden später von selbst gesendet. Lassen Sie die Suite dafür offen.');
    expect(waitingLine(true, 0, false)).toBe('Kein Netz. Ihre Zeit ist gespeichert und wird später von selbst gesendet.');
    expect(waitingLine(false, 1, false)).toBe('Kein Netz. Ein Foto wird später von selbst gesendet. Lassen Sie die Suite dafür offen.');
    expect(waitingLine(false, 2, true)).toBe('Noch nicht gesendet. 2 Fotos werden später von selbst gesendet. Lassen Sie die Suite dafür offen.');
    expect(waitingLine(false, 0, false)).toBe('');
  });
  it('keeps the words of a single entry', () => {
    expect(receiptState({sync_status: 'conflict'}, {syncing: false, online: true}).text).toBe('Muss geklärt werden');
  });
});
