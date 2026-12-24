<script lang="ts">
  import type {Row} from '#lib/client/types.ts';
  import {absenceOn, breakable, stretchOn, type Absence} from '#lib/client/dispatch-board.ts';
  /** A quiet overview: how much is planned on which day. Details follow for the chosen day. */
  let {days, date, today, chosen, busy, assignments, absences, holidays, onchoose}: {days: string[]; date: string; today: string; chosen: string; busy: boolean; assignments: Row[]; absences: Absence[]; holidays: Map<string, string>; onchoose: (day: string) => void} = $props();
  const full = new Intl.DateTimeFormat('de-DE', {dateStyle: 'full', timeZone: 'UTC'}), short = new Intl.DateTimeFormat('de-DE', {weekday: 'short', timeZone: 'UTC'});
  const at = (day: string) => new Date(day + 'T12:00:00Z');
  const away = $derived([...new Set(absences.filter(item => item.status === 'approved').map(item => item.employee_id))]);
  const sheet = $derived(days.map(day => {
    const planned = assignments.filter(item => item.status !== 'cancelled' && stretchOn(day, item));
    return {day, planned, away: away.filter(person => absenceOn(day, person, absences)?.status === 'approved').length};
  }));
</script>

<div class="month">
  <div class="weekdays" aria-hidden="true">{#each days.slice(0, 7) as day}<span>{short.format(at(day))}</span>{/each}</div>
  {#each [0, 1, 2, 3, 4, 5] as week}<div class="week">{#each sheet.slice(week * 7, week * 7 + 7) as {day, planned, away}, index}
    <div class="calendar-day" class:outside={day.slice(0, 7) !== date.slice(0, 7)} class:chosen={chosen === day} class:today={day === today} class:off={index > 4 || holidays.has(day)}>
      <button class="day-heading" type="button" aria-label={`${full.format(at(day))}, ${planned.length} Einsätze`} aria-pressed={chosen === day} disabled={busy} onclick={() => onchoose(day)}>
        <span class="number">{Number(day.slice(-2))}</span>
        {#if planned.length}<span class="amount">{planned.length}</span>{/if}
        <span class="dots" aria-hidden="true">{#each planned.slice(0, 5) as item}<i class:draft={item.status === 'draft'}></i>{/each}{#if planned.length > 5}<i class="rest"></i>{/if}</span>
        {#if holidays.has(day)}<span class="extra">{breakable(holidays.get(day))}</span>{:else if away}<span class="extra">{away} abwesend</span>{/if}
      </button>
    </div>
  {/each}</div>{/each}
</div>

<style>
  .month { display: grid; gap: 6px; align-self: start; min-width: 0; }
  .weekdays, .week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
  .weekdays span { padding: 6px 10px 2px; color: var(--muted); font-size: var(--type-note); }
  /* Each week is one groove, like the lanes of the team. */
  .week { border-radius: var(--radius-control); background: color-mix(in srgb, var(--well) 62%, transparent); box-shadow: var(--pressed); }
  .calendar-day { min-width: 0; min-height: 96px; }
  .calendar-day + .calendar-day { border-left: 1px solid color-mix(in srgb, var(--ink) 11%, transparent); }
  .day-heading { display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto 1fr auto; align-items: start; width: 100%; height: 100%; padding: 9px 10px 10px; border-radius: var(--radius-control); text-align: left; }
  .number { font-family: var(--font-display); font-size: 1.125rem; font-weight: 600; line-height: 1.3; font-variant-numeric: tabular-nums; }
  .amount { color: var(--ink); font-weight: 600; line-height: 1.5; font-variant-numeric: tabular-nums; }
  .extra { grid-column: 1 / -1; grid-row: 2; margin-top: 3px; color: var(--muted); font-size: var(--type-note); line-height: 1.25; hyphens: manual; }
  .dots { grid-column: 1 / -1; grid-row: 3; align-self: end; display: flex; gap: 4px; min-height: 9px; margin-top: 6px; }
  .dots i { width: 9px; height: 9px; border-radius: 50%; background: var(--forest); }
  .dots i.draft { background: transparent; box-shadow: inset 0 0 0 1.75px var(--forest); }
  .dots i.rest { width: 16px; border-radius: 4px; }
  .off { background: color-mix(in srgb, var(--well) 70%, transparent); }
  .today { background: color-mix(in srgb, var(--surface-raised) 66%, transparent); }
  .outside .number, .outside .amount { color: var(--muted); font-weight: 400; }
  .outside .dots { opacity: .55; }
  .today .number { width: fit-content; color: var(--bronze); text-decoration: underline; text-decoration-thickness: 3px; text-underline-offset: 5px; }
  .chosen .day-heading { background: var(--surface-raised); box-shadow: var(--bevel), var(--contact), 0 0 0 2px var(--forest); }
  @media (hover: hover) { .calendar-day:not(.chosen) .day-heading:hover { background: color-mix(in srgb, var(--ink) 6%, transparent); } }
  @media (max-width: 760px) {
    .month { gap: 4px; margin-inline: -6px; }
    .weekdays span { padding: 4px 0; text-align: center; }
    .calendar-day { min-height: 60px; }
    .day-heading { grid-template-columns: 1fr; grid-template-rows: auto auto; justify-items: center; padding: 8px 2px; }
    .amount { position: absolute; clip-path: inset(50%); }
    .dots { grid-row: 2; gap: 2px; margin-top: 5px; }
    .dots i { width: 6px; height: 6px; }
    .dots i:nth-child(n + 4) { display: none; }
    .dots i.draft { box-shadow: inset 0 0 0 1.5px var(--forest); }
    .extra { display: none; }
    .today .number { width: auto; }
  }
</style>
