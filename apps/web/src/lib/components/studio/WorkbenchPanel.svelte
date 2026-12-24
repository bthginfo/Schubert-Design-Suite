<script lang="ts">
  import { onMount, onDestroy, tick, type Snippet } from 'svelte';
  import Icon from '../Icon.svelte';

  /** A sheet laid beside the plan. It is as tall as its content and ends above the tools; on a phone it comes up from the bottom edge. */
  let { id, side, title, overlay, width = 340, closeLabel, returnFocusId, onclose, children }: {
    id: string;
    side: 'left' | 'right';
    title: string;
    overlay: boolean;
    width?: number;
    closeLabel: string;
    returnFocusId: string;
    onclose: () => void;
    children: Snippet;
  } = $props();
  let dialog: HTMLDialogElement | undefined = $state();
  let panel: HTMLElement | undefined = $state();
  let opener: HTMLElement | SVGElement | null = null;
  let wasOverlay = false;
  let disposing = false;

  onMount(() => {
    const active = document.activeElement;
    opener = active instanceof HTMLElement || active instanceof SVGElement ? active : null;
    wasOverlay = overlay;
  });
  $effect(() => {
    if (!overlay || !dialog) return;
    const current = dialog;
    void tick().then(() => {
      if (!current.isConnected || current.open) return;
      current.showModal();
      current.querySelector<HTMLButtonElement>('.panel-close')?.focus({ preventScroll: true });
    });
  });
  onDestroy(() => {
    disposing = true;
    if (typeof document === 'undefined') return;
    const active = document.activeElement;
    const shouldRestore = active === document.body || active === document.documentElement || !!panel?.contains(active) || !!dialog?.contains(active);
    if (dialog?.open) dialog.close();
    if (!shouldRestore) return;
    void tick().then(() => {
      if (document.querySelector('dialog[open]')) return;
      const current = document.activeElement;
      if (current instanceof Element && current !== document.body && current !== document.documentElement && current.isConnected) return;
      // Back to the part it belongs to; without one, to the place it can be opened from again.
      const target = opener?.isConnected && opener.getClientRects().length && (wasOverlay || opener.closest('.drawing-area')) ? opener : document.getElementById(returnFocusId);
      // On a phone the tools of a selected part may stand where that place was.
      const reachable = target?.getClientRects().length ? target : document.querySelector<HTMLElement>('.selection-bar .tool');
      reachable?.focus({ preventScroll: true });
    });
  });
</script>

{#snippet content()}
  <header class="panel-heading">
    <h2>{title}</h2>
    <button type="button" class="panel-close" aria-label={closeLabel} onclick={onclose}><Icon name="close" size={20}/></button>
  </header>
  <div class="panel-content">{@render children()}</div>
{/snippet}

{#if overlay}
  <dialog {id} class="workbench-drawer" class:left={side === 'left'} aria-label={title} bind:this={dialog}
    oncancel={(event) => { event.preventDefault(); onclose(); }}
    onclose={() => { if (!disposing) onclose(); }}>
    {@render content()}
  </dialog>
{:else}
  <aside {id} class="workbench-panel" data-workbench-side={side} style:width={width + 'px'} aria-label={title} bind:this={panel}>
    {@render content()}
  </aside>
{/if}

<style>
  .workbench-panel, .workbench-drawer { box-sizing: border-box; display: flex; flex-direction: column; min-width: 0; min-height: 0; background: var(--surface-raised); color: var(--ink); }
  .workbench-panel { position: absolute; top: 4px; z-index: 4; max-width: calc(100% - 24px); max-height: calc(100% - 4px - var(--dock, 84px)); overflow: hidden; border-radius: var(--radius-panel); box-shadow: var(--bevel), var(--cast); animation: sheet-in var(--move) var(--ease); }
  .workbench-panel[data-workbench-side=left] { left: 12px; --from: -18px; }
  .workbench-panel[data-workbench-side=right] { right: 12px; --from: 18px; }
  @keyframes sheet-in { from { opacity: 0; transform: translateX(var(--from)); } }
  .panel-heading { display: flex; flex: none; align-items: flex-start; justify-content: space-between; gap: 8px; box-sizing: border-box; min-height: 52px; padding: 5px 6px 5px 20px; }
  .panel-heading h2 { min-width: 0; padding: 9px 0; font-size: var(--type-card); line-height: 1.35; overflow-wrap: anywhere; }
  .panel-close { display: grid; place-items: center; flex: none; width: 44px; height: 44px; border-radius: var(--radius-control); color: var(--muted); }
  .panel-close:focus-visible { outline: 2px solid var(--forest); outline-offset: -2px; }
  @media (hover: hover) { .panel-close:hover { background: var(--wash); color: var(--ink); } }
  .panel-content { display: flex; flex: 1 1 auto; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; }
  .workbench-drawer { position: fixed; inset: auto 0 0; width: 100%; max-width: none; max-height: min(82dvh, calc(100dvh - 60px)); margin: 0; padding: 0 0 env(safe-area-inset-bottom); border: 0; border-radius: var(--radius-sheet) var(--radius-sheet) 0 0; box-shadow: var(--overlay-shadow); overscroll-behavior: contain; }
  .workbench-drawer:not([open]) { display: none; }
  .workbench-drawer[open] { animation: sheet-up var(--move-slow) var(--ease); }
  .workbench-drawer::backdrop { background: rgb(24 25 24 / .28); }
  @keyframes sheet-up { from { transform: translateY(60%); opacity: .4; } }
</style>
