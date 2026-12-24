<script lang="ts">
  import {display, recordName} from '#lib/client/api.ts';
  import {declarationOf, type DeclarationKind} from '#lib/client/customer-declarations.ts';
  import {longDay, publicationName, type Step} from '#lib/client/customer-view.ts';
  import {scrollRegion} from '#lib/client/scroll-region.ts';
  import type {Row} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  import Totals from './Totals.svelte';
  /** An offer as a sheet on the bench: what is done, what it costs, until when it holds. */
  let {item, next, disabled = false, onopen}: {item: Row; next?: Step; disabled?: boolean; onopen: (item: Row, kind: DeclarationKind) => void} = $props();
  const can = (kind: string) => !!item.allowed_actions?.includes(kind), accepted = $derived(item.state === 'accepted' && !item.declared?.length);
</script>

<article class="sheet">
  <header><h2>{publicationName(item)}</h2>{#if recordName(item) !== publicationName(item)}<p>{recordName(item)}</p>{/if}</header>
  <div class="columns">
    <div class="lines">
      {#if item.lines?.length}<div class="portal-lines" use:scrollRegion={'Positionen'}><table class="data-table"><thead><tr><th scope="col">Leistung</th><th scope="col" class="number">Menge</th><th scope="col" class="number unit-price">Einzelpreis</th><th scope="col" class="number">Betrag netto</th></tr></thead><tbody>{#each item.lines as line}<tr class:unselected={line.optional && !line.selected}>
        <td>{line.description}{#if line.optional}<p class="record-subtitle">{line.selected ? 'Auf Wunsch, im Preis enthalten' : 'Auf Wunsch, nicht im Preis enthalten'}</p>{/if}</td>
        <td class="number">{display(line.quantity, 'quantity')} {display(line.unit)}</td><td class="number unit-price">{display(line.unit_price, 'unit_price')}</td><td class="number">{display(line.net_amount, 'net_total')}</td>
      </tr>{/each}</tbody></table></div>{/if}
      {#if item.terms}<p class="terms">{item.terms}</p>{/if}
    </div>
    <div class="deal"><Totals {item}/>
      {#if item.state === 'open'}<p>Gültig bis zum {longDay(item.valid_until)}.{#if !can('quote_acceptance')}{' '}Zum Beauftragen senden Sie uns das unterschriebene Angebot zurück oder schreiben Sie uns eine Nachricht.{/if}</p>
      {:else if item.state === 'expired'}<p class="problem">Dieses Angebot ist am {longDay(item.valid_until)} abgelaufen. Schreiben Sie uns, wenn Sie es noch annehmen möchten.</p>
      {:else if accepted}<p class="settled"><Icon name="check" size={18}/>Beauftragt{item.order_number ? `, Auftrag ${item.order_number}` : ''}</p>{/if}
      {#each item.declared ?? [] as entry}<p class="settled"><Icon name="check" size={18}/>{declarationOf(entry.kind)?.done} am {longDay(entry.received_at)}</p>{/each}
      <div class="ways">
        {#if can('quote_acceptance')}<button type="button" class="btn large full" class:primary={next?.kind === 'quote_acceptance' && next.item.id === item.id} {disabled} onclick={() => onopen(item, 'quote_acceptance')}>Angebot verbindlich annehmen</button>{/if}
        {#if can('change_request')}<button type="button" class="btn" {disabled} onclick={() => onopen(item, 'change_request')}>Änderung wünschen</button>{/if}
        {#if item.download_url}<a class="btn" data-sveltekit-reload download href={item.download_url}><Icon name="download" size={17}/>PDF herunterladen</a>{/if}
        {#if can('withdrawal')}<button type="button" class="btn ghost" {disabled} onclick={() => onopen(item, 'withdrawal')}>Vertrag widerrufen</button>{/if}
      </div></div>
  </div>
</article>

<style>
  .sheet { padding: 34px 36px 36px; border-radius: 3px; background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); }
  header { margin-bottom: 22px; } h2 { font-size: var(--type-list, 1.75rem); line-height: 1.15; overflow-wrap: anywhere; } header p { margin-top: 4px; color: var(--muted); }
  .columns { display: grid; grid-template-columns: minmax(0, 1fr) 320px; align-items: start; gap: 28px 48px; } .lines { min-width: 0; } .deal { display: grid; gap: 18px; }
  .unselected { color: var(--muted); } .terms { margin-top: 20px; color: var(--muted); white-space: pre-wrap; overflow-wrap: anywhere; }
  .problem { color: var(--danger); } .settled { display: flex; align-items: center; gap: 7px; color: var(--success, var(--forest)); font-weight: 600; } .ways { display: flex; flex-wrap: wrap; gap: 8px; }
  @media (max-width: 1000px) { .columns { grid-template-columns: minmax(0, 1fr); } .deal { max-width: 420px; } }
  @media (max-width: 760px) { .sheet { margin-inline: -8px; padding: 24px 20px; } .unit-price { display: none !important; } .deal { max-width: none; } .ways .btn { flex: 1 1 100%; } }
</style>
