<script lang="ts">
  import {display, label, recordName} from '#lib/client/api.ts';
  import {currencyAmount} from '#lib/client/finance.ts';
  import {scrollRegion} from '#lib/client/scroll-region.ts';
  import type {AppData} from '#lib/client/types.ts';
  /** The documents behind one figure, readable even without access to the area they come from. */
  let {data}: {data: AppData} = $props();
  const source = $derived(data.summary?.reportSource), rows = $derived(source?.records ?? []);
  const isMoney = (key: string) => /amount|total|value_net|budget_net/.test(key);
  const count = $derived(source?.hasMore ? 'Mehr als 200 Belege' : rows.length === 1 ? 'Ein Beleg' : `${rows.length} Belege`);
</script>

<section aria-label="Belege">
  {#if rows.length}
    <h2>{source?.label ? `${source.label}: ` : ''}{count}</h2>
    <p>{source?.hasMore ? 'Hier stehen die ersten 200. Wählen Sie einen kürzeren Zeitraum, um alle zu sehen.' : 'Das sind alle Einträge, die im gewählten Zeitraum zu dieser Zahl gehören.'}{source?.canOpen ? '' : ' Mit Ihrer Rolle können Sie sie lesen, aber nicht öffnen oder ändern.'}</p>
    <div class="table-scroll" use:scrollRegion={'Belege'}><table class="data-table"><caption class="sr-only">{source?.label ?? 'Belege'}</caption>
      <thead><tr>{#each source.columns as key}<th scope="col" class:number={isMoney(key)}>{label(key)}</th>{/each}</tr></thead>
      <tbody>{#each rows as row}<tr>{#each source.columns as key, index}<td class:number={isMoney(key)}>{#if index === 0 && source.canOpen}<a class="record-title" href={`/${source.source}/${row.id}`}>{row[key] || recordName(row)}</a>{:else}{isMoney(key) ? currencyAmount(row[key], row.currency || 'EUR') : display(row[key], key, data)}{/if}</td>{/each}</tr>{/each}</tbody></table></div>
  {:else}
    <h2>Zu dieser Zahl gibt es in diesem Zeitraum keinen Beleg.</h2>
    <p>Wählen Sie oben einen anderen Zeitraum oder alle Bereiche.</p>
  {/if}
</section>

<style>
  h2 { max-width: 32em; font-size: clamp(1.375rem, 1.1rem + 1.1vw, 1.875rem); line-height: 1.22; text-wrap: balance; }
  p { max-width: 68ch; margin: 10px 0 18px; color: var(--muted); }
</style>
