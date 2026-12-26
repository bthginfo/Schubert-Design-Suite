<script lang="ts">
  import type {Row} from '#lib/client/types.ts';
  import {absenceOn, axisFor, breakable, DAY, fullDay, firstGap, lengthText, minutesBetween, openingAt, plannedMinutes, slotOf, stack, stretchOn, timeText, type Absence} from '#lib/client/dispatch-board.ts';
  import Icon from '../Icon.svelte';
  import ShiftBlock from './ShiftBlock.svelte';
  type Person = {id: string; name: string; team: string | null};
  type Fresh = {day: string; employeeId: string; from: number; to: number};
  /** One lane per person. A day shows hours, a week shows days; what is free stays visible as open groove. */
  let {mode, days, today, now = null, people, assignments, contexts, pictures = {}, absences, axis, held = '', blocked = false, saving, holidays, help, onday, oncreate, onassign, ongrab, onstretch, onkey}: {
    mode: 'day' | 'week'; days: string[]; today: string; now?: number | null; people: Person[]; assignments: Row[]; contexts: Map<string, Row>; pictures?: Record<string, any>; absences: Absence[];
    axis: ReturnType<typeof axisFor>; held?: string; blocked?: boolean; saving: Record<string, boolean>; holidays: Map<string, string>; help: string;
    onday: (day: string) => void; oncreate?: (context: Fresh) => void; onassign: (assignment: Row) => void;
    ongrab: (event: PointerEvent, assignment: Row) => void; onstretch: (event: PointerEvent, assignment: Row) => void; onkey: (event: KeyboardEvent, assignment: Row) => void;
  } = $props();
  const day = $derived(days[0]!);
  const span = $derived(axis.to - axis.from);
  const share = (minutes: number) => (Math.min(axis.to, Math.max(axis.from, minutes)) - axis.from) / span * 100;
  const clock = $derived(mode === 'day' && now !== null && now >= axis.from && now <= axis.to ? now : null);
  const states: Record<string, string> = {draft: 'Entwurf'};
  const byPerson = $derived.by(() => {
    const found = new Map<string, Row[]>();
    for (const item of assignments) { const own = found.get(item.employee_id); if (own) own.push(item); else found.set(item.employee_id, [item]); }
    return found;
  });
  const start = $derived({day: days[0]!, minutes: 0});
  const lanes = $derived(people.map(person => {
    const own = byPerson.get(person.id) ?? [];
    if (mode === 'day') {
      const items = own.flatMap(assignment => { const stretch = stretchOn(day, assignment); return stretch ? [{id: String(assignment.id), assignment, ...stretch}] : []; });
      return {person, own, items: items.map(item => ({...item, column: 0, columns: 1})), ...stack(items)};
    }
    const items = own.flatMap(assignment => {
      const at = days.map(item => !!stretchOn(item, assignment)), column = at.indexOf(true), slot = slotOf(assignment);
      return column < 0 ? [] : [{id: String(assignment.id), assignment, column, columns: at.lastIndexOf(true) - column + 1, from: minutesBetween(start, slot.start), to: minutesBetween(start, slot.end), before: false, after: false}];
    });
    return {person, own, items: items.sort((a, b) => a.from - b.from), ...stack(items)};
  }));
  const teams = $derived.by(() => {
    const found: {name: string; lanes: typeof lanes}[] = [];
    for (const lane of lanes) { const name = lane.person.team ?? ''; if (found.at(-1)?.name === name) found.at(-1)!.lanes.push(lane); else found.push({name, lanes: [lane]}); }
    return found;
  });
  /** An empty weekend needs less room than the days people work on. */
  const columns = $derived(days.map((item, index) => index > 4 && !assignments.some(entry => stretchOn(item, entry)) ? 'minmax(0, .5fr)' : 'minmax(0, 1fr)').join(' '));
  const weekday = new Intl.DateTimeFormat('de-DE', {weekday: 'short', timeZone: 'UTC'});
  const count = (item: string) => assignments.filter(entry => entry.status !== 'cancelled' && stretchOn(item, entry)).length;
  const single = (own: Row[]) => own.every(item => { const slot = slotOf(item); return minutesBetween(slot.start, slot.end) <= DAY / 2; });
  const load = (own: Row[]) => !own.length ? 'Ohne Einsatz' : `${own.length} ${own.length === 1 ? 'Einsatz' : 'Einsätze'}${single(own) ? ', ' + lengthText(plannedMinutes(days, own)) : ''}`;
  function when(item: (typeof lanes)[number]['items'][number]) {
    const slot = slotOf(item.assignment);
    if (mode === 'day') return item.before || item.after ? `${item.before ? 'seit ' + weekday.format(new Date(slot.start.day + 'T12:00:00Z')) : brief(item.from)} bis ${item.after ? weekday.format(new Date(slot.end.day + 'T12:00:00Z')) : brief(item.to)}` : `${brief(item.from)}–${brief(item.to)}`;
    return item.columns > 1 ? `${brief(slot.start.minutes)} Uhr bis ${weekday.format(new Date(slot.end.day + 'T12:00:00Z'))}, ${brief(slot.end.minutes)} Uhr` : `${brief(slot.start.minutes)}–${brief(slot.end.minutes || DAY)}`;
  }
  /** „9“ and „9:30“: a lane has room for the hour, not for zeros. The exact times stand in the dialog and while moving. */
  const brief = (minutes: number) => minutes % 60 ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}` : String(minutes / 60);
  const band = (item: (typeof lanes)[number]['items'][number]) => { const slot = slotOf(item.assignment), from = share(slot.start.minutes), to = share(slot.end.minutes || DAY); return {left: from, width: Math.max(3, to - from)}; };
  // A mouse over an open stretch of a lane sees what a click would start there. The plus in the lane does the same without aiming.
  let hint = $state.raw<{person: string; from: number; to: number} | null>(null);
  function point(event: PointerEvent, person: string) {
    if (!oncreate || held || event.target !== event.currentTarget || event.pointerType !== 'mouse') { hint = null; return; }
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect(), open = openingAt(day, person, axis.from + (event.clientX - box.left) / box.width * span, assignments, axis);
    if (!open) hint = null; else if (hint?.person !== person || hint.from !== open.from || hint.to !== open.to) hint = {person, ...open};
  }
  /** Two hours in the first gap of the day, wherever nobody has pointed at an exact time. */
  function propose(on: string, person: string) { const start = firstGap(on, person, 120, assignments).minutes; oncreate?.({day: on, employeeId: person, from: start, to: start + 120}); }
</script>

<div class="frame"><div class="lanes" class:week={mode === 'week'} style:--columns={mode === 'week' ? columns : undefined} style:--hours={span / 60}>
  <div class="axis">
    <span class="corner"></span>
    {#if mode === 'day'}
      <div class="hours" aria-hidden="true">{#each axis.hours as hour}<span style:left={`${share(hour * 60)}%`}>{hour}</span>{/each}{#if clock !== null}<b style:left={`${share(clock)}%`}>{timeText(clock)}</b>{/if}</div>
    {:else}
      <div class="day-heads">{#each days as item, index}<button class="calendar-day day-head" class:today={item === today} class:weekend={index > 4} type="button" aria-label={`${fullDay(item)}${item === today ? ', heute' : ''}, ${count(item)} ${count(item) === 1 ? 'Einsatz' : 'Einsätze'}. Tag öffnen`} onclick={() => onday(item)}>
        <span class="name">{weekday.format(new Date(item + 'T12:00:00Z'))}</span><span class="date">{Number(item.slice(-2))}</span>{#if holidays.has(item)}<span class="holiday">{breakable(holidays.get(item))}</span>{/if}
      </button>{/each}</div>
    {/if}
  </div>
  {#if mode === 'week' && days.includes(today)}<div class="shaft" aria-hidden="true"><i style:grid-column={days.indexOf(today) + 1}></i></div>{/if}
  {#if clock !== null}<div class="now" style:--at={share(clock) / 100} aria-hidden="true"></div>{/if}
  {#each teams as team (team.name)}
    {#if team.name || teams.length > 1}<h3 class="team">{team.name || 'Ohne Team'}</h3>{/if}
    {#each team.lanes as {person, own, items, line, lines, overlaps} (person.id)}
      {@const away = mode === 'day' ? absenceOn(day, person.id, absences) : null}
      <section class="lane" class:empty={!items.length} aria-label={`${person.name}, ${load(own)}${away ? away.status === 'approved' ? ', abwesend' : ', Abwesenheit beantragt' : ''}`}>
        <header class="who"><h4>{person.name}</h4><p>{load(own)}</p>{#if oncreate}<button class="add" type="button" aria-label={`Einsatz für ${person.name} anlegen`} title="Einsatz anlegen" onclick={() => propose(days.includes(today) ? today : day, person.id)}><Icon name="plus" size={18}/></button>{/if}</header>
        {#if mode === 'day'}
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
          <ul class="track" data-person={person.id} style:--lines={lines} onpointermove={event => point(event, person.id)} onpointerleave={() => hint = null} onclick={event => { if (event.target === event.currentTarget && hint?.person === person.id) oncreate?.({day, employeeId: person.id, from: hint.from, to: hint.to}); }}>
            {#if away}<li class="away" class:asked={away.status !== 'approved'}><span lang="de">{away.status === 'approved' ? 'Abwesend' : 'Abwesenheit beantragt'}</span></li>{/if}
            {#if hint?.person === person.id && !held}<li class="hint" aria-hidden="true" style:left={`${share(hint.from)}%`} style:width={`${share(hint.to) - share(hint.from)}%`}>{brief(hint.from)}–{brief(hint.to)}</li>{/if}
            {#each items as item (item.id)}<li class="place" style:left={`${share(item.from)}%`} style:width={`${share(item.to) - share(item.from)}%`} style:--line={line.get(item.id)}>
              <ShiftBlock assignment={item.assignment} context={contexts.get(item.id)} picture={pictures[contexts.get(item.id)?.plan_id]} time={when(item)} from={item.before ? '' : brief(slotOf(item.assignment).start.minutes)} state={states[item.assignment.status]} overlap={overlaps.has(item.id)} held={held === item.id} blocked={held === item.id && blocked} saving={!!saving[item.id]} resizable={!item.after} {help} {onassign} {ongrab} {onstretch} {onkey}/>
            </li>{/each}
          </ul>
        {:else}
          <div class="days" data-person={person.id}>
            {#each days as item, index}{@const gone = absenceOn(item, person.id, absences)}<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions --><span class="cell" class:off={index > 4 || holidays.has(item)} style:grid-column={index + 1} title={gone ? gone.status === 'approved' ? 'Abwesend' : 'Abwesenheit beantragt' : undefined} onclick={() => propose(item, person.id)}>{#if gone}<span class="away" class:asked={gone.status !== 'approved'}><span>{gone.status === 'approved' ? 'Abwesend' : 'Beantragt'}</span></span>{/if}</span>{/each}
            <ul>{#each items as item (item.id)}<li style:grid-column={`${item.column + 1} / span ${item.columns}`}>
              <ShiftBlock assignment={item.assignment} context={contexts.get(item.id)} picture={pictures[contexts.get(item.id)?.plan_id]} time={when(item)} from={item.before ? '' : brief(slotOf(item.assignment).start.minutes)} state={states[item.assignment.status]} overlap={overlaps.has(item.id)} held={held === item.id} blocked={held === item.id && blocked} saving={!!saving[item.id]} band={item.columns === 1 ? band(item) : undefined} {help} {onassign} {ongrab} {onstretch} {onkey}/>
            </li>{/each}</ul>
          </div>
        {/if}
      </section>
    {/each}
  {/each}
</div></div>

<style>
  .frame { container: board / inline-size; min-width: 0; }
  .lanes { --who: 184px; --groove: var(--surface-raised); --lit: color-mix(in srgb, var(--surface-raised) 72%, var(--canvas)); position: relative; isolation: isolate; min-width: 0; }
  .axis { position: sticky; top: var(--topbar); z-index: 5; display: grid; grid-template-columns: var(--who) minmax(0, 1fr); background: var(--canvas); }
  .hours { position: relative; height: 34px; color: var(--muted); font-size: var(--type-note); font-variant-numeric: tabular-nums; }
  .hours span { position: absolute; bottom: 7px; transform: translateX(-50%); }
  .hours span:first-child { transform: none; }
  .hours span:last-child { transform: translateX(-100%); }
  .day-heads, .days, .days ul, .shaft { display: grid; grid-template-columns: var(--columns); }
  .day-head { display: flex; flex-wrap: wrap; align-content: flex-start; align-items: baseline; gap: 0 7px; min-width: 0; min-height: 52px; padding: 10px 4px 8px 8px; border-radius: var(--radius-control); text-align: left; }
  .day-head .name { color: var(--muted); }
  .day-head .date { font-size: 1.25rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  .day-head.weekend .date { color: var(--muted); }
  .day-head.today .name { color: var(--forest); font-weight: 600; }
  .day-head.today { background: var(--lit); border-radius: var(--radius-control) var(--radius-control) 0 0; }
  .day-head.today .date { min-width: 34px; margin-block: -3px; padding: 3px 6px; border-radius: 17px; background: var(--forest); color: var(--on-accent); font-size: 1.125rem; text-align: center; }
  .holiday { flex: 1 1 100%; color: var(--muted); font-size: var(--type-note); line-height: 1.3; hyphens: manual; }
  /* The window lights the current day, from its name down through every lane. */
  .shaft { position: absolute; z-index: -1; inset: 0 0 0 var(--who); pointer-events: none; }
  .shaft i { border-radius: var(--radius-control); background: var(--lit); }
  .team { padding: 26px 0 12px; font-size: 1rem; font-weight: 600; }
  .lane { display: grid; grid-template-columns: var(--who) minmax(0, 1fr); align-items: stretch; margin-bottom: 8px; }
  .who { position: relative; display: grid; align-content: center; min-width: 0; padding: 6px 44px 6px 0; }
  .who h4 { margin: 0; font-size: 1rem; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
  .who p { font-size: var(--type-note); line-height: 1.35; font-variant-numeric: tabular-nums; }
  .add { position: absolute; inset: 0 2px 0 auto; margin-block: auto; display: grid; place-items: center; width: 40px; height: 44px; border-radius: var(--radius-control); color: var(--muted); }
  .track, .days ul { margin: 0; padding: 0; list-style: none; }
  .track, .days { user-select: none; -webkit-user-select: none; }
  /* The groove. Its hour marks are cut in, so an empty stretch reads as free time. */
  .track { position: relative; min-height: 54px; height: calc(var(--lines) * 104px + 6px); border-radius: var(--radius-control); background: repeating-linear-gradient(90deg, var(--line-soft) 0 1px, transparent 1px calc(100% / var(--hours))), var(--groove); cursor: copy; }
  .lane.empty .track { height: 54px; }
  .place { position: absolute; z-index: 2; top: calc(var(--line) * 104px + 4px); height: 104px; min-width: 44px; padding: 0 1px 6px 2px; }
  .days { position: relative; min-height: 54px; border-radius: var(--radius-control); background: var(--groove); }
  .cell { grid-row: 1; cursor: copy; }
  .cell + .cell { border-left: 1px solid var(--line-soft); }
  .cell.off { background: color-mix(in srgb, var(--wash) 46%, transparent); }
  .days ul { grid-column: 1 / -1; grid-row: 1; grid-auto-flow: row dense; align-content: start; gap: 4px 0; padding: 4px 0 5px; min-height: 54px; pointer-events: none; }
  .days li { min-width: 0; min-height: 88px; padding: 0 3px 0 4px; pointer-events: auto; }
  .away { display: flex; align-items: center; justify-content: center; border-radius: inherit; background: repeating-linear-gradient(-45deg, color-mix(in srgb, var(--ink) 13%, transparent) 0 4px, transparent 4px 10px); color: var(--muted); font-size: var(--type-note); pointer-events: none; }
  .away > span { padding: 1px 8px; border-radius: var(--radius-mark); background: var(--surface-raised); overflow-wrap: anywhere; text-align: center; line-height: 1.3; }
  .away.asked { background: none; }
  .away.asked > span { padding-inline: 0; background: none; }
  .track .away { position: absolute; inset: 0; justify-content: flex-start; padding-left: 14px; }
  .cell { container-type: inline-size; }
  .cell .away { height: 100%; align-items: flex-end; padding: 6px 4px; }
  /* Too narrow for the word: the pattern says it, the name appears on pointing and for screen readers. */
  @container (max-width: 78px) {
    .cell .away > span { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .cell .away.asked { background: repeating-linear-gradient(-45deg, color-mix(in srgb, var(--ink) 16%, transparent) 0 1px, transparent 1px 8px); }
  }
  .hint { position: absolute; inset-block: 5px; display: grid; place-content: start; padding: 6px 10px; border: 1.5px dashed var(--field-edge); border-radius: 10px; color: var(--muted); font-size: var(--type-note); pointer-events: none; font-variant-numeric: tabular-nums; }
  /* The present lies on the groove and under the work. */
  .now { position: absolute; z-index: 1; inset-block: 34px 0; left: calc(var(--who) + (100% - var(--who)) * var(--at)); width: 2px; margin-left: -1px; background: var(--bronze); pointer-events: none; }
  .hours b { position: absolute; bottom: 3px; transform: translateX(-50%); padding: 3px 7px; border-radius: var(--radius-mark); background: var(--canvas); color: var(--bronze); font-weight: 600; }
  @media (hover: hover) {
    .day-head:hover { background: color-mix(in srgb, var(--ink) 6%, transparent); }
    .add:hover { background: color-mix(in srgb, var(--ink) 8%, transparent); color: var(--ink); }
  }
  @container board (max-width: 1000px) { .lanes { --who: 148px; } }
  /* On a narrow board the name moves above its lane, so the lane keeps the width. */
  @container board (max-width: 820px) {
    .lanes { --who: 0px; }
    .lane { grid-template-columns: minmax(0, 1fr); margin-bottom: 10px; }
    .who { display: flex; align-items: center; gap: 0 10px; min-height: 44px; padding-block: 0; z-index: 2; background: var(--canvas); }
    .week .who { background: none; }
    .corner { display: none; }
    .axis { grid-template-columns: minmax(0, 1fr); }
    .add { inset: 0 0 0 auto; }
  }
</style>
