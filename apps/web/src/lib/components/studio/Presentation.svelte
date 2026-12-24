<script lang="ts">
  import { onMount, tick, type Component } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { localPlanCard } from '@schubert/geometry';
  import type { DesignSnapshot } from '@schubert/contracts';
  import type { SlabPhoto } from '#lib/studio3d/stone-library.ts';
  import PlanImage from '../PlanImage.svelte';
  import StoneSwatch from '../StoneSwatch.svelte';
  import type { CameraCommand } from './camera-navigation.ts';
  import { presentationSlides, presentedMeasures, presentedStones } from './presentation.ts';
  /**
   * The plan for the talk with the customer: the whole screen for the piece, one view after the other. The room stays
   * open behind the pages, so going back and forth is one movement. Operation leaves after a moment and comes back
   * with every touch.
   */
  let { name, snapshot, materials, assets = [], glyphs = [], slabPhoto, unit, canShare = false, canQuote = false, load, onshare, onquote, onclose }: {
    name: string; snapshot: DesignSnapshot; materials: any[]; assets?: any[]; glyphs?: any[]; slabPhoto?: (material: any) => SlabPhoto | null; unit: 'mm' | 'cm' | 'm'; canShare?: boolean; canQuote?: boolean;
    /** Delivers the 3D view; it is only loaded when needed. */ load: () => Promise<Component<any>>; onshare: () => void; onquote: () => void; onclose: () => void;
  } = $props();
  const stones = $derived(presentedStones(snapshot, materials)), measures = $derived(presentedMeasures(snapshot, unit)), slides = $derived(presentationSlides(snapshot, stones, measures, canShare || canQuote));
  let index = $state(0), quiet = $state(false), swaying = $state(true), Room: Component<any> | null = $state.raw(null), blocked = $state(false), command: CameraCommand | null = $state.raw(null), number = 0;
  /** On a narrow screen the name lies above the piece, not on it: the picture is fitted below the plate. */
  let plate = $state(0), plateMost = $state(0);
  $effect(() => { if (plate > plateMost) plateMost = plate; });
  let dialog: HTMLDialogElement, stage: HTMLDivElement, timer: ReturnType<typeof setTimeout> | undefined, filled = false, closed = false;
  const narrow = new MediaQuery('(max-width: 760px)');
  const slide = $derived(slides[Math.min(index, slides.length - 1)]!), room = $derived(!!slide.action);
  const card = $derived.by(() => { try { return localPlanCard(snapshot, materials, { joints: 60, text: true }); } catch { return null; } });
  const title = $derived(name.replace(/^TEST · /, '')), subtitle = $derived(slide.key === 'look' ? stones.map(stone => [stone.name, stone.finishName].filter(Boolean).join(', ')).join(' und ') || 'Der Stein ist noch offen' : slide.key === 'around' ? 'Zum Drehen ziehen' : '');
  function wake() { quiet = false; clearTimeout(timer); timer = setTimeout(() => { if (!dialog?.querySelector('.controls :focus-visible')) quiet = true; }, 3000); }
  function show(next: number) { index = Math.max(0, Math.min(slides.length - 1, next)); wake(); const action = slides[index]!.action; if (action) command = { id: ++number, action }; void tick().then(keepKeys); }
  /** A page button that leaves the row (narrow screens show only the current one) must not take the keyboard with it. */
  function keepKeys() { const active = document.activeElement as HTMLElement | null; if (!closed && active !== dialog && (!active || !dialog.contains(active) || !active.getClientRects().length)) dialog.focus({ preventScroll: true }); }
  function finish() { if (closed) return; closed = true; clearTimeout(timer); if (document.fullscreenElement === stage) void document.exitFullscreen().catch(() => {}); dialog.close(); onclose(); }
  function keys(event: KeyboardEvent) {
    wake(); if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (['ArrowRight', 'PageDown'].includes(event.key)) { event.preventDefault(); show(index + 1); } if (['ArrowLeft', 'PageUp'].includes(event.key)) { event.preventDefault(); show(index - 1); }
    if (event.key === 'Home') { event.preventDefault(); show(0); } if (event.key === 'End') { event.preventDefault(); show(slides.length - 1); }
  }
  // A swipe turns the page wherever nothing can be rotated.
  let from: { x: number; y: number } | null = null;
  function release(event: PointerEvent) { if (!from || room) { from = null; return; } const dx = event.clientX - from.x, dy = event.clientY - from.y; from = null; if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) show(index + (dx < 0 ? 1 : -1)); }
  onMount(() => {
    dialog.showModal(); dialog.focus({ preventScroll: true }); wake(); swaying = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    void stage.requestFullscreen?.().then(() => { filled = true; }, () => { /* The layer over the page is the same picture with the bars of the browser. */ });
    void load().then(async view => { Room = view; await tick(); command = { id: ++number, action: slide.action ?? 'overview' }; }, () => { blocked = true; });
    return () => clearTimeout(timer);
  });
</script>

<svelte:document onfullscreenchange={() => { if (filled && !document.fullscreenElement) finish(); }}/>
<dialog class="presentation" tabindex="-1" bind:this={dialog!} aria-label={'Präsentation ' + title} oncancel={event => { event.preventDefault(); finish(); }} onkeydown={keys} onpointermove={wake} onpointerdown={event => { wake(); from = { x: event.clientX, y: event.clientY }; if (room) swaying = false; }} onpointerup={release}>
  <div class="show" class:quiet bind:this={stage!}>
    <div class="room" class:away={!room} inert={!room}>{#if Room}<Room {snapshot} {name} {materials} {assets} {glyphs} {slabPhoto} viewer bare tour swaying={swaying && slide.key === 'around'} insets={{ left: 0, right: 0, bottom: 92, top: narrow.current && plateMost ? plateMost + 20 : 0 }} navigationCommand={command}/>{:else}<div class="flat-look"><PlanImage {card} size="l" kind={snapshot.kind}/></div>{/if}</div>
    {#if !room}{#key slide.key}<section class="page" aria-label={slide.label}>
      {#if slide.key === 'stone'}<div class="slabs" class:single={stones.length === 1}>{#each stones as stone (stone.id)}<figure><div class="slab"><StoneSwatch material={stone.material} finish={stone.finish} grainPx={.6}/></div><figcaption><h2>{stone.name}</h2><p>{[stone.finishName, stone.origin].filter(Boolean).join(', ')}</p>{#if stones.length > 1}<p>{stone.parts.slice(0, 3).join(', ')}</p>{/if}</figcaption></figure>{/each}</div>
      {:else if slide.key === 'measures'}<div class="sheet"><div class="drawing"><PlanImage {card} size="l" kind={snapshot.kind}/></div><div><h2>Maße</h2><dl>{#each measures as item}<div><dt>{item.label}</dt><dd>{item.words}</dd></div>{/each}</dl></div></div>
      {:else}<div class="next"><h2>Wie es weitergeht</h2>{#if canShare}<button type="button" class="btn primary" onclick={() => { finish(); onshare(); }}>Kundenlink senden</button><p>Dieselbe Ansicht zu Hause in Ruhe ansehen, ohne Anmeldung.</p>{/if}{#if canQuote}<button type="button" class="btn" onclick={() => { finish(); onquote(); }}>Angebot erstellen</button><p>Steine, Inschrift und Maße dieses Plans werden zu Positionen.</p>{/if}</div>{/if}
    </section>{/key}{/if}
    {#if room && (slide.key === 'look' || subtitle)}<div class="plate" class:first={slide.key === 'look'} bind:offsetHeight={plate}>{#if slide.key === 'look'}<h2>{title}</h2>{/if}<p>{blocked ? 'Die räumliche Ansicht ist auf diesem Gerät nicht verfügbar.' : subtitle}</p></div>{/if}
    <div class="controls">
      <nav aria-label="Seiten der Präsentation"><button type="button" class="turn" aria-label="Zurück" disabled={index === 0} onclick={() => show(index - 1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5.5-6.5 6.5 6.5 6.5"/></svg></button>{#each slides as item, i (item.key)}<button type="button" class="name" aria-current={i === index ? 'page' : undefined} onclick={() => show(i)}>{item.label}</button>{/each}<button type="button" class="turn" aria-label="Weiter" disabled={index === slides.length - 1} onclick={() => show(index + 1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5.5 6.5 6.5-6.5 6.5"/></svg></button></nav>
      <button type="button" class="end" onclick={finish}>Beenden</button>
    </div>
  </div>
</dialog>

<style>
  .presentation { position: fixed; inset: 0; width: 100vw; max-width: none; height: 100dvh; max-height: none; margin: 0; padding: 0; border: 0; background: #e9e7e2; color: #1d1f1e; color-scheme: light; }
  .presentation::backdrop { background: #e9e7e2; }
  .show { position: relative; width: 100%; height: 100%; overflow: hidden; background: radial-gradient(120% 90% at 22% 0%, #f1efeb, #eceae6 45%, #e6e3dd); --surface-raised: #fff; --ink: #1d1f1e; --muted: #575b58; --well: #e4e0da; --wash: #f1efeb; --line: #d8d4cc; --forest: #24594a; }
  .show.quiet { cursor: none; }
  .room { position: absolute; inset: 0; display: grid; transition: opacity var(--move-slow) var(--ease); } .room.away { opacity: 0; }
  .flat-look { display: grid; align-content: center; padding: 6vh 12vw 14vh; }
  .page { position: absolute; inset: 0 0 92px; display: grid; place-items: center; padding: 5vh 6vw 0; overflow: auto; animation: page-in var(--move-slow) var(--ease); }
  @keyframes page-in { from { opacity: 0; } }
  h2 { margin: 0; font: 620 clamp(1.75rem, 1.2rem + 1.9vw, 3rem)/1.12 var(--font-display); letter-spacing: -.012em; overflow-wrap: anywhere; text-wrap: balance; }
  p { margin: 0; color: var(--muted); font-size: clamp(1.0625rem, 1rem + .25vw, 1.25rem); line-height: 1.45; }
  .slabs { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr)); gap: 4vh 4vw; width: 100%; max-width: 1400px; } .slabs.single { max-width: 900px; }
  figure { min-width: 0; margin: 0; } .slab { height: min(54vh, 560px); border-radius: 3px; box-shadow: inset 1px 1px 0 #ffffff59, 2px 3px 3px rgb(18 21 19 / .3), 16px 20px 44px rgb(18 21 19 / .2); } figcaption { display: grid; gap: 4px; padding-top: 22px; } figcaption h2 { font-size: clamp(1.5rem, 1.1rem + 1.2vw, 2.25rem); }
  .sheet { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(280px, 1fr); align-items: center; gap: 5vw; width: 100%; max-width: 1400px; }
  .drawing { min-width: 0; overflow: hidden; } dl { margin: 20px 0 0; } dl div { display: grid; gap: 2px; padding: 14px 0; border-top: 1px solid var(--line); } dt { color: var(--muted); font-size: 1.0625rem; } dd { margin: 0; font: 600 clamp(1.25rem, 1.1rem + .6vw, 1.625rem)/1.25 var(--font-display); font-variant-numeric: tabular-nums; }
  .next { display: grid; justify-items: start; gap: 12px; max-width: 460px; } .next h2 { margin-bottom: 14px; } .next p { margin-bottom: 18px; font-size: 1.0625rem; } .next .btn { min-height: 56px; padding-inline: 26px; font-size: 1.125rem; }
  /* A plate beside the piece, as in an exhibition. It stays when the operation leaves. */
  .plate { position: absolute; top: max(28px, env(safe-area-inset-top)); left: max(32px, env(safe-area-inset-left)); z-index: 2; box-sizing: border-box; max-width: min(400px, calc(100% - 64px)); padding: 12px 18px 13px; border-radius: 4px; background: #fbfaf8; box-shadow: var(--bevel), var(--contact); transition: opacity var(--move) var(--ease); pointer-events: none; }
  .plate h2 { font-size: clamp(1.25rem, 1rem + .75vw, 1.75rem); } .plate:not(.first) p { font-size: 1rem; } .quiet .plate:not(.first) { opacity: 0; }
  .controls { position: absolute; right: 0; bottom: max(20px, env(safe-area-inset-bottom)); left: 0; z-index: 3; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; padding: 0 24px; transition: opacity var(--move) var(--ease); pointer-events: none; }
  .quiet .controls { opacity: 0; } .quiet .controls:has(:focus-visible) { opacity: 1; } .presentation:focus-visible { outline: none; }
  nav, .end { pointer-events: auto; border-radius: 14px; background: #fff; box-shadow: var(--bevel), var(--cast); } nav { grid-column: 2; display: flex; gap: 2px; padding: 6px; }
  nav button, .end { min-height: 48px; padding: 6px 16px; border-radius: var(--radius-control); color: var(--ink); font-size: 1.0625rem; font-weight: 500; white-space: nowrap; } .end { grid-column: 3; justify-self: end; min-height: 60px; padding-inline: 22px; border-radius: 14px; }
  nav button[aria-current] { background: var(--well); box-shadow: var(--pressed); font-weight: 600; } nav button:disabled { opacity: .3; }
  .turn { display: grid; place-items: center; width: 48px; padding: 0; } .turn svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
  button:focus-visible { outline: 2px solid var(--forest); outline-offset: -2px; }
  @media (hover: hover) { nav button:hover:not(:disabled):not([aria-current]), .end:hover { background: var(--wash); } }
  @media (max-width: 1000px) { .name:not([aria-current]) { display: none; } nav { gap: 6px; } .name { min-width: 168px; text-align: center; } }
  @media (max-width: 760px), (max-height: 460px) {
    .page { inset: 0 0 84px; padding: 20px 20px 0; } .slabs { gap: 24px; } .slab { height: 38vh; } .sheet { grid-template-columns: minmax(0, 1fr); gap: 16px; align-content: center; }
    .controls { grid-template-columns: minmax(0, auto) auto; justify-content: space-between; gap: 8px; padding: 0 10px; bottom: max(12px, env(safe-area-inset-bottom)); }
    nav { grid-column: 1; min-width: 0; gap: 2px; padding-inline: 4px; } .turn { flex: none; width: 44px; } .name { min-width: 0; padding: 4px 8px; font-size: 1rem; line-height: 1.15; text-wrap: balance; white-space: normal; } .end { grid-column: 2; padding-inline: 12px; font-size: 1rem; }
    .plate { top: max(14px, env(safe-area-inset-top)); left: 14px; max-width: calc(100% - 28px); padding: 9px 14px; }
  }
  @media (max-height: 460px) and (min-width: 600px) { .sheet { grid-template-columns: 1fr 1fr; } }
</style>
