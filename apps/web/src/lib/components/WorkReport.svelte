<script lang="ts">
  import {tick, untrack} from 'svelte';
  import {refreshAll} from '$app/navigation';
  import {command, display} from '#lib/client/api.ts';
  import {searchableSelect, visibleFieldControl} from '#lib/client/searchable-select.ts';
  import {dayPhrase} from '#lib/client/time-day.ts';
  import {businessDay, orderParts} from '#lib/client/time-format.ts';
  import type {AppData} from '#lib/client/types.ts';
  import Icon from './Icon.svelte';
  /** One sentence about the work. Order and day are known from the running time; they are named and can be changed, not asked for. */
  let {data, initialOrderId = '', initialWorkPackageId = '', activity = ''}: {data: AppData; initialOrderId?: string; initialWorkPackageId?: string; activity?: string} = $props();
  const today = businessDay(new Date());
  let selectedOrder = $state(''), workPackage = $state(untrack(() => initialWorkPackageId)), performedOn = $state(today), description = $state(''), quantity = $state(''), unit = $state('piece');
  let changing = $state(false), counting = $state(false), busy = $state(false), error = $state(''), reportSaved = $state(false);
  // The confirmation stays beside the button until the next entry is started.
  let confirmation = $state(''), fieldErrors = $state<{order?: string; description?: string; quantity?: string}>({});
  const orderId = $derived(selectedOrder || initialOrderId), orders = $derived(data.lookups?.orders || []), packages = $derived(data.lookups?.['work-packages'] || []);
  const orderText = $derived.by(() => { const name = orders.find(order => order.id === orderId)?.name ?? (orderId ? display(orderId, 'order_id', data) : ''), parts = orderParts(name); return parts.title || parts.number; });
  const packageText = $derived(packages.find(item => item.id === workPackage)?.name ?? '');
  // The time page lists only the caller's own reports and omits employee_id; other pages keep the filter.
  const ownReports = $derived((data.related?.work_reports ?? []).filter(report => report.employee_id === undefined || report.employee_id === data.context?.employeeId));
  const amounts = $derived(data.related?.time_quantity_entries ?? []);
  const units: Record<string, string> = {piece: 'Stück', m: 'Meter', m2: 'Quadratmeter', m3: 'Kubikmeter', kg: 'Kilogramm', h: 'Stunden', package: 'Pauschale'};
  const capital = (text: string) => text.charAt(0).toLocaleUpperCase('de') + text.slice(1);
  async function focusField(id: string) { await tick(); const node = visibleFieldControl(document.getElementById(id)); node?.focus(); node?.scrollIntoView({block: 'center'}); }
  async function save(event: SubmitEvent) {
    event.preventDefault(); if (busy) return; error = '';
    const text = description.trim(), amount = quantity.trim().replace(',', '.'), problems: typeof fieldErrors = {};
    if (!reportSaved) { if (!orderId) problems.order = 'Bitte wählen Sie den Auftrag, zu dem die Rückmeldung gehört.'; if (text.length < 3) problems.description = 'Bitte beschreiben Sie kurz, was erledigt wurde (mindestens 3 Zeichen).'; }
    if (amount !== '' && !(Number(amount) > 0)) problems.quantity = 'Bitte eine Menge größer als 0 eingeben, zum Beispiel 3,5.';
    fieldErrors = problems;
    if (problems.order || problems.description || problems.quantity) { confirmation = ''; if (problems.order) changing = true; if (problems.quantity) counting = true; await focusField(problems.order ? 'report-order' : problems.description ? 'report-description' : 'report-quantity'); return; }
    busy = true; confirmation = '';
    try {
      if (!reportSaved) { await command('workforce.time.report', undefined, {order_id: orderId, work_package_id: workPackage || undefined, performed_on: performedOn, description}); reportSaved = true; }
      if (amount !== '') await command('workforce.time.quantity', undefined, {order_id: orderId, work_package_id: workPackage || undefined, performed_on: performedOn, quantity: amount, unit, activity: activity || description});
      confirmation = `Gespeichert für ${orderText}${amount !== '' ? `, ${quantity.trim()} ${units[unit] ?? unit}` : ''}.`;
      description = ''; quantity = ''; reportSaved = false; changing = counting = false; await refreshAll().catch(() => {});
    } catch (cause) { error = (reportSaved ? 'Der Bericht ist bereits gespeichert. Die Menge konnte noch nicht übernommen werden. ' : '') + (cause instanceof Error ? cause.message : 'Bitte versuchen Sie es erneut.'); }
    finally { busy = false; }
  }
</script>
<section class="panel" aria-labelledby="report-title">
  <header class="panel-header"><h2 id="report-title">Was wurde erledigt?</h2></header>
  <form onsubmit={save} novalidate>
    {#if orderId && !changing}<p class="for"><span>Für <strong>{orderText}</strong>{packageText ? `, ${packageText}` : ''}, {dayPhrase(performedOn, today)}</span><button type="button" class="text-link" disabled={reportSaved} onclick={() => { changing = true; void focusField('report-order'); }}>Ändern</button></p>
    {:else}<div class="field-grid">
      <div class="field"><label for="report-order">Auftrag *</label><select use:searchableSelect={orderId} id="report-order" value={orderId} onchange={event => { selectedOrder = event.currentTarget.value; fieldErrors.order = undefined; confirmation = ''; }} required disabled={reportSaved} aria-invalid={fieldErrors.order ? 'true' : undefined} aria-describedby={fieldErrors.order ? 'report-order-error' : undefined}><option value="">Auftrag auswählen</option>{#each orders as order (order.id)}<option value={order.id}>{order.name}</option>{/each}</select>{#if fieldErrors.order}<span class="field-error" id="report-order-error">{fieldErrors.order}</span>{/if}</div>
      <div class="field"><label for="report-performed">Tag *</label><input id="report-performed" type="date" max={today} bind:value={performedOn} oninput={() => confirmation = ''} required disabled={reportSaved}/></div>
      {#if packages.length}<div class="field full"><label for="report-package">Arbeitspaket</label><select use:searchableSelect={workPackage} id="report-package" bind:value={workPackage} disabled={reportSaved}><option value="">Gesamter Auftrag</option>{#each packages as work (work.id)}<option value={work.id}>{work.name}</option>{/each}</select></div>{/if}
    </div>{/if}
    <div class="field"><textarea id="report-description" aria-label="Was wurde erledigt?" bind:value={description} oninput={() => { fieldErrors.description = undefined; confirmation = ''; }} required minlength="3" rows="3" disabled={reportSaved} aria-invalid={fieldErrors.description ? 'true' : undefined} aria-describedby={fieldErrors.description ? 'report-description-error' : undefined} placeholder="Was ist fertig, was ist noch offen?"></textarea>{#if fieldErrors.description}<span class="field-error" id="report-description-error">{fieldErrors.description}</span>{/if}</div>
    {#if counting}<div class="amount"><div class="field"><label for="report-quantity">Menge</label><input id="report-quantity" inputmode="decimal" placeholder="3,5" bind:value={quantity} oninput={() => { fieldErrors.quantity = undefined; confirmation = ''; }} aria-invalid={fieldErrors.quantity ? 'true' : undefined} aria-describedby={fieldErrors.quantity ? 'report-quantity-error' : undefined}/></div><div class="field"><label for="report-unit">Einheit</label><select use:searchableSelect={unit} id="report-unit" bind:value={unit}>{#each Object.entries(units) as [value, name] (value)}<option {value}>{name}</option>{/each}</select></div>{#if fieldErrors.quantity}<span class="field-error" id="report-quantity-error">{fieldErrors.quantity}</span>{/if}</div>{/if}
    {#if error}<div class="notice error" role="alert"><Icon name="alert"/><div>{error}</div></div>{/if}
    <div class="save-row"><button type="submit" class="btn primary" disabled={busy}>{busy ? 'Wird gespeichert …' : reportSaved ? 'Offene Menge speichern' : 'Rückmeldung speichern'}</button>{#if !counting}<button type="button" class="btn" onclick={() => { counting = true; void focusField('report-quantity'); }}><Icon name="plus" size={16}/>Menge angeben</button>{/if}<p class="save-result" role="status" aria-atomic="true">{#if confirmation}<Icon name="check" size={18}/><span>{confirmation}</span>{/if}</p></div>
  </form>
  {#if ownReports.length}<h3>Zuletzt gemeldet</h3><ul>{#each ownReports.slice(0, 5) as report (report.id)}{@const parts = orderParts(display(report.order_id, 'order_id', data))}<li><span class="when">{capital(dayPhrase(String(report.performed_on).slice(0, 10), today).replace(/^am /, ''))}</span><span><strong>{parts.title || parts.number}</strong><span class="text">{report.description}</span></span></li>{/each}</ul>{/if}
  {#if amounts.length}<details><summary>Gemeldete Mengen</summary><ul>{#each amounts.slice(0, 10) as entry (entry.id)}{@const parts = orderParts(display(entry.order_id, 'order_id', data))}<li><span class="when">{capital(dayPhrase(String(entry.performed_on).slice(0, 10), today).replace(/^am /, ''))}</span><span><strong>{display(entry.quantity, 'quantity')} {units[entry.unit] ?? display(entry.unit)}</strong><span class="text">{parts.title || parts.number}, {display(entry.activity, 'activity')}</span></span></li>{/each}</ul></details>{/if}
</section>
<style>
  form { display: grid; gap: 14px; padding: 16px 0 6px; }
  .for { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 2px 16px; }
  .for strong { color: var(--ink); }
  .for .text-link { min-height: 44px; }
  .field-grid { margin: 0; }
  textarea { min-height: 104px; }
  .amount { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); gap: 0 14px; }
  .amount .field-error { grid-column: 1 / -1; }
  .notice { margin: 0; }
  .save-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 12px; }
  .save-result { display: flex; align-items: flex-start; gap: 8px; min-width: 0; color: var(--forest); font-weight: 600; }
  .save-result :global(svg) { flex: none; margin-top: 3px; }
  h3 { margin: 26px 0 4px; font-size: var(--type-card); }
  ul { margin: 0; padding: 0; list-style: none; }
  li { display: grid; grid-template-columns: 6.6rem minmax(0, 1fr); gap: 2px 14px; padding: 12px 0; border-bottom: 1px solid var(--line-soft); }
  li strong, .text { display: block; overflow-wrap: anywhere; }
  li strong { font-weight: 600; }
  .when, .text { color: var(--muted); font-variant-numeric: tabular-nums; }
  .text { white-space: pre-wrap; }
  summary { display: flex; align-items: center; min-height: 52px; }
  @media (max-width: 760px) { .save-row .btn { flex: 1 1 100%; } li { grid-template-columns: minmax(0, 1fr); } }
</style>
