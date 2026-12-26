<script lang="ts">
  import {beforeNavigate} from '$app/navigation';
  import {lateCommands, UNDO_SECONDS} from '#lib/client/late-command.svelte.ts';
  import Icon from '../Icon.svelte';
  /** One message for the whole suite: what was just done, and the way back for a few seconds. Leaving a page settles it at once. */
  const offered = $derived(lateCommands.offered);
  let still = $state(false);
  beforeNavigate(({willUnload}) => { if (!willUnload) void lateCommands.flush(); });
  function hold(next: boolean) { still = next; if (next) lateCommands.pause(); else lateCommands.resume(); }
</script>
<svelte:window onpagehide={() => void lateCommands.flush(true)}/>
<!-- A phone that is put away or shows another app often ends the page later without telling it. -->
<svelte:document onvisibilitychange={() => { if (document.visibilityState === 'hidden') void lateCommands.flush(true); }}/>
<!-- The region stands from the beginning, so a screen reader announces what appears in it. -->
<div class="undo" role="status" aria-live="polite" aria-atomic="true">
  {#if offered}{#key offered.key}
    <div class="message" class:still role="group" aria-label="Zuletzt erledigt" onpointerenter={() => hold(true)} onpointerleave={() => hold(false)} onfocusin={() => hold(true)} onfocusout={() => hold(false)}>
      <Icon name="check" size={18}/><span>{offered.label}</span><button type="button" onclick={() => { still = false; lateCommands.undo(); }}>Rückgängig</button>
      <i style:--seconds="{UNDO_SECONDS}s"></i>
    </div>
  {/key}
  {:else if lateCommands.problem}
    <div class="message problem"><Icon name="alert" size={18}/><span>{lateCommands.problem}</span><button type="button" onclick={() => lateCommands.problem = ''}>Schließen</button></div>
  {/if}
</div>
<style>
  .undo { position: fixed; inset: auto 16px 24px calc(var(--sidebar) + 16px); z-index: 96; display: grid; justify-items: center; pointer-events: none; }
  .message { position: relative; display: flex; align-items: center; gap: 12px; max-width: 100%; min-height: 56px; padding: 6px 6px 6px 22px; overflow: hidden; border-radius: 28px; background: color-mix(in srgb, var(--surface-raised) 86%, transparent); -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); box-shadow: var(--glass-rim); color: var(--ink); font-size: 1rem; pointer-events: auto; animation: arrive var(--move) var(--ease); }
  .message span { min-width: 0; overflow-wrap: anywhere; }
  @media (prefers-contrast: more), (prefers-reduced-transparency: reduce) { .message { background: var(--surface-raised); } }
  button { flex: none; min-height: 44px; padding: 8px 18px; border-radius: 22px; background: var(--wash); font-weight: 600; }
  button:focus-visible { outline-color: currentColor; outline-offset: -3px; }
  /* The remaining time as a line; it stops while someone is about to answer. */
  i { position: absolute; inset: auto 0 0; height: 3px; background: var(--forest); transform-origin: left; animation: run-out var(--seconds) linear forwards; }
  .still i { animation-play-state: paused; }
  .problem { background: var(--danger-wash); color: var(--danger); }
  @keyframes run-out { to { transform: scaleX(0); } }
  @keyframes arrive { from { opacity: 0; transform: translateY(10px); } }
  @media (hover: hover) { button:hover { background: color-mix(in srgb, var(--wash) 92%, var(--ink)); } }
  @media (max-width: 760px) { .undo { inset: auto 12px calc(var(--bar-room) + 6px); } .message { width: 100%; } .message span { flex: 1; } }
  @media (prefers-reduced-motion: reduce) { .message { animation: none; } i { display: none; } }
</style>
