<script lang="ts">
  import {display} from '#lib/client/api.ts';
  import {costSpans, costStatement, missingWords, type CostSpan} from '#lib/client/report-view.ts';
  import {reportList, reportMoney, reportNumber} from '#lib/client/reports.ts';
  import {sourceHref} from '#lib/client/source-links.ts';
  import type {AppData, Row} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  import TwoLines from './TwoLines.svelte';
  /** What each order brings in and what it costs, all on one scale. An order without complete costs is named, never estimated. */
  let {data, rows, currency = 'EUR', canWrite = false}: {data: AppData; rows: Row[]; currency?: string; canWrite?: boolean} = $props();
  const FEW = 6;
  const view = $derived(costSpans(rows, currency));
  let all = $state(false);
  const parts = (span: CostSpan) => [{key: 'actual', name: 'Verbraucht', value: span.actual}, {key: 'committed', name: 'Fest bestellt', value: span.committed}, {key: 'estimated', name: 'Geschätzt', value: span.estimated}].filter(part => part.value > 0);
  const share = (value: number) => `${Math.max(0, value) / view.high * 100}%`;
  const facts: [string, string][] = [['ordered_net', 'Auftragswert netto'], ['planned_costs', 'Ursprünglich geplant'], ['direct_actual_costs', 'Bisher verbraucht'], ['committed_remaining_costs', 'Fest bestellt oder reserviert'], ['uncommitted_remaining_costs', 'Zusätzlich geschätzt'], ['eac', 'Voraussichtliche Gesamtkosten']];
  const kinds: Record<string, string> = {'Freigegebene Arbeit': 'Arbeitszeit', 'Direkte Fremd-, Maschinen- und Transportleistungen': 'Fremdleistung, Maschinen, Transport', Materialverbrauch: 'Material'};
</script>

<section aria-label="Aufträge">
  <h2>{costStatement(view.ready, rows.length)}</h2>
  <p class="basis">{view.ready.length ? 'Gerechnet wird mit direkten Kosten: Material, freigegebene Arbeitszeit und Fremdleistung. Gemeinkosten sind nicht enthalten.' : 'Dafür braucht jeder Auftrag einen bestätigten Wert, bewertetes Material, Kostensätze und eine Schätzung der restlichen Kosten.'}</p>
  {#if view.ready.length}
    <ul class="key" aria-hidden="true"><li><i class="actual"></i>Verbraucht</li><li><i class="committed"></i>Fest bestellt</li><li><i class="estimated"></i>Geschätzt</li><li><i class="worth"></i>Bleibt übrig</li>{#if view.ready.some(span => span.left < 0)}<li><i class="beyond"></i>Fehlt</li>{/if}</ul>
    <ol class="ready">{#each view.ready as span (span.row.order_id)}<li>
      <div class="line"><TwoLines name={span.name} href={sourceHref(data, `/orders/${span.row.order_id}`)}/><strong class:loss={span.left < 0}>{span.left < 0 ? `${reportMoney(-span.left, span.currency)} fehlen` : `${reportMoney(span.left, span.currency)} bleiben`}</strong></div>
      <div class="span" aria-hidden="true"><i class="worth" style:width={share(span.value)}></i><span class="parts">{#each parts(span) as part}<i class={part.key} style:width={share(part.value)}></i>{/each}</span>{#if span.left < 0}<i class="beyond" style:left={share(span.value)} style:width={share(-span.left)}></i>{/if}<i class="end" style:left={share(span.value)}></i></div>
      <details><summary><span>{[`Auftragswert ${reportMoney(span.value, span.currency)}`, ...parts(span).map(part => `${part.name.toLocaleLowerCase('de')} ${reportMoney(part.value, span.currency)}`)].join(', ')}<span class="sr-only">. Woher die Zahlen kommen</span></span></summary>{@render proof(span.row)}</details>
    </li>{/each}</ol>
  {/if}
  {#if view.open.length}<div class="open">
    {#if view.ready.length}<h3>Noch nicht durchgerechnet</h3>{/if}
    <ul>{#each all ? view.open : view.open.slice(0, FEW) as row (row.order_id)}<li>
      <details><summary><span class="pair"><TwoLines name={String(row.title || row.order_number || 'Auftrag')}/><span class="needs">Es fehlt: {missingWords(reportList(row.issues).map(String))}</span></span></summary>{@render proof(row)}</details>
    </li>{/each}</ul>
    {#if view.open.length > FEW}<button type="button" class="btn small more" aria-expanded={all} onclick={() => all = !all}>{all ? 'Weniger zeigen' : `Alle ${view.open.length} Aufträge zeigen`}</button>{/if}
  </div>{/if}
  {#if canWrite && rows.length}<p class="next"><a class="btn" href={sourceHref(data, '/cost-estimates')}>Restliche Kosten schätzen<Icon name="arrow" size={16}/></a></p>{/if}
</section>

{#snippet proof(row: Row)}{@const unit = row.currency || currency}
  <div class="proof">
    <dl>{#each facts as [key, name]}<div><dt>{name}</dt><dd>{reportNumber(row[key]) === null ? 'Offen' : reportMoney(row[key], unit)}</dd></div>{/each}</dl>
    {#if reportList(row.by_type).length}<table class="data-table"><caption class="sr-only">Bisher verbraucht nach Art</caption><thead><tr><th scope="col">Bisher verbraucht</th><th scope="col" class="number">Betrag</th></tr></thead><tbody>{#each reportList(row.by_type) as type}<tr><td>{kinds[type.label] ?? type.label ?? 'Direkte Kosten'}</td><td class="number">{reportNumber(type.direct_actual_costs) === null ? 'Offen' : reportMoney(type.direct_actual_costs, unit)}</td></tr>{/each}</tbody></table>{/if}
    <p>{row.estimate_version ? `Schätzung vom ${display(row.estimate_date, 'date')}, Version ${row.estimate_version}${row.estimate_basis ? `: ${row.estimate_basis}` : ''}` : 'Für die restlichen Kosten ist noch keine Schätzung bestätigt.'}</p>
    <div class="ways"><a class="text-link" href={sourceHref(data, `/orders/${row.order_id}`)}>Auftrag öffnen<Icon name="arrow" size={16}/></a>{#if canWrite}<a class="text-link" href={sourceHref(data, `/cost-estimates?order_id=${row.order_id}`)}>Restliche Kosten<Icon name="arrow" size={16}/></a><a class="text-link" href={sourceHref(data, `/performance-valuations?order_id=${row.order_id}`)}>Erbrachte Leistung<Icon name="arrow" size={16}/></a>{/if}</div>
  </div>
{/snippet}

<style>
  h2 { max-width: 32em; font-size: clamp(1.375rem, 1.1rem + 1.1vw, 1.875rem); line-height: 1.22; text-wrap: balance; }
  .basis { max-width: 66ch; margin-top: 10px; color: var(--muted); }
  ol, ul { margin: 0; padding: 0; list-style: none; }
  .key { display: flex; flex-wrap: wrap; gap: 6px 22px; margin-top: 26px; color: var(--muted); font-size: var(--type-note); } .key li { display: flex; align-items: center; gap: 8px; } .key i { position: static; width: 16px; height: 12px; border-radius: 3px; }
  i { display: block; }
  /* Certain to uncertain: used is solid, ordered lighter, estimated only outlined. */
  .actual { background: var(--forest); } .committed { background: color-mix(in srgb, var(--forest) 58%, var(--canvas)); } .estimated { background: color-mix(in srgb, var(--forest) 16%, var(--canvas)); box-shadow: inset 0 0 0 1.5px var(--forest); }
  .worth { background: var(--well); box-shadow: var(--pressed), inset 0 0 0 1px var(--line); }
  ol { margin-top: 14px; } ol > li { padding: 18px 0 6px; border-bottom: 1px solid var(--line); }
  .line { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 2px 24px; } .line strong { font-variant-numeric: tabular-nums; } .loss { color: var(--danger); }
  .span { position: relative; height: 26px; margin: 10px 0 8px; } .span > .worth { position: absolute; inset: 0 auto 0 0; border-radius: var(--radius-mark); }
  /* The gap is part of the segment, so the end of the costs stays exactly on the scale. */
  .parts { position: absolute; inset: 5px 0 5px; display: flex; } .parts i { flex: none; min-width: 5px; border-right: 2px solid transparent; border-radius: 3px; background-clip: padding-box; }
  .beyond { position: absolute; inset-block: 5px; border-radius: 3px; background: color-mix(in srgb, var(--danger) 26%, var(--canvas)); box-shadow: inset 0 0 0 1.5px var(--danger); }
  .end { position: absolute; inset: -4px auto -4px; width: 2px; margin-left: -2px; background: var(--ink); }
  ol.ready.ready.ready summary { min-height: 44px; padding: 6px 0; border-top: 0; color: var(--muted); font-size: var(--type-note); font-weight: 400; font-variant-numeric: tabular-nums; }
  .open { margin-top: 30px; } .open h3 { margin-bottom: 6px; } .open ul { border-bottom: 1px solid var(--line); } .open.open.open summary { padding-inline: 0; }
  .pair { display: grid; flex: 1; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); gap: 1px 32px; min-width: 0; } .needs { color: var(--muted); font-size: var(--type-note); font-weight: 400; line-height: 1.6; }
  .more { margin-top: 16px; }
  .proof { display: grid; gap: 18px; padding: 8px 0 22px; } .proof dl { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 14px 24px; margin: 0; } .proof dt { color: var(--muted); font-size: var(--type-note); } .proof dd { margin: 0; font-weight: 550; font-variant-numeric: tabular-nums; }
  .proof .data-table { max-width: 560px; } .proof > p { max-width: 70ch; color: var(--muted); font-size: 1rem; } .ways { display: flex; flex-wrap: wrap; gap: 6px 26px; }
  .next { margin-top: 26px; }
  @media (max-width: 860px) { .pair { grid-template-columns: minmax(0, 1fr); } }
</style>
