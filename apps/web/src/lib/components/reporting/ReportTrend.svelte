<script lang="ts">
  import {courseStatement, monthOf, sumMoney} from '#lib/client/report-view.ts';
  import {metricDrilldown, reportMetrics, reportMetricValue, reportMoney, reportMonthDrilldown, reportNumber} from '#lib/client/reports.ts';
  import {sourceHref} from '#lib/client/source-links.ts';
  import type {AppData, Row} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  import MonthColumns from './MonthColumns.svelte';
  /** Four figures of the period; the chosen one gets its sentence, its course and the months behind it. */
  let {data, rows, metrics, from, to, business, period, currency = 'EUR', definitions = []}: {data: AppData; rows: Row[]; metrics: Row; from: string; to: string; business: string; period: string; currency?: string; definitions?: Row[]} = $props();
  const names: Record<string, [string, string]> = {ordered_net: ['Beauftragt', 'beauftragt'], invoiced_net: ['Berechnet', 'berechnet'], received_payments: ['Eingegangen', 'eingegangen'], performance_value: ['Geleistet', 'bewertet']};
  const choices = reportMetrics.filter(item => item.key in names).toSorted((a, b) => Object.keys(names).indexOf(a.key) - Object.keys(names).indexOf(b.key));
  const total = (key: string, unit: string) => unit === currency ? reportMetricValue(metrics, key) : rows.some(row => row.currency === unit && reportNumber(row[key]) === null) ? null : key === 'performance_value' ? rows.findLast(row => row.currency === unit)?.[key] : sumMoney(rows.filter(row => row.currency === unit).map(row => row[key]));
  // The first figure that has something to tell is open.
  const telling = $derived(['invoiced_net', 'received_payments', 'ordered_net', 'performance_value'].find(key => reportNumber(reportMetricValue(metrics, key))) ?? 'invoiced_net');
  let picked = $state(''), active = $state(-1);
  const metric = $derived(picked || telling), selected = $derived(choices.find(item => item.key === metric)!), definition = $derived(definitions.find(item => (item.key || item.metric_key) === metric));
  const units = $derived([...new Set([currency, ...rows.map(row => String(row.currency || currency))])].filter(unit => unit === currency || rows.some(row => row.currency === unit && reportNumber(row[metric]))));
  const source = (row: Row) => sourceHref(data, reportMonthDrilldown(definition?.href || selected.href, String(row.month || ''), from, to, business, row.currency || currency, metric));
  const all = $derived.by(() => { const url = new URL(metricDrilldown(definition?.href || selected.href, from, to, business, metric), 'https://report.invalid'); url.searchParams.set('currency', currency); return sourceHref(data, url.pathname + url.search); });
</script>

<section id="report-trend" aria-label="Verlauf">
  <div class="figures" role="group" aria-label="Zahl wählen">
    {#each choices as item}{@const value = total(item.key, currency)}<button type="button" aria-pressed={metric === item.key} onclick={() => { picked = item.key; active = -1; }}>
      <span>{names[item.key]![0]}</span><strong class:open={reportNumber(value) === null}>{reportNumber(value) === null ? 'steht noch nicht fest' : reportMoney(value, currency)}</strong>
    </button>{/each}
  </div>
  {#each units as unit (unit)}
    {@const months = rows.filter(row => (row.currency || currency) === unit).map(row => monthOf(row, metric, source(row)))}
    {@const view = courseStatement(metric, total(metric, unit), months, period, unit)}{@const filled = months.filter(month => month.value)}{@const empty = months.length - filled.length}
    <div class="view" class:plain={!view.chart}>
      <div class="picture">
        <h2>{view.text}</h2>
        {#if view.chart}<MonthColumns {months} label={`${selected.label} je Monat`} best={view.best} money={value => reportMoney(value, unit)} currency={unit} bind:active/>{/if}
        <p class="basis">{selected.help}</p>
        {#if !view.chart && filled.length < 1}<a class="text-link" href={all}>Belege ansehen<Icon name="arrow" size={16}/></a>{/if}
      </div>
      {#if filled.length}<div class="months">
        <table class="data-table"><caption class="sr-only">{selected.label} je Monat</caption>
          <thead><tr><th scope="col">Monat</th><th scope="col" class="number">{names[metric]![0]}</th></tr></thead>
          <tbody>{#each filled as month (month.key)}{@const index = months.indexOf(month)}<tr class:active={active === index} onpointerenter={() => active = index} onpointerleave={() => active = -1}><th scope="row"><a href={month.href} onfocus={() => active = index} onblur={() => active = -1}>{month.name}</a></th><td class="number">{reportMoney(month.amount, unit)}</td></tr>{/each}</tbody></table>
        {#if empty}<p class="rest">{empty === 1 ? 'In einem Monat' : `In ${empty} Monaten`} {metric === 'received_payments' ? 'ging nichts ein' : `wurde nichts ${names[metric]![1]}`}.</p>{/if}
      </div>{/if}
    </div>
  {/each}
</section>

<style>
  .figures { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); margin-bottom: 34px; border-bottom: 1px solid var(--line); }
  .figures button { position: relative; display: grid; align-content: start; gap: 2px; padding: 4px 20px 16px 0; color: var(--muted); text-align: left; }
  .figures strong { color: var(--ink); font-family: var(--font-display); font-size: clamp(1.25rem, .9rem + 1vw, 1.625rem); font-stretch: 104%; font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; }
  .figures strong.open { color: var(--muted); font-family: inherit; font-size: 1rem; font-weight: 500; line-height: 2.1; }
  .figures button[aria-pressed=true] { color: var(--ink); font-weight: 600; } .figures button[aria-pressed=true]::after { content: ''; position: absolute; inset: auto 20px -1px 0; height: 3px; background: var(--forest); }
  .view { display: grid; grid-template-columns: minmax(0, 1fr) minmax(270px, 320px); gap: 24px 56px; align-items: start; } .view + .view { margin-top: 44px; }
  .view.plain { grid-template-columns: minmax(0, 46rem); gap: 20px; }
  h2 { max-width: 32em; font-size: clamp(1.375rem, 1.1rem + 1.1vw, 1.875rem); line-height: 1.22; text-wrap: balance; }
  .basis { max-width: 66ch; margin-top: 10px; color: var(--muted); }
  .view.plain .text-link { margin-top: 8px; }
  .months th[scope=row] { padding-block: 0; border-color: var(--line-soft); font-size: 1rem; font-weight: 400; } .months td { padding-block: 0; }
  .months tbody tr { position: relative; height: 40px; } .months tbody tr:last-child th { border-bottom: 0; }
  .months a { display: inline-flex; align-items: center; min-height: 40px; color: var(--ink); } .months a::after { content: ''; position: absolute; inset: 0; }
  tr.active { background: color-mix(in srgb, var(--ink) 5%, transparent); }
  .months .number { font-weight: 500; }
  .rest { margin-top: 12px; color: var(--muted); font-size: var(--type-note); }
  @media (hover: hover) { .figures button:hover strong:not(.open) { color: var(--forest); } }
  @media (pointer: coarse) { .months tbody tr, .months a { height: 48px; } }
  @media (max-width: 1080px) { .view { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 760px) {
    .figures { grid-template-columns: repeat(2, minmax(0, 1fr)); row-gap: 14px; margin-bottom: 26px; } .figures button { padding: 4px 12px 12px 0; min-height: 64px; }
    .figures button[aria-pressed=true]::after { inset-inline-end: 12px; }
  }
</style>
