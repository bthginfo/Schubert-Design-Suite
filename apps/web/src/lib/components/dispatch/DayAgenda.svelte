<script lang="ts">
  import type {Row} from '#lib/client/types.ts';
  import {absenceOn, fullDay, movable, type Absence} from '#lib/client/dispatch-board.ts';
  import {calendarAgenda} from '#lib/client/calendar-agenda.ts';
  import Icon from '../Icon.svelte';
  import PlanImage from '../PlanImage.svelte';
  import Status from '../Status.svelte';
  /** One day in reading order: the working view on a phone and the detail beside the month. */
  let {day, today, named = true, holiday, assignments, contexts, pictures = {}, people, absences, busy, saving, onassign, oncreate}: {
    day: string; today: string; /** Whether the date still has to be said here. */ named?: boolean; holiday?: string; assignments: Row[]; contexts: Map<string, Row>; pictures?: Record<string, any>; people: Row[]; absences: Absence[]; busy: boolean; saving: Record<string, boolean>; onassign: (assignment: Row) => void; oncreate?: () => void;
  } = $props();
  const entries = $derived(calendarAgenda([day], assignments as (Row & {starts_at: string; ends_at: string})[]).get(day) ?? []);
  const live = $derived(entries.filter(({assignment}) => assignment.status !== 'cancelled'));
  const amount = $derived(live.length === 1 ? '1 Einsatz' : `${live.length} Einsätze`);
  const names = $derived(new Map(people.map(person => [person.id, person.name])));
  const away = $derived(people.filter(person => absenceOn(day, person.id, absences)?.status === 'approved'));
  const free = $derived(people.filter(person => !away.includes(person) && !live.some(({assignment}) => assignment.employee_id === person.id)));
  const list = (items: Row[]) => new Intl.ListFormat('de-DE').format([...items.slice(0, 6).map(item => String(item.name)), ...(items.length > 6 ? [`${items.length - 6} weitere`] : [])]);
</script>

<section class="day-agenda" aria-label="Einsätze am ausgewählten Tag">
  <header><div>{#if named}<h3>{day === today ? 'Heute, ' + fullDay(day).split(', ')[1] : fullDay(day)}</h3><p>{holiday ? holiday + '. ' : ''}{amount}</p>{:else}<h3>{amount}</h3>{#if holiday}<p>{holiday}</p>{/if}{/if}</div>
    {#if oncreate}<button class="btn small add" type="button" disabled={busy} aria-label="Einsatz für diesen Tag anlegen" onclick={oncreate}><Icon name="plus" size={18}/><span>Anlegen</span></button>{/if}</header>
  <ul>
    {#each entries as {assignment, timeLabel} (assignment.id)}{@const context = contexts.get(assignment.id)}
      <li class="entry" class:draft={assignment.status === 'draft'} class:cancelled={assignment.status === 'cancelled'} aria-busy={!!saving[assignment.id]}>
        <a href={`/dispatch/${assignment.id}`}>{#if pictures[context?.plan_id]}<PlanImage card={pictures[context?.plan_id]} size="s"/>{/if}<span class="lines"><span class="time">{timeLabel}</span><strong>{assignment.title || 'Einsatz'}</strong><span class="who">{names.get(assignment.employee_id) ?? 'Person nicht mehr aktiv'}{context?.place ? ', ' + context.place : ''}</span>{#if !['planned', 'confirmed'].includes(assignment.status)}<Status value={assignment.status}/>{/if}</span></a>
        {#if movable(assignment)}<button class="assign" type="button" disabled={!!saving[assignment.id]} aria-label={`„${assignment.title || 'Einsatz'}“ zuweisen`} onclick={() => onassign(assignment)}>Zuweisen</button>{/if}
      </li>
    {:else}<li class="none">Keine Einsätze für diese Auswahl. Daraus lässt sich keine freie Teamkapazität ableiten.</li>{/each}
  </ul>
  {#if away.length}<p class="rest"><strong>Abwesend</strong> {list(away)}</p>{/if}
  {#if free.length && people.length > 1}<p class="rest"><strong>Ohne Einsatz</strong> {list(free)}</p>{/if}
</section>

<style>
  .day-agenda { min-width: 0; }
  header { display: flex; align-items: center; justify-content: space-between; gap: 10px 16px; margin-bottom: 14px; }
  h3 { font-size: var(--type-section); font-weight: 650; letter-spacing: -.018em; }
  header p { margin-top: 2px; font-size: 1rem; }
  header .btn { flex: none; }
  ul { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; }
  .entry { position: relative; display: flex; align-items: center; gap: 12px; border-radius: var(--radius-panel); background: var(--surface-raised); }
  /* A short bar in the accent, as in a phone calendar: the appointment stands, a draft has none. */
  .entry::before { content: ''; position: absolute; inset: 16px auto 16px 14px; width: 4px; border-radius: 2px; background: var(--forest); }
  .entry a { display: flex; flex: 1; align-items: center; min-width: 0; gap: 14px; padding: 15px 10px 16px 30px; border-radius: var(--radius-panel); }
  .lines { display: grid; min-width: 0; gap: 1px; }
  .time { color: var(--muted); font-variant-numeric: tabular-nums; }
  .entry strong { font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; hyphens: auto; }
  .who { color: var(--muted); font-size: var(--type-note); overflow-wrap: anywhere; }
  .assign { flex: none; align-self: stretch; min-height: 44px; padding: 8px 18px; border-radius: var(--radius-panel); color: var(--forest); font-weight: 600; }
  .assign:disabled { opacity: .5; }
  .entry.draft { background: color-mix(in srgb, var(--surface-raised) 62%, var(--well)); box-shadow: none; outline: 1.5px dashed var(--field-edge); outline-offset: -1.5px; }
  .entry.draft::before, .entry.cancelled::before { background: transparent; }
  .entry.cancelled { background: transparent; box-shadow: inset 0 0 0 1px var(--line); }
  .entry.cancelled strong { color: var(--muted); text-decoration: line-through; }
  .entry[aria-busy=true] { opacity: .7; }
  .none { padding: 6px 0 10px; color: var(--muted); font-size: 1rem; line-height: 1.55; }
  .rest { margin-top: 14px; font-size: 1rem; line-height: 1.5; }
  .rest strong { display: block; color: var(--ink); font-size: var(--type-note); }
  @media (hover: hover) { .entry a:hover strong { color: var(--forest); } .assign:hover:not(:disabled) { background: color-mix(in srgb, var(--ink) 6%, transparent); } }
  /* On a phone the button shares the first line with the time, so the task keeps the full width. */
  @media (max-width: 760px) {
    header { margin-bottom: 14px; } .add { width: 44px; min-height: 44px; padding: 0; border-radius: 50%; } .add span { display: none; }
    h3 { font-size: 1.125rem; }
    .entry a { align-items: flex-start; padding: 15px 18px 16px 30px; }
    .entry a :global(.plan-image) { width: 64px; height: 48px; margin-top: 3px; }
    .entry .assign { position: absolute; top: 0; right: 0; align-self: auto; padding: 13px 18px; }
  }
</style>
