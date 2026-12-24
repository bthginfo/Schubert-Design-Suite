<script lang="ts">
  import {untrack} from 'svelte';
  import {focusTrap} from '#lib/client/focus-trap.ts';
  import type {Row} from '#lib/client/types.ts';
  import {absenceOn, axisFor, DAY, firstGap, instantOf, lengthText, minutesBetween, obstacleFor, parseTime, placeSlot, sameSlot, shiftClock, slotOf, slotText, stretchOn, timeText, type Absence, type Slot} from '#lib/client/dispatch-board.ts';
  import {confirmDraft, HalfDone, moveDraft, planWork, replanConfirmed} from '#lib/client/dispatch-commands.ts';
  import {shiftCalendarDate} from '@schubert/contracts';
  import Icon from '../Icon.svelte';
  type Person = {id: string; name: string; team: string | null};
  export type Subject = {work: Row; assignment?: undefined} | {assignment: Row; work?: undefined};
  /** Assigning without dragging: who, when, how long. Every person's day is drawn beside the name, so free time can be seen before it is chosen. */
  let {subject: first, proposal, note = '', people, assignments, absences, range, loading, onday, onclose, onchanged, oncancelled}: {
    subject: Subject; proposal: Slot; note?: string; people: Person[]; assignments: Row[]; absences: Absence[]; range: {from: string; to: string}; loading: boolean;
    onday: (day: string) => void; onclose: () => void; onchanged: (record: Row, text: string, before: Slot | null, done: boolean) => Promise<void>; oncancelled: (assignment: Row) => void;
  } = $props();
  const uid = $props.id();
  /** Whoever is proposed stands first; the order then stays, so nothing moves under the pointer. */
  const candidates = $derived([...people].sort((a, b) => Number(b.id === proposal.employeeId) - Number(a.id === proposal.employeeId)));
  let subject = $state.raw(untrack(() => first));
  let person = $state(untrack(() => proposal.employeeId)), day = $state(untrack(() => proposal.start.day)), from = $state(untrack(() => timeText(proposal.start.minutes)));
  let length = $state(untrack(() => minutesBetween(proposal.start, proposal.end)));
  let confirmed = $state(untrack(() => first.assignment?.status === 'confirmed')), reason = $state(''), busy = $state(false), error = $state(untrack(() => note));
  const assignment = $derived(subject.assignment), title = $derived(subject.work?.name ?? assignment?.title ?? 'Einsatz');
  const settled = $derived(assignment?.status === 'confirmed'), original = $derived(assignment ? slotOf(assignment) : null);
  const start = $derived(parseTime(from)), overnight = $derived(length > DAY - (start ?? 0));
  const slot = $derived(start === null || !person ? null : placeSlot({employeeId: person, start: {day, minutes: 0}, end: shiftClock({day, minutes: 0}, 0, length)}, {day, minutes: start}));
  const unchanged = $derived(!!original && !!slot && sameSlot(original, slot));
  const known = $derived(day >= range.from && day < range.to);
  const identity = $derived({id: assignment?.id, equipment_id: assignment?.equipment_id});
  const obstacle = $derived(slot && known ? obstacleFor(slot, assignments, absences, identity) : null);
  const chosen = $derived(people.find(item => item.id === person));
  const axis = $derived(axisFor([...assignments.map(item => stretchOn(day, item)).filter(item => !!item), ...(slot ? [{from: slot.start.minutes, to: Math.min(DAY, slot.start.minutes + length), after: overnight}] : [])]));
  const share = (minutes: number) => (minutes - axis.from) / (axis.to - axis.from) * 100;
  const others = $derived(assignments.filter(item => item.id !== assignment?.id && !['cancelled', 'deleted'].includes(item.status)));
  function dayOf(id: string) {
    const away = absenceOn(day, id, absences), busyAt = others.filter(item => item.employee_id === id).map(item => stretchOn(day, item)).filter(item => !!item).sort((a, b) => a.from - b.from);
    const text = away?.status === 'approved' ? 'abwesend' : busyAt.length ? 'belegt ' + busyAt.map(item => `${timeText(item.from)}–${item.to === DAY ? '24:00' : timeText(item.to)}`).join(', ') : away ? 'Abwesenheit beantragt' : 'ohne Einsatz';
    return {away, busyAt, text};
  }
  const until = $derived(slot ? timeText(slot.end.minutes) : '');
  function setEnd(value: string) { const end = parseTime(value); if (end === null || start === null) return; length = ((end - start) % DAY + DAY) % DAY || DAY; }
  function setDay(value: string) { if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return; day = value; if (value < range.from || value >= range.to) onday(value); }
  function pick(event: MouseEvent, id: string) {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect(), wanted = axis.from + (event.clientX - box.left) / box.width * (axis.to - axis.from);
    person = id; from = timeText(Math.min(DAY - 15, Math.max(0, Math.round((wanted - Math.min(length, DAY) / 2) / 15) * 15)));
  }
  const nextGap = $derived(slot && known && obstacle?.kind === 'overlap' ? firstGap(day, person, length, others) : null);
  const gapFits = $derived(nextGap && slot ? !obstacleFor(placeSlot(slot, nextGap), assignments, absences, identity) : false);
  const action = $derived(subject.work ? 'Einplanen' : unchanged && !settled ? 'Einsatz bestätigen' : settled ? 'Umplanen' : 'Verschieben');
  async function save() {
    error = '';
    if (!slot) { error = person ? 'Bitte eine Uhrzeit für den Beginn angeben.' : 'Bitte eine Person auswählen.'; return; }
    if (settled && unchanged) { error = 'Wählen Sie zuerst eine andere Person oder eine andere Zeit.'; return; }
    if (settled && reason.trim().length < 3) { error = 'Bitte kurz angeben, warum der bestätigte Einsatz verschoben wird.'; document.getElementById(`${uid}-reason`)?.focus(); return; }
    // A reopened assignment that cannot be placed again would leave a gap, so a known obstacle stops this step first.
    if (settled && obstacle?.blocks) { error = `Dieser Platz ist nicht frei. ${obstacle.text}`; return; }
    busy = true;
    const before = original, target = slot, who = chosen?.name ?? '';
    try {
      const record = subject.work ? await planWork(subject.work, target, confirmed)
        : settled ? await replanConfirmed(assignment!, target, reason.trim(), confirmed)
        : unchanged ? await confirmDraft(assignment!) : await moveDraft(assignment!, target, confirmed);
      const stand = record.status === 'confirmed' ? 'Bestätigt' : 'Als Entwurf gespeichert';
      await onchanged(record, `„${title}“ liegt am ${slotText(target)} bei ${who}. ${stand}.`, unchanged ? null : before, true);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Die Änderung konnte nicht gespeichert werden.';
      if (cause instanceof HalfDone) { subject = {assignment: {...assignment, ...subject.work && {title}, ...cause.record}}; confirmed = false; await onchanged(cause.record, '', null, false); }
    } finally { busy = false; }
  }
</script>

<svelte:window onkeydown={event => { if (event.key === 'Escape' && !busy) onclose(); }}/>
<div class="modal-backdrop" role="presentation" onclick={event => event.target === event.currentTarget && !busy && onclose()}>
  <div class="modal assign" role="dialog" aria-modal="true" aria-labelledby={`${uid}-title`} tabindex="-1" use:focusTrap>
    <header class="modal-header"><div><h2 id={`${uid}-title`}>{title}</h2><p>{subject.work ? [subject.work.customer_name ?? subject.work.order_title, Number(subject.work.planned_hours) > 0 ? `${lengthText(Number(subject.work.planned_hours) * 60)} geplant` : ''].filter(Boolean).join(', ') : original ? `Bisher ${slotText(original)} bei ${people.find(item => item.id === original.employeeId)?.name ?? 'einer nicht mehr aktiven Person'}` : ''}</p></div><button class="icon-button" type="button" aria-label="Schließen" disabled={busy} onclick={onclose}><Icon name="close"/></button></header>
    <form class="modal-body" id={`${uid}-form`} novalidate onsubmit={event => { event.preventDefault(); void save(); }}>
      {#if error}<div class="notice error" role="alert"><Icon name="alert" size={19}/><div class="notice-content">{error}</div></div>{/if}
      <div class="when">
        <div class="field day"><label for={`${uid}-day`}>Tag</label><div class="stepper"><button class="btn" type="button" aria-label="Einen Tag früher" onclick={() => setDay(shiftCalendarDate(day, -1))}><Icon name="chevron" size={18} style="rotate:180deg"/></button><input id={`${uid}-day`} type="date" value={day} onchange={event => setDay(event.currentTarget.value)}/><button class="btn" type="button" aria-label="Einen Tag später" onclick={() => setDay(shiftCalendarDate(day, 1))}><Icon name="chevron" size={18}/></button></div></div>
        <div class="field"><label for={`${uid}-from`}>Beginn</label><input id={`${uid}-from`} type="time" step="900" bind:value={from}/></div>
        <div class="field"><label for={`${uid}-to`}>Ende{overnight ? ' (Folgetag)' : ''}</label><input id={`${uid}-to`} type="time" step="900" value={until} onchange={event => setEnd(event.currentTarget.value)}/></div>
        <div class="lengths" role="group" aria-label="Dauer">{#each [60, 120, 240, 480] as minutes}<button class="btn small" type="button" aria-pressed={length === minutes} onclick={() => length = minutes}>{lengthText(minutes)}</button>{/each}{#if ![60, 120, 240, 480].includes(length)}<span class="free-length">{lengthText(length)}</span>{/if}</div>
      </div>
      <fieldset aria-busy={loading}>
        <legend>Wer übernimmt?</legend>
        <div class="scale" aria-hidden="true"><span></span><div>{#each axis.hours.filter(hour => (hour - axis.hours[0]!) % 3 === 0) as hour}<i style:left={`${share(hour * 60)}%`}>{hour}</i>{/each}</div></div>
        <div class="people">{#each candidates as item (item.id)}{@const plan = dayOf(item.id)}
          <label class="candidate" class:chosen={person === item.id}>
            <input type="radio" name={`${uid}-person`} value={item.id} bind:group={person}/>
            <span class="name"><strong>{item.name}</strong><small>{known ? plan.text : loading ? 'Tag wird geladen' : 'Tag noch nicht geladen'}</small></span>
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
            <span class="strip" style:--hours={(axis.to - axis.from) / 60} onclick={event => pick(event, item.id)}>
              {#if plan.away}<i class="away" class:asked={plan.away.status !== 'approved'}></i>{/if}
              {#each plan.busyAt as part}<i class="taken" style:left={`${share(part.from)}%`} style:width={`${share(part.to) - share(part.from)}%`}></i>{/each}
              {#if slot && person === item.id}<i class="here" class:clash={obstacle?.blocks} style:left={`${share(slot.start.minutes)}%`} style:width={`${share(overnight ? axis.to : slot.start.minutes + length) - share(slot.start.minutes)}%`}></i>{/if}
            </span>
          </label>{/each}</div>
      </fieldset>
      <p class="verdict" class:bad={obstacle?.blocks} role="status">{#if !slot}Bitte Person und Beginn wählen.{:else if obstacle}{chosen?.name}: {obstacle.text}{#if nextGap && gapFits} <button class="text-link" type="button" onclick={() => from = timeText(nextGap.minutes)}>Ab {timeText(nextGap.minutes)} ist Platz</button>{/if}{:else if known}{slotText(slot)}, {chosen?.name}. Der Platz ist frei.{:else}{slotText(slot)}, {chosen?.name}. Beim Speichern wird geprüft, ob der Platz frei ist.{/if}</p>
      {#if settled}<div class="field reason"><label for={`${uid}-reason`}>Warum wird der bestätigte Einsatz verschoben? *</label><input id={`${uid}-reason`} bind:value={reason} autocomplete="off" required/><p class="field-help">Der Grund steht danach im Verlauf. Die eingeplante Person wird über die Änderung informiert.</p></div>{/if}
      {#if !(assignment && !settled && unchanged)}<label class="check-field"><input type="checkbox" bind:checked={confirmed}/><span>{settled ? 'Am neuen Termin gleich wieder bestätigen' : `Gleich bestätigen. ${chosen ? chosen.name : 'Die Person'} wird informiert.`}</span></label>{/if}
    </form>
    <footer class="modal-footer">
      {#if assignment}<div class="side"><a class="btn ghost" href={`/dispatch/${assignment.id}`}>Einsatz öffnen</a><button class="btn ghost" type="button" disabled={busy} onclick={() => oncancelled(assignment)}>Stornieren</button></div>{/if}
      <button class="btn" type="button" disabled={busy} onclick={onclose}>Abbrechen</button>
      <button class="btn primary" type="submit" form={`${uid}-form`} disabled={busy} data-instant={slot ? instantOf(slot.start).toISOString() : ''}>{busy ? 'Wird gespeichert …' : action}</button>
    </footer>
  </div>
</div>

<style>
  .assign { max-width: 820px; }
  .modal-body { display: grid; grid-auto-rows: max-content; gap: 22px; }
  .modal-body .notice { margin: 0; }
  .when { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1fr); gap: 16px; align-items: end; }
  .stepper { display: grid; grid-template-columns: 48px minmax(0, 1fr) 48px; gap: 6px; }
  .stepper .btn { padding: 0; min-height: 48px; }
  .lengths { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .lengths .btn[aria-pressed=true] { background: var(--forest); color: var(--on-accent); }
  .free-length { color: var(--muted); font-variant-numeric: tabular-nums; }
  fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
  legend { padding: 0; font-weight: 550; }
  .scale, .candidate { --name: minmax(160px, 230px); }
  .scale { display: grid; grid-template-columns: 24px var(--name) minmax(0, 1fr); gap: 0 12px; padding: 0 12px; color: var(--muted); font-size: var(--type-note); }
  .scale span { grid-column: 1 / 3; }
  .scale div { position: relative; height: 24px; }
  .scale i { position: absolute; font-style: normal; font-variant-numeric: tabular-nums; transform: translateX(-50%); }
  .scale i:first-child { transform: none; }
  .scale i:last-child { transform: translateX(-100%); }
  .people { display: grid; gap: 2px; max-height: min(38vh, 380px); padding: 4px; overflow: auto; margin: 0 -4px; }
  .candidate { display: grid; grid-template-columns: 24px var(--name) minmax(0, 1fr); align-items: center; gap: 0 12px; min-height: 56px; padding: 6px 12px; border-radius: var(--radius-control); cursor: pointer; }
  .candidate.chosen { background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); }
  .candidate input { width: 20px; height: 20px; margin: 0; accent-color: var(--forest); }
  .candidate strong { display: block; font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; }
  .candidate small { display: block; color: var(--muted); line-height: 1.35; font-variant-numeric: tabular-nums; }
  .candidate:has(:focus-visible) { outline: 2px solid var(--forest); outline-offset: 1px; }
  .candidate input:focus-visible { outline: 0; }
  .strip { position: relative; height: 34px; border-radius: 6px; background: repeating-linear-gradient(90deg, color-mix(in srgb, var(--ink) 11%, transparent) 0 1px, transparent 1px calc(100% / var(--hours))), var(--well); box-shadow: var(--pressed); overflow: hidden; }
  .strip i { position: absolute; inset-block: 4px; border-radius: 4px; }
  .strip .away { inset: 0; border-radius: 0; background: repeating-linear-gradient(-45deg, color-mix(in srgb, var(--ink) 18%, transparent) 0 4px, transparent 4px 9px); }
  .strip .away.asked { background: none; box-shadow: inset 0 0 0 1.5px var(--field-edge); border-radius: 6px; }
  .strip .taken { background: light-dark(var(--surface-raised), color-mix(in srgb, var(--surface-raised), var(--ink) 18%)); box-shadow: var(--bevel), var(--contact), 0 0 0 1px var(--line); }
  .strip .here { inset-block: 2px; background: var(--forest); }
  .strip .here.clash { background: repeating-linear-gradient(-45deg, var(--danger) 0 5px, color-mix(in srgb, var(--danger) 55%, var(--paper)) 5px 10px); }
  .verdict { padding-top: 14px; border-top: 1px solid var(--line-soft); color: var(--ink); line-height: 1.5; font-variant-numeric: tabular-nums; }
  .verdict.bad { color: var(--danger); font-weight: 500; }
  .side { display: flex; gap: 4px; margin: 0 auto 0 -12px; }
  @media (max-width: 760px) {
    .modal-body { gap: 18px; }
    .when { grid-template-columns: 1fr 1fr; gap: 14px; }
    .when .day { grid-column: 1 / -1; }
    .lengths .btn { flex: 1; }
    .scale { display: none; }
    .candidate { grid-template-columns: 24px minmax(0, 1fr); padding: 10px 8px; }
    .strip { grid-column: 2; height: 26px; margin-top: 6px; }
    .people { max-height: none; }
    .side { order: 3; width: 100%; margin: 0; }
    .side .btn { flex: 1; }
  }
</style>
