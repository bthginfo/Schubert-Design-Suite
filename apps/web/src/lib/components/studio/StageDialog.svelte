<script lang="ts">
  import { onMount, tick, type Snippet } from 'svelte';
  import Icon from '../Icon.svelte';
  /**
   * One task in front of the plan. Its picture is the stage, the controls lie beside it and the next step stands at the
   * lower right. On a phone it fills the screen: the picture stays in sight above, the controls scroll below it.
   */
  let { id = '', title, note = '', closeLabel = 'Schließen', locked = false, size = 'wide', steady = false, onclose, lead, stage, children, foot }: {
    /** Id of the heading, where help or a test refers to it. */ id?: string;
    title: string; /** One sentence, only where it helps. */ note?: string; closeLabel?: string; /** Work in progress that must not be left halfway. */ locked?: boolean;
    /** `wide` has a stage of fixed height; `narrow` is as tall as its content. */ size?: 'wide' | 'narrow'; /** Keeps its height while the content changes, so nothing jumps. */ steady?: boolean;
    onclose: () => void; /** Beside the title, e.g. the steps. */ lead?: Snippet; stage?: Snippet; children: Snippet; foot?: Snippet;
  } = $props();
  const uid = $props.id();
  let dialog: HTMLDialogElement;
  let gone = false;
  const leave = () => { if (!locked) onclose(); };
  // A browser may close a dialog on its own, e.g. on the second press of Escape or the back gesture of a phone.
  const closed = (event: Event) => { if (event.target === dialog && !gone) onclose(); };
  onMount(() => {
    const opener = document.activeElement as HTMLElement | null;
    dialog.showModal();
    if (!dialog.contains(document.activeElement) || !dialog.querySelector('[autofocus]')) dialog.focus({ preventScroll: true });
    return () => {
      gone = true; dialog.close();
      void tick().then(() => {
        if (document.querySelector('dialog[open]') || document.activeElement && document.activeElement !== document.body) return;
        // The menu it was opened from may be closed by now; its button is the nearest place that is still there.
        const place = opener?.isConnected && opener.getClientRects().length ? opener : ['studio-project-actions', 'studio-more'].map(name => document.getElementById(name)).find(item => item?.getClientRects().length);
        place?.focus({ preventScroll: true });
      });
    };
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<dialog class={['stage-dialog', size, { bare: !stage, steady }]} tabindex="-1" bind:this={dialog!} aria-labelledby={id || uid + '-title'} oncancel={event => { if (event.target !== dialog) return; event.preventDefault(); leave(); }} onclose={closed}>
  <header>
    <div class="title"><h2 id={id || uid + '-title'}>{title}</h2>{#if note}<p>{note}</p>{/if}</div>
    {@render lead?.()}
    <button type="button" class="leave" aria-label={closeLabel} disabled={locked} onclick={leave}><Icon name="close" size={20}/></button>
  </header>
  <div class="work">
    {#if stage}<div class="stage">{@render stage()}</div>{/if}
    <div class="side">{@render children()}</div>
  </div>
  {#if foot}<footer>{@render foot()}</footer>{/if}
</dialog>

<style>
  .stage-dialog { width: min(1240px, calc(100vw - 48px)); max-width: none; max-height: min(840px, calc(100dvh - 40px)); padding: 0; overflow: hidden; border: 0; border-radius: var(--radius-dialog); background: var(--paper); color: var(--ink); box-shadow: var(--bevel), var(--overlay-shadow); font-size: 1rem; line-height: 1.5; }
  .stage-dialog[open] { display: flex; flex-direction: column; animation: dialog-in var(--move) var(--ease); }
  .stage-dialog.wide { height: min(840px, calc(100dvh - 40px)); }
  .stage-dialog.narrow { width: min(720px, calc(100vw - 48px)); }
  .stage-dialog.steady { height: min(680px, calc(100dvh - 40px)); }
  .stage-dialog:focus { outline: none; }
  @keyframes dialog-in { from { opacity: 0; transform: translateY(10px); } }
  header { display: flex; flex: none; align-items: center; gap: 12px 20px; min-height: 64px; padding: 10px 12px 10px 24px; box-sizing: border-box; }
  .title { flex: 1; min-width: 0; }
  .title:has(p) { padding-block: 8px 4px; }
  h2 { margin: 0; font: 620 1.375rem/1.25 var(--font-display); font-stretch: 108%; overflow-wrap: anywhere; }
  header p { max-width: 68ch; margin: 3px 0 0; color: var(--muted); font-size: 1rem; line-height: 1.45; }
  .leave { display: grid; place-items: center; flex: none; align-self: flex-start; width: 44px; height: 44px; border-radius: var(--radius-control); color: var(--muted); }
  .leave:focus-visible { outline: 2px solid var(--forest); outline-offset: -2px; }
  @media (hover: hover) { .leave:hover { background: var(--wash); color: var(--ink); } }
  .work { display: grid; flex: 1 1 auto; grid-template-columns: minmax(0, 1fr) 392px; min-height: 0; }
  .bare .work { display: block; overflow-y: auto; overscroll-behavior: contain; }
  /* The stage is the bench the picture lies on: sunken, with the light from the upper left. */
  .stage { position: relative; display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; background: var(--canvas); box-shadow: inset 0 1px 0 var(--line), inset 1px 3px 8px #1d1f1e14; }
  .side { display: flex; flex-direction: column; gap: 22px; min-width: 0; padding: 20px 24px 28px; overflow-y: auto; overscroll-behavior: contain; border-top: 1px solid var(--line); }
  .bare .side { overflow: visible; border-top: 0; padding-top: 8px; }
  footer { display: flex; flex: none; align-items: center; justify-content: flex-end; gap: 10px; min-height: 72px; padding: 12px 24px; box-sizing: border-box; border-top: 1px solid var(--line); }
  /* Pieces every one of these dialogs is made of. */
  .stage-dialog :global(:is(.side, footer) p) { margin: 0; }
  .stage-dialog :global(footer > p) { flex: 1; min-width: 0; color: var(--muted); font-size: 1rem; line-height: 1.4; }
  /* Not ready yet, but still readable: what is missing stands beside it. */
  .stage-dialog :global(footer > .btn.primary:disabled) { background: var(--accent-wash); color: var(--forest); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--forest) 34%, transparent); opacity: 1; }
  .stage-dialog :global(.side h3) { margin: 0; font: 600 var(--type-card)/1.35 var(--font-display); }
  .stage-dialog :global(.quiet) { color: var(--muted); font-size: var(--type-note); line-height: 1.5; }
  .stage-dialog :global(input[data-length-input]) { min-height: 48px; border-color: var(--field-edge); background: var(--input-surface); box-shadow: var(--pressed); font-size: 1rem; }
  .stage-dialog :global(.message) { display: flex; align-items: flex-start; gap: 10px; margin: 0; padding: 12px 14px; border-radius: var(--radius-control); background: var(--accent-wash); color: var(--ink); font-size: 1rem; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; }
  .stage-dialog :global(.message > svg) { flex: none; margin-top: 2px; }
  .stage-dialog :global(.message.warn) { background: var(--warning-wash); color: var(--warning); }
  .stage-dialog :global(.message.stop) { background: var(--danger-wash); color: var(--danger); }
  .stage-dialog :global(.picks) { min-width: 0; margin: 0; padding: 0; border: 0; }
  .stage-dialog :global(.picks > legend) { margin-bottom: 8px; padding: 0; font-weight: 550; }
  .stage-dialog :global(.picks > div) { display: flex; flex-wrap: wrap; gap: 8px; }
  .stage-dialog :global(.picks label) { position: relative; cursor: pointer; }
  .stage-dialog :global(.picks input) { position: absolute; inset: 0; width: 100%; height: 100%; min-height: 0; margin: 0; opacity: 0; cursor: pointer; }
  .stage-dialog :global(.picks span) { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; padding: 7px 14px; box-sizing: border-box; border-radius: var(--radius-control); background: var(--surface-raised); box-shadow: inset 0 0 0 1px var(--line); font-size: 1rem; line-height: 1.3; transition: background var(--move-fast) var(--ease), box-shadow var(--move-fast) var(--ease); }
  .stage-dialog :global(.picks input:checked + span) { background: var(--accent-wash); box-shadow: inset 0 0 0 2px var(--forest); color: var(--forest); font-weight: 600; }
  .stage-dialog :global(.picks input:focus-visible + span) { outline: 2px solid var(--forest); outline-offset: 2px; }
  .stage-dialog :global(.picks input:disabled + span) { opacity: .55; cursor: not-allowed; }
  @media (hover: hover) { .stage-dialog :global(.picks label:hover input:not(:checked, :disabled) + span) { background: var(--wash); } }
  .stage-dialog :global(.more) { margin: 0; border-top: 1px solid var(--line-soft); }
  .stage-dialog :global(.more > summary) { display: flex; align-items: center; gap: 8px; min-height: 48px; font-weight: 600; cursor: pointer; }
  .stage-dialog :global(.more > div) { display: grid; gap: 18px; padding: 4px 0 10px; }
  .stage-dialog :global(.tick) { display: flex; align-items: flex-start; gap: 12px; min-height: 44px; padding: 9px 0; box-sizing: border-box; line-height: 1.45; cursor: pointer; }
  .stage-dialog :global(.tick input) { flex: none; width: 22px; height: 22px; min-height: 0; margin: 1px 0 0; accent-color: var(--forest); }
  @media (max-width: 1080px) { .work { grid-template-columns: minmax(0, 1fr) 344px; } }
  @media (max-width: 860px) {
    .stage-dialog, .stage-dialog:is(.wide, .narrow, .steady) { width: 100vw; height: 100dvh; max-height: none; margin: 0; border-radius: 0; box-shadow: none; }
    header { min-height: 56px; padding: 6px 6px 6px 16px; flex-wrap: wrap; gap: 4px 12px; }
    h2 { font-size: 1.25rem; }
    .leave { width: 48px; height: 48px; }
    .work { display: flex; flex-direction: column; overflow-y: auto; overscroll-behavior: contain; }
    .stage { position: sticky; top: 0; z-index: 2; flex: none; height: min(33dvh, 92vw); min-height: 210px; box-shadow: inset 0 1px 0 var(--line), 0 1px 0 var(--line); }
    .side, .bare .side { overflow: visible; border-top: 0; padding: 18px 16px 24px; }
    footer { flex-wrap: wrap; gap: 8px; min-height: 0; padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); background: var(--paper); }
    .stage-dialog :global(footer > p) { flex: 1 0 100%; }
    .stage-dialog :global(footer > .btn) { flex: 1 1 auto; padding-inline: 12px; }
  }
  /* A phone held sideways or strong zoom: the dialog scrolls in one piece. */
  @media (max-height: 480px) { .stage-dialog[open] { display: block; overflow-y: auto; } .work, .side { overflow: visible; } .stage { position: relative; height: min(70dvh, 60vw); } }
  @media (prefers-reduced-motion: reduce) { .stage-dialog[open] { animation: none; } }
</style>
