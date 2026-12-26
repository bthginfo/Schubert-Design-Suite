<script lang="ts">
  import {onMount,tick,untrack} from 'svelte';
  import {planningPreset,type PlanningPreset} from '@schubert/contracts';
  import type {LengthUnit} from '@schubert/geometry';
  import {goto,invalidateAll} from '$app/navigation';
  import {page} from '$app/state';
  import {command} from '#lib/client/api.ts';
  import {providePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import {offerStart} from '#lib/client/studio-start.ts';
  import type {AppData} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  import PlanGallery from './PlanGallery.svelte';
  import StudioStart from './StudioStart.svelte';
  import type {StartValues} from './start-draft.ts';

  /** The way into the studio: the last plannings as pictures and the sheet a new one starts on. */
  let {data}:{data:AppData}=$props();
  const units=providePlanningUnits(),unitKey=()=>'schubert:planning-unit:'+data.user?.id;
  let ready=$state(false);
  onMount(()=>{try{const saved=localStorage.getItem(unitKey()) as LengthUnit;if(units.choices.includes(saved))units.unit=saved;}catch{/* The unit is only a preference. */}ready=true;});
  $effect(()=>{const unit=units.unit;if(ready)try{localStorage.setItem(unitKey(),unit);}catch{/* The unit is only a preference. */}});

  const customer=$derived(data.summary?.projectCustomerId?{id:data.summary.projectCustomerId as string,name:data.summary.projectCustomerName as string}:null);
  const inquiry=$derived(data.summary?.projectInquiry as {id:string;title:string;business_unit?:string}|null|undefined);
  const order=$derived((data.lookups?.orders??[]).find(item=>item.id===data.summary?.projectOrderId)??null);
  const allowed=(...names:string[])=>!!data.context?.permissions?.some(permission=>permission==='*'||names.includes(permission));
  const canViewOrders=$derived(!!data.context?.permissions?.some(permission=>permission==='*'||permission==='orders'||permission.startsWith('orders.')));
  const search=$derived((data.summary?.projectSearch as string|undefined)??'');
  /** Coming from a customer, order or inquiry a new plan is the reason for being here; otherwise the last plans are. */
  const createFirst=$derived(!!customer||!!order||!data.records?.length&&!search);
  const all=$derived(order?`/studio?order=${encodeURIComponent(order.id)}`:customer?`/studio?customer_id=${encodeURIComponent(customer.id)}`:'/studio');

  /** An inquiry already names the project, an order is taken over: known before the page is drawn. */
  const context=$derived([customer?.id,order?.id,inquiry?.id].join(':'));
  const given=()=>({name:inquiry?.title??'',kind:(inquiry?inquiry.business_unit==='memorial'?'memorial':'room_plan':'memorial') as 'memorial'|'room_plan',orderId:order?.id??(customer&&data.lookups.orders?.length===1?data.lookups.orders[0]!.id:'')});
  const first=untrack(given);
  let name=$state(first.name),kind=$state<'memorial'|'room_plan'>(first.kind),orderId=$state(first.orderId),presetId=$state<PlanningPreset>('memorial_new');
  let customerId=$state(''),siteId=$state(''),gravePlotId=$state(''),method=$state<'dimensions'|'source'>('dimensions');
  let applied=untrack(()=>context);
  $effect(()=>{if(applied===context)return;applied=context;const next=given();if(inquiry){name=next.name;kind=next.kind;}orderId=next.orderId;siteId='';gravePlotId='';});
  let creating=$state(false),error=$state(''),notice=$state(''),opening=$state<string|null>(null);
  async function create(values:StartValues|null){
    creating=true;error='';
    try{
      const result=await command('planning.project.create',undefined,{name,kind,workflow_preset:planningPreset(presetId,kind).id,
        ...(customer?.id||customerId?{customer_id:customer?.id??customerId}:{}),...(inquiry?{inquiry_id:inquiry.id}:{}),...(orderId?{order_id:orderId}:{}),
        ...(kind==='room_plan'&&siteId?{site_id:siteId}:{}),...(kind==='memorial'&&gravePlotId?{grave_plot_id:gravePlotId}:{})});
      offerStart(result.project.id,values);
      // The sheet with the stone travels into the drawing of the new plan.
      opening=`/studio/${result.project.id}`;await tick();
      await goto(`${opening}?variant=${result.variant.id}${method==='source'?'&source=1':'&start=1'}`);
    }catch(problem){error=(problem as Error).message;}finally{creating=false;opening=null;}
  }
  async function importStones(){error='';try{const result=await command('catalog.stones.import',undefined,{});notice=result.added?`${result.added} reale Materialreferenzen ergänzt.`:'Die Steinbibliothek ist bereits vollständig geladen.';await invalidateAll();}catch(problem){error=(problem as Error).message;}}

  const library:[string,[string,string][]][]=[
    ['Stein',[['materials','Materialien'],['material-versions','Materialstände'],['edge-treatments','Kantenprofile'],['material-boards','Materialboards']]],
    ['Schrift',[['fonts','80 Schriftreferenzen'],['glyph-library','Originalzeichen']]],
    ['Produkte',[['product-variants','Produktausführungen'],['product-versions','Produktstände'],['product-availability','Verfügbarkeitsauskünfte'],['product-assets','Herstellerdateien']]],
    ['Gebäude',[['buildings','Gebäude'],['floors','Geschosse'],['rooms','Räume']]],
  ];
</script>

<div class="studio-home">
  <div class="page-heading"><h1>Planungsstudio</h1>{#if !createFirst&&allowed('planning')}<div class="page-heading-actions begin"><a class="btn primary" href="#neue-planung" aria-label="Neue Planung beginnen"><Icon name="plus" size={16}/>Neu</a></div>{/if}</div>
  {#if customer||order}<div class="contexts">
    {#if customer}<div class="order-context"><span>{#if inquiry}Zur Anfrage <strong>{inquiry.title}</strong> von <strong>{customer.name}</strong>{:else}Planungen für <strong>{customer.name}</strong>{/if}</span>{#if inquiry}<a class="text-link" href={`/inquiries/${inquiry.id}`}>Zur Anfrage<Icon name="chevron" size={16}/></a>{/if}<a class="text-link" href={`/customers/${customer.id}`}>Zur Kundenübersicht<Icon name="chevron" size={16}/></a><a class="text-link" href="/studio">Alle Planungen</a></div>{/if}
    {#if order}<div class="order-context"><span>Planungen zu <strong>{order.name}</strong></span>{#if canViewOrders}<a class="text-link" href={`/orders/${order.id}`}>Zum Auftrag<Icon name="chevron" size={16}/></a>{/if}<a class="text-link" href="/studio">Alle Planungen</a></div>{/if}
  </div>{/if}
  {#if error}<div class="notice danger" role="alert">{error}</div>{/if}
  {#snippet start()}<StudioStart bind:name bind:kind bind:presetId bind:method bind:orderId bind:customerId bind:siteId bind:gravePlotId {customer} {order} lookups={data.lookups} canViewCustomers={allowed('crm','crm.read')} canEdit={allowed('planning')} {creating} morph={opening} onstart={create}/>{/snippet}
  {#snippet plans()}<PlanGallery whole={createFirst||!!page.url.searchParams.get('after')} records={data.records} pictures={data.pictures} title={order?'Planungen zu diesem Auftrag':'Ihre Planungen'} {search} hidden={{customer_id:customer?.id,order:order?.id}} reset={all} more={data.summary?.projectNext??null} empty={search?'Keine Planung zu diesem Namen gefunden. Ändern Sie den Suchbegriff.':order?'Zu diesem Auftrag gibt es noch keine Planung. Beginnen Sie oben mit dem ersten Entwurf.':'Hier erscheinen Ihre ersten Planungen. Legen Sie oben ein Projekt an.'}/>{/snippet}
  {#if createFirst}{@render start()}{@render plans()}{:else}{@render plans()}{@render start()}{/if}
  <section class="library" aria-labelledby="studio-library-title">
    <header><h2 id="studio-library-title">Bibliothek</h2>{#if allowed('catalog','catalog.*')}<button class="btn" onclick={importStones}>Steinbibliothek ergänzen</button>{/if}</header>
    {#if notice}<p class="library-note" role="status">{notice}</p>{/if}
    <div>{#each library as [title,links]}<section><h3>{title}</h3><ul>{#each links as [href,label]}<li><a href={`/${href}`}>{label}</a></li>{/each}</ul></section>{/each}</div>
  </section>
</div>

<style>
  .contexts { display: grid; gap: 8px; margin-bottom: 24px; }
  .order-context { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 20px; padding: 10px 16px; border-radius: var(--radius-control); background: var(--wash); }
  .order-context span { flex: 1 1 260px; min-width: 0; overflow-wrap: anywhere; }
  .order-context .text-link { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; }
  .notice { margin-bottom: 20px; }
  /* The form stands below the plans; on the phone that is two screens away, so the heading leads there. */
  @media (min-width: 761px) { .begin { display: none; } }
  @media (max-width: 345px) { h1 { font-size: 1.5rem; } }
  @media (max-width: 760px) { .page-heading { flex-wrap: nowrap; align-items: center; } .page-heading-actions { width: auto; } .begin .btn { min-height: 44px; padding-inline: 14px 18px; border-radius: 22px; } }
  .library { padding: 24px 28px; border-radius: var(--radius-panel); background: var(--surface-raised); } @media (max-width: 760px) { .library { padding: 20px; } }
  .library header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 24px; margin-bottom: 12px; }
  .library-note { margin-bottom: 12px; }
  .library > div { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px 32px; }
  .library h3 { margin-bottom: 2px; color: var(--muted); font-size: var(--type-note); font-weight: 400; }
  .library ul { margin: 0; padding: 0; list-style: none; }
  .library li a { display: flex; align-items: center; min-height: 44px; font-weight: 550; }
  @media (hover: hover) { .library li a:hover { color: var(--forest); text-decoration: underline; text-underline-offset: 4px; } }
</style>
