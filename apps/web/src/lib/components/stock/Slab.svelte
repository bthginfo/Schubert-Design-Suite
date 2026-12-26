<script lang="ts">
  import {finishOf, heldFor, isHeld, leftOver, lengthText, sizeLine, sizeText, spokenSlab, stoneName, type Cell, type StoreItem} from '#lib/client/slab-store.ts';
  import {slabPhotoUrl} from '#lib/client/slab-photo.ts';
  import {flatStone} from '#lib/studio3d/stone-tiles.ts';
  import StoneSwatch from '../StoneSwatch.svelte';
  import Icon from '../Icon.svelte';
  /** One slab on the beam: its true proportions, its stone, below what is written on it. */
  let {cell, scale, ruled = false, piece = null, onreserve}: {cell: Cell<StoreItem>; scale: number; /** The first slab of a rack carries the ruler. */ ruled?: boolean; /** The wanted piece in millimetres, drawn to scale. */ piece?: {long: number; short: number} | null; onreserve?: (item: StoreItem) => void} = $props();
  const item = $derived(cell.item), held = $derived(isHeld(item)), name = $derived(stoneName(item));
  // The words on the slab decide first, the article it was bought as second.
  const material = $derived(!flatStone({name}).known && item.product_name ? {name: item.product_name} : {name});
  const known = $derived(!!item.photo_version_id || flatStone(material).known);
  /** A slip on the slab, as in the yard. Too small a piece has no room for it. */
  const slip = $derived(held && cell.width > 150 && cell.height > 56 && !piece);
  const cut = $derived(piece ? {width: (piece.long || cell.size.long) * scale, height: (piece.short || cell.size.short) * scale, text: [piece.long, piece.short].filter(Boolean).map(lengthText).join(' × ')} : null);
</script>

<div class="bay" style:--bay={`${Math.ceil(cell.bay) + 16}px`}>
  {#if ruled}<span class="ruler" aria-hidden="true">{#each [1000, 2000] as mark}{#if mark * scale < cell.bay + 10}<span style:bottom={`${mark * scale}px`}>{mark / 1000} m</span>{/if}{/each}</span>{/if}
  <span class="slab" data-morph={`/stock/${item.id}`}>
    <StoneSwatch {material} finish={finishOf(item)} widthMm={cell.size.long} heightMm={cell.size.short} thicknessMm={item.thickness_mm} pxPerMm={scale} photo={item.photo_version_id ? slabPhotoUrl(item.photo_version_id) : null}/>
    {#if cut}<span class="cut" style:width={`${cut.width}px`} style:height={`${cut.height}px`} aria-hidden="true">{#if cut.width > cut.text.length * 8.6 && cut.height > 28}<span>{cut.text}</span>{/if}</span>{/if}
    {#if slip}<span class="slip" aria-hidden="true">Reserviert</span>{/if}
  </span>
</div>
<div class="words">
  <a href={`/stock/${item.id}`} aria-label={spokenSlab(item)}>{name}</a>
  <p class="size">{sizeLine(item)}</p>
  {#if item.location_name || item.lot_number}<p>{[item.location_name, item.lot_number].filter(Boolean).join(', ')}</p>{/if}
  {#if held}<p class="status info"><span class="status-dot"></span><span>{#if slip && heldFor(item)}<span class="sr-only">Reserviert. </span>Für {heldFor(item)}{:else}Reserviert{heldFor(item) ? ` für ${heldFor(item)}` : ''}{/if}</span></p>{/if}
  {#if leftOver(item)}<p>{leftOver(item)}</p>{/if}
  {#if item.defects}<p class="defect"><Icon name="alert" size={16}/><span>{item.defects}</span></p>{/if}
  {#if item.photo_version_id}<p class="own"><Icon name="camera" size={16}/>Foto dieser Platte</p>{:else if !known}<p>Farbe nicht hinterlegt</p>{/if}
  {#if onreserve && !held}<button type="button" class="btn small" onclick={() => onreserve(item)}>Reservieren<span class="sr-only">: {name}, {sizeText(item)}</span></button>{/if}
</div>

<style>
  /* All of them stand on one line and in one scale, so their sizes compare without a number. */
  .bay { position: relative; display: flex; align-items: flex-end; height: var(--bay); padding-left: var(--lead); }
  .slab { position: relative; display: block; flex: none; transition: translate var(--move-fast) var(--ease); }
  .ruler { position: absolute; inset: 0 auto 0 0; width: 38px; color: var(--muted); font-size: .875rem; line-height: 1; font-variant-numeric: tabular-nums; }
  .ruler span { position: absolute; left: 0; padding-bottom: 4px; white-space: nowrap; }
  .cut { position: absolute; left: 0; bottom: 0; display: grid; place-items: center; background: rgb(255 255 255 / .2); outline: 2px solid #fff; outline-offset: -2px; box-shadow: 0 0 0 1px rgb(18 21 19 / .55), inset 0 0 0 3px rgb(18 21 19 / .35); }
  .cut span { padding: 2px 8px; border-radius: var(--radius-mark); background: rgb(18 21 19 / .78); color: #fff; font-size: .9375rem; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .slip { position: absolute; top: 16px; right: 12px; padding: 4px 10px; border-radius: 2px; background: #fcfcfd; box-shadow: 0 1px 2px rgb(18 21 19 / .5), 0 3px 8px rgb(18 21 19 / .3); color: #1d1f1e; font-size: .9375rem; font-weight: 600; line-height: 1.35; }
  .words { display: grid; grid-template-columns: minmax(0, 1fr); justify-items: start; gap: 1px; padding: 14px 18px 0 var(--lead); color: var(--muted); font-size: var(--type-note); }
  .words p { margin: 0; color: inherit; font-size: inherit; line-height: 1.45; overflow-wrap: anywhere; }
  a { color: var(--ink); font-size: 1.0625rem; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
  .words .size { color: var(--ink); font-size: 1rem; font-variant-numeric: tabular-nums; }
  .words .status { display: flex; align-items: flex-start; max-width: 100%; white-space: normal; } .status-dot { flex: none; margin-top: .36em; } .status > span:last-child { min-width: 0; overflow-wrap: anywhere; }
  .defect, .own { display: flex; align-items: flex-start; gap: 7px; } .defect :global(svg), .own :global(svg) { flex: none; margin-top: 3px; } .words .defect { color: var(--warning); }
  .btn { position: relative; z-index: 2; margin-top: 8px; }
  @media (max-width: 760px) {
    .words { padding: 12px 8px 0 var(--lead); } a { font-size: 1rem; } .words .size { font-size: var(--type-note); }
    .slip { top: 11px; right: 6px; padding: 2px 7px; }
  }
</style>
