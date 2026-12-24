type Place = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
/**
 * Runs `job` at once, when the network comes back, when somebody returns to the page, and again after a while as long as it answers that something still waits.
 * A weak signal on a cemetery is never reported as lost, so waiting for the network's own word would not be enough.
 */
export function keepSending(job: () => Promise<boolean>, {place = window, page = document, first = 20_000, longest = 300_000}: {place?: Place; page?: Place & {hidden: boolean}; first?: number; longest?: number} = {}) {
  let alive = true, busy = false, again = false, pause = first, timer: ReturnType<typeof setTimeout> | undefined;
  async function run(): Promise<void> {
    clearTimeout(timer); timer = undefined; if (!alive) return;
    if (busy) { again = true; return; }
    busy = true; const waits = await job().catch(() => true); busy = false;
    if (!alive) return;
    if (again) { again = false; return run(); }
    if (waits) plan(); else pause = first;
  }
  function plan() { timer = setTimeout(() => void run(), pause); pause = Math.min(pause * 2, longest); }
  const now = () => { pause = first; void run(); }, seen = () => { if (!page.hidden) now(); };
  place.addEventListener('online', now); place.addEventListener('focus', now); page.addEventListener('visibilitychange', seen);
  void run();
  /** `later` says that something new waits after a try of its own went wrong; a planned try is enough for it. */
  return {now, later() { if (alive && !busy && !timer) plan(); }, stop() { alive = false; clearTimeout(timer); place.removeEventListener('online', now); place.removeEventListener('focus', now); page.removeEventListener('visibilitychange', seen); }};
}
