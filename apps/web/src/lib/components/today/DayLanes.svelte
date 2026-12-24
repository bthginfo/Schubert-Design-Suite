<script lang="ts">
  import {absenceOn, axisFor, stack, stretchOn, clockOf, timeText} from '#lib/client/dispatch-board.ts';
  import {counted, capital, phaseOf, type Visit} from '#lib/client/today.ts';
  import type {AppData, Row} from '#lib/client/types.ts';
  import DayPlan from './DayPlan.svelte';
  import RecordImage from '../ui/RecordImage.svelte';
  /** The day as lanes: one line per person, one block per visit, one line for the time it is now. Narrow windows read it by the clock. */
  let {data, visits, now, today, people, absences}: {data: AppData; visits: Visit[]; now: number; today: string; people: Row[]; absences: Row[]} = $props();
  const lanes = $derived(people.map(person => {
    const blocks = visits.filter(visit => visit.employee_id === person.id).flatMap(visit => { const stretch = stretchOn(today, visit); return stretch ? [{id: visit.id as string, visit, ...stretch}] : []; });
    return {person, blocks, ...stack(blocks), away: absenceOn(today, person.id, absences as never)};
  }));
  const busy = $derived(lanes.filter(lane => lane.blocks.length || lane.away?.status === 'approved'));
  const free = $derived(lanes.length - busy.length);
  const axis = $derived(axisFor(busy.flatMap(lane => lane.blocks), {from: 420, to: 1020}));
  const at = (minutes: number) => (minutes - axis.from) / (axis.to - axis.from) * 100;
  const present = $derived(clockOf(now)), nowAt = $derived(present.day === today && present.minutes > axis.from && present.minutes < axis.to ? at(present.minutes) : null);
</script>
<div class="wide">
  <div class="hours" aria-hidden="true">{#each axis.hours as hour}{#if nowAt === null || Math.abs(at(hour * 60) - nowAt) > 4.5}<span style:left="{at(hour * 60)}%">{hour}</span>{/if}{/each}</div>
  <ul>
    {#each busy as lane (lane.person.id)}
      <li>
        <span class="who"><strong>{lane.person.name}</strong>{#if lane.away?.status === 'approved'}<span>Abwesend</span>{:else if lane.person.team}<span>{lane.person.team}</span>{/if}</span>
        <div class="track" style:--lines={lane.lines} style:--hours={axis.hours.length - 1}>
          {#each lane.blocks as block (block.id)}{@const phase = phaseOf(block.visit, now)}
            <a class="block {phase}" class:draft={block.visit.status === 'draft'} href={`/assignments/${block.id}`} style:left="{at(block.from)}%" style:width="{at(block.to) - at(block.from)}%" style:--line={lane.line.get(block.id)}>
              {#if data.pictures?.[block.id]}<span class="picture"><RecordImage {data} id={block.id} slug="dispatch" size="s"/></span>{/if}
              <span class="copy"><strong>{block.visit.title || 'Einsatz'}</strong><span class="when">{timeText(block.from)} bis {timeText(block.to)}{block.visit.status === 'draft' ? ', noch offen' : ''}</span></span>
            </a>
          {/each}
        </div>
      </li>
    {/each}
  </ul>
  {#if nowAt !== null}<div class="now" aria-hidden="true"><i style:left="{nowAt}%"><b>{timeText(present.minutes)}</b></i></div>{/if}
</div>
<div class="narrow"><DayPlan {data} {visits} {now} {today}/></div>
{#if free}<p class="free">{capital(counted(free, 'eine Person ist', 'Personen sind'))} heute nicht eingeteilt. <a class="text-link" href="/dispatch">Einteilen</a></p>{/if}
<style>
  .wide { --who: 190px; position: relative; isolation: isolate; padding-top: 30px; }
  .hours { position: absolute; inset: 0 0 auto var(--who); height: 24px; color: var(--muted); font-size: var(--type-note); font-variant-numeric: tabular-nums; }
  .hours span { position: absolute; translate: -50%; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { display: grid; grid-template-columns: var(--who) minmax(0, 1fr); border-top: 1px solid var(--line-soft); }
  li:last-child { border-bottom: 1px solid var(--line-soft); }
  .who { display: grid; align-content: center; gap: 1px; min-width: 0; padding: 8px 16px 8px 0; }
  .who strong { overflow: hidden; font-weight: 600; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; }
  .who span { color: var(--muted); font-size: var(--type-note); }
  /* Full hours are scored into the bench. */
  .track { position: relative; height: calc(var(--lines) * 66px + 6px); background: repeating-linear-gradient(90deg, var(--line-soft) 0 1px, transparent 1px calc(100% / var(--hours))); }
  .block { position: absolute; z-index: 1; top: calc(var(--line) * 66px + 6px); display: flex; align-items: center; gap: 10px; min-width: 44px; height: 60px; padding: 6px 10px 6px 14px; overflow: hidden; border-radius: 6px; background: var(--surface-raised); box-shadow: inset 4px 0 0 var(--forest), var(--bevel), var(--contact); container-type: inline-size; }
  .copy { display: grid; min-width: 0; line-height: 1.35; }
  .copy strong { overflow: hidden; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
  .when { overflow: hidden; color: var(--muted); font-size: var(--type-note); font-variant-numeric: tabular-nums; text-overflow: ellipsis; white-space: nowrap; }
  .picture { display: none; }
  @container (min-width: 230px) { .picture { display: block; } }
  .block.past { background: color-mix(in srgb, var(--surface-raised) 55%, var(--canvas)); box-shadow: inset 4px 0 0 var(--field-edge), var(--bevel); }
  .block.past strong { color: var(--muted); }
  /* A draft is only chalked in until it is confirmed. */
  .block.draft { background: transparent; box-shadow: none; outline: 1.5px dashed var(--field-edge); outline-offset: -1.5px; }
  /* The line runs beneath the blocks, so it never crosses a name. */
  .now { position: absolute; inset: 0 0 0 var(--who); z-index: 0; pointer-events: none; }
  .now i { position: absolute; inset-block: 24px 0; width: 2px; margin-left: -1px; border-radius: 1px; background: var(--forest); }
  .now b { position: absolute; bottom: 100%; left: 50%; translate: -50%; padding: 1px 8px; border-radius: var(--radius-mark); background: var(--forest); color: var(--on-accent); font-size: var(--type-note); font-style: normal; font-variant-numeric: tabular-nums; font-weight: 600; }
  .narrow { display: none; }
  .free { margin-top: 14px; }
  @media (hover: hover) { .block:hover { background: color-mix(in srgb, var(--surface-raised) 90%, var(--ink)); } .block.draft:hover { background: color-mix(in srgb, var(--ink) 5%, transparent); } }
  @media (max-width: 1000px) { .wide { display: none; } .narrow { display: block; } }
</style>
