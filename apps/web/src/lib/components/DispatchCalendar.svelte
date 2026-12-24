<script lang="ts">
  import {onMount, tick} from 'svelte';
  import {page} from '$app/state';
  import {goto, refreshAll} from '$app/navigation';
  import {calendarPeriod, moveCalendarDate, type CalendarMode} from '@schubert/contracts';
  import type {Action, AppData, Row} from '#lib/client/types.ts';
  import {display, permitted} from '#lib/client/api.ts';
  import {actionDoneText} from '#lib/client/action-done.ts';
  import {axisFor, clockOf, firstGap, minutesBetween, moveSlot, nationalHolidays, obstacleFor, placeSlot, proposedLength, resizeSlot, sameSlot, shiftClock, slotOf, slotPayload, slotText, snap, STEP, stretchOn, type Slot} from '#lib/client/dispatch-board.ts';
  import {moveDraft, planWork} from '#lib/client/dispatch-commands.ts';
  import {command} from '#lib/client/api.ts';
  import {dragSurface, trackDrag, travel, type Point} from '#lib/client/track-drag.ts';
  import Icon from './Icon.svelte';
  import ReferencePicker from './ReferencePicker.svelte';
  import ActionDialog from './ActionDialog.svelte';
  import AssignDialog, {type Subject} from './dispatch/AssignDialog.svelte';
  import DayAgenda from './dispatch/DayAgenda.svelte';
  import Lanes from './dispatch/Lanes.svelte';
  import MonthSheet from './dispatch/MonthSheet.svelte';
  import WorkTray from './dispatch/WorkTray.svelte';

  type Fresh = {day: string; employeeId?: string; from?: number; to?: number};
  type Drag = {id: string; assignment?: Row; work?: Row; stretch: boolean; keys: boolean; origin: Slot; slot: Slot | null; grab: number; at: Point | null};
  type Outcome = {tone: 'done' | 'failed'; text: string; actions?: {label: string; run: () => void}[]};
  let {data, oncreate}: {data: AppData; oncreate?: (context: Fresh) => void} = $props();

  const today = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Berlin'}).format(new Date());
  const uid = $props.id();
  let busy = $state(false), error = $state(''), retryNavigation = $state<() => void>(), chosenDay = $state(''), chosenAnchor = $state('');
  let wide = $state<boolean | null>(null), roomy = $state(false), now = $state(clockOf(Date.now())), fold = $state<boolean | null>(null), onlyPlanned = $state(false), filtering = $state(false);
  let surface: HTMLElement;

  const period = $derived(data.summary?.calendar ?? calendarPeriod('week', today));
  const mode = $derived(period.mode as CalendarMode), date = $derived(period.date as string), employee = $derived(period.employee ?? '');
  const days = $derived(period.days as string[]);
  const activeDay = $derived(chosenAnchor === date && chosenDay && days.includes(chosenDay) ? chosenDay : date);
  const range = $derived({from: days[0]!, to: shiftClock({day: days.at(-1)!, minutes: 0}, 1).day});
  const board = $derived(data.summary?.dispatchBoard ?? {people: [], absences: [], work: [], workTotal: 0, contexts: []});
  const stored = $derived((data.related?.calendar_assignments ?? data.records ?? []) as Row[]);
  const contexts = $derived(new Map<string, Row>(board.contexts.map((item: Row) => [item.id, item])));
  const holidays = $derived(nationalHolidays(days));
  /** The plain table below belongs to the page; it is shown when somebody asks for it. */
  const asList = $derived(page.url.searchParams.get('view') === 'list');
  const listHref = $derived.by(() => { const search = new URLSearchParams(page.url.search); if (asList) search.delete('view'); else search.set('view', 'list'); return '/dispatch' + (search.size ? '?' + search : ''); });
  const editable = $derived(permitted(data, 'dispatch')), pictures = $derived(data.pictures ?? {});
  /** Seven days need the full width; one day leaves room for the open work beside it. */
  const folded = $derived(fold ?? (mode === 'week' && !roomy));
  const orderFilter = $derived(period.order || page.url.searchParams.get('order_id') || page.url.searchParams.get('order'));

  // What is being moved or saved is shown where it will be. The server decides; a refusal puts it back.
  let drag = $state.raw<Drag | null>(null), pending = $state<Record<string, Slot>>({}), fresh = $state<Record<string, {work: Row; slot: Slot}>>({}), outcome = $state.raw<Outcome | null>(null), spoken = $state('');
  let assign = $state.raw<{subject: Subject; proposal: Slot; note?: string} | null>(null), dialog = $state.raw<{action: Action; records: Row[]} | null>(null);
  const standing = $derived(stored.filter(item => !['cancelled', 'deleted'].includes(item.status)));
  const preview = (work: Row, slot: Slot): Row => ({id: 'new-' + work.id, title: work.name, status: 'draft', order_id: work.order_id, ...slotPayload(slot)});
  const shown = $derived([
    ...standing.map(item => { const slot = drag?.assignment?.id === item.id ? drag?.slot : pending[item.id]; return slot ? {...item, ...slotPayload(slot)} : item; }),
    ...Object.values(fresh).map(({work, slot}) => preview(work, slot)),
    ...(drag?.work && drag.slot ? [preview(drag.work, drag.slot)] : [])
  ]);
  const saving = $derived(Object.fromEntries([...Object.keys(pending), ...Object.keys(fresh).map(id => 'new-' + id)].map(id => [id, true])));
  const cancelled = $derived(stored.filter(item => item.status === 'cancelled')), drafts = $derived(standing.filter(item => item.status === 'draft'));
  const obstacle = $derived(drag?.slot ? obstacleFor(drag.slot, standing, board.absences, {id: drag.assignment?.id, equipment_id: drag.assignment?.equipment_id}) : null);
  const people = $derived(onlyPlanned ? board.people.filter((person: Row) => shown.some(item => item.employee_id === person.id)) : board.people);
  const waiting = $derived(board.work.filter((item: Row) => !fresh[item.id]));
  // The axis follows saved work only, so the lane does not move under a dragged block.
  const axis = $derived(axisFor(mode === 'day' ? standing.map(item => stretchOn(days[0]!, item)).filter(item => !!item) : []));
  const name = (id: string) => board.people.find((person: Row) => person.id === id)?.name ?? 'eine andere Person';

  const weekLabel = new Intl.DateTimeFormat('de-DE', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'});
  const at = (day: string) => new Date(day + 'T12:00:00Z');
  const title = $derived(mode === 'week' ? weekLabel.formatRange(at(days[0]!), at(days.at(-1)!)) : new Intl.DateTimeFormat('de-DE', mode === 'day' ? {day: 'numeric', month: 'long', timeZone: 'UTC'} : {month: 'long', year: 'numeric', timeZone: 'UTC'}).format(at(date)));
  const weekday = (day: string, style: 'long' | 'short') => new Intl.DateTimeFormat('de-DE', {weekday: style, timeZone: 'UTC'}).format(at(day));
  const summary = $derived([
    standing.length ? `${standing.length} ${standing.length === 1 ? 'Einsatz' : 'Einsätze'} ${mode === 'day' ? 'an diesem Tag' : mode === 'week' ? 'in dieser Woche' : 'auf diesem Blatt'}.` : mode === 'day' ? 'An diesem Tag ist noch nichts eingeplant.' : 'In diesem Zeitraum ist noch nichts eingeplant.',
    board.workTotal && (mode === 'month' || wide === false) ? board.workTotal === 1 ? '1 Arbeit hat noch keinen Termin.' : `${board.workTotal} Arbeiten haben noch keinen Termin.` : ''
  ].filter(Boolean).join(' '));

  onMount(() => {
    const query = matchMedia('(min-width: 761px)'), room = matchMedia('(min-width: 1700px)'), measure = () => { wide = query.matches; roomy = room.matches; };
    measure(); query.addEventListener('change', measure); room.addEventListener('change', measure);
    const clock = setInterval(() => { now = clockOf(Date.now()); }, 30_000);
    return () => { query.removeEventListener('change', measure); room.removeEventListener('change', measure); clearInterval(clock); clearTimeout(quiet); };
  });

  function chooseDay(day: string) { chosenDay = day; chosenAnchor = date; }
  async function navigate(nextMode = mode, nextDate = date, nextEmployee = employee, nextSelectedDay = nextDate) {
    if (busy) return;
    busy = true; error = ''; retryNavigation = undefined; outcome = null;
    try {
      const search = new URLSearchParams(page.url.search);
      for (const key of ['from', 'to', 'cursor', 'employee_id']) search.delete(key);
      search.set('mode', nextMode); search.set('date', nextDate);
      if (nextEmployee) search.set('employee_id', nextEmployee);
      await goto('/dispatch?' + search, {reset: false});
      chosenDay = nextSelectedDay; chosenAnchor = nextDate;
    } catch {
      retryNavigation = () => void navigate(nextMode, nextDate, nextEmployee, nextSelectedDay);
      error = 'Der Zeitraum konnte nicht geladen werden. Bitte versuchen Sie es erneut.';
    } finally { busy = false; }
  }

  let quiet: ReturnType<typeof setTimeout> | undefined;
  function tell(next: Outcome) { clearTimeout(quiet); outcome = next; if (next.tone === 'done') quiet = setTimeout(() => { if (outcome === next) outcome = null; }, 12_000); }
  const block = (id: string) => surface?.querySelector<HTMLElement>(`[data-shift="${CSS.escape(id)}"]`);
  /** Changes the board and lets the block travel from its old to its new place. */
  async function settle(id: string, change: () => void | Promise<void>, duration = 240) { const before = block(id)?.getBoundingClientRect(); await change(); await tick(); travel(block(id), before, duration); }

  /** The same facts in the words of the board where it knows them, otherwise the answer of the server. */
  const why = (cause: unknown, slot: Slot, subject: Row, fallback: string) => {
    const known = ['DISPATCH_CONFLICT', 'DISPATCH_ABSENCE'].includes((cause as {code?: string})?.code ?? '') ? obstacleFor(slot, standing, board.absences, subject) : null;
    return known?.blocks ? known.text : cause instanceof Error ? cause.message : fallback;
  };
  async function move(assignment: Row, slot: Slot, undo = true) {
    const before = slotOf(assignment);
    if (assignment.status === 'confirmed') { assign = {subject: {assignment}, proposal: slot}; return; }
    outcome = null; pending[assignment.id] = slot;
    try {
      const record = await moveDraft(assignment, slot);
      await refreshAll();
      tell({tone: 'done', text: `„${assignment.title || 'Einsatz'}“ liegt jetzt am ${slotText(slot)} bei ${name(slot.employeeId)}.`, actions: undo ? [{label: 'Rückgängig', run: () => void settle(assignment.id, () => move(record, before, false))}] : []});
      delete pending[assignment.id];
    } catch (cause) {
      await settle(assignment.id, () => { delete pending[assignment.id]; });
      const text = why(cause, slot, assignment, 'Der Einsatz konnte nicht verschoben werden.');
      const stale = (cause as {code?: string})?.code === 'VERSION_CONFLICT';
      if (stale) await refreshAll();
      tell({tone: 'failed', text: `Nicht verschoben. ${text}`, actions: [{label: 'Anderen Platz wählen', run: () => { const current = stored.find(item => item.id === assignment.id) ?? assignment; assign = {subject: {assignment: current}, proposal: slot, note: stale ? '' : text}; }}]});
    }
  }
  async function plan(work: Row, slot: Slot) {
    outcome = null; fresh[work.id] = {work, slot};
    try {
      const record = await planWork(work, slot, false);
      await refreshAll();
      tell({tone: 'done', text: `„${work.name}“ ist als Entwurf eingeplant: ${slotText(slot)}, ${name(slot.employeeId)}.`, actions: [{label: 'Bestätigen', run: () => openRecord(record.id)}, {label: 'Rückgängig', run: () => void takeBack(record, work)}]});
    } catch (cause) {
      const text = why(cause, slot, {}, 'Die Arbeit konnte nicht eingeplant werden.');
      tell({tone: 'failed', text: `Nicht eingeplant. ${text}`, actions: [{label: 'Anderen Platz wählen', run: () => { assign = {subject: {work}, proposal: slot, note: text}; }}]});
    } finally { delete fresh[work.id]; }
  }
  async function takeBack(record: Row, work: Row) {
    outcome = null; pending[record.id] = slotOf(record);
    try { await command('workforce.dispatch.cancelled', record.id, {reason: 'Einplanung direkt zurückgenommen'}, record.version); await refreshAll(); tell({tone: 'done', text: `„${work.name}“ hat wieder keinen Termin.`}); }
    catch (cause) { tell({tone: 'failed', text: cause instanceof Error ? cause.message : 'Die Einplanung konnte nicht zurückgenommen werden.'}); }
    finally { delete pending[record.id]; }
  }
  const openRecord = (id: string) => { const found = stored.find(item => item.id === id); if (found) assign = {subject: {assignment: found}, proposal: slotOf(found)}; };

  function propose(work: Row): Slot {
    const person = board.people.some((item: Row) => item.id === work.assigned_to) ? work.assigned_to : employee || '';
    const day = days.includes(activeDay) && activeDay >= today ? activeDay : days.includes(today) ? today : days[0]!, length = proposedLength(work.planned_hours);
    const start = person ? firstGap(day, person, length, standing) : {day, minutes: 480};
    return {employeeId: person, start, end: shiftClock(start, 0, length)};
  }
  function trackAt(point: Point) {
    const track = document.elementsFromPoint(point.x, point.y).map(node => node.closest<HTMLElement>('[data-person]')).find(node => !!node && surface.contains(node));
    if (!track) return null;
    const box = track.getBoundingClientRect(), part = Math.min(.9999, Math.max(0, (point.x - box.left) / box.width));
    if (mode === 'day') return {person: track.dataset.person!, minutes: axis.from + part * (axis.to - axis.from), index: 0};
    const cells = [...track.querySelectorAll<HTMLElement>('.cell')], index = Math.max(0, cells.findIndex(cell => point.x <= cell.getBoundingClientRect().right));
    return {person: track.dataset.person!, minutes: 0, index};
  }
  const keepOnAxis = (minutes: number, length: number) => Math.max(axis.from, Math.min(Math.max(axis.from, axis.to - Math.min(length, axis.to - axis.from)), minutes));
  function target(current: Drag, point: Point): Slot | null {
    const spot = trackAt(point), length = minutesBetween(current.origin.start, current.origin.end);
    if (current.stretch) { const box = block(current.id)?.closest<HTMLElement>('[data-person]')?.getBoundingClientRect(); if (!box) return current.slot; const minutes = axis.from + (point.x - box.left) / box.width * (axis.to - axis.from), end = minutesBetween({day: days[0]!, minutes: 0}, current.origin.end); return resizeSlot(current.origin, Math.min(axis.to, snap(minutes)) - end); }
    if (!spot) return current.work ? null : current.origin;
    if (mode === 'day') {
      const start = keepOnAxis(snap(spot.minutes - current.grab), length);
      return current.work || current.origin.start.day === days[0] ? placeSlot(current.origin, {day: days[0]!, minutes: start}, spot.person) : moveSlot(current.origin, 0, 0, spot.person);
    }
    if (current.work) return placeSlot(current.origin, firstGap(days[spot.index]!, spot.person, length, standing), spot.person);
    return moveSlot(current.origin, spot.index - current.grab, 0, spot.person);
  }
  function begin(event: PointerEvent, subject: {assignment?: Row; work?: Row}, stretch = false) {
    if (!editable || busy || drag) return;
    const id = String(subject.assignment?.id ?? 'new-' + subject.work!.id), length = proposedLength(subject.work?.planned_hours);
    const origin = subject.assignment ? slotOf(subject.assignment) : {employeeId: '', start: {day: days[0]!, minutes: 480}, end: shiftClock({day: days[0]!, minutes: 480}, 0, length)};
    trackDrag(event, {
      start: point => { const spot = trackAt(point), grab = !spot || subject.work ? 0 : mode === 'day' ? spot.minutes - minutesBetween({day: days[0]!, minutes: 0}, origin.start) : spot.index; outcome = null; drag = {id, ...subject, stretch, keys: false, origin, slot: subject.assignment ? origin : null, grab, at: point}; },
      move: point => { if (!drag) return; const slot = target(drag, point); if (drag.work || !slot || !drag.slot || !sameSlot(slot, drag.slot)) drag = {...drag, slot: slot && drag.slot && sameSlot(slot, drag.slot) ? drag.slot : slot, at: point}; },
      drop: () => drop(),
      cancel: () => { if (drag) { const {id} = drag; void settle(id, () => { drag = null; }); } }
    });
  }
  function drop() {
    const current = drag; if (!current) return;
    if (!current.slot || (current.assignment && sameSlot(current.slot, current.origin))) { drag = null; return; }
    if (current.work) { drag = null; void plan(current.work, current.slot); return; }
    if (current.assignment!.status === 'confirmed') void settle(current.id, () => { drag = null; });
    else { pending[current.id] = current.slot; drag = null; }
    void move(current.assignment!, current.slot);
  }

  const told = (slot: Slot) => `${slotText(slot)}, ${name(slot.employeeId)}.${obstacle ? ' ' + obstacle.text : ''}`;
  async function steer(slot: Slot) {
    const id = drag!.id;
    await settle(id, () => { drag = {...drag!, slot}; }, 160);
    block(id)?.querySelector<HTMLElement>('a')?.focus();
    spoken = told(slot);
  }
  /** Space picks up, arrows move, Shift changes the end, Enter puts down, Escape leaves everything as it was. */
  function onkey(event: KeyboardEvent, assignment: Row) {
    const holding = drag?.keys && drag.id === assignment.id;
    if (!holding) {
      if (event.key !== ' ' || !editable || pending[assignment.id]) return;
      event.preventDefault(); const origin = slotOf(assignment); outcome = null;
      drag = {id: assignment.id, assignment, stretch: false, keys: true, origin, slot: origin, grab: 0, at: null};
      spoken = `Aufgenommen: ${assignment.title || 'Einsatz'}, ${slotText(origin)}. Pfeiltasten verschieben, Umschalt und Pfeil ändert das Ende, Eingabetaste legt ab, Escape bricht ab.`;
      return;
    }
    const slot = drag!.slot!, side = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0, step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); const {id} = drag!; void settle(id, () => { drag = null; }).then(() => block(id)?.querySelector<HTMLElement>('a')?.focus()); spoken = 'Nicht verschoben.'; }
    else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); drop(); spoken = 'Wird gespeichert.'; }
    else if (side || step) {
      event.preventDefault();
      if (step) { const index = people.findIndex((person: Row) => person.id === slot.employeeId) + step; if (people[index]) void steer({...slot, employeeId: people[index].id}); return; }
      const next = event.shiftKey ? resizeSlot(slot, side * STEP) : mode === 'week' ? moveSlot(slot, side) : moveSlot(slot, 0, side * STEP);
      const fits = mode === 'week' ? next.start.day < range.to && next.end.day >= range.from : next.start.day === slot.start.day && next.start.minutes >= axis.from && minutesBetween({day: days[0]!, minutes: 0}, next.end) <= axis.to;
      if (fits) void steer(next);
    }
  }
  const act = (action: string) => data.module?.actions.find(item => item.name === 'workforce.dispatch.' + action);
</script>

<section class="dispatch" aria-label="Kalender für Einsätze" aria-busy={busy} bind:this={surface} use:dragSurface onfocusout={event => { if (drag?.keys && event.relatedTarget instanceof Node && !block(drag.id)?.contains(event.relatedTarget)) { drag = null; spoken = 'Nicht verschoben.'; } }}>
  <header class="bar" data-tour="calendar-heading">
    <div class="period">
      <button class="icon-button" type="button" disabled={busy} aria-label="Vorheriger Zeitraum" onclick={() => navigate(mode, moveCalendarDate(mode, date, -1))}><Icon name="chevron" size={22} style="rotate:180deg"/></button>
      <button class="icon-button" type="button" disabled={busy} aria-label="Nächster Zeitraum" onclick={() => navigate(mode, moveCalendarDate(mode, date, 1))}><Icon name="chevron" size={22}/></button>
      <h2 aria-live="polite">{#if mode === 'day'}<span class="long">{weekday(date, 'long')}</span><span class="short" aria-hidden="true">{weekday(date, 'short')}.</span>{', '}{/if}{title}</h2>
      {#if !days.includes(today) || (mode === 'day' && date !== today)}<button class="btn small" type="button" disabled={busy} onclick={() => navigate(mode, today)}>Heute</button>{/if}
    </div>
    <div class="tools">
      <div class="modes" role="group" aria-label="Kalenderansicht">{#each [{key: 'day', label: 'Tag'}, {key: 'week', label: 'Woche'}, {key: 'month', label: 'Monat'}] as item}<button type="button" disabled={busy} aria-pressed={mode === item.key} onclick={() => navigate(item.key as CalendarMode, activeDay)}>{item.label}</button>{/each}</div>
      <button class="btn filter" type="button" aria-expanded={filtering || !!employee} aria-controls="calendar-team" aria-label="Nach Person filtern" onclick={() => filtering = !filtering}><Icon name="filter" size={20}/></button>
      <div class="field jump"><label class="sr-only" for="calendar-date">Kalenderdatum</label><input id="calendar-date" type="date" value={activeDay} disabled={busy} onchange={event => event.currentTarget.value && navigate(mode, event.currentTarget.value)}/></div>
      <div class="field team" class:shown={filtering || !!employee}><label class="sr-only" for="calendar-team">Mitarbeiter filtern</label><ReferencePicker id="calendar-team" reference="team" initial={data.lookups?.team ?? []} value={employee} placeholder="Alle Mitarbeitenden" onchange={value => navigate(mode, date, value, activeDay)}/></div>
    </div>
  </header>
  {#if orderFilter}<div class="notice" role="status"><div class="notice-content">Nur Einsätze zu {display(orderFilter, 'order_id', data)}. <a class="text-link" href="/dispatch">Alle Einsätze anzeigen</a></div></div>{/if}
  {#if error}<div class="notice error" role="alert"><div class="notice-content">{error}</div><button class="btn small" type="button" onclick={retryNavigation}>Erneut laden</button></div>{/if}
  {#if period.truncated}<div class="notice warning" role="status"><div class="notice-content">Dieser Zeitraum enthält mehr als 1.000 Einsätze. Bitte filtern Sie nach einem Mitarbeiter oder wechseln Sie zur Wochenansicht, um alle Einsätze zu sehen.</div></div>{/if}
  <div class="says"><p>{summary}</p>
    {#if folded && board.workTotal && mode !== 'month' && wide !== false}<button class="btn small" type="button" aria-expanded="false" onclick={() => fold = false}><Icon name="panel-open" size={18}/>{board.workTotal === 1 ? '1 Arbeit ohne Termin' : `${board.workTotal} Arbeiten ohne Termin`}</button>{/if}
    {#if editable && drafts.length}{@const confirm = act('confirmed')}{#if confirm}<button class="btn small" type="button" onclick={() => dialog = {action: confirm, records: drafts}}>{drafts.length === 1 ? 'Einen Entwurf bestätigen' : `${drafts.length} Entwürfe bestätigen`}</button>{/if}{/if}
    {#if !asList && mode !== 'month' && wide !== false && board.people.length > 6 && !employee}<label class="check-field"><input type="checkbox" bind:checked={onlyPlanned}/>Nur Personen mit Einsatz</label>{/if}
    <a class="text-link as-list" href={listHref} data-sveltekit-noscroll>{asList ? 'Als Plan ansehen' : 'Als Liste ansehen'}</a></div>

  {#if asList}{:else if mode === 'month'}
    <div class="sheet">
      <MonthSheet {days} {date} {today} chosen={activeDay} {busy} assignments={shown} absences={board.absences} {holidays} onchoose={chooseDay}/>
      {@render agenda(activeDay)}
    </div>
  {:else}
    {#if wide !== false}<div class="for-wide work" class:folded={folded || !board.workTotal}>
      {#if board.workTotal && !folded}<WorkTray work={waiting} total={board.workTotal} {today} {pictures} held={drag?.work?.id ?? ''} bind:folded={() => false, () => fold = true} assignable={editable} onassign={work => assign = {subject: {work}, proposal: propose(work)}} ongrab={(event, work) => begin(event, {work})}/>{/if}
      <Lanes {mode} {days} {today} now={days.includes(now.day) && mode === 'day' ? now.minutes : null} {people} assignments={shown} {contexts} {pictures} absences={board.absences} {axis} held={drag?.id ?? ''} blocked={!!obstacle?.blocks} {saving} {holidays} help={`${uid}-keys`}
        onday={day => navigate('day', day)} {oncreate} onassign={assignment => assign = {subject: {assignment: stored.find(item => item.id === assignment.id) ?? assignment}, proposal: slotOf(assignment)}} ongrab={(event, assignment) => begin(event, {assignment})} onstretch={(event, assignment) => begin(event, {assignment}, true)} {onkey}/>
    </div>{/if}
    {#if wide !== true}<div class="for-phone">
      {#if mode === 'week'}<div class="strip">{#each days as day}{@const amount = standing.filter(item => stretchOn(day, item)).length}<button class="calendar-day" class:today={day === today} type="button" aria-pressed={activeDay === day} aria-label={`${new Intl.DateTimeFormat('de-DE', {dateStyle: 'full', timeZone: 'UTC'}).format(at(day))}, ${amount} Einsätze`} onclick={() => chooseDay(day)}><span>{new Intl.DateTimeFormat('de-DE', {weekday: 'short', timeZone: 'UTC'}).format(at(day))}</span><strong>{Number(day.slice(-2))}</strong><i class:some={amount > 0}></i></button>{/each}</div>{/if}
      {@render agenda(mode === 'week' ? activeDay : date)}
      {#if board.workTotal}<div class="shelf"><WorkTray work={waiting} total={board.workTotal} {today} {pictures} bind:folded={() => fold ?? true, value => fold = value} assignable={editable} onassign={work => assign = {subject: {work}, proposal: propose(work)}} ongrab={() => {}}/></div>{/if}
    </div>{/if}
  {/if}
  {#if cancelled.length}<details class="cancelled"><summary>{cancelled.length === 1 ? '1 stornierter Einsatz' : `${cancelled.length} stornierte Einsätze`} in diesem Zeitraum</summary><ul>{#each cancelled as item}<li><a class="text-link" href={`/dispatch/${item.id}`}>{item.title || 'Einsatz'}</a> <span class="muted">{slotText(slotOf(item))}, {name(item.employee_id)}</span></li>{/each}</ul></details>{/if}

  <p class="sr-only" id={`${uid}-keys`}>Leertaste nimmt den Einsatz zum Verschieben auf.</p>
  <p class="sr-only" role="status">{spoken}</p>
  {#if drag?.work && !drag.slot && drag.at}<div class="flying" aria-hidden="true" style:transform={`translate(${drag.at.x}px, ${drag.at.y}px)`}><strong>{drag.work.name}</strong></div>{/if}
  <div class="foot" class:open={!!drag || !!outcome} role={outcome?.tone === 'failed' ? 'alert' : 'status'}>
    {#if drag}<p class:bad={obstacle?.blocks}><strong>{drag.slot ? slotText(drag.slot) : 'Auf eine Bahn ziehen'}</strong>{#if drag.slot}<span>{name(drag.slot.employeeId)}</span>{/if}{#if obstacle}<span>{obstacle.text}</span>{/if}</p>{#if drag.keys}<p class="keys">Pfeile verschieben, Umschalt + Pfeil ändert das Ende, Eingabetaste legt ab, Esc bricht ab.</p>{/if}
    {:else if outcome}<Icon name={outcome.tone === 'done' ? 'check' : 'alert'} size={20}/><p class:bad={outcome.tone === 'failed'}>{outcome.text}</p>{#each outcome.actions ?? [] as action}<button class="btn small" type="button" onclick={action.run}>{action.label}</button>{/each}<button class="icon-button" type="button" aria-label="Meldung schließen" onclick={() => outcome = null}><Icon name="close" size={18}/></button>{/if}
  </div>
</section>

{#snippet agenda(day: string)}<DayAgenda {day} {today} named={mode !== 'day'} holiday={holidays.get(day)} assignments={stored} {contexts} {pictures} people={board.people} absences={board.absences} {busy} {saving} onassign={assignment => assign = {subject: {assignment}, proposal: slotOf(assignment)}} oncreate={oncreate ? () => oncreate?.({day, employeeId: employee || undefined}) : undefined}/>{/snippet}

{#if assign}{#key assign}<AssignDialog subject={assign.subject} proposal={assign.proposal} note={assign.note} people={board.people} assignments={standing} absences={board.absences} {range} loading={busy} onday={day => navigate(mode === 'month' ? 'week' : mode, day)} onclose={() => assign = null}
  onchanged={async (record, text, before, done) => { await refreshAll(); if (!done) return; assign = null; tell({tone: 'done', text, actions: before && record.status === 'draft' ? [{label: 'Rückgängig', run: () => void settle(record.id, () => move(record, before, false))}] : []}); }}
  oncancelled={assignment => { const action = act('cancelled'); assign = null; if (action) dialog = {action, records: [assignment]}; }}/>{/key}{/if}
{#if dialog}<ActionDialog {data} action={dialog.action} records={dialog.records} onclose={() => dialog = null} onsaved={() => { const {action, records} = dialog!; tell({tone: 'done', text: records.length > 1 ? `${records.length} Einsätze sind bestätigt.` : actionDoneText(action)}); }}/>{/if}

<style>
  .dispatch { position: relative; min-width: 0; }
  .bar { position: relative; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px 24px; }
  .period { display: flex; align-items: center; gap: 2px; min-width: 0; margin-left: -9px; }
  .period h2 { margin: 0 12px 0 6px; font-size: 1.375rem; font-variant-numeric: tabular-nums; }
  .period .short, .filter { display: none; }
  .tools { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
  .modes { display: flex; gap: 2px; padding: 3px; border-radius: 10px; background: var(--well); box-shadow: var(--pressed); }
  .modes button { min-height: 42px; padding: 8px 16px; border-radius: 7px; color: var(--muted); font-weight: 550; }
  .modes button[aria-pressed=true] { background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); color: var(--ink); }
  .jump { width: 168px; }
  .team { width: 236px; }
  .says { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 18px; min-height: 44px; margin: 10px 0 14px; }
  .says p { color: var(--ink); font-size: 1.0625rem; font-variant-numeric: tabular-nums; }
  .says .check-field { align-items: center; }
  .says .btn + .check-field, .says p + .check-field { margin-left: auto; }
  .as-list { min-height: 44px; display: inline-flex; align-items: center; }
  .says > .btn + .as-list, .says > p + .as-list { margin-left: auto; }
  .says .check-field input { margin: 0; }
  .work { display: grid; grid-template-columns: minmax(220px, 256px) minmax(0, 1fr); gap: 24px; align-items: start; }
  .work > :global(.tray) { position: sticky; top: calc(var(--topbar) + 12px); }
  .work > :global(.tray ul) { max-height: calc(100dvh - var(--topbar) - 96px); overflow-y: auto; scrollbar-width: thin; }
  .work.folded { grid-template-columns: minmax(0, 1fr); gap: 4px; }
  .work.folded > :global(.tray) { position: static; }
  .sheet { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(300px, 1fr); gap: 32px; align-items: start; }
  .cancelled { margin-top: 28px; }
  .cancelled ul { display: grid; gap: 6px; margin: 0; padding: 0 0 8px; list-style: none; }
  /* Fixed rather than sticky, so that focusing one of its buttons never scrolls the board away. */
  .foot { position: fixed; bottom: 20px; left: calc(50% + (var(--sidebar, 0px) - var(--companion, 0px)) / 2); z-index: 20; display: none; align-items: center; gap: 8px 14px; width: max-content; max-width: min(1100px, calc(100% - var(--sidebar, 0px) - var(--companion, 0px) - 48px)); padding: 10px 14px; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--bevel), var(--overlay-shadow); translate: -50%; }
  .foot.open { display: flex; }
  .foot > :global(svg) { flex: none; }
  .foot .btn { flex: none; }
  .foot p { display: flex; flex-wrap: wrap; gap: 2px 14px; color: var(--ink); font-variant-numeric: tabular-nums; }
  .foot p.bad { color: var(--danger); font-weight: 500; }
  .foot .keys { color: var(--muted); }
  .flying { position: fixed; inset: 0 auto auto 0; z-index: 60; max-width: 230px; margin: 10px 0 0 10px; padding: 10px 14px; border-radius: 6px; background: var(--surface-raised); box-shadow: var(--bevel), var(--cast); pointer-events: none; }
  @media (min-width: 761px) { .for-phone { display: none; } }
  @media (max-width: 1180px) { .period .long { display: none; } .period .short { display: inline; } .work { grid-template-columns: minmax(0, 1fr); gap: 14px; } .work > :global(.tray) { position: static; } .work > :global(.tray ul) { max-height: none; } }
  @media (max-width: 900px) and (min-width: 761px) { .tools { width: 100%; } .jump { width: 156px; } .team { flex: 1; width: auto; min-width: 180px; } }
  @media (max-width: 1050px) { .sheet { grid-template-columns: minmax(0, 1fr); gap: 24px; } }
  @media (max-width: 760px) {
    .for-wide { display: none; }
    .period { width: 100%; margin: 0; }
    .period h2 { order: -1; flex: 1; margin: 0; font-size: 1.25rem; }
    .tools { width: 100%; }
    .modes { flex: 1; }
    .modes button { flex: 1; min-height: 44px; padding-inline: 8px; }
    .filter { display: grid; width: 52px; min-height: 50px; padding: 0; }
    .filter[aria-expanded=true] { background: var(--well); box-shadow: var(--pressed); }
    .team { display: none; width: 100%; }
    .team.shown { display: block; }
    .jump { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    /* On a phone the day itself says how much is planned; what still needs a decision follows below it. */
    .dispatch { display: flex; flex-direction: column; }
    .dispatch > :global(*) { order: 1; }
    .for-phone, .sheet { margin-top: 14px; }
    .says { order: 2; margin: 20px 0 0; }
    .says p { display: none; }
    .says .btn { width: 100%; }
    .cancelled { order: 3; }
    .strip { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); margin: 0 -6px 18px; border-radius: var(--radius-control); background: color-mix(in srgb, var(--well) 62%, transparent); box-shadow: var(--pressed); }
    .strip button { display: grid; justify-items: center; gap: 1px; min-height: 66px; padding: 7px 0 8px; border-radius: var(--radius-control); }
    .strip span { color: var(--muted); font-size: var(--type-note); }
    .strip strong { font-family: var(--font-display); font-size: 1.125rem; font-variant-numeric: tabular-nums; }
    .strip i { width: 6px; height: 6px; border-radius: 50%; }
    .strip i.some { background: var(--forest); }
    .strip .today strong { color: var(--bronze); text-decoration: underline; text-decoration-thickness: 3px; text-underline-offset: 4px; }
    .strip button[aria-pressed=true] { background: var(--surface-raised); box-shadow: var(--bevel), var(--contact), 0 0 0 2px var(--forest); }
    .shelf { margin-top: 28px; }
    .foot { right: 12px; bottom: calc(80px + env(safe-area-inset-bottom)); left: 12px; flex-wrap: wrap; width: auto; max-width: none; translate: none; }
    .foot p { flex: 1 1 60%; }
  }
</style>
