<script lang="ts">
  import {refreshAll} from '$app/navigation';
  import {jobAgain} from '@schubert/contracts';
  import {command, permitted, RequestError} from '#lib/client/api.ts';
  import {lateCommands} from '#lib/client/late-command.svelte.ts';
  import {urgencyNames, type QueueRow} from '#lib/client/today.ts';
  import type {AppData} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  import {initialsOf} from '../ui/RecordImage.svelte';
  import Tick from '../ui/Tick.svelte';
  /** What waits for this person. Every line says why it is there and leads straight to it; a task can be ticked off right here. */
  let {data, rows, empty = 'Nichts wartet auf Sie.', headings = true}: {data: AppData; rows: QueueRow[]; empty?: string; headings?: boolean} = $props();
  const symbols: Record<string, string> = {quotes: 'file', inquiries: 'chat', 'supplier-invoices': 'file', invoices: 'file', receivables: 'clock', payments: 'money', time: 'clock'};
  const groups = $derived([...Map.groupBy(rows, row => row.urgency)]);
  const mayTick = $derived(permitted(data, 'tasks'));
  let starting = $state(''), problem = $state<{key: string; text: string} | null>(null);
  const startable = (row: QueueRow) => ['failed', 'unavailable'].includes(row.task?.job?.status) && permitted(data, 'system');
  async function again(row: QueueRow) {
    if (starting) return;
    starting = row.key; problem = null;
    try { await command('system.job.retry', row.task!.job.id, {}, Number(row.task!.job.version)); await refreshAll(); }
    catch (cause) { problem = {key: row.key, text: cause instanceof RequestError ? cause.message : 'Das hat nicht geklappt. Bitte versuchen Sie es gleich noch einmal.'}; }
    finally { starting = ''; }
  }
  function tick(row: QueueRow, done: boolean) {
    if (!done) { if (lateCommands.offered?.key === row.key) lateCommands.undo(); return; }
    lateCommands.offer({key: row.key, label: `„${row.title}“ erledigt.`, name: 'communication.task.done', id: row.task!.id, version: Number(row.task!.version), done: () => refreshAll()});
  }
</script>
{#if rows.length}
  {#each groups as [urgency, items] (urgency)}
    {#if headings && groups.length > 1 && rows.length > 4}<h3 class={urgency}>{urgencyNames[urgency]}</h3>{/if}
    <ul>
      {#each items as row (row.key)}{@const done = lateCommands.settled.has(row.key)}
        <li class:done>
          {#if row.task && mayTick}<Tick checked={done} label={`„${row.title}“ erledigen`} onchange={next => tick(row, next)}/>
          {:else if row.people.length}<span class="people" aria-hidden="true">{#each row.people.slice(0, 3) as person}<span>{initialsOf(person)}</span>{/each}</span>
          {:else}<span class="symbol"><Icon name={symbols[row.slug] ?? 'check'} size={20}/></span>{/if}
          <a href={row.href}>
            <span class="copy"><strong>{row.title}</strong>{#if problem?.key === row.key}<span class="note failed" role="alert">{problem.text}</span>{:else if row.note}<span class="note">{row.note}</span>{/if}</span>
            {#if row.when}<span class="when {row.urgency}">{row.when}</span>{/if}
            {#if !row.task}<span class="look" aria-hidden="true">Ansehen</span>{/if}
          </a>
          {#if startable(row)}<button class="btn small again" type="button" disabled={!!starting} onclick={() => again(row)}>{starting === row.key ? 'Wird gestartet' : jobAgain(row.task!.job.type)}</button>{/if}
        </li>
      {/each}
    </ul>
  {/each}
{:else}<p class="nothing">{empty}</p>{/if}
<style>
  ul { margin: 0; padding: 0; list-style: none; }
  h3 { padding: 18px 0 6px; color: var(--muted); font-size: var(--type-note); font-weight: 600; letter-spacing: 0; }
  h3.late { color: var(--danger); }
  li { position: relative; display: flex; align-items: center; gap: 14px; min-height: 68px; border-bottom: 1px solid var(--line-soft); }
  li a { display: flex; flex: 1; align-items: center; gap: 6px 18px; min-width: 0; min-height: 67px; padding: 10px 0; }
  li a::before { content: ''; position: absolute; inset: 0 -12px; z-index: -1; border-radius: var(--radius-control); }
  .copy { display: grid; flex: 1; gap: 1px; min-width: 0; }
  .copy strong { font-size: var(--type-card); font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
  .note { color: var(--muted); line-height: 1.4; overflow-wrap: anywhere; }
  .when { flex: none; color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .when.today { color: var(--warning); font-weight: 600; }
  .when.late { color: var(--danger); font-weight: 600; }
  .look { flex: none; padding: 8px 14px; border-radius: var(--radius-control); background: var(--surface-raised); box-shadow: var(--bevel), var(--contact), 0 0 0 1px light-dark(#1d1f1e1a, #ffffff14); font-weight: 600; }
  .note.failed { color: var(--danger); }
  .again { flex: none; min-height: 44px; }
  .symbol { display: grid; place-items: center; flex: none; width: 44px; height: 44px; color: var(--muted); }
  /* Several people in one line lean on each other like cards in a hand. */
  .people { display: flex; flex: none; justify-content: center; min-width: 44px; }
  .people span { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; background: var(--wash); box-shadow: 0 0 0 2px var(--canvas); color: var(--ink); font-size: var(--type-note); font-weight: 600; letter-spacing: -.02em; }
  .people span + span { margin-left: -3px; }
  .done strong { color: var(--muted); text-decoration: line-through; text-decoration-thickness: 1.5px; }
  .nothing { padding: 22px 0 6px; font-size: var(--type-card); }
  @media (hover: hover) { li:has(a:hover) a::before { background: color-mix(in srgb, var(--ink) 4%, transparent); } li a:hover .look { background: color-mix(in srgb, var(--surface-raised) 88%, var(--ink)); } }
  /* The button goes below the words instead of squeezing them. */
  @media (max-width: 760px) { li:has(> .again) { flex-wrap: wrap; } li:has(> .again) > a { flex-basis: calc(100% - 54px); min-height: 0; padding-bottom: 2px; } .again { margin: 6px 0 14px 54px; } }
  @media (max-width: 760px) { li { gap: 10px; } li a { flex-wrap: wrap; } .copy { flex-basis: 100%; } .look { display: none; } .when { order: 2; } }
</style>
