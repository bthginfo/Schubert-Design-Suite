<script lang="ts">
  import {refreshAll} from '$app/navigation';
  import {command} from '#lib/client/api.ts';
  import {dayText, fillHref, gaps, timeStatement, type Gap, type GapItem} from '#lib/client/report-view.ts';
  import {reportNumber} from '#lib/client/reports.ts';
  import {scrollRegion} from '#lib/client/scroll-region.ts';
  import {sourceHref} from '#lib/client/source-links.ts';
  import type {AppData, Row} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  import TwoLines from './TwoLines.svelte';
  /** What is missing for a complete picture: one topic per cause, the way to enter it, and a reason where it can wait. */
  let {data, issues, recommendations, definitions, timeRows, conflicts, corrections, period, canWrite = false, from = '', to = '', business = ''}: {data: AppData; issues: Row[]; recommendations: Row[]; definitions: Row[]; timeRows: Row[]; conflicts?: unknown; corrections?: unknown; period?: Row; canWrite?: boolean; from?: string; to?: string; business?: string} = $props();
  const FEW = 5;
  const answers: Record<string, string> = {deferred: 'Später', done: 'Schon erledigt', not_applicable: 'Trifft nicht zu'};
  const answered = (item: GapItem) => String(item.hint?.outcome ?? '') in answers;
  /** Confirmed answers show at once; the whole report needs a moment longer to arrive. */
  let fresh = $state<Record<string, Row>>({});
  const list = $derived(gaps(issues, recommendations.map(row => row.id && fresh[row.id] ? {...row, ...fresh[row.id]} : row))), open = $derived(list.reduce((sum, group) => sum + group.items.filter(item => !answered(item)).length, 0));
  const time = $derived(timeStatement(timeRows)), approves = $derived(!!data.context?.permissions.includes('time.approve'));
  const waiting = $derived([[corrections, 'Korrektur wartet auf eine Entscheidung', 'Korrekturen warten auf eine Entscheidung'], [conflicts, 'Zeitraum ist nach der Übertragung ungeklärt', 'Zeiträume sind nach der Übertragung ungeklärt']].flatMap(([value, one, many]) => { const count = reportNumber(value) ?? 0; return count ? [`${count} ${count === 1 ? one : many}`] : []; }));
  let wide = $state<string[]>([]), /** The topic in which something is being put off. */ putting = $state(''), editing = $state(''), outcome = $state('deferred'), reason = $state(''), busy = $state(false), error = $state(''), notice = $state('');
  const sorted = (group: Gap) => group.items.toSorted((a, b) => Number(answered(a)) - Number(answered(b)));
  /** The form only where this role can open it. */
  const target = (group: Gap, item: GapItem) => { const wanted = fillHref(group, item); return sourceHref(data, wanted.startsWith('/cost-estimates') && !(canWrite && data.navigation?.some((entry: Row) => entry.slug === 'cost-estimates')) ? item.href : wanted); };
  function begin(item: GapItem) { editing = item.key; outcome = String(item.hint?.outcome || 'deferred'); reason = ''; error = notice = ''; }
  async function save(event: SubmitEvent, item: GapItem) {
    event.preventDefault();
    const hint = item.hint; if (busy || !hint?.id || !hint.version) return;
    busy = true; error = '';
    try {
      const saved = await command('reports.recommendation.feedback', hint.id, {outcome, reason, ...(from ? {from} : {}), ...(to ? {to} : {}), ...(business ? {business_unit: business} : {})}, hint.version);
      fresh = {...fresh, [hint.id]: {outcome, feedback_reason: reason, version: Number((saved as Row | undefined)?.version) || hint.version}};
      notice = `„${item.name}“ ist zurückgestellt: ${answers[outcome]}.`; editing = putting = '';
      await refreshAll().catch(() => {}); fresh = {};
    } catch (cause) { error = cause instanceof Error ? cause.message : 'Das konnte nicht gespeichert werden. Bitte noch einmal versuchen.'; }
    finally { busy = false; }
  }
  const words = (value: unknown): string => Array.isArray(value) ? value.map(item => typeof item === 'string' ? item : item?.name || item?.label || item?.table || '').filter(Boolean).join(', ') : typeof value === 'object' && value !== null ? Object.entries(value).map(([key, item]) => `${key}: ${String(item)}`).join(', ') : String(value ?? '');
  // The words of the other views come first; the technical name stands in the explanation.
  const everyday: Record<string, string> = {ordered_net: 'Beauftragt', invoiced_net: 'Berechnet', performance_value: 'Geleistet', received_payments: 'Eingegangen', receivables_open: 'Offen bei Kunden', direct_actual_costs: 'Bisherige Kosten der Aufträge', committed_remaining_costs: 'Fest bestellt oder reserviert', etc: 'Noch zu erwartende Kosten', eac: 'Voraussichtliche Gesamtkosten', expected_contribution: 'Was vom Auftrag bleibt', remaining_performance: 'Was noch zu leisten ist', quote_win_rate: 'Gewonnene Anfragen', planned_utilization: 'Verplante Arbeitszeit', time_completeness: 'Abgegebene Arbeitstage', aging: 'Offene Beträge nach Alter', liquidity: 'Erwarteter Kontostand'};
  const technical = (definition: Row) => [everyday[definition.key] ? definition.name : '', words(definition.time_basis || definition.timeBasis) && `Zeitbezug: ${words(definition.time_basis || definition.timeBasis)}`, words(definition.excluded_states || definition.excludedStates) && `Zählt nicht mit: ${words(definition.excluded_states || definition.excludedStates)}`, words(definition.sources || definition.data_sources) && `Quellen: ${words(definition.sources || definition.data_sources)}`, `Fassung ${definition.definition_version || definition.version}`].filter(Boolean).join('. ') + '.';
</script>

<section aria-label="Fehlende Angaben">
  <h2>{open ? open === 1 ? 'Eine Angabe fehlt noch.' : `${open} Angaben fehlen noch.` : 'Zurzeit fehlt keine Angabe.'}</h2>
  <p class="basis">{open ? 'Gleiche Lücken stehen zusammen. Was eingetragen ist, verschwindet beim nächsten Öffnen von selbst.' : 'Schätzungen und Bewertungen bestätigen Sie weiterhin selbst. Was dort offen ist, steht beim jeweiligen Auftrag.'}</p>
  <p class="said" role="status">{notice}</p>
  {#each list as group (group.title)}{@const items = sorted(group)}{@const all = wide.includes(group.title)}
    <section class="topic" aria-label={group.title}>
      <div class="cause"><h3>{group.title}</h3>{#if group.step}<p>{group.step}</p>{/if}</div>
      <ul>{#each all ? items : items.slice(0, FEW) as item (item.key)}{@const later = canWrite && item.hint?.id && item.hint.version}<li class:answered={answered(item)}>
        <div class="row"><span class="name"><TwoLines name={item.name}/>{#if item.detail}<small>{item.detail}</small>{/if}{#if answered(item)}<small>{answers[String(item.hint!.outcome)]}{item.hint!.feedback_reason ? `: ${item.hint!.feedback_reason}` : ''}</small>{/if}</span>
          {#if later && putting === group.title}{#if editing !== item.key}<button type="button" class="btn small" onclick={() => begin(item)}>{answered(item) ? 'Ändern' : 'Zurückstellen'}<span class="sr-only">, {item.name}</span></button>{/if}
          {:else if item.href}<a class="btn ghost small go" href={target(group, item)}>{group.way}<span class="sr-only">, {item.name}</span></a>{/if}</div>
        {#if editing === item.key}<form onsubmit={event => save(event, item)}>
          <fieldset><legend>Warum zurückstellen?</legend><div class="choices">{#each Object.entries(answers) as [value, name]}<label><input type="radio" name={`outcome-${item.key}`} {value} bind:group={outcome}/><span>{name}</span></label>{/each}</div></fieldset>
          <div class="field"><label for={`reason-${item.key}`}>Kurzer Grund</label><textarea id={`reason-${item.key}`} rows="2" required minlength="5" bind:value={reason} aria-describedby={error ? `error-${item.key}` : undefined}></textarea></div>
          {#if error}<p class="field-error" id={`error-${item.key}`} role="alert">{error}</p>{/if}
          <div class="ways"><button class="btn primary" type="submit" disabled={busy}>{busy ? 'Wird gespeichert …' : 'Zurückstellen'}</button><button class="btn" type="button" disabled={busy} onclick={() => editing = ''}>Abbrechen</button></div>
        </form>{/if}
      </li>{/each}</ul>
      <div class="more">{#if items.length > FEW}<button type="button" class="btn small" aria-expanded={all} onclick={() => wide = all ? wide.filter(title => title !== group.title) : [...wide, group.title]}>{all ? 'Weniger zeigen' : `Alle ${items.length} zeigen`}</button>{/if}
        {#if canWrite && items.some(item => item.hint?.id && item.hint.version)}<button type="button" class="btn ghost small later" aria-pressed={putting === group.title} onclick={() => { putting = putting === group.title ? '' : group.title; editing = ''; }}>{putting === group.title ? 'Fertig' : 'Etwas zurückstellen'}</button>{/if}</div>
    </section>
  {/each}
</section>

{#if timeRows.length || waiting.length}<section aria-label="Arbeitszeiten">
  <h2>{time.text}</h2>
  <p class="basis">{period?.from && period?.to ? `${dayText(String(period.from))} bis ${dayText(String(period.to))}. ` : ''}Gezählt werden eingereichte und freigegebene Tage und bestätigte Abwesenheiten. Ein fehlender Tag zählt nicht als null Stunden.{time.unclear ? ` An ${time.unclear === 1 ? 'einem Tag' : `${time.unclear} Tagen`} fehlt ein Arbeitszeitmodell oder der Kalender.` : ''}</p>
  {#if time.expected}<div class="meter" role="img" aria-label={`${time.reported} von ${time.expected} Arbeitstagen abgegeben`}><i style:width={`${time.reported / time.expected * 100}%`}></i></div>{/if}
  {#if waiting.length}<ul class="waiting">{#each waiting as text}<li>{text}</li>{/each}</ul>{/if}
  {#if approves}<p class="ways"><a class="text-link" href="/time?tab=review">Zeiten prüfen<Icon name="arrow" size={16}/></a></p>{/if}
  {#if timeRows.length}<details class="all"><summary>Tag für Tag</summary><div class="table-scroll" use:scrollRegion={'Arbeitszeiten je Tag'}><table class="data-table"><caption class="sr-only">Erwartete und abgegebene Arbeitstage</caption><thead><tr><th scope="col">Tag</th><th scope="col" class="number">Erwartet</th><th scope="col" class="number">Abgegeben</th><th scope="col">Grundlage</th></tr></thead><tbody>{#each timeRows as row}<tr><td class="date">{dayText(String(row.day).slice(0, 10))}</td><td class="number">{words(row.expected_days) || 'Offen'}</td><td class="number">{words(row.reported_days) || 'Offen'}</td><td>{Number(row.missing_basis) > 0 ? `${row.missing_basis} ohne Arbeitszeitmodell oder Kalender` : 'Vollständig'}</td></tr>{/each}</tbody></table></div></details>{/if}
</section>{/if}

{#if definitions.length}<details class="rules"><summary>So wird gerechnet</summary><dl>{#each definitions as definition (definition.key || definition.metric_key || definition.name)}<div>
  <dt>{everyday[definition.key] ?? definition.name ?? definition.label ?? definition.key}</dt><dd>{definition.description || definition.definition}{#if definition.href} <a href={sourceHref(data, definition.href)}>Belege<span class="sr-only"> zu {everyday[definition.key] ?? definition.name}</span></a>{/if}<small>{technical(definition)}</small></dd>
</div>{/each}</dl></details>{/if}

<style>
  section + section:not(.topic) { margin-top: 56px; }
  h2 { max-width: 32em; font-size: clamp(1.375rem, 1.1rem + 1.1vw, 1.875rem); line-height: 1.22; text-wrap: balance; }
  .basis { max-width: 68ch; margin-top: 10px; color: var(--muted); } .said:empty { display: none; } .said { margin-top: 12px; font-weight: 550; }
  .topic { display: grid; grid-template-columns: minmax(220px, 1fr) minmax(0, 1.9fr); gap: 4px 48px; margin-top: 26px; padding-top: 20px; border-top: 1px solid var(--line); } .topic ul { margin: -8px 0 0; padding: 0; list-style: none; }
  .cause h3 { font-size: 1.0625rem; } .cause p { margin-top: 4px; color: var(--muted); }
  li + li { border-top: 1px solid var(--line-soft); } .row { display: flex; align-items: center; gap: 6px; min-height: 56px; padding: 6px 0; } .row .btn { flex: none; white-space: nowrap; }
  .name { display: grid; flex: 1; min-width: 0; overflow-wrap: anywhere; } small { color: var(--muted); font-size: var(--type-note); } .answered .name { opacity: .8; }
  .row .go { padding-inline: 12px; margin-inline-end: -12px; color: var(--forest); font-weight: 600; } .later { color: var(--muted); }
  .more { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; grid-column: 2; margin-top: 8px; }
  form { display: grid; gap: 14px; padding: 6px 0 20px; } fieldset { margin: 0; padding: 0; border: 0; } legend { margin-bottom: 8px; padding: 0; font-weight: 550; }
  .choices { display: flex; flex-wrap: wrap; gap: 6px; } .choices label { position: relative; } .choices input { position: absolute; inset: 0; opacity: 0; cursor: pointer; } .choices span { display: flex; align-items: center; min-height: 44px; padding: 4px 14px; border-radius: var(--radius-control); box-shadow: inset 0 0 0 1px var(--line); }
  .choices input:checked + span { background: var(--well); box-shadow: var(--pressed), inset 0 0 0 1px var(--field-edge); font-weight: 600; } .choices input:focus-visible + span { outline: 3px solid var(--forest); outline-offset: 2px; }
  .ways { display: flex; flex-wrap: wrap; gap: 8px 22px; margin-top: 4px; } p.ways { margin-top: 14px; }
  .meter { max-width: 520px; height: 14px; margin-top: 18px; border-radius: var(--radius-mark); background: var(--well); box-shadow: var(--pressed), inset 0 0 0 1px var(--line); overflow: hidden; } .meter i { display: block; height: 100%; background: var(--forest); }
  .waiting { display: grid; gap: 4px; margin: 14px 0 0; padding: 0; list-style: none; color: var(--warning); font-weight: 550; } .waiting li + li { border: 0; }
  details { margin-top: 20px; } details .data-table { max-width: 760px; } details:is(.rules, .all):is(.rules, .all):is(.rules, .all) > summary { padding-inline: 0; } .rules { margin-top: 56px; }
  .rules dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); gap: 24px 48px; margin: 6px 0 20px; } .rules dt { color: var(--ink); font-weight: 600; } .rules dd { margin: 2px 0 0; color: var(--muted); overflow-wrap: anywhere; } .rules small { display: block; margin-top: 4px; }
  @media (max-width: 860px) { .topic { grid-template-columns: minmax(0, 1fr); } .topic ul { margin-top: 2px; } .more { grid-column: 1; } }
</style>
