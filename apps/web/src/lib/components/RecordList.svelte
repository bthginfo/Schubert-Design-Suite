<script lang="ts">
  import {searchableSelect} from '#lib/client/searchable-select.ts';
import CatalogReferenceBanner from './CatalogReferenceBanner.svelte';
  import {showSavedToast} from '#lib/client/saved-toast.ts';import {actionDoneText} from '#lib/client/action-done.ts';import {scrollRegion} from '#lib/client/scroll-region.ts';
  import {page} from '$app/state';import {goto,replaceState,afterNavigate} from '$app/navigation';import {onMount,untrack} from 'svelte';
  import {dispatchCreateContext} from '#lib/client/create-context.ts';
  import {listColumns,activeStatusGroup,isActiveStatus} from '@schubert/contracts';import {ownTaskRoles} from '@schubert/domain';
  import type {AppData,Action,Row} from '#lib/client/types.ts';import {display,label,recordName,permitted} from '#lib/client/api.ts';import {currencyAmount} from '#lib/client/finance.ts';import Icon from './Icon.svelte';import Status from './Status.svelte';import RecordEditor from './RecordEditor.svelte';import ActionDialog from './ActionDialog.svelte';import UploadPanel from './UploadPanel.svelte';import DispatchCalendar from './DispatchCalendar.svelte';import WorkflowGuide from './WorkflowGuide.svelte';import CreditOffset from './CreditOffset.svelte';import ExportDialog from './ExportDialog.svelte';
  let {data}:{data:AppData}=$props();let query=$state('');let status=$state('');let selected:string[]=$state([]);let editor=$state(false);let editorInitial:Row=$state({});let activeAction:Action|null=$state(null);let savedViews:{name:string;q:string;status:string;filters?:Record<string,string>}[]=$state([]);let viewName=$state('');let viewError=$state('');let viewMessage=$state('');let exporting=$state(false);
  let filtersOpen=$state(false),selectionMode=$state(false);
  // The server rejects commercial order changes for field and dispatch roles, so no create button there.
  // Office follow-ups that field roles may still create stay available as a secondary action.
  const createBlocked=$derived(data.module?.slug==='orders'&&['Employee','Workshop','Dispatcher'].includes(data.context?.role??''));
  // Without a create button the empty list says where its entries come from.
  const emptyHint=$derived(data.module?.slug==='orders'&&['Employee','Workshop'].includes(data.context?.role??'')
    ?'Aufträge erscheinen hier, sobald Sie eingeplant sind.'
    :'Einträge entstehen hier aus dem zugehörigen Vorgang.');
  const createSecondary=$derived(['Employee','Workshop'].includes(data.context?.role??'')&&['tasks','work-packages'].includes(data.module?.slug??''));
  const module=$derived(data.module!);const rows=$derived(data.records||[]);const moneyKey=/amount|price|total|value_net|budget_net/;const columns=$derived((listColumns[module?.slug]||module?.columns?.filter(c=>c!=='id')||['name','status']).filter(key=>!moneyKey.test(key)||!rows.length||rows.some(row=>key in row)));const createLabels:Record<string,string>={'bank-imports':'Kontoauszug hinzufügen',dunning:'Zahlungserinnerung vorbereiten',datev:'DATEV-Übergabe vorbereiten','accounting-periods':'Buchungsperiode anlegen','cost-estimates':'Restschätzung vorbereiten','performance-valuations':'Leistungsbewertung vorbereiten','liquidity-openings':'Anfangsbestand vorbereiten'};const createLabel=$derived(createLabels[module.slug]||module.singular+' anlegen');const canExport=$derived((permitted(data,'finance')||permitted(data,'finance.read'))&&(permitted(data,module.permission||'')||permitted(data,(module.permission||'')+'.read')));const exportFilters=$derived(new URLSearchParams({kind:module.slug,...Object.fromEntries([...normalizedFilters()].filter(([key])=>filterKeys.includes(key)))}));const canCreate=$derived(module.slug!=='documents'&&!module?.readOnly&&!module?.readonly&&permitted(data,module?.permission||`${module?.commandPrefix}.create`)&&!createBlocked);const availableStatuses=$derived([...new Set([...[page.url.searchParams.get('status')].filter(Boolean),...(module.states||[]),...module.actions.flatMap(a=>[...(a.statuses||[]),...(a.targetStatus?[a.targetStatus]:[])]),...rows.map(r=>r.status||r.legal_status).filter(Boolean),...(module?.fields.find(f=>f.key==='status')?.options||[]).map(o=>o.value)])]);
  /** Status filters with the number of matches, in the order the work moves through them. */
  const statusCounts=$derived((data.summary?.statusCounts??{}) as Record<string,number>);
  const quickStatuses=$derived.by(()=>{
    const order=[...(module.states||[]),...module.actions.flatMap(a=>[...(a.statuses||[]),...(a.targetStatus?[a.targetStatus]:[])])];
    const position=(value:string)=>{const index=order.indexOf(value);return index<0?99:index;};
    const entries=Object.keys(statusCounts).sort((a,b)=>position(a)-position(b)||statusCounts[b]-statusCounts[a]);
    const active=page.url.searchParams.get('status');if(active&&active!=='active'&&!entries.includes(active))entries.push(active);
    // One entry for everything still being worked on – the same definition the dashboard figures count.
    if(activeStatusGroup(module.slug)&&(active==='active'||entries.filter(entry=>isActiveStatus(module.slug,entry)).length>1))entries.unshift('active');
    return entries;
  });
  const allCount=$derived(Object.values(statusCounts).reduce((sum,count)=>sum+count,0));
  const shownTotal=$derived(data.summary?.total as number|null|undefined);
  function statusName(value:string){return value==='active'&&activeStatusGroup(module.slug)?module.slug==='tasks'?'Alle offenen':'Alle laufenden':display(value,'status');}
  const activeCount=$derived(Object.entries(statusCounts).reduce((sum,[value,count])=>sum+(isActiveStatus(module.slug,value)?count:0),0));
  function statusHref(value:string){const params=listParams();params.delete('status');if(value)params.set('status',value);return `/${module.slug}${params.size?'?'+params:''}`;}
  const showsArchive=$derived(module.slug==='documents'&&page.url.searchParams.get('archived')==='true');
  /** Everybody with office rights sees all tasks; this keeps the own ones one click away. */
  const ownTasks=$derived(module.slug==='tasks'&&!!data.context?.employeeId&&!ownTaskRoles.includes(data.context?.role??''));
  const onlyMine=$derived(ownTasks&&page.url.searchParams.get('assigned_to')===data.context?.employeeId);
  function mineHref(){const params=listParams();if(onlyMine)params.delete('assigned_to');else params.set('assigned_to',data.context!.employeeId!);return `/${module.slug}${params.size?'?'+params:''}`;}
  function archiveHref(){const params=listParams();params.delete('status');if(showsArchive)params.delete('archived');else params.set('archived','true');return `/${module.slug}${params.size?'?'+params:''}`;}
  const filterKeys=['archived','q','status','from','to','business_unit','bucket','currency','disputed','as_of','product_id','required_on','unallocated','direction','order_id','metric','mode','date','employee_id','customer_id','supplier_id','assigned_to'];
  const contextFilters=$derived([...normalizedFilters()].filter(([key])=>filterKeys.includes(key)&&!['archived','q','status','mode','date','employee_id','assigned_to'].includes(key)));
  const contextCustomer=$derived((permitted(data,'crm')||permitted(data,'crm.read'))?data.lookups?.customers?.find(item=>item.id===page.url.searchParams.get('customer_id')?.toLowerCase()):undefined);
  const uploadCustomer=$derived(module.slug==='documents'&&permitted(data,'crm')&&data.summary?.customerContext?.id===contextCustomer?.id?data.summary.customerContext:undefined);
  const filterNames:Record<string,string>={customer_id:'Kunde',supplier_id:'Lieferant',metric:'Kennzahl',from:'Von',to:'Bis',business_unit:'Geschäftsbereich',bucket:'Fälligkeitsgruppe',currency:'Währung',disputed:'Strittig',as_of:'Stichtag',product_id:'Material',required_on:'Bedarf am',unallocated:'Ohne Zuordnung',direction:'Zahlungsrichtung',order_id:'Auftrag'};
  function normalizedFilters(){const params=new URLSearchParams([...page.url.searchParams]),legacy=params.get('order');if(legacy&&!params.has('order_id'))params.set('order_id',legacy);params.delete('order');return params;}
  function listParams(){return new URLSearchParams([...normalizedFilters()].filter(([key])=>filterKeys.includes(key)));}
  function nextHref(){const params=listParams();params.set('cursor',String(data.summary?.nextCursor||''));return `/${module.slug}?${params}`;}
  function filterHref(params:URLSearchParams){const applied=new URLSearchParams([...params].filter(([key,value])=>filterKeys.includes(key)&&value!==''));applied.sort();return '/'+module.slug+(applied.size?'?'+applied:'');}
  function viewHref(view:{q:string;status:string;filters?:Record<string,string>}){return filterHref(new URLSearchParams(view.filters??{q:view.q,status:view.status}));}
  const currentViewHref=$derived(filterHref(listParams()));
  const appliedQuery=$derived(page.url.searchParams.get('q')||page.url.searchParams.get('status'));

  function contextLabel(key:string,value:string){if(['customer_id','supplier_id'].includes(key))return data.lookups?.[key==='customer_id'?'customers':'suppliers']?.find(item=>item.id===value.toLowerCase())?.name||'Ausgewählt';if(key==='metric')return ({ordered_net:'Beauftragter Nettowert',invoiced_net:'Fakturierter Nettowert',performance_value:'Bewertete Leistung',received_payments:'Zahlungseingänge'} as Record<string,string>)[value]||value;if(['product_id','order_id'].includes(key)){const ref=key==='product_id'?'products':'orders';return data.lookups?.[ref]?.find(item=>item.id===value)?.name||'Gezielt ausgewählt';}if(['from','to','as_of','required_on'].includes(key))return display(value,'date');if(value==='true')return 'Ja';if(value==='false')return 'Nein';return display(value,key);}
  let searchTimer:ReturnType<typeof setTimeout>|undefined,liveHref='',shownHref='',requestedHref='';
  $effect(()=>{const applied=page.url.searchParams.get('q')||'';const here=page.url.pathname+page.url.search;untrack(()=>{if(here!==liveHref){clearTimeout(searchTimer);query=applied;}});status=page.url.searchParams.get('status')||'';if(here!==shownHref){shownHref=here;selected=[];}});
  /** Results follow the typing; Enter searches at once. The address keeps the search so it can be shared and restored. */
  function typed(){clearTimeout(searchTimer);searchTimer=setTimeout(()=>void apply(true),350);}
  $effect(()=>()=>clearTimeout(searchTimer));
  let shownModule=$state('');
  $effect(()=>{if(module.slug!==shownModule){shownModule=module.slug;editor=false;editorInitial={};activeAction=null;}});
  // Kit 3 shallow replacement changes page.state/page.shallow, not page.url.
  // Consume a create request once per completed navigation, never on data refresh.
  afterNavigate(()=>untrack(()=>{
    const requested=new URL(window.location.href);
    if(requested.pathname.replace(/\/$/,'')!==`/${module.slug}`||requested.searchParams.get('create')!=='1')return;
    const consumed=new URL(requested.href);consumed.searchParams.delete('create');
    const order=requested.searchParams.get('purchase_order_id')??'';receivingOrder=module.slug==='stock'&&/^[a-f0-9-]{36}$/i.test(order)?order:'';
    if(canCreate)openEditor(data.summary?.createInitialValues||{});
    // History availability must not prevent working in the already opened editor.
    void replaceState(consumed,page.state).catch(()=>{});
  }));
  /** Set while a slab is created from a delivery that is being booked. */
  let receivingOrder=$state('');
  function openEditor(initial:Row=data.summary?.createInitialValues||{}){editorInitial=initial;editor=true;}
  function createDispatch({day,employeeId}:{day:string;employeeId?:string}){if(canCreate)openEditor(dispatchCreateContext(day,employeeId));}
  function resetHref(clearContext=false){const params=clearContext?new URLSearchParams():listParams();params.delete('q');params.delete('status');if(clearContext&&module.slug==='dispatch')for(const key of ['mode','date','employee_id']){const value=page.url.searchParams.get(key);if(value)params.set(key,value);}return `/${module.slug}${params.size?'?'+params:''}`;}
  onMount(()=>{try{const stored=JSON.parse(localStorage.getItem(`schubert-views:${data.user?.id}:${module.slug}`)||'[]');savedViews=Array.isArray(stored)?stored.filter(v=>v&&typeof v.name==='string'&&typeof v.q==='string'&&typeof v.status==='string'):[];}catch{savedViews=[];}});
  function search(event?:SubmitEvent){event?.preventDefault();clearTimeout(searchTimer);void apply(false);}
  async function apply(live:boolean){
    const params=listParams(),text=query.trim();if(text)params.set('q',text);else params.delete('q');if(status)params.set('status',status);else params.delete('status');
    const href=`/${module.slug}${params.size?'?'+params:''}`;if(live&&href===(requestedHref||`/${module.slug}${listParams().size?'?'+listParams():''}`))return;
    liveHref=live?href:'';requestedHref=href;try{await goto(href,{reset:false,replace:live});}finally{if(requestedHref===href)requestedHref='';}
  }
  function saveView(){
    viewError='';viewMessage='';const name=viewName.trim();
    if(!name){viewError='Bitte geben Sie einen Namen für die Ansicht ein.';return;}
    const next=[...savedViews.filter(v=>v.name!==name),{name,q:query,status,filters:{...Object.fromEntries(listParams()),q:query,status}}];
    try{localStorage.setItem(`schubert-views:${data.user?.id}:${module.slug}`,JSON.stringify(next));savedViews=next;viewName='';viewMessage='Ansicht „'+name+'“ auf diesem Gerät gespeichert.';}
    catch{viewError='Die Ansicht konnte auf diesem Gerät nicht gespeichert werden.';}
  }
  function toggle(id:string,checked:boolean){selected=checked?[...new Set([...selected,id])]:selected.filter(v=>v!==id);}
  /** Lists name the person or company; the number stays searchable and visible in the record. */
  function partyName(value:string){return value.replace(/^\S*\d\S* · /,'');}
  function cellValue(record:Row,key:string){
    if(key==='amount_net'||isMoney(key))return currencyAmount(record[key],record.currency);
    if(key==='invoice_number')return record.invoice_number||record.document_number||'Beleg';
    if(['party_name','customer_name','supplier_name'].includes(key)){const id=key.replace(/_name$/,'_id');return partyName(record[key]||display(record[id],id,data));}
    if(key.endsWith('_name')&&record[key]===undefined)return display(record[key.replace(/_name$/,'_id')],key.replace(/_name$/,'_id'),data);
    if(key==='quantity'&&record.unit)return display(record.quantity,'quantity')+' '+display(record.unit);
    return display(record[key],module.fields.find(f=>f.key===key)?.type==='date'?'date':key,data);
  }
  function isMoney(key:string){return moneyKey.test(key);}
  const isNumeric=(key:string)=>isMoney(key)||['quantity','days','weekly_hours','days_effect'].includes(key);
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date());
  const settledStatuses=['done','completed','cancelled','closed','paid','won','lost','accepted','rejected','archived','superseded','expired','consumed','received'];
  function overdue(record:Row,key:string){
    if(!['due_date','next_contact','inspection_due','next_due_date','required_on'].includes(key)||!record[key]||settledStatuses.includes(record.status)||record.payment_status==='paid'||(record.open_amount!==undefined&&Number(record.open_amount)===0))return false;
    if(module.slug==='invoices'&&record.status==='draft')return false;
    return String(record[key]).slice(0,10)<today;
  }
  const columnLabel=(key:string)=>({customer_name:'Kunde',supplier_name:'Lieferant',party_name:'Geschäftspartner',valid_until:'Gültig bis',net_total:'Netto',gross_total:'Brutto',budget_net:'Auftragswert netto'} as Record<string,string>)[key]||module.fields.find(f=>f.key===key)?.label||label(key);
  /** The whole row opens the record; controls, links and text selection keep their own behaviour. */
  function openRow(event:MouseEvent,record:Row){
    if(event.defaultPrevented||(event.target as HTMLElement).closest('a,button,input,label')||window.getSelection()?.toString())return;
    if(selectionMode){toggle(record.id,!selected.includes(record.id));return;}
    const href=`/${module.slug}/${record.id}`;
    if(event.metaKey||event.ctrlKey||event.button===1)window.open(href,'_blank','noopener');else void goto(href);
  }
</script>
<div class="page-heading" data-tour="records-heading"><h1>{module.label}</h1><div class="page-heading-actions">{#if canExport}<button class="btn" onclick={()=>exporting=true}><Icon name="download" size={17}/>Export</button>{/if}{#if canCreate}<button class="btn" class:primary={!createSecondary} onclick={()=>openEditor()}><Icon name="plus" size={17}/>{createLabel}</button>{/if}</div></div>
{#if module.slug==='products'}<CatalogReferenceBanner {data}/>{/if}{#if !rows.length&&!appliedQuery&&!contextFilters.length&&!createBlocked}<WorkflowGuide {data}/>{/if}{#if module.slug==='credit-offsets'}<CreditOffset {data}/>{/if}{#if ['documents','imports','price-imports'].includes(module.slug)&&!module.readOnly&&!module.readonly}<UploadPanel {data} importMode={module.slug!=='documents'} entityType={uploadCustomer?'customers':undefined} entityId={uploadCustomer?.id} entityName={uploadCustomer?.name}/>{/if}
{#if module.slug==='dispatch'}<DispatchCalendar {data} oncreate={canCreate?createDispatch:undefined}/>{/if}
<section class="panel records-workspace" aria-label={module.label}>
  <form class="record-toolbar" onsubmit={search} role="search">
      <div class="search-field">
        <Icon name="search" size={18}/>
        <label class="sr-only" for="record-search">{module.label} durchsuchen</label>
        <input id="record-search" type="search" autocomplete="off" enterkeyhint="search" bind:value={query} oninput={typed} placeholder={['customers','suppliers'].includes(module.slug)?'Name, Ort, Telefon oder E-Mail':columns.includes('customer_name')?'Bezeichnung, Nummer oder Kunde':'Suchen'}/>
      </div>
      <button type="button" class="btn record-filter-toggle" aria-expanded={filtersOpen} aria-controls="record-filters" onclick={()=>filtersOpen=!filtersOpen}>
        <Icon name="filter" size={17}/>Filter{#if page.url.searchParams.get('status')||contextFilters.length}<span class="record-filter-active">aktiv</span>{/if}
      </button>
      {#if rows.length&&module.actions.length}<button type="button" class="btn record-select-toggle" aria-pressed={selectionMode}
        onclick={()=>{selectionMode=!selectionMode;if(!selectionMode)selected=[];}}>{selectionMode?'Fertig':'Auswählen'}</button>{/if}
      <p class="record-result-count" role="status">{#if shownTotal===undefined&&data.summary?.hasMore}{rows.length} Einträge je Seite{:else}{shownTotal??rows.length} {(shownTotal??rows.length)===1?'Eintrag':'Einträge'}{/if}</p>
  </form>
  <div id="record-filters" class="record-filters" hidden={!filtersOpen}>
    <form class="record-filter-form" onsubmit={search}>
      <div class="field">
        <label for="record-status">Status filtern</label>
        <select use:searchableSelect={status} id="record-status" class="field-control filter-select" bind:value={status}>
          <option value="">Alle Status</option>
          {#each availableStatuses as item}<option value={item}>{statusName(item)}</option>{/each}
        </select>
      </div>
      <button type="submit" class="btn">Anwenden</button>
      {#if appliedQuery}<a class="text-link" href={resetHref()}>Suche und Status zurücksetzen</a>{/if}
    </form>
    <details class="record-save-view"><summary>Aktuelle Filter als Ansicht speichern</summary><div class="toolbar"><div class="field"><label for="view-name">Name der Ansicht</label><input id="view-name" bind:value={viewName} placeholder="Zum Beispiel Offene Vorgänge"/></div><button class="btn" onclick={saveView}>Ansicht speichern</button></div>{#if viewError}<p class="field-error" role="alert">{viewError}</p>{:else if viewMessage}<p class="field-help" role="status">{viewMessage}</p>{/if}</details>
  </div>
  {#if quickStatuses.length>1||module.slug==='documents'||ownTasks||page.url.searchParams.get('status')}<nav class="status-filters" aria-label="Nach Status filtern">
    <a href={statusHref('')} class:active={!page.url.searchParams.get('status')} aria-current={!page.url.searchParams.get('status')?'true':undefined}>Alle <span>{allCount}</span></a>
    {#each quickStatuses as item}<a href={statusHref(item)} class:active={page.url.searchParams.get('status')===item} aria-current={page.url.searchParams.get('status')===item?'true':undefined}>{statusName(item)} <span>{item==='active'&&activeStatusGroup(module.slug)?activeCount:statusCounts[item]??0}</span></a>{/each}{#if ownTasks}<a class="archive-switch" href={mineHref()} class:active={onlyMine} aria-current={onlyMine?'true':undefined}><Icon name="user" size={15}/>Nur meine Aufgaben</a>{/if}{#if module.slug==='documents'}<a class="archive-switch" href={archiveHref()} class:active={showsArchive} aria-current={showsArchive?'true':undefined}><Icon name="briefcase" size={15}/>{showsArchive?'Archiv verlassen':'Archiv'}</a>{/if}
  </nav>{/if}
{#if contextFilters.length&&!(module.slug==='dispatch'&&contextFilters.every(([key])=>key==='order_id'))}<div class="notice info"><Icon name="filter" size={17}/><div><strong class="small">{page.url.searchParams.has('metric')?'Aus der Auswertung übernommene Auswahl':contextFilters.some(([key])=>key==='order_id')?'Auswahl für diesen Auftrag':'Aktive Auswahl'}</strong><p class="field-help">{contextFilters.map(([key,value])=>(filterNames[key]||label(key))+': '+contextLabel(key,value)).join(' · ')}</p>{#if page.url.searchParams.get('metric')==='performance_value'}<p class="field-help mt">Gezeigt wird je Auftrag der letzte bestätigte Leistungsstand bis zum Stichtag. Er kann vor Beginn des gewählten Zeitraums liegen.</p>{:else if page.url.searchParams.get('metric')==='ordered_net'}<p class="field-help mt">Diese Aufträge haben im gewählten Zeitraum eine Annahme oder einen wirksamen Nachtrag. Der Auftragsgesamtwert kann mehrere Ereignisse enthalten.</p>{:else if page.url.searchParams.get('metric')==='received_payments'}<p class="field-help mt">Eingänge und belegte Kundenerstattungen bilden die Kennzahl. Bei einem Geschäftsbereich zählt nur die zugeordnete Teilmenge; die Belegliste zeigt jeweils die vollständige Zahlung.</p>{/if}{#if contextCustomer}<a class="btn small mt" href={`/customers/${contextCustomer.id}`}><Icon name="arrow" size={14}/>Zur Kundenübersicht</a>{/if}<a class="text-link mt" href={resetHref(true)}>Alle Filter aufheben<Icon name="close" size={12}/></a></div></div>{/if}
{#if savedViews.length}<div class="subnav" aria-label="Gespeicherte Ansichten">{#each savedViews as view}<a class:active={currentViewHref===viewHref(view)} aria-current={currentViewHref===viewHref(view)?'true':undefined} href={viewHref(view)}>{view.name}</a>{/each}</div>{/if}
{#if selected.length}<div class="notice info"><Icon name="check"/><div class="notice-content">{selected.length} {selected.length===1?'Eintrag':'Einträge'} ausgewählt<div class="inline-actions mt">{#each module.actions.filter(a=>(a.permission?permitted(data,a.permission):permitted(data,module.permission||''))&&rows.filter(r=>selected.includes(r.id)).every(r=>!a.statuses?.length||a.statuses.includes(r.status||r.legal_status))) as action}<button class="btn small" onclick={()=>activeAction=action}>{action.label}</button>{/each}<button class="btn small ghost" onclick={()=>selected=[]} style="white-space:nowrap">Auswahl aufheben</button></div></div></div>{/if}
{#if rows.length}<div class="record-rows"><div class="table-scroll records-table" use:scrollRegion={module.label}><table class="data-table"><thead><tr>{#if selectionMode}<th style="width:44px"><input type="checkbox" aria-label="Alle sichtbaren Einträge auswählen" indeterminate={selected.length>0&&selected.length<rows.length} checked={rows.length>0&&selected.length===rows.length} onchange={(e)=>selected=e.currentTarget.checked?rows.map(r=>r.id):[]}/></th>{/if}{#each columns as key}<th class:number={isNumeric(key)}>{columnLabel(key)}</th>{/each}</tr></thead>
<tbody>{#each rows as record (record.id)}<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions --><tr class:selected={selected.includes(record.id)} onclick={(event)=>openRow(event,record)}>{#if selectionMode}<td><input type="checkbox" checked={selected.includes(record.id)} aria-label={`${recordName(record,data)} auswählen`} onchange={(e)=>toggle(record.id,e.currentTarget.checked)}/></td>{/if}{#each columns as key,index}<td class:number={isNumeric(key)} class:date={/_at$|_date$|date$|_until$|_on$|_due$|^next_/.test(key)} class:overdue={overdue(record,key)}>{#if key.includes('status')}<Status value={record[key]}/>{:else if index===0}<a class="record-title" href={`/${module.slug}/${record.id}`}>{cellValue(record,key)}</a>{#if module.slug==='tasks'&&record.source_label}<span class="record-subtitle">{record.source_label}</span>{:else if record.number&&record.number!==record[key]}<span class="record-subtitle">{record.number}</span>{:else if record.original_name&&record.original_name!==record[key]}<span class="record-subtitle">{record.original_name}</span>{/if}{:else if record[key]===null||cellValue(record,key)==='—'}<span class="empty-value">–</span>{:else}{cellValue(record,key)}{#if overdue(record,key)}<span class="record-subtitle">überfällig</span>{/if}{/if}</td>{/each}</tr>{/each}</tbody></table></div>
<ul class="mobile-records">{#each rows as record (record.id)}<li class="mobile-record">{#if selectionMode}<label class="mobile-select"><input type="checkbox" checked={selected.includes(record.id)} aria-label={`${recordName(record,data)} auswählen`} onchange={(e)=>toggle(record.id,e.currentTarget.checked)}/></label>{/if}<div class="mobile-record-body"><span class="mobile-record-head"><a href={`/${module.slug}/${record.id}`}>{recordName(record,data)}{#if module.slug==='tasks'&&record.source_label}<span class="record-subtitle">{record.source_label}</span>{/if}</a>{#if module.slug!=='audit'&&(record.status||record.legal_status)}<Status value={record.status||record.legal_status}/>{/if}</span><span class="mobile-record-details">{#each columns.filter(k=>!k.includes('status')&&!['title','name'].includes(k)&&!['—',recordName(record,data)].includes(cellValue(record,k))) as key}<span class:strong={isMoney(key)} class:overdue={overdue(record,key)}>{#if !isMoney(key)&&!key.endsWith('_name')&&!/city|phone|email|number|sku|kind|business_unit/.test(key)}{columnLabel(key)}:&nbsp;{/if}{cellValue(record,key)}{#if overdue(record,key)}, überfällig{/if}</span>{/each}</span></div></li>{/each}</ul></div>{/if}{#if !rows.length}<div class="empty-state"><div class="empty-icon"><Icon name={module.slug==='documents'?'file':'briefcase'} size={25}/></div><h3>{appliedQuery||contextFilters.length?'Keine passenden Einträge':showsArchive?'Das Archiv ist leer':'Hier sind noch keine Einträge'}</h3><p>{appliedQuery||contextFilters.length?'Passen Sie Ihre Suche oder die angezeigten Filter an.':canCreate?`Noch keine Einträge in „${module.label}“. Mit „${createLabel}“ legen Sie den ersten an.`:emptyHint}</p>{#if appliedQuery||contextFilters.length}<a class="btn" href={resetHref(!appliedQuery)}>Filter zurücksetzen</a>{/if}</div>{/if}{#if page.url.searchParams.has('cursor')||data.summary?.hasMore}<footer class="panel-footer">{#if page.url.searchParams.has('cursor')}<a class="text-link" href={currentViewHref}>Zur ersten Seite</a>{/if}{#if data.summary?.hasMore}<span class="small muted">Weitere Einträge sind verfügbar.</span><a class="btn small" href={nextHref()}>Nächste Seite<Icon name="arrow" size={14}/></a>{/if}</footer>{/if}</section>
{#if editor}<RecordEditor {data} initialValues={editorInitial} returnTo={receivingOrder?id=>`/purchase-orders/${receivingOrder}?receive=${id}`:undefined} onclose={()=>{editor=false;receivingOrder='';}}/>{/if}{#if activeAction}<ActionDialog {data} action={activeAction} records={rows.filter(r=>selected.includes(r.id))} onclose={()=>activeAction=null} onsaved={()=>{showSavedToast(selected.length>1?`${activeAction?.label}: ${selected.length} Einträge erledigt.`:actionDoneText(activeAction!));selected=[];}}/>{/if}

{#if exporting}<ExportDialog {data} filters={exportFilters} onclose={()=>exporting=false}/>{/if}


<style>
  .record-toolbar { display: flex; align-items: center; gap: 8px; padding: 12px 14px; }
  .record-toolbar .search-field { flex: 1 1 260px; max-width: 460px; }
  .record-filter-toggle[aria-expanded=true], .record-select-toggle[aria-pressed=true] { background: var(--accent-wash); color: var(--forest); border-color: color-mix(in srgb, var(--forest) 40%, var(--line)); }
  .record-filter-active { padding: 0 7px; border-radius: 99px; background: var(--forest); color: var(--on-accent); font-size:14px; font-weight: 600; }
  .record-result-count { margin-left: auto; padding-right: 4px; color: var(--muted); font-size: 14px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .record-filters { display: flex; align-items: flex-start; flex-wrap: wrap; gap: 12px 28px; padding: 4px 14px 16px; }
  .record-filters[hidden] { display: none; }
  .record-filter-form { display: flex; align-items: flex-end; flex-wrap: wrap; gap: 10px; }
  .record-filter-form .field { width: 16rem; }
  .record-filter-form .text-link { min-height: 44px; }
  .record-save-view { flex: 0 1 26rem; align-self: flex-end; }
  .record-save-view .toolbar { align-items: flex-end; margin: 0; }
  .record-save-view .field { flex: 1 1 12rem; }
  .status-filters { display: flex; gap: 4px; padding: 0 14px 12px; overflow: auto hidden; scrollbar-width: none; }
  .status-filters a { display: flex; align-items: center; gap: 7px; flex: none; min-height: 34px; padding: 4px 12px; border: 1px solid var(--line); border-radius: 99px; color: var(--muted); font-size: 14px; font-weight: 550; }
  .status-filters a:hover { border-color: var(--muted); color: var(--ink); }
  .status-filters a.active { border-color: var(--forest); background: var(--accent-wash); color: var(--forest); }
  .status-filters a:focus-visible { outline-offset: -2px; }
  .archive-switch { margin-left: auto; }
  .status-filters span { font-variant-numeric: tabular-nums; font-weight: 500; }
  .table-scroll { border-top: 1px solid var(--line); }
  tbody tr { cursor: pointer; }
  tbody tr.selected { background: var(--accent-wash); }
  .empty-value { color: var(--muted); }
  .overdue, .overdue .record-subtitle { color: var(--danger); font-weight: 600; }
  .overdue .record-subtitle { display: block; font-weight: 500; }
  /* The space decides, not the device: with the navigation or the assistant open a tablet reads the compact list. */
  .record-rows { container: records / inline-size; }
  @container records (max-width: 779.9px) { .records-table { display: none; } }
  @container records (min-width: 780px) { .mobile-records { display: none; } }
  .data-table td:first-child, .data-table th:first-child { min-width: 13rem; }
  .mobile-records { margin: 0; padding: 0; list-style: none; border-top: 1px solid var(--line); }
  .mobile-record { display: flex; align-items: stretch; padding: 0; border-bottom: 1px solid var(--line-soft); }
  .mobile-record:last-child { border-bottom: 0; }
  .mobile-record-body { position: relative; flex: 1; min-width: 0; padding: 14px; }
  .mobile-record-body:has(a:active) { background: var(--wash); }
  /* The title is the link; its hit area covers the whole entry. */
  .mobile-record-head a::after { content: ''; position: absolute; inset: 0; }
  .mobile-record-head a:focus-visible { outline: none; }
  .mobile-record-head a:focus-visible::after { outline: 2px solid var(--forest); outline-offset: -3px; border-radius: var(--radius-control); }
  .mobile-select { display: grid; place-items: center; width: 48px; }
  .mobile-select input { width: 22px; height: 22px; }
  .mobile-record-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin: 0; }
  .mobile-record-head a { min-width: 0; color: var(--ink); font-weight: 600; font-size: 16px; line-height: 1.35; overflow-wrap: anywhere; }
  .mobile-record-head .record-subtitle { display: block; margin-top: 2px; color: var(--muted); font-size: 14px; font-weight: 400; }
  .mobile-record-details { display: flex; flex-wrap: wrap; gap: 2px 14px; margin-top: 5px; color: var(--muted); font-size: 15px; }
  .mobile-record-details .strong { color: var(--ink); font-weight: 600; }
  @media (max-width: 760px) {
    .record-toolbar { flex-wrap: wrap; padding: 12px; }
    .record-toolbar .search-field { flex-basis: 100%; max-width: none; }
    .record-toolbar :global(.btn) { min-height: 44px; }
    .record-filters { padding-inline: 12px; }
    .record-filter-form, .record-filter-form .field { width: 100%; }
    .status-filters { padding-inline: 12px; }
    .status-filters a { min-height: 40px; font-size: 15px; }
  }
</style>
