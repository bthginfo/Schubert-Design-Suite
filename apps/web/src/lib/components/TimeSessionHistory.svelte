<script lang="ts">
  import type {AppData, Row} from '#lib/client/types.ts';
  import {businessDay, clockTime, sessionState} from '#lib/client/time-format.ts';
  import Icon from './Icon.svelte';
  import TimeSnapshot from './TimeSnapshot.svelte';
  /** What was recorded in the first place, and every request to change it. Nothing here ever disappears. */
  let {data, day, oncorrect}: {data: AppData; day: string; oncorrect: (session: Row) => void} = $props();
  const sessions = $derived((data.related?.time_sessions || []).filter(item => businessDay(item.started_at) === day).toReversed());
  const requests = $derived((data.related?.time_corrections || []).filter(item => item.session_id ? sessions.some(session => session.id === item.session_id) : businessDay(item.new_snapshot?.session?.started_at) === day));
  const words: Record<string, [string, string]> = {requested: ['Korrektur wird geprüft', 'warning'], approved: ['Korrektur freigegeben', 'success'], rejected: ['Korrektur abgelehnt', 'danger'], cancelled: ['Korrektur zurückgezogen', 'neutral']};
  const original = (session: Row) => ({session, segments: (data.related?.time_segments || []).filter(item => item.time_session_id === session.id), allocations: (data.related?.time_allocations || []).filter(item => item.time_session_id === session.id)});
</script>
{#each requests as item (item.id)}
  <details class="request"><summary><span class="status {words[item.status]?.[1] ?? 'neutral'}"><span class="status-dot"></span>{words[item.status]?.[0] ?? 'Korrektur'}</span><span class="why">{item.reason}</span><Icon name="down" size={18}/></summary>
    <div class="inside">{#if item.status === 'requested'}<p>Bis zur Entscheidung gilt die bisherige Zeit.</p>{/if}{#if item.decision_note}<p>Antwort: {item.decision_note}</p>{/if}<TimeSnapshot snapshot={{...item.new_snapshot, reason: ''}} {data}/></div></details>
{/each}
{#if sessions.length}
  <details><summary><span>Ursprüngliche Aufzeichnung</span><Icon name="down" size={18}/></summary>
    <div class="inside">{#each sessions as session (session.id)}{@const state = sessionState(session)}
      <article><header><h3>{clockTime(session.started_at, day)} bis {session.ended_at ? clockTime(session.ended_at, day) : 'jetzt'}</h3><span class="status {state.tone}"><span class="status-dot"></span>{state.text}</span><button class="btn small" type="button" disabled={!session.ended_at || session.status === 'submitted'} onclick={() => oncorrect(session)}><Icon name="edit" size={16}/>Korrektur beantragen</button></header>
        {#if session.status === 'submitted'}<p>Dieser Tag wird gerade geprüft. Für eine Änderung muss ihn die prüfende Person zuerst zurückgeben.</p>{/if}
        <TimeSnapshot snapshot={original(session)} {data}/></article>
    {/each}</div></details>
{/if}
<style>
  details { border-top: 1px solid var(--line-soft); }
  details:last-child { border-bottom: 1px solid var(--line-soft); }
  summary { display: flex; align-items: center; gap: 6px 18px; min-height: 52px; color: var(--muted); cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  summary > span:first-child { flex: none; }
  summary::after { content: none; }
  summary > :global(svg) { flex: none; margin-left: auto; transition: rotate var(--move-fast) var(--ease); }
  details[open] > summary > :global(svg) { rotate: 180deg; }
  .why { min-width: 0; color: var(--ink); overflow-wrap: anywhere; }
  .inside { display: grid; gap: 22px; padding: 4px 0 22px; }
  .request .inside { gap: 8px; }
  article header { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; margin-bottom: 8px; }
  article header .btn { margin-left: auto; }
  article > p { margin-bottom: 8px; }
  h3 { font-variant-numeric: tabular-nums; }
  @media (max-width: 460px) { article header .btn { width: 100%; } }
</style>
