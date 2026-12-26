<script lang="ts" module>
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
</script>
<script lang="ts">
  import {onMount} from 'svelte';
  import {flip} from 'svelte/animate';
  import {page} from '$app/state';
  import {goto} from '$app/navigation';
  import {permitted} from '#lib/client/api.ts';
  import {actionDoneText} from '#lib/client/action-done.ts';
  import {showSavedToast} from '#lib/client/saved-toast.ts';
  import {arranged, asksForSize, isHeld, isSlab, lengthText, noWish, rackLayout, racks, sharedScale, sizeOf, storeSentence, thickOf, typedLength, type StoreItem, type Wish} from '#lib/client/slab-store.ts';
  import type {Action, AppData} from '#lib/client/types.ts';
  import ActionDialog from '../ActionDialog.svelte';
  import Icon from '../Icon.svelte';
  import ViewSwitch from '../ui/ViewSwitch.svelte';
  import BulkStock from './BulkStock.svelte';
  import Slab from './Slab.svelte';
  /**
   * The store as it stands in the yard: every slab in its proportions and all of them in one scale. The question people
   * bring along is „which one is large enough“, so the wanted piece is drawn onto the slabs it fits.
   */
  let {data, oncreate}: {data: AppData; oncreate?: () => void} = $props();
  const store = $derived((data.summary?.slabStore ?? {items: [], total: 0, used: 0}) as {items: StoreItem[]; total: number; used: number});
  const asList = $derived(page.url.searchParams.get('view') === 'list');
  let long = $state(''), short = $state(''), thick = $state(''), place = $state(''), free = $state(false), asking = $state(false), query = $state(''), width = $state(0), reserving = $state.raw<StoreItem | null>(null);

  const wish = $derived<Wish>({long: typedLength(long), short: typedLength(short), thick, place, free});
  const wrong = $derived([long, short].some(text => text.trim() && !typedLength(text)));
  const words = $derived(query.toLocaleLowerCase('de').split(/\s+/).filter(Boolean));
  const named = $derived(words.length ? store.items.filter(item => { const text = [item.name, item.number, item.product_name, item.location_name, item.lot_number, ...(item.reservations ?? []).map(entry => entry.order_title)].join(' ').toLocaleLowerCase('de'); return words.every(word => text.includes(word)); }) : store.items);
  const standing = $derived(store.items.filter(item => isSlab(item) && sizeOf(item)));
  const found = $derived(arranged(named.filter(item => isSlab(item) && sizeOf(item)), wish));
  // The scale belongs to the whole store: narrowing the choice must not make a slab look larger.
  const scale = $derived(sharedScale(standing, width || 1136)), ruler = $derived(rackLayout(width || 1136).ruler);
  const groups = $derived((asksForSize(wish) ? [{title: '', items: found}] : [{title: 'Platten', items: found.filter(item => item.kind === 'slab')}, {title: 'Reststücke', items: found.filter(item => item.kind === 'remnant')}])
    .filter(group => group.items.length).map(group => ({...group, cells: racks(group.items, width || 1136, scale)})));
  const bulk = $derived(named.filter(item => !(isSlab(item) && sizeOf(item)) && !asksForSize(wish) && (!thick || thickOf(item) === thick) && (!place || item.location_id === place) && (!free || Number(item.quantity) > Number(item.reserved_quantity))));
  const bySize = $derived(bulk.filter(item => !isSlab(item))), unmeasured = $derived(bulk.filter(isSlab));

  const thicknesses = $derived([...new Set(standing.map(thickOf).filter(Boolean))].sort((a, b) => Number(a) - Number(b)));
  const places = $derived([...new Map(store.items.filter(item => item.location_id).map(item => [item.location_id!, item.location_name ?? 'Ohne Namen'])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'de')));
  const narrowed = $derived(asksForSize(wish) || !!thick || !!place || free || words.length > 0);
  /** On the phone the questions about size wait behind one button, and stay in view once something was asked. */
  const unfolded = $derived(asking || asksForSize(wish) || !!thick || !!place || free);
  const reserve = $derived(data.module?.actions.find(action => action.name === 'inventory.stock.reserve') as Action | undefined), mayReserve = $derived(!!reserve && permitted(data, 'inventory'));

  // What was asked stays while somebody looks at one slab and comes back.
  const memory = 'schubert-slab-wish';
  onMount(() => {
    try { const last = JSON.parse(sessionStorage.getItem(memory) ?? '{}'); ({long = '', short = '', thick = '', place = '', free = false} = last); } catch { /* starts empty */ }
    query = page.url.searchParams.get('q') ?? '';
    const ready = setTimeout(() => glide.ready = true, 300);
    return () => clearTimeout(ready);
  });
  // Slabs move only as the answer to a question. While the page takes its size they are simply in place.
  const glide = {ready: false, now: false};
  $effect.pre(() => { void [long, short, thick, place, free, query]; glide.now = glide.ready; });
  $effect.pre(() => { void width; glide.now = false; });
  $effect(() => { const text = JSON.stringify({long, short, thick, place, free}); try { sessionStorage.setItem(memory, text); } catch { /* lasts until the page is left */ } });
  /** Folding the questions away also takes them back, so nothing hidden keeps narrowing the choice. */
  function ask() { if (!unfolded) { asking = true; return; } asking = free = false; long = short = thick = place = ''; }
  function clear() { long = short = thick = place = query = ''; free = false; }
  function show(value: 'racks' | 'list') { void goto(value === 'list' ? `/stock?view=list${query.trim() ? '&q=' + encodeURIComponent(query.trim()) : ''}` : '/stock', {reset: false}); }
</script>

<div class="head">
  <p class="result" role="status">{asList ? store.items.length ? storeSentence(store.items, store.items, noWish) : '' : words.length && !found.length && !bulk.length ? `Nichts zu „${query.trim()}“ gefunden.` : storeSentence(store.items, found, wish)}</p>
  <ViewSwitch label="Darstellung" value={asList ? 'list' : 'racks'} options={[{value: 'racks', name: 'Platten', icon: 'layers'}, {value: 'list', name: 'Tabelle', icon: 'list'}]} onchange={show}/>
</div>

{#if !asList}
  <div class="ask" role="search" aria-label="Platte suchen">
    <div class="search-field"><Icon name="search" size={19}/><label class="sr-only" for="slab-search">Stein, Nummer oder Ort suchen</label><input id="slab-search" type="search" autocomplete="off" bind:value={query} placeholder="Stein, Nummer oder Ort"/></div>
    <button type="button" class="icon-button narrowing" aria-label="Nach Größe und Stärke suchen" aria-expanded={unfolded} aria-controls="slab-size slab-marks" onclick={ask}><Icon name="filter" size={20}/></button>
    <div class="size" class:folded={!unfolded} id="slab-size" role="group" aria-labelledby="slab-least">
      <span id="slab-least">Mindestens</span>
      <input aria-label="Länge des Werkstücks in Millimetern" inputmode="decimal" autocomplete="off" placeholder="Länge" maxlength="7" bind:value={long} aria-invalid={!!long.trim() && !typedLength(long)}/><span aria-hidden="true">×</span>
      <input aria-label="Breite des Werkstücks in Millimetern" inputmode="decimal" autocomplete="off" placeholder="Breite" maxlength="7" bind:value={short} aria-invalid={!!short.trim() && !typedLength(short)}/><span>mm</span>
    </div>
    <div class="marks" class:folded={!unfolded} id="slab-marks" role="group" aria-label="Auswahl eingrenzen">
      {#if standing.some(isHeld)}<button type="button" class="mark" aria-pressed={free} onclick={() => free = !free}>Nur freie</button>{/if}
      {#if thicknesses.length > 1}{#each thicknesses as value}<button type="button" class="mark" aria-label={`Stärke ${lengthText(Number(value))} mm`} aria-pressed={thick === value} onclick={() => thick = thick === value ? '' : value}>{lengthText(Number(value))} mm</button>{/each}{/if}
      {#if places.length > 1}{#each places as [id, name] (id)}<button type="button" class="mark" aria-pressed={place === id} onclick={() => place = place === id ? '' : id}>{name}</button>{/each}{/if}
      {#if narrowed}<button type="button" class="mark clear" onclick={clear}><Icon name="close" size={15}/>Alles zeigen</button>{/if}
    </div>
  </div>
  {#if wrong}<p class="field-error" role="alert">Bitte nur Zahlen eingeben, zum Beispiel 1200.</p>{/if}
  {#if store.total > store.items.length}<p class="notice">Gezeigt werden {store.items.length} von {store.total} Beständen. Die Tabelle enthält alle.</p>{/if}

  <div class="racks" class:ready={width > 0} bind:clientWidth={width}>
    {#each groups as group (group.title)}<section aria-label={group.title || 'Platten in dieser Größe'}>
      {#if group.title && groups.length > 1}<h2>{group.title}</h2>{/if}
      <ul>{#each group.cells as cell (cell.item.id)}<li style:width={`${cell.cell + (cell.first ? ruler : 0)}px`} style:--lead={`${cell.first ? ruler : 0}px`} animate:flip={{duration: glide.now && found.length < 80 && !calm() ? 320 : 0}}>
        <Slab {cell} {scale} ruled={cell.first && ruler > 0} piece={asksForSize(wish) ? {long: Math.max(wish.long, wish.short), short: wish.long && wish.short ? Math.min(wish.long, wish.short) : 0} : null} onreserve={mayReserve && asksForSize(wish) ? item => reserving = item : undefined}/>
      </li>{/each}</ul>
    </section>{/each}
    {#if found.length}<p class="sample">{found.every(item => item.photo_version_id) ? '' : found.some(item => item.photo_version_id) ? 'Platten ohne eigenes Foto zeigen ein Musterbild der Steinsorte.' : 'Musterbilder: Farbe und Körnung stehen für die Steinsorte, nicht für die einzelne Platte.'}</p>{/if}
  </div>

  {#if unmeasured.length}<section class="more"><h2>Platten ohne Maße</h2><p>Mit Länge und Breite stehen sie oben im Gestell.</p><BulkStock items={unmeasured}/></section>{/if}
  {#if bySize.length}<section class="more"><h2>Weiteres Material</h2><BulkStock items={bySize}/></section>{/if}

  {#if !groups.length && !bulk.length}<div class="empty-state">
    <h3>{store.items.length ? asksForSize(wish) ? 'So groß ist gerade keine Platte' : 'Dazu ist nichts im Lager' : 'Das Lager ist noch leer'}</h3>
    <p>{store.items.length ? asksForSize(wish) ? 'Vielleicht geht das Stück mit einer Fuge, oder das Material muss bestellt werden.' : 'Vielleicht ist das Wort anders geschrieben, oder ein Filter ist zu eng.' : oncreate ? 'Legen Sie die erste Platte mit Länge, Breite und Stärke an. Sie steht dann hier im Gestell.' : 'Bestand erscheint hier, sobald er angelegt oder geliefert ist.'}</p>
    {#if store.items.length}<button type="button" class="btn" onclick={clear}>Alles zeigen</button>{:else if oncreate}<button type="button" class="btn primary" onclick={oncreate}><Icon name="plus" size={18}/>Bestand anlegen</button>{/if}
  </div>{/if}
  {#if store.used && !narrowed}<p class="used"><a class="text-link" href="/stock?view=list&status=consumed">{store.used === 1 ? 'Ein verbrauchter Bestand' : `${store.used} verbrauchte Bestände`} in der Tabelle</a></p>{/if}
{/if}

{#if reserving && reserve}<ActionDialog {data} action={reserve} records={[reserving]} onsaved={() => showSavedToast(actionDoneText(reserve!))} onclose={() => reserving = null}/>{/if}


<style>
  .head { display: flex; align-items: center; justify-content: space-between; gap: 12px 24px; margin: -6px 0 18px; }
  .result { min-width: 0; margin: 0; font-size: 1.0625rem; }
  .narrowing { display: none; }
  .ask { display: flex; align-items: center; flex-wrap: wrap; gap: 12px 20px; }
  .search-field { flex: 0 1 280px; }
  .size { display: flex; align-items: center; gap: 8px; color: var(--muted); white-space: nowrap; }
  .size input { width: 92px; min-height: 44px; padding: 8px 12px; border: 0; border-radius: var(--radius-control); background: var(--input-surface); box-shadow: inset 0 0 0 1px var(--field-edge); color: var(--ink); font: inherit; font-weight: 600; font-variant-numeric: tabular-nums; }
  .size input::placeholder { color: var(--muted); font-weight: 400; opacity: 1; }
  .size input[aria-invalid=true] { box-shadow: inset 0 0 0 2px var(--danger); }
  .marks { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; min-width: 0; }
  .mark { display: inline-flex; align-items: center; gap: 7px; flex: none; min-height: 38px; max-width: 100%; padding: 4px 15px; border-radius: 22px; background: var(--wash); color: var(--ink); font-size: 1rem; font-weight: 500; }
  .mark[aria-pressed=true] { background: var(--forest); color: var(--on-accent); font-weight: 600; }
  .mark.clear { background: none; color: var(--forest); font-weight: 600; }
  .racks { min-width: 0; margin-top: 28px; }
  h2 { margin: 0 0 12px; }
  section + section { margin-top: 48px; }
  ul { display: flex; flex-wrap: wrap; row-gap: 40px; margin: 0; padding: 0; list-style: none; }
  /* Racks far below the screen are laid out and painted only when somebody scrolls there; all of them stay searchable in the page. */
  li { position: relative; flex: none; min-width: 0; max-width: 100%; padding-bottom: 4px; content-visibility: auto; contain-intrinsic-size: auto 330px; }
  /* The whole place in the rack leads to the slab. */
  li :global(.words a::after) { content: ''; position: absolute; inset: 0; }
  li :global(.words a:focus-visible) { outline: none; } li :global(.words a:focus-visible::after) { outline: 3px solid var(--forest); outline-offset: -3px; border-radius: var(--radius-mark); }
  .sample { margin-top: 26px; color: var(--muted); font-size: var(--type-note); }
  .racks:not(.ready) :global(.slab) { opacity: 0; }
  .more { margin-top: 44px; } .more h2:has(+ p) { margin-bottom: 0; } .more > p { padding: 2px 0 12px; color: var(--muted); }
  .used { margin-top: 26px; }
  .empty-state { margin-top: 30px; }
  @media (hover: hover) {
    .mark:not([aria-pressed=true]):hover { background: color-mix(in srgb, var(--wash) 93%, var(--ink)); }
    li:hover :global(.slab) { translate: 0 -4px; }
  }
  @media (pointer: coarse) { .mark, .size input { min-height: 44px; } }
  @media (max-width: 760px) {
    .head { margin: -8px 0 16px; align-items: center; } .result { font-size: 1rem; }
    .ask { gap: 12px 4px; } .search-field { flex: 1 1 0; } .narrowing { display: inline-flex; margin-right: -8px; } .narrowing[aria-expanded=true] { background: var(--accent-wash); color: var(--forest); }
    .folded { display: none !important; }
    .size { flex: 1 1 100%; } .size input { flex: 1; width: 0; min-height: 48px; padding-inline: 10px; }
    .marks { flex-wrap: nowrap; width: calc(100% + 2 * var(--gutter)); margin-inline: calc(-1 * var(--gutter)); padding: 3px var(--gutter); overflow: auto hidden; scrollbar-width: none; mask-image: linear-gradient(90deg, transparent, #000 var(--gutter) calc(100% - 26px), transparent); }
    .mark { min-height: 44px; white-space: nowrap; }
    .racks { margin-top: 24px; } ul { row-gap: 32px; }
  }
</style>
