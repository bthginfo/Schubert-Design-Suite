<script lang="ts">
  import {onMount, tick, type Component} from 'svelte';
  import type {DesignSnapshot} from '@schubert/contracts';
  import {localPlanCard} from '@schubert/geometry';
  import {focusTrap} from '#lib/client/focus-trap.ts';
  import type {Row} from '#lib/client/types.ts';
  import type {SceneHandle} from '#lib/studio3d/photo.ts';
  import type {SlabPhoto} from '#lib/studio3d/stone-library.ts';
  import type {CameraAction, CameraCommand} from '../studio/camera-navigation.ts';
  import Icon from '../Icon.svelte';
  import PlanImage from '../PlanImage.svelte';
  /** The plan in the middle of the page: its picture at once, the view to turn and walk through as soon as it has arrived. */
  let {snapshot, materials = [], name, slabPhoto = undefined}: {snapshot: DesignSnapshot; materials?: Row[]; name: string; slabPhoto?: (material: any) => SlabPhoto | null} = $props();
  const card = $derived.by(() => { try { return localPlanCard(snapshot, materials, {text: true}); } catch { return null; } });
  /** An upright memorial may fill the height; a wide one and a floor plan stay whole. */
  const upright = $derived(card?.view === 'front' && card.box[2] <= card.box[3]);
  let Preview = $state.raw<Component<any> | null>(null), handle = $state.raw<SceneHandle | null>(null), seen = $state(false), offer = $state<'' | 'load' | 'retry' | 'none'>(''), touch = $state(false);
  let large = $state(false), showWalls = $state(true), move = $state.raw<CameraCommand | null>(null), moves = 0, opener: Element | null = null;
  let arReady = $state(false), arBusy = $state(false), arLink = $state(''), problem = $state('');

  async function load() { offer = ''; try { Preview = (await import('../studio/ThreePreview.svelte')).default; } catch { offer = 'retry'; } }
  async function arrived(value: SceneHandle | null) { handle = value; if (!value) { seen = false; return; } await value.ready().catch(() => {}); if (handle === value) seen = true; }
  const camera = (action: CameraAction) => { move = {id: ++moves, action}; };
  onMount(() => {
    touch = matchMedia('(pointer: coarse)').matches;
    const link = document.createElement('a'); arReady = !!link.relList?.supports?.('ar');
    // Without the graphics it needs the turning view never comes; the picture then simply stays.
    if (!document.createElement('canvas').getContext('webgl2')) { offer = 'none'; return; }
    if ((navigator as Navigator & {connection?: {saveData?: boolean}}).connection?.saveData) { offer = 'load'; return; }
    const wait = window.setTimeout(() => void load(), 250);
    return () => { clearTimeout(wait); if (arLink) URL.revokeObjectURL(arLink); };
  });
  /** iPhone and iPad set the model into the real surroundings; the file never leaves the device. */
  async function prepare() {
    if (!handle) return; arBusy = true; problem = '';
    try { await handle.ready(); const {exportModel} = await import('#lib/studio3d/exporters.ts'); if (arLink) URL.revokeObjectURL(arLink); arLink = URL.createObjectURL(await exportModel(handle.root, 'usdz')); }
    catch { problem = 'Das Modell konnte nicht vorbereitet werden. Bitte noch einmal versuchen.'; } finally { arBusy = false; }
  }
  function enlarge() { opener = document.activeElement; large = true; }
  async function close() { large = false; await tick(); if (opener instanceof HTMLElement) opener.focus(); }
  const trapped = (node: HTMLElement) => { if (!large) return; const trap = focusTrap(node); return () => trap.destroy(); };
  /** The page keeps scrolling over the picture; only the large view zooms with the wheel. */
  const wheel = (node: HTMLElement) => { const pass = (event: WheelEvent) => { if (!large && !event.ctrlKey) event.stopPropagation(); }; node.addEventListener('wheel', pass, {capture: true}); return () => node.removeEventListener('wheel', pass, {capture: true}); };
</script>

<div class="plan-stage">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex a11y_no_noninteractive_element_interactions -->
  <div class="stage" class:large class:seen role={large ? 'dialog' : 'group'} aria-modal={large || undefined} aria-label={large ? `${name}, groß` : name} tabindex="-1" onkeydown={event => { if (large && event.key === 'Escape') { event.stopPropagation(); void close(); } }} {@attach trapped} {@attach wheel}>
    {#if Preview}<div class="scene" inert={!seen}><Preview viewer {slabPhoto} {snapshot} {materials} {showWalls} {name} navigationCommand={move} onhandle={arrived}/></div>{/if}
    <div class="poster" class:upright aria-hidden={seen}>{#if card}<PlanImage {card} size="l" label={`Bild des Entwurfs: ${name}`}/>{:else}<p>Für diesen Entwurf gibt es noch kein Bild.</p>{/if}</div>
    <div class="corner">
      {#if seen}
        {#if snapshot.kind === 'room_plan'}<button type="button" class="btn small" aria-pressed={!showWalls} onclick={() => showWalls = !showWalls}>{showWalls ? 'Wände ausblenden' : 'Wände einblenden'}</button>{/if}
        <span class="zoom"><button type="button" aria-label="Näher heran" onclick={() => camera('zoom_in')}>+</button><button type="button" aria-label="Weiter weg" onclick={() => camera('zoom_out')}>−</button></span>
      {/if}
      {#if large}<button type="button" class="btn small primary" onclick={close}>Schließen</button>{:else if seen}<button type="button" class="btn small" onclick={enlarge}>Groß ansehen</button>{/if}
    </div>
  </div>
  <div class="under">
    <p class="hint" role="status">{#if seen}{touch ? 'Seitlich wischen dreht den Entwurf.' : 'Mit gedrückter Maustaste drehen Sie den Entwurf.'}{:else if offer === 'none'}Dieses Gerät zeigt den Entwurf als Bild.{:else if offer === 'retry'}Die drehbare Ansicht konnte nicht geladen werden.{:else if !offer}Die drehbare Ansicht wird geladen.{/if}</p>
    <div class="also">
      {#if offer === 'load' || offer === 'retry'}<button type="button" class="btn small" onclick={load}>{offer === 'retry' ? 'Noch einmal laden' : 'Drehbare Ansicht laden'}</button>{/if}
      {#if arReady && seen}{#if arLink}<a class="btn small primary" rel="ar" href={arLink} download="Entwurf.usdz"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" alt="" width="1" height="1"/>Jetzt vor Ort ansehen</a>{:else}<button type="button" class="btn small" onclick={prepare} disabled={arBusy}><Icon name="camera" size={17}/>{arBusy ? 'Wird vorbereitet …' : 'Am Platz ansehen'}</button>{/if}{/if}
      {#if seen}<button type="button" class="btn small on-phone" onclick={enlarge}>Groß ansehen</button>{/if}
    </div>
    {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
  </div>
</div>

<style>
  .plan-stage { display: flex; flex-direction: column; height: var(--stage-box, auto); }
  .stage { position: relative; flex: 1 0 auto; height: var(--stage-height, clamp(420px, 68vh, 760px)); overflow: hidden; container-type: size; border-radius: var(--stage-radius, var(--radius-panel)); background: light-dark(#e2dfda, #3d413e); box-shadow: var(--stage-shadow, var(--contact)); outline-offset: 3px; }
  .scene, .poster { position: absolute; inset: 0; }
  .poster { display: grid; place-items: center; background: inherit; transition: opacity var(--move-slow) var(--ease); }
  .poster :global(.plan-image) { width: min(100%, 133cqh); border-radius: 0; background: none; }
  .poster.upright :global(.plan-image) { width: auto; height: 100%; }
  .poster p { max-width: 24em; padding: 24px; color: var(--muted); text-align: center; }
  .seen .poster { opacity: 0; pointer-events: none; visibility: hidden; transition: opacity var(--move-slow) var(--ease), visibility 0s var(--move-slow); }
  /* A swipe up or down belongs to the page, a swipe to the side turns the plan. */
  .stage:not(.large) .scene :global(canvas) { touch-action: pan-y !important; }
  .corner { position: absolute; top: 14px; right: 14px; left: 14px; z-index: 2; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; pointer-events: none; } .corner > * { pointer-events: auto; }
  .zoom { display: inline-flex; overflow: hidden; border-radius: var(--radius-control); background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); } .zoom button { width: 44px; min-height: 40px; border: 0; background: none; color: var(--ink); font: 500 1.375rem/1 var(--font-display); cursor: pointer; } .zoom button + button { box-shadow: inset 1px 0 var(--line); } .zoom button:focus-visible { outline: 2px solid var(--forest); outline-offset: -3px; }
  .large { position: fixed; inset: 0; z-index: 120; height: 100dvh; border-radius: 0; }
  .large .corner { top: max(14px, env(safe-area-inset-top)); }
  .under { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; min-height: 44px; padding: 8px var(--stage-inset, 2px) 0; }
  .hint { flex: 1 1 12rem; color: var(--muted); } .also { display: flex; flex-wrap: wrap; gap: 8px; } .also:empty, .on-phone { display: none; } .problem { flex-basis: 100%; color: var(--danger); }
  .under img { width: 1px; height: 1px; opacity: 0; }
  @media (hover: hover) { .zoom button:hover { background: color-mix(in srgb, var(--ink) 6%, transparent); } }
  /* On the phone nothing lies over the stone; the large view brings its buttons back. */
  @media (max-width: 760px) { .corner { top: 10px; right: 10px; left: 10px; } .stage:not(.large) .corner > :is(.zoom, .btn:last-child) { display: none; } .on-phone { display: inline-flex; } .zoom button { min-height: 44px; } }
  @media (prefers-reduced-motion: reduce) { .poster, .seen .poster { transition: none; } }
</style>
