<script lang="ts">
  import {tick} from 'svelte';
  import {placeCard,type Box} from '#lib/client/card-place.ts';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import {lengthLabel} from '@schubert/geometry';
  /**
   * What people do with the selected part, in plain words, right at the part: at most five tools, rarer ones behind the
   * last. `anchor` is the selection's box inside the free strip of the drawing together with the measures drawn there,
   * so the bar keeps clear of both. Without an anchor (3D) it stands above the studio's tools. `inline` (phone) puts the
   * same tools into the row at the thumb.
   */
  type Anchor = Box & { hostWidth: number; hostHeight: number; measures: Box[] };
  /** `name` is spoken and starts with the visible `short`, so voice control finds the button by the word on it. */
  type Tool = { key: string; name: string; short: string; hint: string; icon: string; run: () => void; off?: boolean };
  let {
    label, count, kind, locked, editable, canFit, canMove, hasMaterial, canInscribe = false, anchor = null, dragging = false, inline = false,
    onedit, onmaterial, oninscribe, onnudge, onremove, onfit, onduplicate, onclear,
  }: {
    label: string; count: number; kind: string; locked: boolean; editable: boolean; canFit: boolean; canMove: boolean; hasMaterial: boolean; /** The part can carry lettering. */ canInscribe?: boolean;
    anchor?: Anchor | null; dragging?: boolean; inline?: boolean;
    onedit: () => void; onmaterial: () => void; oninscribe?: () => void; onnudge: (dxMm: number, dyMm: number) => void; onremove: () => void;
    onfit: () => void; onduplicate: () => void; onclear: () => void;
  } = $props();
  const units = usePlanningUnits();
  let card: HTMLDivElement | undefined = $state();
  let width = $state(0), height = $state(0), panel = $state<'' | 'move' | 'more'>(''), step = $state(1);
  const title = $derived(count > 1 ? count + ' Elemente' : label), steps = [1, 10, 100];
  const icons = {
    text: 'M4 19 10.5 5h1L18 19M6.5 14h9', measure: 'M4 6v12M20 6v12M4.5 12h15M8 8.5 4.5 12 8 15.5M16 8.5l3.5 3.5-3.5 3.5', details: 'M4 7h16M4 12h16M4 17h10',
    stone: 'M3.5 8.5 14 4.5l6.5 3-10.5 4.5zM3.5 8.5v4.5l6.5 3.5 10.5-4.5V7.5M10 12v4.5', move: 'M12 3.5v17M3.5 12h17M12 3.5 9.5 6M12 3.5 14.5 6M12 20.5 9.5 18M12 20.5l2.5-2.5M3.5 12 6 9.5M3.5 12 6 14.5M20.5 12 18 9.5M20.5 12 18 14.5',
    remove: 'M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.5 11v5M13.5 11v5', copy: 'M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4', fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', close: 'm6 6 12 12M18 6 6 18',
  };
  const edit = $derived.by<Tool>(() => {
    const name = count > 1 ? 'Angaben ändern' : kind === 'inscription' ? 'Text ändern' : ['stone_piece', 'wall', 'opening', 'surface', 'room', 'grave_border'].includes(kind) ? 'Maße ändern' : 'Angaben ändern';
    return { key: 'edit', name, short: name.split(' ')[0]!, hint: name + ' · Eingabetaste', icon: kind === 'inscription' && count < 2 ? icons.text : name.startsWith('Maße') ? icons.measure : icons.details, run: onedit };
  });
  const remove = $derived<Tool>({ key: 'remove', name: 'Löschen', short: 'Löschen', hint: locked ? 'Gesperrte Bauteile lassen sich nicht löschen' : 'Auswahl löschen · „Rückgängig“ holt sie zurück', icon: icons.remove, run: onremove, off: !editable });
  const tools = $derived<Tool[]>([
    edit,
    ...(hasMaterial ? [{ key: 'stone', name: 'Material', short: 'Material', hint: 'Naturstein und Oberfläche wählen', icon: icons.stone, run: onmaterial }] : []),
    ...(canInscribe && oninscribe ? [{ key: 'text', name: 'Inschrift', short: 'Inschrift', hint: 'Diesen Stein beschriften', icon: icons.text, run: oninscribe, off: !editable }] : []),
    ...(canMove || !locked ? [{ key: 'move', name: 'Bewegen: Auswahl verschieben', short: 'Bewegen', hint: canMove ? 'Im Plan ziehen oder in genauen Schritten' : 'In dieser Ansicht nicht möglich', icon: icons.move, run: () => void show('move'), off: !canMove }] : []),
    ...(hasMaterial ? [] : [remove]),
  ]);
  // On a phone the finger moves the part; exact steps wait one tap further, so the row stays readable at 320 px.
  const direct = $derived(inline && tools.length > 3 ? tools.filter(tool => tool.key !== 'move') : tools);
  const rare = $derived<Tool[]>([
    ...tools.filter(tool => !direct.includes(tool)),
    { key: 'fit', name: 'Groß zeigen: Auswahl einpassen', short: 'Groß zeigen', hint: 'Auswahl groß zeigen · F', icon: icons.fit, run: () => { panel = ''; onfit(); }, off: !canFit },
    { key: 'copy', name: 'Auswahl duplizieren', short: 'Duplizieren', hint: 'Auswahl duplizieren · Strg D', icon: icons.copy, run: () => { panel = ''; onduplicate(); }, off: !editable },
    ...(hasMaterial ? [remove] : []),
    ...(inline ? [] : [{ key: 'clear', name: 'Abwählen: Auswahl aufheben', short: 'Abwählen', hint: 'Auswahl aufheben · Escape', icon: icons.close, run: onclear }]),
  ]);
  const place = $derived.by(() => {
    if (!anchor || !width || !height) return null;
    return placeCard(anchor, { width, height }, { width: anchor.hostWidth, height: anchor.hostHeight }, anchor.measures, 12, 6, 'above');
  });
  async function show(next: '' | 'move' | 'more') {
    panel = next;
    // Keep the keyboard where the person is working when the bar changes its content.
    await tick(); requestAnimationFrame(() => card?.querySelector<HTMLElement>(next ? '.back' : '.tool')?.focus({ preventScroll: true }));
  }
  // Moving or saving hands over the same part anew: only another selection may start the pause below again.
  const chosen = $derived(label + '|' + count);
  // The bar appears under the pointer that just selected the part: it only takes pointer input once that press is
  // over, so a tap never falls through onto a tool.
  let armed = $state(false);
  $effect(() => {
    void chosen;
    panel = ''; armed = false;
    const timer = setTimeout(() => armed = true, 350);
    return () => clearTimeout(timer);
  });
</script>

{#snippet button(tool: Tool)}<button type="button" class="tool" class:danger={tool.key === 'remove'} aria-label={tool.name} title={tool.hint} disabled={tool.off} onclick={tool.run}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={tool.icon}/></svg><span>{tool.short}</span></button>{/snippet}

<div bind:this={card} class="selection-bar" class:inline class:docked={!anchor && !inline} class:measuring={!inline && !!anchor && !place} class:dragging class:unarmed={!armed && !inline} role="group" aria-label="Aktionen für die aktuelle Auswahl"
  bind:offsetWidth={width} bind:offsetHeight={height} style={place && !inline ? `top:${place.top}px;left:${place.left}px` : undefined}>
  <span class="selection-label sr-only">{title}</span>
  {#if panel}<button type="button" class="back" aria-label="Zurück zu den Aktionen" title="Zurück" onclick={() => void show('')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6"/></svg></button>{/if}
  {#if panel === 'move'}
    <div class="arrows" role="group" aria-label="Auswahl schrittweise verschieben">
      {#each [['Nach links verschieben', -1, 0, 'M14.5 6l-6 6 6 6'], ['Nach oben verschieben', 0, 1, 'M6 14.5l6-6 6 6'], ['Nach unten verschieben', 0, -1, 'M6 9.5l6 6 6-6'], ['Nach rechts verschieben', 1, 0, 'M9.5 6l6 6-6 6']] as [name, dx, dy, d]}
        <button type="button" class="arrow" aria-label={String(name)} title={String(name)} onclick={() => onnudge(Number(dx) * step, Number(dy) * step)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={String(d)}/></svg></button>
      {/each}
    </div>
    <div class="steps" role="radiogroup" aria-label="Schrittweite">
      {#each steps as value}<button type="button" role="radio" aria-checked={step === value} onclick={() => step = value}>{lengthLabel(value, units.unit)}</button>{/each}<span>{units.unit}</span>
    </div>
  {:else if panel === 'more'}{#each rare as tool (tool.key)}{@render button(tool)}{/each}
  {:else}{#each direct as tool (tool.key)}{@render button(tool)}{/each}<button type="button" class="tool more" aria-label="Mehr: weitere Aktionen" title="Groß zeigen, duplizieren" onclick={() => void show('more')}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="1.1"/><circle cx="12" cy="12" r="1.1"/><circle cx="18.5" cy="12" r="1.1"/></svg><span>Mehr</span></button>{#if inline}<button type="button" class="tool done" aria-label="Fertig, Auswahl aufheben" onclick={onclear}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg><span>Fertig</span></button>{/if}{/if}
</div>

<style>
  .selection-bar { position: absolute; z-index: 4; top: 6px; left: 6px; display: flex; align-items: center; gap: 1px; box-sizing: border-box; width: max-content; max-width: calc(100% - 12px); padding: 4px; border-radius: var(--radius-panel); background: var(--surface-raised); color: var(--ink); box-shadow: var(--bevel), var(--cast); pointer-events: auto; animation: bar-in var(--move-fast) var(--ease); }
  @keyframes bar-in { from { opacity: 0; } }
  .measuring { visibility: hidden; }
  .dragging { opacity: 0; pointer-events: none; }
  .unarmed { pointer-events: none; }
  .docked { top: auto; bottom: 0; left: 50%; translate: -50% 0; }
  button { display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; min-width: 44px; min-height: 48px; border-radius: var(--radius-control); color: var(--ink); transition: background var(--move-fast) var(--ease); }
  svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
  .tool { flex-direction: column; gap: 2px; min-width: 64px; padding: 5px 9px 4px; font-size: var(--type-note); font-weight: 500; line-height: 1.25; white-space: nowrap; }
  .more { min-width: 50px; }
  .danger { color: var(--danger); }
  button:disabled { opacity: .38; }
  button:focus-visible { outline: 2px solid var(--forest); outline-offset: -2px; }
  .back { color: var(--muted); }
  .arrows { display: flex; gap: 2px; }
  .arrow { min-width: 48px; }
  .steps { display: flex; align-items: center; margin-left: 6px; padding-left: 7px; border-left: 1px solid var(--line); font-size: 1rem; font-variant-numeric: tabular-nums; }
  .steps button { min-width: 44px; padding-inline: 8px; color: var(--muted); }
  .steps button[aria-checked=true] { background: var(--well); box-shadow: var(--pressed); color: var(--ink); font-weight: 600; }
  .steps span { padding: 0 8px 0 6px; color: var(--muted); }
  @media (hover: hover) { button:hover:not(:disabled):not([aria-checked=true]) { background: var(--wash); } .danger:hover:not(:disabled) { background: var(--danger-wash); } }
  /* Phone: the tools of the part stand where the studio's own were; „Fertig“ brings those back. */
  .inline { position: static; width: auto; max-width: none; padding: 0; background: none; box-shadow: none; }
  .inline .tool { flex: 1 1 auto; min-width: 0; min-height: 54px; padding-inline: 2px; }
  .done { color: var(--forest); font-weight: 600; }
  .inline .arrows { flex: 1; } .inline .arrow { flex: 1; min-width: 0; }
  .inline .steps button { min-width: 38px; padding-inline: 4px; }
</style>
