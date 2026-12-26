<script lang="ts">
  import {isHeld, finishOf, sizeLine, sizeOf, stoneName, type StoreItem} from '#lib/client/slab-store.ts';
  import {amountText} from '#lib/client/amount.ts';
  import {flatStone} from '#lib/studio3d/stone-tiles.ts';
  import StoneSwatch from '../StoneSwatch.svelte';
  import Icon from '../Icon.svelte';
  /** What is kept by quantity, and slabs whose size nobody has entered yet: neither can stand in a rack to scale. */
  let {items}: {items: StoreItem[]} = $props();
  const material = (item: StoreItem) => !flatStone({name: stoneName(item)}).known && item.product_name ? {name: item.product_name} : {name: stoneName(item)};
</script>

<ul>{#each items as item (item.id)}{@const size = sizeOf(item)}<li>
  <span class="sample" class:plain={!size}>{#if size}<StoneSwatch material={material(item)} finish={finishOf(item)} grainPx={.16}/>{:else}<Icon name="box" size={20}/>{/if}</span>
  <span class="names"><a href={`/stock/${item.id}`}>{stoneName(item)}</a><span>{[size ? sizeLine(item) : item.kind === 'quantity' ? '' : 'Noch ohne Maße', item.location_name, item.lot_number].filter(Boolean).join(', ')}</span></span>
  <span class="amount"><strong>{amountText(item.quantity, item.unit)}</strong>{#if isHeld(item)}<span>davon {amountText(item.reserved_quantity, item.unit)} reserviert</span>{/if}</span>
</li>{/each}</ul>

<style>
  ul { margin: 0; padding: 8px 24px; border-radius: var(--radius-panel); background: var(--surface-raised); list-style: none; }
  li { position: relative; display: grid; grid-template-columns: 64px minmax(0, 1fr) auto; align-items: center; gap: 4px 16px; min-height: 64px; padding: 12px 0; }
  li + li { border-top: 1px solid var(--line-soft); }
  .sample { display: block; width: 64px; height: 44px; overflow: hidden; border-radius: var(--radius-mark); }
  .sample.plain { display: grid; place-items: center; background: var(--well); color: var(--muted); }
  .names { display: grid; min-width: 0; color: var(--muted); font-size: var(--type-note); }
  a { justify-self: start; color: var(--ink); font-size: 1rem; font-weight: 600; overflow-wrap: anywhere; } a::after { content: ''; position: absolute; inset: 0; }
  a:focus-visible { outline: none; } a:focus-visible::after { outline: 2px solid var(--forest); outline-offset: 2px; border-radius: var(--radius-mark); }
  .amount { display: grid; justify-items: end; color: var(--muted); font-size: var(--type-note); text-align: right; } .amount strong { color: var(--ink); font-size: 1rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
  @media (hover: hover) { li:hover a { color: var(--forest); } }
  @media (max-width: 760px) { ul { padding: 6px 18px; } }
  @media (max-width: 480px) { li { gap: 2px 12px; } .amount { max-width: 104px; } }
</style>
