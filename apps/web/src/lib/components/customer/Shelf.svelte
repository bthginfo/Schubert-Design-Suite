<script lang="ts">
  import {display} from '#lib/client/api.ts';
  import {declarationOf, declarations, type DeclarationKind} from '#lib/client/customer-declarations.ts';
  import {invoiceNote, invoiceStand, longDay, publicationName, type Step} from '#lib/client/customer-view.ts';
  import type {Row} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  /** Everything else on file: one line each with its date, its amount and its file. */
  let {items, next, disabled = false, onopen}: {items: Row[]; next?: Step; disabled?: boolean; onopen: (item: Row, kind: DeclarationKind) => void} = $props();
  const detail = (item: Row) => [item.number && item.title ? String(item.title) : '', item.published_at ? `Bereitgestellt am ${longDay(item.planned_at ?? item.published_at)}` : ''].filter(Boolean).join('. ');
  const money = (value: unknown) => display(value, 'gross_total'), settled = (item: Row) => item.entity_type === 'invoice' && !['open', 'part'].includes(invoiceStand(item).state);
  /** What this line still means for the customer, in one sentence. */
  const standing = (item: Row) => item.entity_type === 'design' && item.superseded ? 'Es gibt einen neueren Entwurf.' : item.state === 'replaced' ? 'Es gibt eine neuere Fassung. Diese hier gilt nicht mehr.' : item.state === 'closed' ? 'Dieses Angebot ist nicht mehr aktuell.' : item.entity_type === 'invoice' ? invoiceNote(item, money) : '';
  const actions = (item: Row) => declarations.filter(entry => item.allowed_actions?.includes(entry.kind) && !(item.superseded && ['design', 'inscription'].includes(entry.kind)));
</script>

<ul>{#each items as item (item.id)}{@const open = actions(item).filter(entry => entry.kind !== 'withdrawal')}<li>
  <div class="what"><h3>{publicationName(item)}</h3><p>{detail(item)}</p>
    {#if standing(item)}<p class:settled={item.payment_status === 'paid'}>{#if item.payment_status === 'paid'}<Icon name="check" size={17}/>{/if}{standing(item)}</p>{/if}
    {#each item.declared ?? [] as entry}<p class="settled"><Icon name="check" size={17}/>{declarationOf(entry.kind)?.done} am {longDay(entry.received_at)}</p>{/each}</div>
  {#if item.entity_type === 'invoice' && item.gross_total}{@const stand = invoiceStand(item)}{#if settled(item)}<span class="amount over"><span class="sr-only">Rechnungsbetrag </span>{money(item.gross_total)}</span>{:else if stand.rest !== null}<strong class="amount"><span class="sr-only">Noch zu zahlen </span>{money(stand.rest)}</strong>{/if}{/if}
  <div class="ways">
    {#each open as entry (entry.kind)}<button type="button" class="btn small" class:primary={next?.item.id === item.id && next?.kind === entry.kind} {disabled} onclick={() => onopen(item, entry.kind)}>{entry.label}<span class="sr-only">, {publicationName(item)}</span></button>{/each}
    {#if item.download_url}<a class="btn small" data-sveltekit-reload download href={item.download_url}><Icon name="download" size={17}/>PDF<span class="sr-only">, {publicationName(item)}</span></a>{/if}
    {#if item.allowed_actions?.includes('withdrawal')}<button type="button" class="btn ghost small" {disabled} onclick={() => onopen(item, 'withdrawal')}>Vertrag widerrufen<span class="sr-only">, {publicationName(item)}</span></button>{/if}
  </div>
</li>{/each}</ul>

<style>
  ul { margin: 0; padding: 0; list-style: none; border-top: 1px solid var(--line); }
  li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 6px 28px; min-height: 72px; padding: 14px 0; border-bottom: 1px solid var(--line); }
  h3 { font-size: var(--type-body, 1rem); font-weight: 600; } .what { min-width: 0; overflow-wrap: anywhere; } .what p { color: var(--muted); } .what .settled { display: flex; align-items: center; gap: 6px; color: var(--success, var(--forest)); }
  .amount { font-size: 1.0625rem; font-variant-numeric: tabular-nums; text-align: right; } .over { color: var(--muted); } .ways { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; grid-column: 3; }
  @media (max-width: 760px) { li { grid-template-columns: minmax(0, 1fr) auto; } .ways { grid-column: 1 / -1; justify-content: flex-start; } .ways:not(:has(*)) { display: none; } }
</style>
