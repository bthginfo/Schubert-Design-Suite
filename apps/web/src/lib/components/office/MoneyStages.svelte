<script lang="ts">
  import {page} from '$app/state';
  import {currencyAmount} from '#lib/client/finance.ts';
  import {entryAmount, entryDay, stageText, stageView, type MoneyStage} from '#lib/client/money-view.ts';
  import Icon from '../Icon.svelte';
  /** Where the money stands: five sums, and for the chosen one the entries it is made of. */
  let {stages, today}: {stages: MoneyStage[]; today: string} = $props();
  /** What needs a step comes up first: overdue amounts, otherwise the first sum that has entries. */
  const start = $derived(stages.find(stage => stage.key === 'overdue' && stage.count) ?? stages.find(stage => stage.count) ?? stages[0]);
  let picked = $state(page.url.searchParams.get('geld') ?? '');
  const chosen = $derived(stages.find(stage => stage.key === picked) ?? start), view = $derived(chosen ? stageView(chosen) : null);
  const uid = $props.id();
  /** Arrow keys walk along the row, like in every other row of choices. */
  function walk(event: KeyboardEvent, index: number) {
    const to = event.key === 'ArrowRight' ? index + 1 : event.key === 'ArrowLeft' ? index - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? stages.length - 1 : -1;
    if (to < 0 || to >= stages.length) return; event.preventDefault(); picked = stages[to]!.key;
    (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>('[role=tab]')[to]?.focus();
  }
</script>

{#if chosen && view}<section class="money" aria-label="Wo das Geld steht">
  <div class="sums" role="tablist" aria-label="Summen" style:--parts={stages.length}>{#each stages as stage, index (stage.key)}{@const text = stageView(stage)}{@const on = stage.key === chosen.key}
    <button type="button" role="tab" id={`${uid}-${stage.key}`} aria-controls={`${uid}-list`} aria-selected={on} tabindex={on ? 0 : -1} class:late={stage.key === 'overdue' && stage.count > 0} onclick={() => picked = stage.key} onkeydown={event => walk(event, index)}>
      <span class="name">{text.name}</span>{' '}
      <strong>{#if stage.sums.length}{#each stage.sums as sum}<span>{currencyAmount(sum.amount, sum.currency)}</span>{/each}{:else}<span>{currencyAmount(0, 'EUR')}</span>{/if}</strong>{' '}
      <span class="note">{stageText(stage)}</span>
    </button>{/each}</div>

  <div class="behind" role="tabpanel" id={`${uid}-list`} aria-labelledby={`${uid}-${chosen.key}`}>
    <header><h2>{view.title}</h2><p>{view.source}</p></header>
    {#if chosen.entries.length}<ul>{#each chosen.entries as entry (entry.id)}{@const day = entryDay(chosen.key, entry, today)}<li><a href={`/${chosen.slug}/${entry.id}`}>
        <span class="what"><strong>{entry.party || entry.title || entry.number || 'Ohne Namen'}</strong><span>{[entry.number, entry.party ? entry.title : ''].filter(Boolean).join(', ')}</span></span>
        <span class="day" class:late={day.late}>{day.text}</span><span class="amount">{entryAmount(entry)}</span>
      </a></li>{/each}</ul>
    {:else}<p class="none">{view.empty}</p>{/if}
    <p class="doors">
      {#if chosen.count > chosen.entries.length}<a class="text-link" href={chosen.href}>{`Alle ${chosen.count} ansehen`}</a>{:else if chosen.count}<a class="text-link" href={chosen.href}>In der Liste öffnen</a>{/if}
      {#if chosen.beside?.count && view.beside}<a class="text-link" href={chosen.beside.href}>{view.beside(chosen.beside)}<Icon name="chevron" size={16}/></a>{/if}
    </p>
  </div>
</section>{/if}

<style>
  /* The row follows its own width: with the assistant beside it, the office has less room than the window suggests. */
  .money { container-type: inline-size; margin-bottom: 56px; }
  .sums { display: grid; grid-template-columns: repeat(var(--parts), minmax(0, 1fr)); gap: 4px; padding: 4px; border-radius: var(--radius-panel); background: var(--well); box-shadow: var(--pressed); }
  .sums button { display: grid; align-content: start; gap: 2px; min-width: 0; min-height: 124px; padding: 16px 18px 17px; border: 0; border-radius: var(--radius-control); background: none; color: var(--ink); font: inherit; text-align: left; cursor: pointer; }
  .name { font-weight: 600; } .sums strong { display: grid; font-family: var(--font-display); font-size: clamp(1.25rem, .6rem + 1.5cqi, 1.75rem); font-weight: 600; line-height: 1.25; font-variant-numeric: tabular-nums; white-space: nowrap; } .note { margin-top: 2px; color: var(--muted); font-size: var(--type-note); line-height: 1.4; }
  .sums [aria-selected='true'] { background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); } .sums .late strong { color: var(--danger); } .sums button:focus-visible { outline: 2px solid var(--forest); outline-offset: -3px; }
  .behind { padding: 28px 0 0; } header h2 { font-size: var(--type-section, 1.25rem); } header p { max-width: 70ch; margin-top: 3px; color: var(--muted); }
  ul { margin: 14px 0 0; padding: 0; border-top: 1px solid var(--line); list-style: none; } li { border-bottom: 1px solid var(--line-soft); }
  li a { display: grid; grid-template-columns: minmax(0, 1fr) minmax(130px, auto) 128px; align-items: center; gap: 4px 28px; min-height: 60px; margin-inline: -12px; padding: 8px 12px; border-radius: var(--radius-control); color: inherit; }
  .what { display: grid; min-width: 0; line-height: 1.45; overflow-wrap: anywhere; } .what strong { font-weight: 600; } .what > span { color: var(--muted); font-size: var(--type-note); } .day { color: var(--muted); text-align: right; } .day.late { color: var(--danger); font-weight: 600; } .amount { font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }
  .none { margin-top: 14px; padding: 18px 0; border-top: 1px solid var(--line); color: var(--muted); } .doors { display: flex; flex-wrap: wrap; gap: 0 28px; margin-top: 6px; } .doors .text-link { min-height: 44px; }
  @media (hover: hover) { .sums button:not([aria-selected='true']):hover { background: color-mix(in srgb, var(--surface-raised) 55%, transparent); } li a:hover { background: var(--accent-wash); } }
  @container (max-width: 1000px) { .sums button { padding-inline: 13px; } }
  @container (max-width: 900px) { .sums { grid-template-columns: repeat(6, minmax(0, 1fr)); } .sums button { grid-column: span 2; min-height: 104px; } .sums button:nth-child(n + 4) { grid-column: span 3; } .sums strong { font-size: 1.375rem; } }
  @media (max-width: 760px) { .money { margin-bottom: 40px; } }
  @container (max-width: 600px) { .sums { grid-template-columns: repeat(2, minmax(0, 1fr)); } .sums button, .sums button:nth-child(n + 4) { grid-column: auto; } .sums button:last-child:nth-child(odd) { grid-column: 1 / -1; min-height: 0; } li a { grid-template-columns: minmax(0, 1fr) auto; padding-block: 11px; } .day { grid-column: 1; grid-row: 2; text-align: left; } .amount { grid-column: 2; grid-row: 1; align-self: start; } }
  @container (max-width: 320px) { .sums { grid-template-columns: minmax(0, 1fr); } .sums button { min-height: 0; } }
</style>
