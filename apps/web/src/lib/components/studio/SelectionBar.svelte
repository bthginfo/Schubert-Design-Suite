<script lang="ts">
  import Icon from '../Icon.svelte';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import {lengthLabel} from '@schubert/geometry';
  /**
   * The few things people do with a selected part, in plain words, right next to it.
   * `anchor` is the selection's box inside the drawing area. Measures are drawn left,
   * above and below a part, so the card stands to its right. Without an anchor (3D)
   * it docks in the upper left corner. `inline` (phone) puts the same actions into the
   * toolbar row above the plan, so nothing covers the small drawing.
   */
  type Anchor = { right: number; top: number; bottom: number; hostWidth: number; hostHeight: number };
  let {
    label, count, kind, locked, editable, canFit, canMove, hasMaterial, anchor = null, dragging = false, inline = false,
    onedit, onmaterial, onnudge, onremove, onfit, onduplicate, onclear,
  }: {
    label: string; count: number; kind: string; locked: boolean; editable: boolean; canFit: boolean; canMove: boolean; hasMaterial: boolean;
    anchor?: Anchor | null; dragging?: boolean; inline?: boolean;
    onedit: () => void; onmaterial: () => void; onnudge: (dxMm: number, dyMm: number) => void; onremove: () => void;
    onfit: () => void; onduplicate: () => void; onclear: () => void;
  } = $props();
  const units = usePlanningUnits();
  let card: HTMLDivElement | undefined = $state();
  let width = $state(0), height = $state(0), panel = $state<'' | 'move' | 'more'>(''), step = $state(1);
  // „Bearbeiten“ already names the toolbar mode; a second button of that name would be ambiguous.
  const editName = $derived(count > 1 ? 'Angaben ändern' : kind === 'inscription' ? 'Text ändern' : ['stone_piece', 'wall', 'opening', 'surface'].includes(kind) ? 'Maße ändern' : 'Angaben ändern');
  const editShort = $derived(editName.split(' ')[0]);
  const title = $derived(count > 1 ? count + ' Elemente' : label);
  const steps = [1, 10, 100];
  const margin = 6, gap = 14;
  const place = $derived.by(() => {
    if (!anchor || !width || !height) return null;
    const left = Math.max(margin, Math.min(anchor.right + gap, anchor.hostWidth - width - margin));
    const top = Math.max(margin, Math.min(anchor.top, anchor.hostHeight - height - margin));
    return { top, left };
  });
  async function show(next: '' | 'move' | 'more') {
    panel = next;
    // Keep the keyboard where the person is working when the card changes its content.
    await Promise.resolve(); requestAnimationFrame(() => card?.querySelector<HTMLElement>(next ? '.panel-head button' : '.actions button')?.focus({ preventScroll: true }));
  }
  let shown = '';
  // The card appears under the pointer that just selected the part: it only takes
  // pointer input once that press is over, so a tap never falls through onto an action.
  let armed = $state(false);
  $effect(() => {
    const key = label + '|' + count;
    if (key === shown) return;
    shown = key; panel = ''; armed = false;
    const timer = setTimeout(() => armed = true, 350);
    return () => clearTimeout(timer);
  });
</script>

<div bind:this={card} class="selection-bar" class:inline class:docked={!anchor} class:measuring={!inline && !!anchor && !place} class:dragging class:unarmed={!armed && !inline} role="group" aria-label="Aktionen für die aktuelle Auswahl"
  bind:offsetWidth={width} bind:offsetHeight={height} style={place && !inline ? `top:${place.top}px;left:${place.left}px` : undefined}>
  {#if !panel}
    <div class="card-head">
      <span class="selection-label" title={title}>{#if locked}<Icon name="lock" size={13}/>{/if}{title}</span>
      <button type="button" class="icon-only" aria-label="Weitere Aktionen" title="Einpassen, Duplizieren" onclick={() => show('more')}><Icon name="more" size={18}/></button>
      <button type="button" class="icon-only" aria-label="Auswahl aufheben" title="Auswahl aufheben · Escape" onclick={onclear}><Icon name="close" size={16}/></button>
    </div>
    <div class="actions">
      <button type="button" aria-label={editName} title={editName + ' · Enter'} onclick={onedit}><Icon name="pen" size={17}/><span class="long">{editName}</span><span class="short">{editShort}</span></button>
      {#if hasMaterial}<button type="button" title="Naturstein oder Material wählen" onclick={onmaterial}><Icon name="layers" size={17}/><span>Material</span></button>{/if}
      <button type="button" disabled={!canMove} title={canMove ? 'Im Plan ziehen oder schrittweise verschieben' : locked ? 'Gesperrte Bauteile lassen sich nicht verschieben' : 'In dieser Ansicht nicht möglich'} onclick={() => show('move')}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v18M3 12h18M12 3 9 6m3-3 3 3M12 21l-3-3m3 3 3-3M3 12l3-3m-3 3 3 3M21 12l-3-3m3 3-3 3"/></svg><span>Verschieben</span></button>
      <button type="button" class="danger" disabled={!editable} title={locked ? 'Gesperrte Bauteile lassen sich nicht löschen' : 'Auswahl löschen · „Rückgängig“ holt sie zurück'} onclick={onremove}><Icon name="trash" size={17}/><span>Löschen</span></button>
    </div>
  {:else}
    <div class="card-head panel-head">
      <button type="button" class="back" title="Zurück zu den Aktionen" onclick={() => show('')}><Icon name="back" size={16}/><span>Zurück</span></button>
      <span class="panel-title">{panel === 'move' ? 'Verschieben' : 'Weitere Aktionen'}</span>
      <button type="button" class="icon-only" aria-label="Auswahl aufheben" title="Auswahl aufheben · Escape" onclick={onclear}><Icon name="close" size={16}/></button>
    </div>
    {#if panel === 'move'}
      <div class="move-panel" role="group" aria-label="Auswahl schrittweise verschieben">
        <p>Im Plan ziehen – oder in genauen Schritten:</p>
        <div class="step-choice" role="radiogroup" aria-label="Schrittweite">
          {#each steps as value}<button type="button" role="radio" aria-checked={step === value} class:active={step === value} onclick={() => step = value}>{lengthLabel(value, units.unit)} {units.unit}</button>{/each}
        </div>
        <div class="arrows">
          {#each [['Nach links verschieben', -1, 0, 'M15 5l-7 7 7 7'], ['Nach oben verschieben', 0, 1, 'M5 15l7-7 7 7'], ['Nach unten verschieben', 0, -1, 'M5 9l7 7 7-7'], ['Nach rechts verschieben', 1, 0, 'M9 5l7 7-7 7']] as [name, dx, dy, d]}
            <button type="button" class="arrow" aria-label={String(name)} title={String(name)} onclick={() => onnudge(Number(dx) * step, Number(dy) * step)}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={String(d)}/></svg></button>
          {/each}
        </div>
      </div>
    {:else}
      <div class="actions">
        <button type="button" aria-label="Auswahl einpassen" title="Auswahl einpassen · F" disabled={!canFit} onclick={() => { panel = ''; onfit(); }}><Icon name="search" size={17}/><span>Auswahl einpassen</span></button>
        <button type="button" aria-label="Auswahl duplizieren" title="Auswahl duplizieren · Strg/⌘ D" disabled={!editable} onclick={() => { panel = ''; onduplicate(); }}><Icon name="copy" size={17}/><span>Auswahl duplizieren</span></button>
      </div>
    {/if}
  {/if}
</div>

<style>
  .selection-bar { position: absolute; z-index: 4; top: 8px; left: 8px; box-sizing: border-box; width: max-content; min-width: 176px; max-width: min(236px, calc(100% - 12px)); padding: 4px; border: 1px solid var(--line); border-radius: var(--radius-panel); background: var(--paper); color: var(--ink); box-shadow: var(--overlay-shadow); }
  .selection-bar.measuring { visibility: hidden; }
  .selection-bar.dragging { opacity: 0; pointer-events: none; }
  .selection-bar.unarmed { pointer-events: none; }
  .card-head { display: flex; align-items: center; gap: 2px; min-width: 0; padding-left: 9px; border-bottom: 1px solid var(--line-soft, var(--line)); margin-bottom: 3px; padding-bottom: 3px; }
  .panel-head { padding-left: 0; }
  .selection-label { display: block; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); font-size: 14px; font-weight: 500; }
  .selection-label :global(svg) { vertical-align: -2px; margin-right: 4px; }
  .actions { display: grid; gap: 1px; }
  button { display: flex; align-items: center; justify-content: flex-start; gap: 10px; box-sizing: border-box; min-height: 40px; min-width: 40px; padding: 7px 11px; border: 1px solid transparent; border-radius: var(--radius-control); background: transparent; color: var(--ink); font: inherit; font-size: 14px; font-weight: 500; line-height: 1.3; text-align: left; white-space: nowrap; cursor: pointer; transition: background .15s ease, border-color .15s ease, color .15s ease; }
  button :global(svg) { flex: none; color: var(--forest); }
  button:hover:not(:disabled) { background: var(--accent-wash); color: var(--forest); }
  button:focus-visible { outline: 2px solid var(--forest); outline-offset: 1px; }
  button:disabled { opacity: .45; cursor: default; }
  .danger:hover:not(:disabled) { background: var(--danger-wash); color: var(--danger); }
  .danger :global(svg) { color: var(--danger); }
  .icon-only { flex: none; justify-content: center; min-height: 34px; min-width: 34px; padding: 6px; color: var(--muted); }
  .icon-only :global(svg) { color: currentColor; }
  .back { flex: none; min-height: 34px; padding: 6px 8px; gap: 6px; font-size: 14px; color: var(--forest); }
  .panel-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); font-size: 14px; font-weight: 500; text-align: right; padding-right: 4px; }
  .move-panel { display: grid; gap: 8px; width: 212px; max-width: 100%; padding: 6px 5px 5px; box-sizing: border-box; }
  .move-panel p { margin: 0; color: var(--muted); font-size: 14px; line-height: 1.45; white-space: normal; }
  .step-choice { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 3px; padding: 3px; border-radius: var(--radius-control); background: var(--wash); }
  .step-choice button { justify-content: center; min-width: 0; min-height: 38px; padding: 5px 2px; border-radius: var(--radius-control); color: var(--muted); font-size: 14px; font-weight: 500; }
  .step-choice button.active { background: var(--paper); color: var(--forest); font-weight: 650; box-shadow: var(--surface-shadow); }
  .arrows { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
  .arrow { justify-content: center; min-width: 0; min-height: 44px; padding: 0; border-color: var(--line); background: var(--paper); }
  .short { display: none; }
  /* 3D has no plan position to sit beside: one slim row in the corner keeps the model free. */
  .selection-bar.docked:not(.inline) { display: flex; flex-wrap: wrap; align-items: center; max-width: calc(100% - 16px); padding: 3px; }
  .docked:not(.inline) .card-head { order: 2; margin: 0; padding: 0; border: 0; }
  .docked:not(.inline) .card-head:not(.panel-head) .selection-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .docked:not(.inline) .panel-head { order: 0; }
  .docked:not(.inline) .actions { display: flex; }
  .docked:not(.inline) .actions button { gap: 7px; padding-inline: 9px; }
  .docked:not(.inline) .actions button:disabled { display: none; }
  /* Phone: one plainly worded row in the toolbar above the plan instead of a card on top of it. */
  .selection-bar.inline { position: static; display: flex; flex-wrap: wrap; align-items: center; flex: 1; min-width: 0; width: auto; max-width: none; padding: 0; border: 0; border-radius: 0; background: transparent; box-shadow: none; }
  .inline .card-head { order: 2; flex: none; padding: 0; margin: 0; border: 0; }
  .inline .card-head .selection-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .inline .card-head [aria-label="Weitere Aktionen"] { display: none; }
  .inline .actions { order: 1; flex: 1; display: flex; min-width: 0; gap: 0; }
  .inline .actions button { flex: 1 1 auto; justify-content: center; gap: 0; min-width: 0; min-height: 44px; padding: 6px 4px; font-size: 14px; }
  .inline .actions button :global(svg) { display: none; }
  .inline .long { display: none; } .inline .short { display: inline; }
  .inline .icon-only, .inline .back { min-height: 44px; } .inline .icon-only { min-width: 40px; }
  .inline .panel-head { order: 0; flex: 1 0 100%; display: flex; }
  .inline .move-panel { order: 1; flex: 1 0 100%; width: auto; grid-template-columns: 1fr 1fr; align-items: center; padding-inline: 0; }
  .inline .move-panel p { grid-column: 1 / -1; }
  @media (pointer: coarse) {
    button { min-height: 46px; min-width: 44px; }
    .icon-only, .back { min-height: 44px; } .icon-only { min-width: 44px; }
    .step-choice button { min-height: 44px; } .arrow { min-height: 48px; }
  }
  @media (prefers-reduced-motion: reduce) { button { transition: none; } }
</style>
