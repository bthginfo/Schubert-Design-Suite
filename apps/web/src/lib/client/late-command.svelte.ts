import {SvelteSet} from 'svelte/reactivity';
import {command} from './api.ts';
import type {Row} from './types.ts';

/** A command that is sent a moment later, so that it can be taken back without leaving a trace. */
export interface LateCommand {
  /** Names the row it belongs to; the row shows itself as done while the key is listed in `settled`. */
  key: string;
  label: string;
  name: string; id: string; version: number; payload?: Row;
  /** Runs once the server has confirmed, usually to load the page anew. */
  done?: () => void | Promise<void>;
}
export const UNDO_SECONDS = 6;

class LateCommands {
  /** What can still be taken back. */
  offered = $state<{key: string; label: string} | null>(null);
  problem = $state('');
  /** Rows that already count as done on this page. */
  settled = new SvelteSet<string>();
  #waiting: (LateCommand & {token: string}) | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;

  offer(change: LateCommand) {
    // Only the last change can be taken back; the one before it counts from now on.
    void this.flush();
    this.problem = '';
    this.#waiting = {...change, token: crypto.randomUUID()};
    this.settled.add(change.key);
    this.offered = {key: change.key, label: change.label};
    this.resume();
  }
  /** Time stands still while someone points at the message or has the focus in it. */
  pause() { clearTimeout(this.#timer); }
  resume() { clearTimeout(this.#timer); if (this.#waiting) this.#timer = setTimeout(() => void this.flush(), UNDO_SECONDS * 1000); }
  undo() {
    clearTimeout(this.#timer);
    if (this.#waiting) this.settled.delete(this.#waiting.key);
    this.#waiting = null; this.offered = null;
  }
  /** Sends what is waiting. A closing page hands the request over to the browser, which finishes it. */
  async flush(closing = false) {
    clearTimeout(this.#timer);
    const change = this.#waiting;
    if (!change) return;
    this.#waiting = null; this.offered = null;
    const {name, id, version, payload = {}, token} = change;
    if (closing) {
      void fetch('/api/v1/commands', {method: 'POST', keepalive: true, credentials: 'same-origin', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name, id, expectedVersion: version, idempotencyKey: token, payload})}).catch(() => {});
      return;
    }
    try { await command(name, id, payload, version, token); await change.done?.(); }
    catch (cause) { this.problem = `${change.label.replace(/\.$/, '')} ließ sich nicht speichern. ${cause instanceof Error ? cause.message : 'Bitte versuchen Sie es noch einmal.'}`; }
    finally { this.settled.delete(change.key); }
  }
}
export const lateCommands = new LateCommands();
