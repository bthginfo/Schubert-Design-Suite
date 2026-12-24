<script lang="ts">
  import {onMount} from 'svelte';
  import type {AppData} from '#lib/client/types.ts';
  import {permitted} from '#lib/client/api.ts';
  import {capital, clockText, dayOf, dayWord, routeHref} from '#lib/client/today.ts';
  import {keepDots} from '#lib/client/text.ts';
  import Icon from './Icon.svelte';
  import Status from './Status.svelte';
  import FieldClock from './time/FieldClock.svelte';
  import RecordImage from './ui/RecordImage.svelte';
  /** One visit: what is built there, when and where, whom to call, the approved plan, and the large buttons for the work itself. */
  let {data}: {data: AppData} = $props();
  let agent = $state('');
  onMount(() => { agent = navigator.userAgent; });
  const today = dayOf(Date.now());
  const visit = $derived(data.summary.assignment);
  const can = (permission: string) => permitted(data, permission) || permitted(data, permission + '.read');
  const phone = $derived(visit?.contact_phone?.replace(/[^0-9+]/g, '') ?? '');
  const grave = $derived([visit?.cemetery_location, visit?.grave_number && 'Grab ' + visit.grave_number].filter(Boolean).join(', '));
  const address = $derived(visit?.location || visit?.site_address || grave || visit?.customer_address || '');
  /** Everything else that is known about the place. An address of the customer is named as what it is. */
  const addressNote = $derived([
    !visit?.location && !visit?.site_address && !grave && visit?.customer_address ? 'Anschrift des Kunden, ein eigener Einsatzort ist nicht hinterlegt' : '',
    visit?.site_address && visit.site_address !== address ? visit.site_address : '', grave && grave !== address ? grave : ''
  ].filter(Boolean).join(', '));
  const start = $derived(visit ? dayOf(visit.starts_at) : ''), end = $derived(visit ? dayOf(visit.ends_at) : '');
  const when = $derived(!visit ? '' : `${start < today && end >= today ? 'Heute' : capital(dayWord(start, today))}, ${clockText(visit.starts_at)} bis ${end === start ? '' : `${capital(dayWord(end, today))}, `}${clockText(visit.ends_at)} Uhr`);
  const plans = $derived(visit?.plans ?? []);
  const planHref = (revision: string) => `/api/v1/assignments/${visit.id}/plans/${revision}`;
  const facts = $derived(([
    ['Wann', when, ''], ['Wo', address, addressNote], ['Kunde', visit?.contact_name ?? '', ''],
    ['Material', visit?.piece?.material ?? '', visit?.piece?.finishes?.join(', ') ?? ''], ['Maße', visit?.piece?.size ?? '', visit?.piece?.pieces > 1 ? `Größtes von ${visit.piece.pieces} Teilen` : ''],
    ['Fertig, wenn', visit?.work?.completion_criteria ?? '', ''], ['Eingeteilt', visit && visit.employee_id !== data.context?.employeeId ? visit.employee_name : '', '']
  ] as [string, string, string][]).filter(([, value]) => value));
</script>

{#if visit}
  <div class="visit">
    <div class="stage" class:pictured={!!data.pictures?.[visit.id]}>
      {#if data.pictures?.[visit.id]}
        {#if plans[0]}<a class="picture" href={planHref(plans[0].revision_id)} data-sveltekit-reload aria-label={`Freigegebenen Plan öffnen: ${plans[0].project_name}`}><RecordImage {data} id={visit.id} slug="dispatch" size="l"/><span class="open"><Icon name="file" size={18}/>Plan öffnen</span></a>
        {:else}<div class="picture"><RecordImage {data} id={visit.id} slug="dispatch" size="l"/></div>{/if}
      {/if}
      <div class="facts">
        <h1>{keepDots(visit.title)}</h1>
        <p class="meta">{#if can('orders')}<a href={'/orders/' + visit.order_id}>{keepDots(visit.order_title || visit.order_name)}</a>{:else}{keepDots(visit.order_title || visit.order_name)}{/if}{#if visit.status !== 'confirmed'}<Status value={visit.status}/>{/if}</p>
        {#if visit.status === 'draft'}<p class="unsure">Noch nicht bestätigt. Termin und Ort können sich ändern.</p>{/if}
        <dl>{#each facts as [name, value, note] (name)}<div><dt>{name}</dt><dd>{value}{#if note}<small>{note}</small>{/if}</dd></div>{/each}{#if !address}<div><dt>Wo</dt><dd><small>Noch kein Einsatzort hinterlegt</small></dd></div>{/if}</dl>
        {#if address || phone}<p class="ways">{#if address}<a class="btn" href={routeHref(address, agent)} target="_blank" rel="noreferrer"><Icon name="map" size={18}/>Route öffnen</a>{/if}{#if phone}<a class="btn" href={'tel:' + phone}><Icon name="phone" size={18}/>Anrufen</a>{/if}</p>{/if}
        {#if visit.notes}<p class="notes">{visit.notes}</p>{/if}
      </div>
      {#if visit.canRecordTime}<div class="clock"><FieldClock {data} orderId={visit.order_id} title={visit.work?.name || visit.title} work={visit.work} kind={visit.work?.kind}/></div>{/if}
    </div>

    {#if visit.plans}<section aria-labelledby="visit-plans"><h2 id="visit-plans">Freigegebene Pläne</h2>
      {#each plans as plan (plan.revision_id)}<a class="row" data-sveltekit-reload href={planHref(plan.revision_id)}><Icon name="file" size={20}/><span><strong>{keepDots(plan.project_name)}</strong><small>{plan.variant_name ? plan.variant_name + ', ' : ''}freigegeben {dayWord(dayOf(plan.approved_at), today)}</small></span><Icon name="chevron" size={18}/></a>
      {:else}<p class="none">Noch keiner. Sobald ein Plan freigegeben ist, steht er hier.</p>{/each}
    </section>{/if}

    <p class="doors">
      {#if visit.canRecordTime}<a class="text-link" href={'/time?' + new URLSearchParams({assignment: visit.id})}><Icon name="clock" size={18}/>Zeit nachtragen</a>{/if}
      {#if can('orders')}<a class="text-link" href={'/orders/' + visit.order_id}><Icon name="briefcase" size={18}/>Auftrag öffnen</a>{/if}
      {#if can('dispatch')}<a class="text-link" href={'/dispatch/' + visit.id}><Icon name="calendar" size={18}/>Einsatz bearbeiten</a>{/if}
    </p>
  </div>
{/if}

<style>
  .stage { display: grid; gap: 26px 44px; max-width: 760px; margin: 10px 0 36px; }
  .stage.pictured { grid-template: 'picture facts' auto 'picture clock' 1fr / minmax(0, 1.1fr) minmax(0, 1fr); max-width: none; }
  .picture { grid-area: picture; position: relative; align-self: start; display: block; padding: 14px; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--bevel), var(--cast); }
  .open { position: absolute; right: 24px; bottom: 24px; display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 16px; border-radius: var(--radius-control); background: var(--surface-raised); color: var(--ink); font-weight: 600; box-shadow: var(--bevel), var(--contact); }
  .pictured .facts { grid-area: facts; } .pictured .clock { grid-area: clock; }
  h1 { font-size: var(--type-record); line-height: 1.15; overflow-wrap: anywhere; hyphens: auto; }
  .meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; margin-top: 8px; overflow-wrap: anywhere; }
  .meta a { display: inline-flex; align-items: center; min-height: 44px; color: inherit; text-decoration: underline; text-decoration-color: var(--line); text-decoration-thickness: 1px; text-underline-offset: 4px; }
  .unsure { margin-top: 8px; color: var(--warning); font-weight: 600; }
  dl { margin: 16px 0 0; border-bottom: 1px solid var(--line-soft); }
  dl div { display: grid; grid-template-columns: 108px minmax(0, 1fr); gap: 14px; padding: 11px 0; border-top: 1px solid var(--line-soft); }
  dt { color: var(--muted); }
  dd { margin: 0; font-size: var(--type-card); font-weight: 600; font-variant-numeric: tabular-nums; line-height: 1.4; overflow-wrap: anywhere; }
  dd small { display: block; margin-top: 2px; color: var(--muted); font-size: var(--type-note); font-weight: 400; }
  dd small:first-child { margin: 0; font-size: 1rem; }
  .ways { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
  .ways .btn { min-height: 48px; }
  .notes { margin-top: 18px; padding: 14px 16px; border-radius: var(--radius-control); background: color-mix(in srgb, var(--well) 60%, transparent); color: var(--ink); white-space: pre-wrap; overflow-wrap: anywhere; }
  section { max-width: 880px; }
  h2 { padding-bottom: 10px; border-bottom: 1px solid var(--line); font-size: var(--type-section); }
  .row { display: flex; align-items: center; gap: 14px; min-height: 60px; padding: 10px 0; border-bottom: 1px solid var(--line-soft); color: var(--ink); }
  .row > :global(svg) { flex: none; color: var(--muted); }
  .row > span { flex: 1; min-width: 0; overflow-wrap: anywhere; line-height: 1.4; }
  .row strong, .row small { display: block; } .row strong { font-weight: 600; } .row small { color: var(--muted); font-size: var(--type-note); }
  .none { padding: 14px 0; }
  .doors { display: flex; flex-wrap: wrap; gap: 4px 28px; margin-top: 22px; }
  .doors a { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; }
  @media (hover: hover) { a.row:hover strong { color: var(--forest); } .meta a:hover { text-decoration-color: currentColor; } }
  @media (max-width: 1000px) { .stage.pictured { grid-template: 'picture' 'facts' 'clock' / minmax(0, 1fr); gap: 20px; } .picture { max-width: 620px; } }
  @media (max-width: 760px) {
    /* One column in which the large buttons come last and therefore stay at the lower edge from the first line to the end. */
    /* The page ends 112 px above its edge, the navigation is 65 px high: without the difference the buttons would rise at the very end. */
    .visit { display: flex; flex-direction: column; gap: 16px; margin-bottom: -47px; }
    .stage, .stage.pictured, .clock { display: contents; }
    .clock > :global(.field-clock) { order: 9; }
    .picture { align-self: stretch; padding: 8px; } .open { right: 16px; bottom: 16px; }
    h1 { font-size: var(--type-list); }
    dl { margin-top: 10px; } dl div { grid-template-columns: 92px minmax(0, 1fr); gap: 10px; }
    .ways .btn { flex: 1; }
    .doors { margin: 0; }
  }
</style>
