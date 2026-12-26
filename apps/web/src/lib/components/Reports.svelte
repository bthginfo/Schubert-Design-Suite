<script lang="ts">
  import {page} from '$app/state';
  import {refreshAll} from '$app/navigation';
  import {openPart} from '#lib/client/open-part.ts';
  import {command, display, permitted} from '#lib/client/api.ts';
  import {chosenRange, dayText, rangeChoices, rangeWords} from '#lib/client/report-view.ts';
  import {metricDrilldown, reportList, reportMetrics, reportMetricValue, reportMoney, reportNumber, reportQuantity} from '#lib/client/reports.ts';
  import {sourceHref} from '#lib/client/source-links.ts';
  import type {AppData, Row} from '#lib/client/types.ts';
  import Icon from './Icon.svelte';
  import ReportSources from './ReportSources.svelte';
  import PeriodPicker from './reporting/PeriodPicker.svelte';
  import ReportCapacity from './reporting/ReportCapacity.svelte';
  import ReportCosts from './reporting/ReportCosts.svelte';
  import ReportFinance from './reporting/ReportFinance.svelte';
  import ReportGaps from './reporting/ReportGaps.svelte';
  import ReportTrend from './reporting/ReportTrend.svelte';
  /** Each view says one thing in one sentence, shows it once and leads to the documents behind it. Unknown stays unknown. */
  let {data}: {data: AppData} = $props();
  const summary = $derived(data.summary ?? {}), related = $derived(data.related ?? {}), context = $derived(summary.reportContext ?? {}), metrics = $derived(summary.metrics ?? {});
  const asked = $derived({from: page.url.searchParams.get('from') ?? '', to: page.url.searchParams.get('to') ?? ''}), business = $derived(page.url.searchParams.get('business_unit') ?? '');
  const from = $derived(asked.from || context.from || ''), to = $derived(asked.to || context.to || '');
  const asOf = $derived(context.dataAsOf || summary.dataAsOf || ''), berlin = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Berlin'}), today = $derived(berlin.format(asOf ? new Date(asOf) : new Date())), clock = new Intl.DateTimeFormat('de-DE', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin'});
  const period = $derived(rangeWords(chosenRange(rangeChoices(today), asked.from, asked.to), from, to));
  const financial = $derived(context.financial === true || context.financial !== false && (permitted(data, 'finance') || permitted(data, 'finance.read')));
  const canWrite = $derived(financial && permitted(data, 'finance')), canExport = $derived(permitted(data, 'reports') || permitted(data, 'reports.read')), currency = $derived(context.currency || summary.currency || 'EUR');
  const definitions = $derived(reportList(related.metric_definitions)), issues = $derived(reportList(related.data_quality_issues)), snapshots = $derived(reportList(related.report_snapshots));

  // --- Views. The address remembers the open one, so a link and the back button lead to it.
  const views = $derived([
    ...(financial ? [{id: 'overview', name: 'Verlauf'}, {id: 'costs', name: 'Aufträge'}, {id: 'finance', name: 'Offene Beträge'}] : []),
    {id: 'capacity', name: 'Zeit und Material'}, {id: 'quality', name: 'Was noch fehlt'}, ...(summary.reportSource ? [{id: 'sources', name: 'Belege'}] : [])
  ]);
  let tab = $state(page.url.searchParams.get('tab') ?? '');
  $effect.pre(() => { tab = page.url.searchParams.get('tab') ?? ''; });
  const active = $derived(views.some(view => view.id === tab) ? tab : views[0]!.id);
  let strip = $state<HTMLElement>();
  // On a phone the open view must not hide behind the edge.
  $effect(() => { const chosen = strip?.querySelector<HTMLElement>(`[data-view="${active}"]`); if (strip && chosen) strip.scrollLeft = chosen.offsetLeft - (strip.clientWidth - chosen.offsetWidth) / 2; });
  function show(id: string) { tab = id; const url = new URL(page.url.href); if (id === views[0]!.id) url.searchParams.delete('tab'); else url.searchParams.set('tab', id); void openPart(url, page.state, true); }

  // --- Figures that need no picture of their own
  const metric = (key: string) => reportMetrics.find(item => item.key === key)!;
  const source = (key: string) => { const item = metric(key), definition = definitions.find(row => (row.key || row.metric_key) === key); return sourceHref(data, metricDrilldown(definition?.href || item.href, from, to, business)); };
  type Glance = {key: string; name: string; note: string; percent?: boolean; view?: string; href?: string};
  const glances = $derived<Glance[]>([
    {key: 'receivables_open', name: 'Offen bei Kunden', note: 'Rechnungen, die noch nicht bezahlt sind', view: 'finance'},
    {key: 'payables_open', name: 'Offen an Lieferanten', note: 'Rechnungen, die Sie noch bezahlen', view: 'finance'},
    {key: 'direct_actual_costs', name: 'Kosten der Aufträge', note: 'Material, Arbeitszeit und Fremdleistung bisher', view: 'costs'},
    {key: 'quote_win_rate', name: 'Gewonnene Anfragen', note: 'von allen, die entschieden sind', percent: true, href: source('quote_win_rate')},
    {key: 'planned_utilization', name: 'Verplante Arbeitszeit', note: 'von der Zeit, die da ist', percent: true, view: 'capacity'},
    {key: 'time_completeness', name: 'Abgegebene Arbeitstage', note: 'von allen erwarteten', percent: true, view: 'quality'}
  ]);

  /** Inside a sentence an adjective loses its capital: „gewonnene Anfragen“, but „Kosten der Aufträge“. */
  const inline = (name: string) => /^\p{Lu}\p{Ll}+e \p{Lu}/u.test(name) ? name.charAt(0).toLocaleLowerCase('de') + name.slice(1) : name;
  const isKnown = (item: Glance) => reportNumber(reportMetricValue(metrics, item.key)) !== null, settled = $derived(glances.filter(isKnown)), unsettled = $derived(glances.filter(item => !isKnown(item)));

  // --- Saved states
  let busy = $state(false), error = $state(''), notice = $state(''), /** The message stands where the button was pressed. */ below = $state(false), saved = $state<Row | null>(null), folded = $state(false);
  const file = (row: Row) => row.downloadUrl || row.download_url || (row.document_id ? `/api/v1/documents/${row.document_id}/download` : '');
  const span = (row: Row) => [row.from || row.filters?.from || row.starts_on, row.to || row.filters?.to || row.ends_on].map(day => day ? dayText(String(day).slice(0, 10)) : 'offen').join(' bis ');
  async function keep(fromBelow = false) {
    if (busy) return;
    below = fromBelow; busy = true; error = notice = '';
    try { const result = await command('reports.snapshot.create', undefined, {from, to, ...(business ? {business_unit: business} : {})}); saved = result; notice = 'Der Stand ist gesichert. Die Datei wird gerade erstellt und steht gleich unter „Gesicherte Stände“.'; folded = true; await refreshAll().catch(() => {}); }
    catch (cause) { error = cause instanceof Error ? cause.message : 'Der Stand konnte nicht gesichert werden. Bitte noch einmal versuchen.'; }
    finally { busy = false; }
  }
  async function reload() {
    if (busy) return;
    busy = true; error = '';
    try { await refreshAll(); } catch (cause) { error = cause instanceof Error ? cause.message : 'Die Liste konnte nicht geladen werden.'; } finally { busy = false; }
  }
</script>

<div class="page-heading">
  <div>
    <h1>Auswertungen</h1>
    <p>{context.legalEntityName || data.settings?.company_name || 'Ihr Betrieb'}{from && to ? `, ${dayText(from)} bis ${dayText(to)}` : ''}.{asOf ? ` Stand ${clock.format(new Date(asOf))} Uhr.` : ''}</p>
  </div>
  {#if canExport}<div class="page-heading-actions save"><button class="btn" type="button" onclick={() => keep()} disabled={busy || !from || !to}><Icon name="download" size={18}/>{busy ? 'Wird gesichert …' : 'Stand sichern'}</button></div>{/if}
</div>
<PeriodPicker {today} {from} {to} {asked} {business} tab={active}/>
{#if !below}{@render message()}{/if}

<nav class="tabs views" aria-label="Ansichten" bind:this={strip}>{#each views as view (view.id)}<button type="button" class="tab" data-view={view.id} class:active={active === view.id} aria-current={active === view.id ? 'page' : undefined} onclick={() => show(view.id)}>{view.name}</button>{/each}</nav>

{#if active === 'overview'}
  <div class="panel trend"><ReportTrend {data} rows={reportList(related.report_series)} {metrics} {from} {to} {business} {period} {currency} {definitions}/></div>
  <section class="panel glances" aria-label="Weitere Zahlen">
    {#if settled.length}<ul>{#each settled as item (item.key)}{@const value = reportMetricValue(metrics, item.key)}<li>
      {@render way(item)}<strong>{item.percent ? reportQuantity(value, '%') : reportMoney(value, currency)}</strong>
      {#if item.percent}<span class="meter" aria-hidden="true"><i style:width={`${Math.min(100, Math.max(0, reportNumber(value) ?? 0))}%`}></i></span>{/if}
      <span class="note">{item.note}</span>
    </li>{/each}</ul>{/if}
    {#if unsettled.length}<p class="unsettled">Noch nicht bekannt: {unsettled.map(item => inline(item.name)).join(', ')}. <button type="button" class="text-link" onclick={() => show('quality')}>Was dafür fehlt</button></p>{/if}
  </section>
{:else if active === 'costs'}<ReportCosts {data} rows={reportList(related.order_costs)} {currency} {canWrite}/>
{:else if active === 'finance'}<ReportFinance {data} aging={reportList(related.aging_buckets)} liquidity={reportList(related.liquidity_forecast ?? related.liquidity)} unallocated={reportList(related.unallocated_payments)} {currency} {canWrite}/>
{:else if active === 'capacity'}<ReportCapacity {data} capacity={reportList(related.capacity)} materials={reportList(related.material_forecast)} risks={reportList(related.at_risk_orders)} period={summary.capacity_period} canDispatch={permitted(data, 'dispatch') || permitted(data, 'dispatch.read')}/>
{:else if active === 'quality'}<ReportGaps {data} {issues} {definitions} recommendations={reportList(related.recommendations)} timeRows={reportList(related.time_completeness)} conflicts={summary.time_conflicts} corrections={summary.time_corrections} period={summary.capacity_period} {canWrite} {from} {to} {business}/>
{:else}<ReportSources {data}/>{/if}

{#snippet message()}{#if error}<div class="notice error" role="alert"><Icon name="alert"/><div>{error}</div></div>{/if}
<div role="status">{#if notice}<div class="notice info"><Icon name="check"/><div>{notice}{#if saved && file(saved)} <a class="text-link" href={file(saved)} data-sveltekit-reload download>Herunterladen</a>{/if}</div></div>{/if}</div>{/snippet}
{#snippet way(item: Glance)}{#if item.view}<button type="button" onclick={() => show(item.view!)}>{item.name}</button>{:else}<a href={item.href}>{item.name}</a>{/if}{/snippet}

<details class="panel kept" bind:open={folded}><summary>Gesicherte Stände{#if snapshots.length}<span class="count">{snapshots.length}</span>{/if}</summary>
  <p>Ein gesicherter Stand behält seine Zahlen, auch wenn sich später etwas ändert.{financial ? ' Die Übergabe an die Kanzlei bereiten Sie gesondert unter DATEV vor.' : ''}</p>
  {#if snapshots.length}<ul>{#each snapshots as row (row.id)}<li>
    <div><strong>{span(row)}</strong><span>gesichert {display(row.created_at, 'created_at')}</span></div>
    {#if file(row)}<a class="btn small" href={file(row)} data-sveltekit-reload download><Icon name="download" size={17}/>Herunterladen<span class="sr-only">, {span(row)}</span></a>
    {:else if ['failed', 'unavailable', 'outcome_unknown'].includes(row.export_status)}<div class="stuck"><strong>Die Datei konnte nicht erstellt werden.</strong><span>{row.export_error || 'Die gesicherten Zahlen sind trotzdem erhalten.'}</span>{#if permitted(data, 'jobs') || permitted(data, 'admin')}<a class="text-link" href="/jobs">Verarbeitung ansehen</a>{/if}</div>
    {:else}<span>{row.export_status === 'retry' ? 'Wird noch einmal versucht' : 'Datei wird erstellt'}</span>{/if}
  </li>{/each}</ul>{:else}<p>Bisher ist noch kein Stand gesichert.</p>{/if}
  {#if below}{@render message()}{/if}
  <div class="ways">{#if canExport}<button type="button" class="btn small" onclick={() => keep(true)} disabled={busy || !from || !to}><Icon name="download" size={17}/>{busy ? 'Wird gesichert …' : 'Diesen Stand sichern'}</button>{/if}{#if snapshots.some(row => !file(row))}<button type="button" class="btn small" onclick={reload} disabled={busy}><Icon name="refresh" size={17}/>Neu laden</button>{/if}{#if financial}<a class="text-link" href={sourceHref(data, `/datev${from ? '?' + new URLSearchParams({from, to, ...(business ? {business_unit: business} : {})}) : ''}`)}>DATEV-Übergaben</a>{/if}</div>
</details>

<style>
  .views { position: relative; }
  .trend { margin-bottom: 24px; }
  .glances ul { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 44px; margin: 0; padding: 0; list-style: none; }
  .glances li { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-content: start; gap: 2px 16px; padding: 16px 0 18px; border-top: 1px solid var(--line-soft); } .glances li:nth-child(-n + 3) { border-top: 0; }
  .glances li :is(button, a) { color: var(--ink); font-weight: 600; text-align: left; } .glances li :is(button, a)::after { content: ''; position: absolute; inset: 0; } .glances li :is(button, a):focus-visible { outline: none; } .glances li:has(:focus-visible) { outline: 3px solid var(--forest); outline-offset: 2px; border-radius: var(--radius-mark); }
  .glances strong { font-variant-numeric: tabular-nums; text-align: right; } .unsettled { max-width: 80ch; margin-top: 20px; color: var(--muted); } .note { grid-column: 1 / -1; color: var(--muted); font-size: var(--type-note); }
  .meter { grid-column: 1 / -1; height: 10px; margin: 6px 0 4px; border-radius: var(--radius-mark); background: var(--well); box-shadow: inset 0 0 0 1px var(--line); overflow: hidden; } .meter i { display: block; height: 100%; background: var(--forest); }
  .kept { margin-top: 24px; padding-block: 8px; } .kept.kept.kept > summary { padding-inline: 0; border: 0; } .kept .count { margin-left: 8px; color: var(--muted); font-weight: 500; } .kept p { max-width: 68ch; color: var(--muted); }
  .kept ul { margin: 14px 0 0; padding: 0; list-style: none; } .kept li { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 20px; min-height: 60px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); } .kept li > div { display: grid; } .kept li span { color: var(--muted); } .stuck { max-width: 460px; }
  .ways { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 24px; margin: 16px 0 8px; }
  @media (hover: hover) { .glances li:hover :is(button, a) { color: var(--forest); } }
  @media (max-width: 1080px) { .glances ul { grid-template-columns: repeat(2, minmax(0, 1fr)); } .glances li:nth-child(3) { border-top: 1px solid var(--line-soft); } }
  @media (max-width: 760px) { .save { display: none; } .views { margin-inline: calc(-1 * var(--gutter)); padding-inline: var(--gutter); scrollbar-width: none; mask-image: linear-gradient(90deg, transparent, #000 var(--gutter) calc(100% - 26px), transparent); } }
  @media (max-width: 760px) { .trend { margin-bottom: 20px; } .kept { margin-top: 20px; } }
  @media (max-width: 640px) { .glances ul { grid-template-columns: minmax(0, 1fr); } .glances li:nth-child(n + 2) { border-top: 1px solid var(--line-soft); } }
</style>
