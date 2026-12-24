import {readFileSync} from 'node:fs';
import {afterAll, beforeEach, expect, test, vi} from 'vitest';

// Outside of a component a rune is an ordinary value; what is tested here is when a command leaves and what comes back.
vi.stubGlobal('$state', (value: unknown) => value);
const {lateCommands} = await import('./late-command.svelte.ts');
afterAll(() => vi.unstubAllGlobals());

const sent = vi.fn<(path: string, options: RequestInit) => Promise<Response>>(), done = vi.fn();
const tick = {key: 't1', label: 'Aufgabe erledigt.', name: 'communication.task.completed', id: '11111111-1111-4111-8111-111111111111', version: 3, done};
beforeEach(() => { sent.mockReset().mockResolvedValue(Response.json({ok: true, result: {}})); done.mockReset(); lateCommands.problem = ''; vi.stubGlobal('fetch', sent); });

test('going into the background sends what was just ticked at once, and the browser finishes it', async () => {
  lateCommands.offer(tick);
  expect(sent).not.toHaveBeenCalled();
  await lateCommands.flush(true);
  expect(sent).toHaveBeenCalledTimes(1);
  expect(sent.mock.calls[0]![1]).toMatchObject({method: 'POST', keepalive: true});
  expect(JSON.parse(String(sent.mock.calls[0]![1].body))).toMatchObject({name: tick.name, id: tick.id, expectedVersion: 3, idempotencyKey: expect.any(String)});
  // A phone only switched to another app and back shows the new state, not a row that is done for ever.
  expect(done).toHaveBeenCalledTimes(1); expect(lateCommands.settled.has('t1')).toBe(false); expect(lateCommands.offered).toBeNull();
});
test('a refusal is still told when the page comes back', async () => {
  sent.mockResolvedValue(Response.json({ok: false, error: {code: 'VERSION_CONFLICT', message: 'Der Datensatz wurde inzwischen geändert.'}}, {status: 409}));
  lateCommands.offer(tick); await lateCommands.flush(true);
  expect(lateCommands.problem).toBe('Aufgabe erledigt ließ sich nicht speichern. Der Datensatz wurde inzwischen geändert.');
  expect(lateCommands.settled.has('t1')).toBe(false); expect(done).not.toHaveBeenCalled();
});
test('what was taken back is never sent', async () => {
  lateCommands.offer(tick); lateCommands.undo(); await lateCommands.flush(true);
  expect(sent).not.toHaveBeenCalled();
});
test('the strip listens for closing and for the background', () => {
  const strip = readFileSync(new URL('../components/ui/UndoToast.svelte', import.meta.url), 'utf8');
  expect(strip).toMatch(/onpagehide=\{[^}]*flush\(true\)/); expect(strip).toMatch(/onvisibilitychange=\{[^\n]*hidden[^\n]*flush\(true\)/);
});
