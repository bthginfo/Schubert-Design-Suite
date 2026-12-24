<script lang="ts">
  import {onMount} from 'svelte';
  // Order file for field roles (Employee, Workshop): where, when and what is open – no
  // commercial figures. The server scopes the order and the own assignments in it.
  import type {AppData, Row} from '#lib/client/types.ts';
  import {display, permitted, recordName} from '#lib/client/api.ts';
  import {clockText, dayOf, dayWord, routeHref} from '#lib/client/today.ts';
  import Icon from './Icon.svelte';
  import Status from './Status.svelte';
  import UploadPanel from './UploadPanel.svelte';
  import FieldClock from './time/FieldClock.svelte';
  import RecordImage from './ui/RecordImage.svelte';

  let {data}: {data: AppData} = $props();
  let agent = $state('');
  onMount(() => { agent = navigator.userAgent; });
  const now = Date.now(), today = dayOf(now), workshop = $derived(data.context?.role === 'Workshop');
  const record = $derived(data.detail || {}), brief = $derived(data.summary?.fieldOrder ?? null), employeeId = $derived(data.context?.employeeId ?? null);
  const assignments = $derived<Row[]>(brief?.assignments ?? []), next = $derived(assignments[0] ?? null);
  const navigable = (slug: string) => (data.navigation || []).some((item: {slug: string}) => item.slug === slug);

  const done = ['done', 'completed', 'closed', 'cancelled', 'deleted', 'archived'];
  const dispatched = $derived(new Set(assignments.map(item => item.work_package_id).filter(Boolean)));
  const rank = (item: Row) => (item.assigned_to === employeeId ? 2 : 0) + (dispatched.has(item.id) ? 1 : 0);
  const workPackages = $derived((data.related?.work_packages || []).filter((item: Row) => !done.includes(item.status))
    .toSorted((a: Row, b: Row) => rank(b) - rank(a) || Number(b.status === 'in_progress') - Number(a.status === 'in_progress')));
  /** „Fertig“ always means the own work: the package of the next visit, otherwise the first one that was handed to this person. */
  const mine = $derived(workPackages.find((item: Row) => item.id === next?.work_package_id) ?? workPackages.find((item: Row) => rank(item) > 0) ?? null);
  const defects = $derived((data.related?.defects || []).filter((item: Row) => !done.includes(item.status)));
  const documents = $derived<Row[]>(data.related?.documents || []), plans = $derived<Row[]>(permitted(data, 'planning') ? data.summary?.orderHandoff?.plans ?? [] : []);
  const scope = $derived((data.related?.lines || []).filter((line: Row) => line.line_type !== 'subtotal' && !(line.optional && !line.selected)));

  const phone = $derived(brief?.customer_phone?.replace(/[^0-9+]/g, '') ?? '');
  const place = $derived(brief?.site_address || next?.location || brief?.customer_address || '');
  const placeNote = $derived([brief?.site_address ? brief.site_name : next?.location ? '' : brief?.customer_address ? 'Anschrift des Kunden, ein eigener Einsatzort ist nicht hinterlegt' : '', [brief?.cemetery_location, brief?.grave_number && 'Grab ' + brief.grave_number].filter(Boolean).join(', ')].filter(Boolean).join(', '));
  const customer = $derived(brief?.customer_name || (record.customer_id ? display(record.customer_id, 'customer_id', data) : ''));
  const active = $derived(!['cancelled', 'deleted'].includes(record.status));
  const pictureId = $derived([record.id, ...assignments.map(item => item.id), ...plans.map(item => item.id)].find(id => id && data.pictures?.[id]) ?? null);

  const capital = (text: string) => text.charAt(0).toLocaleUpperCase('de') + text.slice(1);
  function when(item: Row) {
    const start = dayOf(item.starts_at), end = dayOf(item.ends_at);
    return `${start < today && end >= today ? 'Heute' : capital(dayWord(start, today))}, ${clockText(item.starts_at)} bis ${end === start ? '' : `${capital(dayWord(end, today))}, `}${clockText(item.ends_at)} Uhr`;
  }
  const packageFacts = (item: Row) => [
    employeeId && item.assigned_to === employeeId ? 'Ihnen zugeteilt' : dispatched.has(item.id) ? 'Für Ihren Einsatz' : item.assigned_name ? 'Zuständig: ' + item.assigned_name : 'Zuständigkeit offen',
    item.status === 'in_progress' ? 'in Arbeit' : '', item.planned_hours ? display(item.planned_hours, 'planned_hours') + ' Std. geplant' : '', item.due_date ? 'fertig bis ' + display(item.due_date, 'due_date') : ''
  ].filter(Boolean).join(', ');
</script>

<div class="field-order">
  <div class="stage" class:pictured={!!pictureId}>
    {#if pictureId}<div class="picture"><RecordImage {data} id={pictureId} slug="orders" size="l"/></div>{/if}
    <div class="facts">
      <h1>{recordName(record, data)}</h1>
      <p class="meta">{record.number ?? ''}<Status value={record.status}/></p>
      <dl>
        <div><dt>Wann</dt><dd>{#if next}{when(next)}{#if next.status === 'draft'}<small>Noch nicht bestätigt, kann sich ändern</small>{/if}{:else}<small>Für Sie ist kein weiterer Einsatz geplant</small>{/if}</dd></div>
        <div><dt>Wo</dt><dd>{place || 'Noch keine Anschrift'}{#if placeNote}<small>{placeNote}</small>{/if}</dd></div>
        {#if customer}<div><dt>Kunde</dt><dd>{customer}</dd></div>{/if}
        {#if mine}<div><dt>Ihre Arbeit</dt><dd>{recordName(mine)}{#if mine.completion_criteria}<small>Fertig, wenn {mine.completion_criteria}</small>{/if}</dd></div>{/if}
        {#if record.due_date}<div><dt>Fertig bis</dt><dd>{capital(dayWord(String(record.due_date).slice(0, 10), today))}</dd></div>{/if}
      </dl>
      {#if place || phone}<p class="ways">{#if place && !workshop}<a class="btn" href={routeHref(place, agent)} target="_blank" rel="noreferrer"><Icon name="map" size={18}/>Route öffnen</a>{/if}{#if phone}<a class="btn" href={'tel:' + phone}><Icon name="phone" size={18}/>Anrufen</a>{/if}</p>{/if}
      {#if record.notes}<p class="notes">{record.notes}</p>{/if}
    </div>
    {#if active}<div class="clock"><FieldClock {data} orderId={record.id} title={mine ? recordName(mine) : recordName(record, data)} work={mine} kind={next?.kind}/></div>{/if}
  </div>

  {#if defects.length}<section class="panel" aria-labelledby="field-order-defects">
    <header class="panel-header"><h2 id="field-order-defects">{defects.length === 1 ? 'Ein offener Mangel' : `${defects.length} offene Mängel`}</h2></header>
    {#each defects as item (item.id)}<svelte:element this={navigable('defects') ? 'a' : 'div'} class="row" href={navigable('defects') ? '/defects/' + item.id : undefined}><Icon name="alert" size={20}/><span><strong>{recordName(item)}</strong>{#if item.due_date}<small>Frist {display(item.due_date, 'due_date')}</small>{/if}</span></svelte:element>{/each}
  </section>{/if}

  <details class="more">
    <summary><h2>Mehr zum Auftrag</h2><span>{[assignments.length > 1 ? `${assignments.length} Einsätze` : '', workPackages.length ? workPackages.length === 1 ? 'ein Arbeitspaket' : `${workPackages.length} Arbeitspakete` : '', documents.length + plans.length ? documents.length + plans.length === 1 ? 'eine Unterlage' : `${documents.length + plans.length} Unterlagen` : ''].filter(Boolean).join(', ') || 'Unterlagen und Leistungsumfang'}</span><Icon name="down" size={20}/></summary>
    {#if assignments.length > 1}<section aria-labelledby="field-order-assignments"><h3 id="field-order-assignments">Ihre Einsätze</h3>
      {#each assignments as item (item.id)}<a class="row" href={'/assignments/' + item.id}><span><strong>{when(item)}</strong><small>{[item.title, item.location].filter(Boolean).join(', ')}{item.status === 'draft' ? ', noch nicht bestätigt' : ''}</small></span><Icon name="chevron" size={18}/></a>{/each}</section>{/if}
    <section aria-labelledby="field-order-packages"><h3 id="field-order-packages">Offene Arbeitspakete</h3>
      {#each workPackages as item (item.id)}<svelte:element this={navigable('work-packages') ? 'a' : 'div'} class="row" href={navigable('work-packages') ? '/work-packages/' + item.id : undefined}><span><strong>{recordName(item)}</strong><small>{packageFacts(item)}</small></span>{#if navigable('work-packages')}<Icon name="chevron" size={18}/>{/if}</svelte:element>
      {:else}<p class="none">Zu diesem Auftrag ist keine Arbeit mehr offen.</p>{/each}</section>
    <section aria-labelledby="field-order-documents"><h3 id="field-order-documents">Pläne und Unterlagen</h3>
      {#each plans as plan (plan.id)}<a class="row" href={'/studio/' + plan.id}><span><strong>{plan.name}</strong><small>Planung</small></span><Icon name="chevron" size={18}/></a>{/each}
      {#each documents as document (document.id)}<div class="row"><span><strong>{recordName(document)}</strong><small>{display(document.created_at, 'created_at')}</small></span>
        {#if ['clean', 'released', 'available', 'archived'].includes(document.scan_status || document.status)}<a class="btn small" data-sveltekit-reload download aria-label={`Öffnen: ${recordName(document)} herunterladen`} href={'/api/v1/documents/' + document.id + '/download'}><Icon name="download" size={18}/>Öffnen</a>{:else}<Status value={document.scan_status || document.status}/>{/if}</div>
      {:else}{#if !plans.length}<p class="none">Noch keine Unterlagen.{assignments.length ? ' Freigegebene Pläne stehen beim Einsatz.' : ''}</p>{/if}{/each}</section>
    {#if scope.length}<section aria-labelledby="field-order-scope"><h3 id="field-order-scope">Leistungsumfang</h3><ul>{#each scope as line (line.id)}<li class:heading={line.line_type === 'heading'}><span>{line.description}</span>{#if !['heading', 'text'].includes(line.line_type) && line.quantity != null}<b>{display(line.quantity, 'quantity')} {display(line.unit)}</b>{/if}</li>{/each}</ul></section>{/if}
    {#if Array.isArray(data.related?.documents) && permitted(data, 'documents.upload')}<UploadPanel {data} entityType="orders" entityId={record.id}/>{/if}
  </details>
</div>

<style>
  .stage { display: grid; gap: 26px 44px; max-width: 760px; margin: 10px 0 40px; }
  .stage.pictured { grid-template: 'picture facts' auto 'picture clock' 1fr / minmax(0, 1.1fr) minmax(0, 1fr); max-width: none; }
  .pictured .picture { grid-area: picture; align-self: start; padding: 14px; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--bevel), var(--cast); }
  .pictured .facts { grid-area: facts; } .pictured .clock { grid-area: clock; }
  h1 { font-size: var(--type-record); line-height: 1.15; overflow-wrap: anywhere; }
  .meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; margin-top: 8px; }
  dl { margin: 20px 0 0; border-bottom: 1px solid var(--line-soft); }
  dl div { display: grid; grid-template-columns: 108px minmax(0, 1fr); gap: 14px; padding: 11px 0; border-top: 1px solid var(--line-soft); }
  dt { color: var(--muted); }
  dd { margin: 0; font-size: var(--type-card); font-weight: 600; font-variant-numeric: tabular-nums; line-height: 1.4; overflow-wrap: anywhere; }
  dd small { display: block; margin-top: 2px; color: var(--muted); font-size: var(--type-note); font-weight: 400; }
  dd small:first-child { margin: 0; font-size: 1rem; }
  .ways { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
  .ways .btn { min-height: 48px; }
  .notes { margin-top: 18px; padding: 14px 16px; border-radius: var(--radius-control); background: color-mix(in srgb, var(--well) 60%, transparent); color: var(--ink); white-space: pre-wrap; overflow-wrap: anywhere; }
  .more { max-width: 880px; border-block: 1px solid var(--line); }
  summary { display: flex; align-items: center; gap: 4px 18px; min-height: 68px; cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; } summary::after { content: none; }
  summary h2 { font-size: var(--type-section); }
  summary span { flex: 1; color: var(--muted); font-weight: 400; }
  summary > :global(svg) { flex: none; color: var(--muted); transition: rotate var(--move-fast) var(--ease); }
  [open] > summary > :global(svg) { rotate: 180deg; }
  .more section { padding: 8px 0 26px; }
  .more section > h3 { padding-bottom: 6px; border-bottom: 1px solid var(--line); }
  .row { display: flex; align-items: center; gap: 14px; min-height: 60px; padding: 10px 0; border-bottom: 1px solid var(--line-soft); color: var(--ink); }
  .row > :global(svg) { flex: none; color: var(--muted); }
  .row > span:first-of-type { flex: 1; min-width: 0; overflow-wrap: anywhere; line-height: 1.4; }
  .row strong, .row small { display: block; } .row strong { font-weight: 600; } .row small { color: var(--muted); font-size: var(--type-note); }
  .none { padding: 14px 0; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { display: flex; justify-content: space-between; gap: 18px; padding: 10px 0; border-bottom: 1px solid var(--line-soft); }
  li span { min-width: 0; overflow-wrap: anywhere; white-space: pre-wrap; } li b { flex: none; font-weight: 500; font-variant-numeric: tabular-nums; }
  li.heading { padding-top: 18px; font-weight: 600; }
  .panel { max-width: 880px; margin-bottom: 26px; }
  @media (hover: hover) { a.row:hover strong { color: var(--forest); } }
  @media (max-width: 1000px) { .stage.pictured { grid-template: 'picture' 'facts' 'clock' / minmax(0, 1fr); gap: 20px; } }
  @media (max-width: 760px) {
    /* One column in which the large buttons come last and therefore stay at the lower edge from the first line to the end. */
    .field-order { display: flex; flex-direction: column; gap: 16px; /* The page keeps 112 px free below its content, the bar needs only the 65 px of the navigation: at the end it stays on its edge. */ margin-bottom: -47px; }
    .stage, .stage.pictured, .clock { display: contents; }
    .clock > :global(.field-clock) { order: 9; }
    .pictured .picture { align-self: stretch; padding: 8px; }
    h1 { font-size: var(--type-list); }
    .panel { margin: 0; }
    dl { margin-top: 12px; } dl div { grid-template-columns: 92px minmax(0, 1fr); gap: 10px; }
    .ways .btn { flex: 1; }
    summary { flex-wrap: wrap; padding: 12px 0; } summary h2 { flex: 1; } summary span { order: 1; flex: 1 1 100%; }
  }
</style>
