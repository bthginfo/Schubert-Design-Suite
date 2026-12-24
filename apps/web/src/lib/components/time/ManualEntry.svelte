<script lang="ts">
  import {tick} from 'svelte';
  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import {focusTrap} from '#lib/client/focus-trap.ts';
  import {clockOf, instantOf, parseTime, timeText} from '#lib/client/dispatch-board.ts';
  import {activities, type Choice} from '#lib/client/time-day.ts';
  import {clockTime, dayText, hoursText, orderParts, shiftDay} from '#lib/client/time-format.ts';
  import type {AppData} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  import MiniBand from './MiniBand.svelte';
  /** For time nobody stamped: one day, two times and the pause in minutes. The pause sits in the middle until someone says when it was. */
  type Prefill = {order_id?: string; order_name?: string; day?: string; from?: string; to?: string};
  type Snapshot = {started_at: string; ended_at: string; breaks: {started_at: string; ended_at: string}[]; order_id: string | null; activity: string; allocations: undefined; reason: string};
  let {data, prefill, choices = [], today, busy, problem, onsave, onclose}: {data: AppData; prefill: Prefill; choices?: Choice[]; today: string; busy: boolean; problem: string; onsave: (snapshot: Snapshot, day: string) => void; onclose: () => void} = $props();
  const noOrder = 'none', pauseChoices = ['0', '15', '30', '45', '60'], reasons = ['Vergessen zu stempeln', 'Kein Netz', 'Gerät leer'];
  const orders = $derived(data.lookups?.orders ?? []);
  // svelte-ignore state_referenced_locally
  let date = $state(prefill.day ?? today), startTime = $state(prefill.from ?? ''), endTime = $state(prefill.to ?? ''), order = $state(prefill.order_id ?? '');
  let pause = $state(''), pauseCustom = $state<number | null>(null), pauseStart = $state(''), pauseMoved = $state(false), activity = $state('Allgemeines'), note = $state(''), tried = $state(false), missing = $state('');
  /** The clock of the workshop, whatever time zone the device is set to. */
  function local(day: string, time: string) { const minutes = parseTime(time); return minutes !== null && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) ? instantOf({day, minutes}) : null; }
  const plan = $derived.by(() => {
    const errors: Record<string, string> = {}, from = local(date, startTime);
    let to = local(date, endTime), overnight = false;
    if (!date) errors.date = 'Bitte den Tag wählen.'; else if (!local(date, '00:00')) errors.date = 'Bitte ein gültiges Datum eingeben.';
    if (!startTime) errors.start = 'Bitte den Beginn eingeben.';
    if (!endTime) errors.end = 'Bitte das Ende eingeben.';
    if (from && to && to.getTime() === from.getTime()) errors.end = 'Das Ende muss nach dem Beginn liegen.';
    else if (from && to && to < from) { to = local(shiftDay(date, 1), endTime); overnight = true; }
    const total = from && to && !errors.end ? to.getTime() - from.getTime() : 0, minutes = pause === 'custom' ? pauseCustom ?? NaN : pause === '' ? NaN : Number(pause);
    let pauseFrom: Date | null = null, pauseTo: Date | null = null;
    if (pause === '') errors.pause = 'Bitte die tatsächliche Pause wählen, auch „0“, wenn keine Pause war.';
    else if (!Number.isInteger(minutes) || minutes < 0 || minutes > 720) errors.pause = 'Bitte die Pause in ganzen Minuten angeben.';
    else if (total && minutes * 60000 >= total) errors.pause = 'Die Pause ist so lang wie die Arbeitszeit oder länger.';
    else if (total && minutes > 0 && from && to) {
      let start = pauseMoved ? local(date, pauseStart) : null;
      if (start && overnight && start < from) start = local(shiftDay(date, 1), pauseStart);
      if (pauseMoved && !start) errors.pause = 'Bitte den Beginn der Pause eingeben.';
      start ??= new Date(from.getTime() + Math.round((total - minutes * 60000) / 2 / 60000) * 60000);
      const end = new Date(start.getTime() + minutes * 60000);
      if (start < from || end > to) errors.pause = 'Die Pause muss zwischen Beginn und Ende liegen.';
      pauseFrom = start; pauseTo = end;
    }
    if (!order) errors.order = 'Bitte den Auftrag wählen oder „Ohne Auftrag“.';
    if (!activity) errors.activity = 'Bitte die Tätigkeit wählen.';
    if (note.trim().length < 3) errors.reason = 'Bitte kurz den Anlass angeben, zum Beispiel „Vergessen zu stempeln“.';
    const work = total && Number.isInteger(minutes) ? total / 1000 - minutes * 60 : 0;
    return {errors, from, to, overnight, minutes, pauseFrom, pauseTo, work, breaks: pauseFrom && pauseTo ? [{started_at: pauseFrom.toISOString(), ended_at: pauseTo.toISOString()}] : []};
  });
  const errors = $derived(tried ? plan.errors : {} as Record<string, string>);
  const names: Record<string, string> = {date: 'Tag', start: 'Beginn', end: 'Ende', pause: 'Pause', order: 'Auftrag', activity: 'Tätigkeit', reason: 'Anlass'};
  const clock = (value: Date | null) => value ? clockTime(value.toISOString(), date) : '—';
  const pieces = $derived.by(() => {
    if (!plan.from || !plan.to || !(plan.work > 0)) return [];
    const piece = (id: string, from: Date, to: Date) => ({id, kind: 'work' as const, from: from.getTime(), to: to.getTime(), orderId: null, activity: '', assigned: true});
    return plan.pauseFrom && plan.pauseTo && !plan.errors.pause ? [piece('a', plan.from, plan.pauseFrom), piece('b', plan.pauseTo, plan.to)] : [piece('a', plan.from, plan.to)];
  });
  function movePause() { pauseStart = plan.pauseFrom ? timeText(clockOf(plan.pauseFrom).minutes) : ''; pauseMoved = true; void tick().then(() => document.getElementById('manual-pause-start')?.focus()); }
  function save(event: SubmitEvent) {
    event.preventDefault(); if (busy) return; tried = true;
    const open = Object.keys(plan.errors);
    if (open.length || !plan.from || !plan.to) { missing = 'Bitte ergänzen oder prüfen: ' + open.map(key => names[key] ?? key).join(', ') + '.'; void tick().then(() => document.querySelector<HTMLElement>('.manual [aria-invalid=true]')?.focus()); return; }
    missing = ''; onsave({started_at: plan.from.toISOString(), ended_at: plan.to.toISOString(), breaks: plan.breaks, order_id: order === noOrder ? null : order, activity, allocations: undefined, reason: note}, date);
  }
</script>
{#snippet fieldError(key: string)}{#if errors[key]}<span class="field-error" id={`manual-${key}-error`}>{errors[key]}</span>{/if}{/snippet}
<div class="modal-backdrop" role="presentation"><div class="modal manual" role="dialog" use:focusTrap aria-modal="true" aria-labelledby="manual-title" tabindex="-1" onkeydown={event => { if (event.key === 'Escape' && !busy) onclose(); }}>
  <header class="modal-header"><div><h2 id="manual-title">Zeit nachtragen</h2><p>{prefill.order_name ? `Aus dem Einsatz übernommen: ${prefill.order_name}. Es fehlen noch die tatsächlichen Uhrzeiten.` : 'Für einen Zeitraum, den Sie nicht gestempelt haben.'}</p></div><button class="icon-button" type="button" onclick={onclose} aria-label="Schließen" disabled={busy}><Icon name="close"/></button></header>
  <form onsubmit={save} novalidate><div class="modal-body">
    {#if problem || missing}<div class="notice error" role="alert"><Icon name="alert"/><div>{problem || missing}</div></div>{/if}
    <div class="field"><label for="manual-date">Tag *</label><div class="day-pick"><input id="manual-date" type="date" max={today} bind:value={date} required aria-invalid={errors.date ? 'true' : undefined} aria-describedby={errors.date ? 'manual-date-error' : undefined}/><button type="button" class="btn" aria-pressed={date === today} onclick={() => date = today}>Heute</button><button type="button" class="btn" aria-pressed={date === shiftDay(today, -1)} onclick={() => date = shiftDay(today, -1)}>Gestern</button></div>{@render fieldError('date')}</div>
    <div class="pair"><div class="field"><label for="manual-start">Beginn *</label><input id="manual-start" type="time" bind:value={startTime} required aria-invalid={errors.start ? 'true' : undefined} aria-describedby={errors.start ? 'manual-start-error' : undefined}/>{@render fieldError('start')}</div><div class="field"><label for="manual-end">Ende *</label><input id="manual-end" type="time" bind:value={endTime} required aria-invalid={errors.end ? 'true' : undefined} aria-describedby={errors.end ? 'manual-end-error' : plan.overnight ? 'manual-end-help' : undefined}/>{#if errors.end}{@render fieldError('end')}{:else if plan.overnight}<span class="field-help" id="manual-end-help">Ende am Folgetag, {dayText(shiftDay(date, 1))}</span>{/if}</div></div>
    <fieldset class="field" aria-describedby={errors.pause ? 'manual-pause-error' : undefined}><legend>Pause in Minuten *</legend>
      <div class="options">{#each pauseChoices as minutes (minutes)}<label class="option"><input type="radio" name="manual-pause" value={minutes} bind:group={pause}/>{minutes}</label>{/each}<label class="option"><input type="radio" name="manual-pause" value="custom" bind:group={pause}/>Andere</label></div>
      {#if pause === 'custom'}<div class="field"><label for="manual-pause-minutes">Pause in Minuten</label><input id="manual-pause-minutes" type="number" inputmode="numeric" min="0" max="720" step="1" bind:value={pauseCustom}/></div>{/if}
      {#if plan.pauseFrom && !errors.pause}<p class="field-help">Pause {clock(plan.pauseFrom)} bis {clock(plan.pauseTo)}{pauseMoved ? '' : ', in der Mitte angenommen'}{#if !pauseMoved}. <button type="button" class="text-link" onclick={movePause}>Beginn ändern</button>{/if}</p>{/if}
      {#if pauseMoved && plan.minutes > 0}<div class="field"><label for="manual-pause-start">Pause ab</label><input id="manual-pause-start" type="time" bind:value={pauseStart}/></div>{/if}
      {@render fieldError('pause')}</fieldset>
    <div class="pair wide"><div class="field"><label for="manual-order">Auftrag *</label><select use:searchableSelect={order} id="manual-order" bind:value={order} required aria-invalid={errors.order ? 'true' : undefined} aria-describedby={errors.order ? 'manual-order-error' : undefined}><option value="">Bitte auswählen</option><option value={noOrder}>Ohne Auftrag (betriebliche Arbeit)</option>{#each orders as item (item.id)}<option value={item.id}>{item.name}</option>{/each}</select>{@render fieldError('order')}</div>
    <div class="field"><label for="manual-activity">Tätigkeit *</label><select use:searchableSelect={activity} id="manual-activity" bind:value={activity} required aria-invalid={errors.activity ? 'true' : undefined}>{#each activities as item (item)}<option value={item}>{item}</option>{/each}</select>{@render fieldError('activity')}</div>
      {#if !prefill.order_id}<div class="options recent" role="group" aria-label="Zuletzt benutzte Aufträge">{#each choices.slice(0, 3) as item (item.orderId)}{@const parts = orderParts(item.title)}<button type="button" class="btn small" aria-pressed={order === item.orderId} onclick={() => { order = item.orderId; if (activities.includes(item.activity)) activity = item.activity; }}><span>{parts.title || parts.number}</span></button>{/each}<button type="button" class="btn small" aria-pressed={order === noOrder} onclick={() => order = noOrder}>Ohne Auftrag</button></div>{/if}</div>
    <div class="field"><label for="manual-note">Anlass *</label><input id="manual-note" bind:value={note} required minlength="3" maxlength="200" autocomplete="off" aria-invalid={errors.reason ? 'true' : undefined} aria-describedby={errors.reason ? 'manual-reason-error' : undefined}/><div class="options">{#each reasons as reason (reason)}<button type="button" class="btn small" aria-pressed={note === reason} onclick={() => note = reason}>{reason}</button>{/each}</div>{@render fieldError('reason')}</div>
    {#if pieces.length}<div class="outcome" aria-live="polite"><p><strong>{hoursText(plan.work)}</strong> Arbeit, {clock(plan.from)} bis {clock(plan.to)}, {plan.minutes > 0 ? `${plan.minutes} Minuten Pause` : 'ohne Pause'}</p><MiniBand day={date} {pieces} now={Date.now()} height={24} label="Lage am Tag"/></div>{/if}
  </div><footer class="modal-footer"><button type="button" class="btn" onclick={onclose} disabled={busy}>Abbrechen</button><button type="submit" class="btn primary" disabled={busy}>{busy ? 'Wird gespeichert …' : 'Zeitraum speichern'}</button></footer></form>
</div></div>
<style>
  .manual { max-width: 620px; }
  form { display: contents; }
  .modal-body { display: grid; grid-template-columns: minmax(0, 1fr); grid-auto-rows: max-content; align-content: start; gap: 22px; }
  .modal-body .notice { margin: 0; }
  .day-pick { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 8px; }
  .btn[aria-pressed=true] { background: var(--forest); color: var(--on-accent); }
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
  fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
  legend { margin-bottom: 7px; padding: 0; font-weight: 550; }
  .options { display: flex; flex-wrap: wrap; gap: 6px; }
  .recent { grid-column: 1 / -1; margin-top: -6px; }
  .recent .btn { min-width: 0; max-width: 100%; }
  .recent span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .option { position: relative; display: grid; place-items: center; flex: 1 1 48px; min-height: 48px; padding: 8px 12px; border-radius: var(--radius-control); background: var(--surface-raised); box-shadow: var(--bevel), var(--contact), 0 0 0 1px var(--line); font-weight: 550; font-variant-numeric: tabular-nums; cursor: pointer; }
  .option input { position: absolute; inset: 0; width: 100%; height: 100%; min-height: 0; margin: 0; opacity: 0; cursor: pointer; }
  .option:has(:checked) { background: var(--forest); box-shadow: inset 1px 1px 0 rgb(255 255 255 / .22), var(--contact); color: var(--on-accent); }
  .option:has(:focus-visible) { outline: 2px solid var(--forest); outline-offset: 2px; }
  .outcome { display: grid; gap: 10px; padding-top: 18px; border-top: 1px solid var(--line-soft); }
  .outcome p { color: var(--ink); font-variant-numeric: tabular-nums; }
  .outcome strong { font-size: var(--type-section); }
  @media (max-width: 560px) { .pair.wide { grid-template-columns: minmax(0, 1fr); gap: 22px; } .day-pick .btn { padding-inline: 12px; } }
</style>
