<script lang="ts">
  import {amountText} from '#lib/client/amount.ts';
  import {scrollRegion} from '#lib/client/scroll-region.ts';
  import {dayText, hoursText, materialNeeds, materialStatement, teamWeeks, weekStatement, type MaterialNeed} from '#lib/client/report-view.ts';
  import {reportList} from '#lib/client/reports.ts';
  import {sourceHref} from '#lib/client/source-links.ts';
  import type {AppData, Row} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  import TwoLines from './TwoLines.svelte';
  import WeekLoad from './WeekLoad.svelte';
  /** Is there time, is there material, and which orders still have an open question. */
  let {data, capacity, materials, risks, canDispatch = false, period}: {data: AppData; capacity: Row[]; materials: Row[]; risks: Row[]; canDispatch?: boolean; period?: Row} = $props();
  const view = $derived(teamWeeks(capacity)), drawn = $derived(view.teams.filter(team => team.cells.some(cell => cell.available !== null || cell.planned > 0))), silent = $derived(view.teams.filter(team => !drawn.includes(team)));
  const reasons = $derived([...new Set(view.teams.flatMap(team => team.cells.map(cell => cell.issue)).filter(Boolean))]);
  const words: Record<string, string> = {'Bestätigte Beschäftigungs-, Arbeitsmodell- oder Kalendergrundlage fehlt.': 'Es fehlen bestätigte Arbeitszeitmodelle oder der Arbeitskalender.', 'Bestätigte Abwesenheitsstunden fehlen.': 'Bei einer Abwesenheit fehlen die bestätigten Stunden.'};
  const needs = $derived(materialNeeds(materials)), amount = (value: number, unit: string) => amountText(value, unit);
  /** What is neither there nor known to be missing stays an empty stretch. */
  const rest = (need: MaterialNeed) => need.needed === null ? 0 : Math.max(0, need.needed - need.stock - need.supply - (need.short ?? 0));
  const listed = $derived(data.navigation?.some((item: Row) => item.slug === 'work-schedules'));
  // Money questions have their own view; here only what holds up the work itself.
  const waiting = $derived(risks.map(order => ({...order, reasons: reportList(order.reasons).filter(reason => /Materialbedarf|Technische Planung/.test(String(reason.label ?? '')))}) as Row).filter(order => order.reasons.length));
  const planningOnly = $derived(waiting.every(order => reportList(order.reasons).every(reason => /^Technische/.test(String(reason.label)))));
  const waitingText = $derived.by(() => {
    if (!waiting.length) return 'Kein Auftrag wartet auf Material oder eine freigegebene Planung.';
    const kinds = new Set(waiting.flatMap(order => reportList(order.reasons).map(reason => /^Technische/.test(String(reason.label))))), who = waiting.length === 1 ? 'Ein Auftrag' : `${waiting.length} Aufträge`, one = waiting.length === 1;
    return kinds.size > 1 ? `${who} ${one ? 'wartet' : 'warten'} auf Material oder eine freigegebene Planung.` : kinds.has(true) ? `${who} ${one ? 'hat' : 'haben'} noch keine freigegebene Planung.` : `${who} ${one ? 'wartet' : 'warten'} auf Material.`;
  });
  const FEW = 6;
  let all = $state(false);
</script>

<section aria-label="Arbeitszeit">
  <h2>{weekStatement(view)}</h2>
  <p class="basis">{period?.from && period?.to ? `${dayText(String(period.from))} bis ${dayText(String(period.to))}. ` : ''}{view.known ? 'Das eingelassene Feld ist die Zeit, die nach Urlaub und Feiertagen da ist. Die Füllung ist schon verplant.' : reasons.map(reason => words[reason] ?? reason).join(' ') || 'Sobald Einsätze geplant sind, steht hier, wie voll die Wochen sind.'}</p>
  {#if drawn.length}<div class="teams">{#each drawn as team (team.name)}<WeekLoad {team} high={Math.max(1, ...drawn.map(other => other.high))} href={canDispatch ? week => sourceHref(data, `/dispatch?mode=week&date=${week.slice(0, 10)}`) : undefined}/>{/each}</div>{/if}
  {#if silent.length && drawn.length}<p class="note">Ohne Angaben: {silent.map(team => team.name).join(', ')}.</p>{/if}
  <div class="ways">{#if canDispatch}<a class="btn" href={sourceHref(data, '/dispatch')}>Einsatzplan öffnen<Icon name="arrow" size={16}/></a>{/if}{#if listed && view.known < capacity.length}<a class="text-link" href="/work-schedules">Arbeitszeitmodelle ansehen<Icon name="arrow" size={16}/></a>{/if}</div>
  {#if drawn.length}<details class="all"><summary>Alle Wochen als Tabelle</summary><div class="table-scroll" use:scrollRegion={'Wochen je Team'}><table class="data-table"><caption class="sr-only">Vorhandene und geplante Stunden je Team und Woche</caption><thead><tr><th scope="col">Woche ab</th><th scope="col">Team</th><th scope="col" class="number">Vorhanden</th><th scope="col" class="number">Geplant</th></tr></thead><tbody>{#each view.weeks as week}{#each drawn as team}{@const cell = team.cells.find(item => item.week === week)!}<tr><td class="date">{dayText(week.slice(0, 10))}</td><td>{team.name}</td><td class="number">{cell.available === null ? 'Offen' : hoursText(cell.available)}</td><td class="number" class:late={cell.available !== null && cell.planned > cell.available + .01}>{hoursText(cell.planned)}</td></tr>{/each}{/each}</tbody></table></div></details>{/if}
</section>

<section aria-label="Material">
  <h2>{materialStatement(needs, amount)}</h2>
  <p class="basis">{needs.length ? 'Verrechnet werden der heutige Bestand und zugesagte Lieferungen, der frühere Termin zuerst. Reserviert wird dadurch nichts.' : 'Material erscheint hier, sobald es in einem Auftrag oder Arbeitspaket mit Termin eingetragen ist.'}</p>
  {#if needs.length}
    <ul class="key" aria-hidden="true"><li><i class="stock"></i>Im Lager</li><li><i class="supply"></i>Zugesagt</li><li><i class="short"></i>Fehlt</li></ul>
    <ul class="needs">{#each needs as need (need.key)}<li>
      <div class="who">{#if need.href}<a href={sourceHref(data, need.href)}>{need.name}</a>{:else}<strong>{need.name}</strong>{/if}<span>{need.day ? `bis ${dayText(need.day)}` : 'ohne Termin'}{need.orders ? `, ${need.orders}` : ''}</span></div>
      <div class="bar" aria-hidden="true">{#each [['stock', need.stock], ['supply', need.supply], ['short', need.short ?? 0], ['', rest(need)]] as [kind, value]}{#if Number(value) > 0}<i class={String(kind)} style:flex={`${value} 1 0`}></i>{/if}{/each}</div>
      <p class:late={(need.short ?? 0) > 0}>{need.needed === null ? 'Menge noch offen' : (need.short ?? 0) > 0 ? `${amount(need.short!, need.unit)} von ${amount(need.needed, need.unit)} fehlen` : need.short === null ? 'Bestand noch offen' : `${amount(need.needed, need.unit)} gedeckt`}</p>
    </li>{/each}</ul>
  {/if}
</section>

<section aria-label="Offene Fragen">
  <h2>{waitingText}</h2>
  {#if waiting.length}<ul class="risks" class:single={planningOnly}>{#each all ? waiting : waiting.slice(0, FEW) as order (order.order_id)}<li><TwoLines name={String(order.title || order.order_number || 'Auftrag')} href={sourceHref(data, `/orders/${order.order_id}`)}/><span class="why">{#each reportList(order.reasons) as reason, index}{index ? ', ' : ''}<a href={sourceHref(data, reason.href)}>{#if planningOnly}Planung öffnen<span class="sr-only">, {order.title}</span>{:else}{plain(String(reason.label || reason.message || reason.title || 'Grundlage prüfen'))}{/if}</a>{/each}</span></li>{/each}</ul>
    {#if waiting.length > FEW}<button type="button" class="btn small" onclick={() => all = !all} aria-expanded={all}>{all ? 'Weniger zeigen' : `Alle ${waiting.length} Aufträge zeigen`}</button>{/if}{/if}
</section>

<script lang="ts" module>
  /** The reason in the words people use for it. */
  const plain = (reason: string) => /^Technische Planung/.test(reason) ? 'Planung nicht freigegeben' : /: (.+)$/.test(reason) ? `${/: (.+)$/.exec(reason)![1]} fehlt oder der Liefertermin ist offen` : reason.replace(/\.$/, '');
</script>

<style>
  section { container-type: inline-size; } section + section { margin-top: 56px; }
  h2 { max-width: 32em; font-size: clamp(1.375rem, 1.1rem + 1.1vw, 1.875rem); line-height: 1.22; text-wrap: balance; }
  .basis { max-width: 68ch; margin-top: 10px; color: var(--muted); } .note { margin-top: 12px; color: var(--muted); }
  ul { margin: 0; padding: 0; list-style: none; }
  .teams { margin-top: 12px; } .ways { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 26px; margin-top: 20px; }
  details { margin-top: 20px; } details.all.all.all > summary { padding-inline: 0; } details .data-table { max-width: 720px; }
  .key { display: flex; flex-wrap: wrap; gap: 6px 22px; margin-top: 22px; color: var(--muted); font-size: var(--type-note); } .key li { display: flex; align-items: center; gap: 8px; } i { display: block; } .key i { width: 16px; height: 12px; border-radius: 3px; }
  .stock { background: var(--forest); } .supply { background: color-mix(in srgb, var(--forest) 16%, var(--canvas)); box-shadow: inset 0 0 0 1.5px var(--forest); } .short { background: color-mix(in srgb, var(--danger) 14%, var(--canvas)); box-shadow: inset 0 0 0 1.5px var(--danger); }
  .needs { margin-top: 10px; } .needs li { display: grid; grid-template-columns: minmax(200px, 1.1fr) minmax(120px, 1fr) 220px; align-items: center; gap: 6px 28px; min-height: 64px; padding: 10px 0; border-bottom: 1px solid var(--line-soft); }
  .who { display: grid; min-width: 0; } .who a, .who strong { color: var(--ink); font-weight: 600; overflow-wrap: anywhere; } .who span { color: var(--muted); font-size: var(--type-note); }
  .bar { display: flex; gap: 2px; height: 16px; } .bar i { min-width: 3px; border-radius: 3px; }
  .needs p { color: var(--ink); text-align: right; font-variant-numeric: tabular-nums; } .needs p.late, .late { color: var(--danger); font-weight: 600; }
  .risks { margin-top: 14px; } .risks li { display: grid; grid-template-columns: minmax(200px, 1fr) minmax(0, 1.4fr); align-items: center; gap: 2px 28px; min-height: 60px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); } .risks .why { color: var(--muted); } .risks .why a { color: inherit; text-decoration: underline; text-decoration-color: var(--line); text-underline-offset: 4px; }
  .risks.single li { grid-template-columns: minmax(0, 1fr) auto; } .risks.single .why a { display: inline-flex; align-items: center; min-height: 44px; color: var(--forest); font-weight: 600; text-decoration: none; }
  .risks + .btn { margin-top: 16px; }
  @media (hover: hover) { .risks .why a:hover, .who a:hover { color: var(--forest); } }
  @container (max-width: 700px) { .needs li, .risks:not(.single) li { grid-template-columns: minmax(0, 1fr); } .needs p { text-align: left; } }
</style>
