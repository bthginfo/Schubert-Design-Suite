<script lang="ts">
  import {clockText, dayOf, dayWord, phaseOf, type Visit} from '#lib/client/today.ts';
  import type {AppData} from '#lib/client/types.ts';
  import RecordImage from '../ui/RecordImage.svelte';
  /** The day in three stretches: what is going on lies on top as one sheet, what comes next follows, what is over is a single line. */
  let {data, visits, now, today}: {data: AppData; visits: Visit[]; now: number; today: string} = $props();
  const phases = $derived(Map.groupBy(visits, visit => phaseOf(visit, now)));
  const running = $derived(phases.get('now') ?? []), next = $derived(phases.get('next') ?? []), past = $derived(phases.get('past') ?? []);
  /** A visit over several days names the day it began or ends on, short enough for the column: „gestern“, „22.12.“ */
  const edge = (moment: string) => { const day = dayOf(moment), word = dayWord(day, today); return day === today ? clockText(moment) : /^(gestern|morgen)$/.test(word) ? word : `${day.slice(8, 10)}.${day.slice(5, 7)}.`; };
  const from = (visit: Visit) => edge(visit.starts_at), to = (visit: Visit) => edge(visit.ends_at);
  const about = (visit: Visit) => [visit.employee_name, visit.place].filter(Boolean).join(', ');
</script>
{#snippet row(visit: Visit)}
  <li><a href={`/assignments/${visit.id}`}>
    <span class="time"><strong>{from(visit)}</strong><span class="sr-only">bis</span><span>{to(visit)}</span></span>
    <span class="copy"><strong>{visit.title || 'Einsatz'}</strong>{#if about(visit)}<span>{about(visit)}</span>{/if}{#if visit.status === 'draft'}<span class="draft">Noch nicht bestätigt</span>{/if}</span>
    {#if data.pictures?.[visit.id]}<RecordImage {data} id={visit.id} slug="dispatch" size="s"/>{/if}
  </a></li>
{/snippet}
{#if running.length}<div class="running"><h3>Jetzt, {clockText(now)} Uhr</h3><ul>{#each running as visit (visit.id)}{@render row(visit)}{/each}</ul></div>{/if}
{#if next.length}<div class="next"><h3>{running.length ? 'Danach' : `Ab ${from(next[0]!)} Uhr`}</h3><ul>{#each next as visit (visit.id)}{@render row(visit)}{/each}</ul></div>{/if}
{#if past.length}<p class="past">Schon beendet: {#each past as visit, index (visit.id)}{index ? ', ' : ''}<a href={`/assignments/${visit.id}`}>{visit.title || 'Einsatz'}</a>{/each}</p>{/if}
<style>
  h3 { padding-bottom: 4px; font-size: var(--type-note); letter-spacing: 0; }
  ul { margin: 0; padding: 0; list-style: none; }
  li + li { border-top: 1px solid var(--line-soft); }
  a { display: grid; grid-template-columns: 48px minmax(0, 1fr) auto; align-items: center; gap: 16px; min-height: 62px; padding: 9px 0; }
  .running, .next { margin-inline: -18px; padding: 14px 18px 4px; }
  /* What is under way is the one sheet that lies on the bench. */
  .running { margin-top: 16px; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--bevel), var(--cast); }
  .running h3 { color: var(--forest); }
  .next h3 { color: var(--muted); }
  .next { padding-top: 20px; }
  .time { align-self: start; display: grid; justify-items: end; padding-top: 1px; color: var(--muted); font-size: var(--type-note); font-variant-numeric: tabular-nums; line-height: 1.4; }
  .time strong { color: var(--ink); font-size: 1rem; line-height: 1.35; }
  .copy { display: grid; gap: 1px; min-width: 0; }
  .copy strong { font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
  .copy > span { color: var(--muted); font-size: var(--type-note); line-height: 1.4; overflow-wrap: anywhere; }
  .copy > .draft { color: var(--warning); font-weight: 600; }
  .past { margin-top: 10px; padding-top: 14px; border-top: 1px solid var(--line-soft); font-size: var(--type-note); }
  .past a { display: inline; padding: 0; text-decoration: underline; text-decoration-color: var(--line); }
  @media (hover: hover) { li a:hover strong, .past a:hover { color: var(--forest); } }
  @media (max-width: 760px) { a { gap: 12px; } .running, .next { margin-inline: -8px; padding-inline: 12px; } }
</style>
