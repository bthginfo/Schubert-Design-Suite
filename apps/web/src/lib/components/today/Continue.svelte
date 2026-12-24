<script lang="ts">
  import {clockText, dayOf, dayWord, planStates} from '#lib/client/today.ts';
  import type {AppData, Row} from '#lib/client/types.ts';
  import RecordImage from '../ui/RecordImage.svelte';
  /** The plans someone worked on last, as pictures. `lead` opens the latest one large, for people whose day is drawing; `row` lays all four side by side. */
  let {data, plans, today, lead = false, row = false}: {data: AppData; plans: Row[]; today: string; lead?: boolean; row?: boolean} = $props();
  const edited = (value: string) => { const day = dayOf(value); return day === today ? `heute, ${clockText(value)} Uhr` : dayWord(day, today); };
  const waits = (state: string) => state === 'changed' || state === 'seen';
  const kind = (plan: Row) => plan.kind === 'memorial' ? 'memorial' as const : 'room_plan' as const;
</script>
{#snippet words(plan: Row)}<strong>{plan.name}</strong><span class="facts"><span class="state" class:waits={waits(plan.state)}>{planStates[plan.state] ?? 'In Arbeit'}</span><span class="edited">{edited(plan.updated_at)}</span></span>{/snippet}
<ul class:lead class:row>
  {#each plans.slice(0, 4) as plan, index (plan.id)}
    <li><a href={`/studio/${plan.id}`}>
      <span class="picture"><RecordImage {data} id={plan.id} slug="studio" size={lead && !index ? 'l' : 'm'} kind={kind(plan)}/></span>
      <span class="copy">{@render words(plan)}{#if lead && !index}<span class="btn primary large" aria-hidden="true">Weiterzeichnen</span>{/if}</span>
    </a></li>
  {/each}
</ul>
<style>
  ul { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 26px 24px; margin: 0; padding: 20px 0 0; list-style: none; }
  a { display: grid; gap: 11px; align-content: start; border-radius: var(--radius-control); }
  .picture { display: block; border-radius: var(--radius-control); box-shadow: var(--cast); transition: transform var(--move) var(--ease); }
  .copy { display: grid; justify-items: start; gap: 1px; min-width: 0; }
  strong { font-size: var(--type-card); font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
  .facts { display: flex; flex-wrap: wrap; gap: 0 14px; color: var(--muted); font-size: var(--type-note); }
  .state { color: var(--ink); }
  .state.waits { color: var(--warning); font-weight: 600; }
  @media (hover: hover) { a:hover .picture { transform: translateY(-3px); } a:hover strong { color: var(--forest); } }
  @media (prefers-reduced-motion: reduce) { .picture { transition: none; } a:hover .picture { transform: none; } }
  @media (min-width: 761px) {
    .row { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    /* The latest plan leads; the others stand beside it as a short column. */
    .lead { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); grid-template-rows: repeat(3, 1fr); gap: 20px 48px; }
    .lead li:first-child { grid-row: 1 / 4; }
    .lead li:first-child a { gap: 18px; }
    .lead li:first-child .copy { grid-template-columns: minmax(0, 1fr) auto; column-gap: 24px; width: 100%; }
    .lead li:first-child strong { font-family: var(--font-display); font-size: var(--type-record); font-stretch: 108%; font-weight: 620; line-height: 1.2; }
    .lead li:first-child .btn { grid-area: 1 / 2 / 3 / 3; align-self: center; }
    .lead li:not(:first-child) a { grid-template-columns: minmax(120px, 224px) minmax(0, 1fr); align-items: center; gap: 20px; }
    .lead li:not(:first-child) .facts { flex-direction: column; }
  }
  /* Beside the rail a tablet has no room for a second column: the latest plan stands on top, the others in one row below. */
  @media (min-width: 761px) and (max-width: 1100px) {
    .lead { grid-template-columns: repeat(3, minmax(0, 1fr)); grid-template-rows: none; gap: 26px 20px; }
    .lead li:first-child { grid-area: auto / 1 / auto / -1; }
    .lead li:first-child a { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); align-items: end; gap: 24px; }
    .lead li:first-child .copy { grid-template-columns: minmax(0, 1fr); }
    .lead li:first-child .btn { grid-area: auto; justify-self: start; margin-top: 14px; }
    .lead li:not(:first-child) a { grid-template-columns: minmax(0, 1fr); align-items: start; gap: 11px; }
  }
  /* One hand on the phone: the row slides sideways and the next picture already shows its edge. */
  @media (max-width: 760px) {
    ul { display: flex; gap: 14px; margin-inline: -16px; padding: 14px 16px 10px; overflow-x: auto; scroll-snap-type: x mandatory; scroll-padding-inline: 16px; scrollbar-width: none; }
    li { flex: 0 0 76%; scroll-snap-align: start; }
    .lead li { flex-basis: 86%; }
    .btn { width: 100%; margin-top: 10px; }
  }
</style>
