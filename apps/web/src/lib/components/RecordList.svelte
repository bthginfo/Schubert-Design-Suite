<script lang="ts">
  import {onMount,untrack} from 'svelte';
  import {afterNavigate,goto} from '$app/navigation';
  import {page} from '$app/state';
  import {activeStatusGroup,isActiveStatus} from '@schubert/contracts';
  import {ownTaskRoles} from '@schubert/domain';
  import {actionDoneText} from '#lib/client/action-done.ts';
  import {display,label,permitted} from '#lib/client/api.ts';
  import {dispatchCreateContext} from '#lib/client/create-context.ts';
  import {commonStatus,dueWordsFor,looksFor,lookNames,resultSentence,stateNames,visibleColumns,type Look} from '#lib/client/list-view.ts';
  import {showSavedToast} from '#lib/client/saved-toast.ts';
  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import {dayOf} from '#lib/client/today.ts';
  import type {Action,AppData,Row} from '#lib/client/types.ts';
  import ActionDialog from './ActionDialog.svelte';
  import CatalogReferenceBanner from './CatalogReferenceBanner.svelte';
  import CreditOffset from './CreditOffset.svelte';
  import DispatchCalendar from './DispatchCalendar.svelte';
  import ExportDialog from './ExportDialog.svelte';
  import Icon from './Icon.svelte';
  import RecordEditor from './RecordEditor.svelte';
  import UploadPanel from './UploadPanel.svelte';
  import WorkflowGuide from './WorkflowGuide.svelte';
  import ListFilters,{type Mark} from './list/ListFilters.svelte';
  import RecordBoard from './list/RecordBoard.svelte';
  import RecordCards from './list/RecordCards.svelte';
  import RecordPictures from './list/RecordPictures.svelte';
  import RecordPreview from './list/RecordPreview.svelte';
  import RecordTable from './list/RecordTable.svelte';
  import SlabStore from './stock/SlabStore.svelte';
  import ViewSwitch from './ui/ViewSwitch.svelte';
  type View={name:string;q:string;status:string;filters?:Record<string,string>};
  let {data}:{data:AppData}=$props();
  let query=$state(''),status=$state(''),selected:string[]=$state([]),editor=$state(false),editorInitial:Row=$state({}),activeAction:Action|null=$state(null),actionRows:Row[]=$state([]);
  let savedViews:View[]=$state([]),viewName=$state(''),viewError=$state(''),viewMessage=$state(''),exporting=$state(false),filtersOpen=$state(false),selecting=$state(false),uploading=$state(false);
  const module=$derived(data.module!),slug=$derived(module.slug),rows=$derived(data.records||[]),role=$derived(data.context?.role??'');
  const today=dayOf(Date.now());
  const may=(permission:string)=>permitted(data,permission);

  // --- What may be done here
  // The server rejects commercial order changes for field and dispatch roles, so no create button there.
  // Office follow-ups that field roles may still create stay available as a secondary action.
  const createBlocked=$derived(slug==='orders'&&['Employee','Workshop','Dispatcher'].includes(role));
  const createSecondary=$derived(['Employee','Workshop'].includes(role)&&['tasks','work-packages'].includes(slug));
  const createLabels:Record<string,string>={'bank-imports':'Kontoauszug hinzufügen',dunning:'Zahlungserinnerung vorbereiten',datev:'DATEV-Übergabe vorbereiten','accounting-periods':'Buchungsperiode anlegen','cost-estimates':'Restschätzung vorbereiten','performance-valuations':'Leistungsbewertung vorbereiten','liquidity-openings':'Anfangsbestand vorbereiten'};
  const createLabel=$derived(createLabels[slug]||module.singular+' anlegen');
  /** On the phone the verb is enough beside the title; the whole name stays for everyone who hears the page. */
  const createWords=$derived(createLabel.split(/ (?=\S+$)/));
  const canCreate=$derived(slug!=='documents'&&!module.readOnly&&!module.readonly&&permitted(data,module.permission||`${module.commandPrefix}.create`)&&!createBlocked);
  const canExport=$derived((permitted(data,'finance')||permitted(data,'finance.read'))&&(permitted(data,module.permission||'')||permitted(data,(module.permission||'')+'.read')));
  const canUpload=$derived(['documents','imports','price-imports'].includes(slug)&&!module.readOnly&&!module.readonly);
  // Without a create button the empty list says where its entries come from.
  const emptyHint=$derived(slug==='orders'&&['Employee','Workshop'].includes(role)?'Aufträge erscheinen hier, sobald Sie eingeplant sind.':'Einträge entstehen hier aus dem zugehörigen Vorgang.');
  /** The next steps a row offers, without the ones that end or undo it. */
  const ending=/cancel|reject|lost|withdraw|close|archive|block|dispute|draft|revise|correct|rollback/;
  const allowed=(action:Action)=>action.permission?permitted(data,action.permission):permitted(data,module.permission||'');
  const fits=(action:Action,row:Row)=>!action.statuses?.length||action.statuses.includes(row.status||row.legal_status);
  const actionsFor=(row:Row)=>module.actions.filter(action=>allowed(action)&&!!action.statuses?.length&&fits(action,row)&&!ending.test(action.name.split('.').at(-1)??''));
  const bulkActions=$derived(module.actions.filter(action=>allowed(action)&&rows.filter(row=>selected.includes(row.id)).every(row=>fits(action,row))));
  function start(action:Action,records:Row[]){actionRows=records;activeAction=action;}

  // --- The address holds every filter, so a list can be shared, saved and restored
  const filterKeys=['archived','q','status','from','to','business_unit','bucket','currency','disputed','as_of','product_id','required_on','unallocated','direction','order_id','metric','mode','date','employee_id','customer_id','supplier_id','assigned_to','due','waiting'];
  const param=(key:string)=>page.url.searchParams.get(key);
  function normalizedFilters(){const params=new URLSearchParams([...page.url.searchParams]),legacy=params.get('order');if(legacy&&!params.has('order_id'))params.set('order_id',legacy);params.delete('order');return params;}
  function listParams(){return new URLSearchParams([...normalizedFilters()].filter(([key])=>filterKeys.includes(key)));}
  /** The calendar keeps its list open while filters change. */
  const listHref=(params:URLSearchParams)=>{if(slug==='dispatch'&&param('view')==='list')params.set('view','list');return `/${slug}${params.size?'?'+params:''}`;};
  function hrefWith(changes:Record<string,string|null|undefined>){const params=listParams();for(const [key,value] of Object.entries(changes)){if(value)params.set(key,value);else params.delete(key);}return listHref(params);}
  function filterHref(params:URLSearchParams){const applied=new URLSearchParams([...params].filter(([key,value])=>filterKeys.includes(key)&&value!==''));applied.sort();return '/'+slug+(applied.size?'?'+applied:'');}
  const viewHref=(view:View)=>filterHref(new URLSearchParams(view.filters??{q:view.q,status:view.status}));
  const currentViewHref=$derived(filterHref(listParams()));
  function nextHref(){const params=listParams();params.set('cursor',String(data.summary?.nextCursor||''));if(look==='board')params.set('view','board');return listHref(params);}
  /** Everything off; the calendar keeps its period and person. */
  function resetHref(){const params=new URLSearchParams();if(slug==='dispatch')for(const key of ['mode','date','employee_id']){const value=param(key);if(value)params.set(key,value);}return listHref(params);}
  const exportFilters=$derived(new URLSearchParams({kind:slug,...Object.fromEntries([...normalizedFilters()].filter(([key])=>filterKeys.includes(key)))}));

  // --- Marks
  const statusCounts=$derived((data.summary?.statusCounts??{}) as Record<string,number>),quick=$derived((data.summary?.quick??{}) as {mine?:number;week?:number;late?:number;waiting?:number});
  const workflow=$derived([...(module.states||[]),...module.actions.flatMap(action=>[...(action.statuses||[]),...(action.targetStatus?[action.targetStatus]:[])])]);
  /** Status filters with the number of matches, in the order the work moves through them. */
  const quickStatuses=$derived.by(()=>{
    const position=(value:string)=>{const index=workflow.indexOf(value);return index<0?99:index;};
    const entries=Object.keys(statusCounts).sort((a,b)=>position(a)-position(b)||statusCounts[b]!-statusCounts[a]!);
    const active=param('status');if(active&&active!=='active'&&!entries.includes(active))entries.push(active);
    // One entry for everything still being worked on – the same definition the start page counts.
    if(activeStatusGroup(slug)&&(active==='active'||entries.filter(entry=>isActiveStatus(slug,entry)).length>1))entries.unshift('active');
    return entries;
  });
  const availableStatuses=$derived([...new Set([...[param('status')].filter((value):value is string=>!!value),...workflow,...rows.map(row=>row.status||row.legal_status).filter(Boolean),...(module.fields.find(field=>field.key==='status')?.options||[]).map(option=>option.value)])]);
  const names=$derived(stateNames(slug,[...new Set([...workflow,...quickStatuses,...availableStatuses])]));
  const statusName=(value:string)=>names[value]??display(value,'status');
  const allCount=$derived(Object.values(statusCounts).reduce((sum,count)=>sum+count,0));
  const activeCount=$derived(Object.entries(statusCounts).reduce((sum,[value,count])=>sum+(isActiveStatus(slug,value)?count:0),0));
  /** Some lists, such as the processing log, are not counted per state; then no number is better than a zero. */
  const counted=$derived(!!data.summary?.statusCounts);
  const stateMarks=$derived<Mark[]>(quickStatuses.length>1||param('status')?[{key:'',name:'Alle',href:hrefWith({status:null}),active:!param('status'),count:counted?allCount:undefined},...quickStatuses.map(value=>({key:value,name:statusName(value),href:hrefWith({status:value}),active:param('status')===value,count:!counted?undefined:value==='active'&&activeStatusGroup(slug)?activeCount:statusCounts[value]??0}))]:[]);
  const own=$derived(data.context?.employeeId??null),onlyMine=$derived(!!own&&param('assigned_to')===own);
  const showsArchive=$derived(slug==='documents'&&param('archived')==='true');
  const quickMarks=$derived.by<Mark[]>(()=>{
    const marks:Mark[]=[],toggle=(key:string,value:string,name:string,count:number|undefined,icon?:string)=>{const active=param(key)===value;if(active||count)marks.push({key:key+value,name,href:hrefWith({[key]:active?null:value}),active,count,icon,removes:true});};
    // Everybody with office rights sees all entries; this keeps the own ones one click away.
    if(own&&(slug==='tasks'?!ownTaskRoles.includes(role):!['Employee','Workshop'].includes(role)))toggle('assigned_to',own,'Meine',quick.mine,'user');
    const due=dueWordsFor(slug);toggle('due','late',due.late.mark,quick.late);toggle('due','week',due.week.mark,quick.week);
    if(slug!=='quotes')toggle('waiting','customer','Wartet auf Kunden',quick.waiting);
    if(slug==='documents')marks.push({key:'archive',name:showsArchive?'Archiv verlassen':'Archiv',href:hrefWith({status:null,archived:showsArchive?null:'true'}),active:showsArchive,icon:'briefcase'});
    return marks;
  });
  const filterNames:Record<string,string>={customer_id:'Kunde',supplier_id:'Lieferant',metric:'Kennzahl',from:'Von',to:'Bis',business_unit:'Geschäftsbereich',bucket:'Fälligkeitsgruppe',currency:'Währung',disputed:'Strittig',as_of:'Stichtag',product_id:'Material',required_on:'Bedarf am',unallocated:'Ohne Zuordnung',direction:'Zahlungsrichtung',order_id:'Auftrag',assigned_to:'Zuständig',employee_id:'Person'};
  const contextFilters=$derived([...normalizedFilters()].filter(([key,value])=>filterKeys.includes(key)&&!['archived','q','status','mode','date','due','waiting',...(slug==='dispatch'?['employee_id']:[])].includes(key)&&!(key==='assigned_to'&&value===own)));
  const metrics:Record<string,string>={ordered_net:'Beauftragter Nettowert',invoiced_net:'Fakturierter Nettowert',performance_value:'Bewertete Leistung',received_payments:'Zahlungseingänge'};
  function contextLabel(key:string,value:string){
    const look=(reference:string)=>data.lookups?.[reference]?.find(item=>item.id===value.toLowerCase())?.name;
    if(key==='customer_id')return look('customers')||'Ausgewählt';if(key==='supplier_id')return look('suppliers')||'Ausgewählt';if(['assigned_to','employee_id'].includes(key))return look('employees')||'Ausgewählte Person';
    if(key==='metric')return metrics[value]||value;if(key==='product_id')return look('products')||'Gezielt ausgewählt';if(key==='order_id')return look('orders')||'Gezielt ausgewählt';
    if(['from','to','as_of','required_on'].includes(key))return display(value,'date');if(value==='true')return 'Ja';if(value==='false')return 'Nein';return display(value,key);
  }
  const chosenMarks=$derived<Mark[]>(slug==='dispatch'&&contextFilters.every(([key])=>key==='order_id')?[]:contextFilters.map(([key,value])=>({key,name:`${filterNames[key]||label(key)}: ${contextLabel(key,value)}`,href:hrefWith({[key]:null}),active:true,removes:true})));
  const viewMarks=$derived<Mark[]>(savedViews.map(view=>({key:'view-'+view.name,name:view.name,href:viewHref(view),active:currentViewHref===viewHref(view)})));
  const filtered=$derived(!!(param('q')||param('status')||param('due')||param('waiting')||onlyMine||contextFilters.length));
  const contextCustomer=$derived((permitted(data,'crm')||permitted(data,'crm.read'))?data.lookups?.customers?.find(item=>item.id===param('customer_id')?.toLowerCase()):undefined);
  const uploadCustomer=$derived(slug==='documents'&&permitted(data,'crm')&&data.summary?.customerContext?.id===contextCustomer?.id?data.summary.customerContext:undefined);
  const metricHelp:Record<string,string>={performance_value:'Gezeigt wird je Auftrag der letzte bestätigte Leistungsstand bis zum Stichtag. Er kann vor Beginn des gewählten Zeitraums liegen.',ordered_net:'Diese Aufträge haben im gewählten Zeitraum eine Annahme oder einen wirksamen Nachtrag. Der Auftragsgesamtwert kann mehrere Ereignisse enthalten.',received_payments:'Eingänge und belegte Kundenerstattungen bilden die Kennzahl. Bei einem Geschäftsbereich zählt nur die zugeordnete Teilmenge; die Belegliste zeigt jeweils die vollständige Zahlung.'};
  const shownTotal=$derived(data.summary?.total as number|null|undefined);
  const sentence=$derived(resultSentence(slug,shownTotal,rows.length,!!data.summary?.hasMore,{status:param('status')??(data.summary?.hasMore?null:commonStatus(rows)),due:param('due'),mine:onlyMine,waiting:param('waiting')==='customer',query:param('q'),archived:showsArchive,other:contextFilters.length>0,quick}));

  // --- Looks
  const looks=$derived(looksFor(slug));
  let preferred=$state<Look>('list');
  const look=$derived.by<Look>(()=>{const asked=param('view') as Look;return looks.includes(asked)?asked:looks.includes(preferred)?preferred:'list';});
  /** Areas with their own picture of the work; the plain list stays one click away. */
  const docked=$derived(['dispatch','stock'].includes(slug)),plainList=$derived(!docked||param('view')==='list');
  function show(value:Look){
    preferred=value;try{localStorage.setItem(`schubert-look:${data.user?.id}:${slug}`,value);}catch{/* the choice then lasts until the page is left */}
    selecting=false;selected=[];previewId='';
    if(value==='board'||param('view')){const params=listParams();if(value==='board')params.set('view','board');void goto(`/${slug}${params.size?'?'+params:''}`,{reset:false,replace:true});}
  }
  $effect(()=>{const area=slug;untrack(()=>{let stored:string|null=null;try{stored=localStorage.getItem(`schubert-look:${data.user?.id}:${area}`);}catch{/* plain list */}preferred=looksFor(area).includes(stored as Look)?stored as Look:'list';});});
  // A board needs more than the first page of a list to show its trays side by side.
  $effect(()=>{if(look==='board'&&param('view')!=='board'&&data.summary?.hasMore){const params=untrack(listParams);params.set('view','board');void goto(`/${slug}?${params}`,{reset:false,replace:true});}});
  const columns=$derived(visibleColumns(module,rows,data,param('status')??''));
  /** With a filter for the day the nearest one comes first, as long as everything fits on this page. */
  const dueKey=$derived(({quotes:'valid_until',inquiries:'next_contact','purchase-orders':'delivery_date'} as Record<string,string>)[slug]??'due_date');
  const ordered=$derived(param('due')&&!data.summary?.hasMore?rows.toSorted((a,b)=>String(a[dueKey]??'9').localeCompare(String(b[dueKey]??'9'))):rows);
  let previewId=$state('');
  const preview=$derived(look==='list'&&!selecting?rows.find(row=>row.id===previewId):undefined);
  const previewable=$derived(!module.financial&&!['audit','jobs','document-versions'].includes(slug));
  function closePreview(){const id=previewId;previewId='';requestAnimationFrame(()=>document.querySelector<HTMLElement>(`.record-title[data-id="${id}"]`)?.focus());}

  // --- Search
  let searchTimer:ReturnType<typeof setTimeout>|undefined,liveHref='',shownHref='',requestedHref='';
  $effect(()=>{const applied=param('q')||'',here=page.url.pathname+page.url.search;untrack(()=>{if(here!==liveHref){clearTimeout(searchTimer);query=applied;}});status=param('status')||'';if(here!==shownHref){shownHref=here;selected=[];}});
  /** Results follow the typing; Enter searches at once. The address keeps the search so it can be shared and restored. */
  function typed(){clearTimeout(searchTimer);searchTimer=setTimeout(()=>void apply(true),350);}
  $effect(()=>()=>clearTimeout(searchTimer));
  function search(event?:SubmitEvent){event?.preventDefault();clearTimeout(searchTimer);void apply(false);}
  async function apply(live:boolean,changes:Record<string,string|null>={}){
    const href=hrefWith({q:query.trim()||null,status:status||null,...changes});if(live&&href===(requestedHref||listHref(listParams())))return;
    liveHref=live?href:'';requestedHref=href;try{await goto(href,{reset:false,replace:live});}finally{if(requestedHref===href)requestedHref='';}
  }

  // --- Creating
  let shownModule=$state('');
  $effect(()=>{if(slug!==shownModule){shownModule=slug;editor=false;editorInitial={};activeAction=null;selecting=false;filtersOpen=false;uploading=false;previewId='';readViews();}});
  // Kit 3 shallow replacement changes page.state/page.shallow, not page.url.
  // Consume a create request once per completed navigation, never on data refresh.
  afterNavigate(({from,type})=>untrack(()=>{
    // Back from a file, the row that was opened has the focus again: the next arrow key goes on from there.
    if(type!=='enter'&&from?.url.pathname.startsWith(`/${slug}/`))requestAnimationFrame(()=>{if(!document.activeElement||document.activeElement===document.body)[...document.querySelectorAll<HTMLElement>(`#main-content a[href="${CSS.escape(from.url.pathname)}"]`)].find(link=>link.getClientRects().length)?.focus({preventScroll:true});});
    const requested=new URL(window.location.href);
    if(requested.pathname.replace(/\/$/,'')!==`/${slug}`||requested.searchParams.get('create')!=='1')return;
    const consumed=new URL(requested.href);consumed.searchParams.delete('create');
    const order=requested.searchParams.get('purchase_order_id')??'';receivingOrder=slug==='stock'&&/^[a-f0-9-]{36}$/i.test(order)?order:'';
    if(canCreate)openEditor(data.summary?.createInitialValues||{});else if(canUpload)uploading=true;
    // History availability must not prevent working in the already opened editor.
    void goto(consumed,{shallow:true,replace:true,state:page.state}).catch(()=>{});
  }));
  /** Set while a slab is created from a delivery that is being booked. */
  let receivingOrder=$state('');
  function openEditor(initial:Row=data.summary?.createInitialValues||{}){editorInitial=initial;editor=true;}
  function createDispatch(context:{day:string;employeeId?:string;from?:number;to?:number}){if(canCreate)openEditor(dispatchCreateContext(context.day,context.employeeId,context.from,context.to));}

  // --- Own views, kept on this device
  function readViews(){try{const stored=JSON.parse(localStorage.getItem(`schubert-views:${data.user?.id}:${slug}`)||'[]');savedViews=Array.isArray(stored)?stored.filter(view=>view&&typeof view.name==='string'&&typeof view.q==='string'&&typeof view.status==='string'):[];}catch{savedViews=[];}viewName=viewError=viewMessage='';}
  onMount(readViews);
  function storeViews(next:View[]){try{localStorage.setItem(`schubert-views:${data.user?.id}:${slug}`,JSON.stringify(next));savedViews=next;return true;}catch{viewError='Die Ansicht konnte auf diesem Gerät nicht gespeichert werden.';return false;}}
  function saveView(event?:SubmitEvent){
    event?.preventDefault();viewError=viewMessage='';const name=viewName.trim();
    if(!name){viewError='Bitte geben Sie einen Namen für die Ansicht ein.';return;}
    if(storeViews([...savedViews.filter(view=>view.name!==name),{name,q:query,status,filters:{...Object.fromEntries(listParams()),q:query,status}}])){viewName='';viewMessage='Ansicht „'+name+'“ auf diesem Gerät gespeichert.';}
  }
  const currentView=$derived(savedViews.find(view=>viewHref(view)===currentViewHref));
  function removeView(){const gone=currentView;if(gone&&storeViews(savedViews.filter(view=>view!==gone)))viewMessage='Ansicht „'+gone.name+'“ entfernt.';}

  function toggle(id:string,checked:boolean){selected=checked?[...new Set([...selected,id])]:selected.filter(value=>value!==id);}
  const units=$derived(['orders','invoices','supplier-invoices'].includes(slug)?['bath','stone','memorial','service']:[]);
  const people=$derived(module.fields.some(field=>field.key==='assigned_to')&&!['Employee','Workshop'].includes(role)?data.lookups?.employees??[]:[]);
  const period=$derived(({invoices:'Ausgestellt',payments:'Gebucht','bank-transactions':'Gebucht','supplier-invoices':'Rechnungsdatum'} as Record<string,string>)[slug]??'Angelegt');
</script>
<svelte:window onkeydown={event=>{if(event.key==='Escape'&&preview&&!event.defaultPrevented&&!document.querySelector('[aria-modal="true"]')&&!(event.target as HTMLElement).closest?.('input,select,textarea'))closePreview();}}/>
<div class="page-heading list-heading" class:plain={plainList} data-tour="records-heading">
  <div><h1>{module.label}</h1>{#if plainList&&!docked}<p class="result" role="status">{sentence}</p>{/if}</div>
  <div class="page-heading-actions">
    {#if canExport}<button class="btn export" aria-label="Export" title="Liste exportieren" onclick={()=>exporting=true}><Icon name="download" size={18}/><span>Export</span></button>{/if}
    {#if canUpload&&(rows.length||filtered)}<button class="btn" class:primary={!canCreate} aria-expanded={uploading} onclick={()=>uploading=!uploading}><Icon name={uploading?'close':'upload'} size={18}/>{uploading?'Aufnahme schließen':slug==='documents'?'Dokument hochladen':'Datei einlesen'}</button>{/if}
    {#if canCreate}<button class="btn" class:primary={!createSecondary} onclick={()=>openEditor()}><Icon name="plus" size={18}/><span class="create"><span class="thing">{createWords[0]+' '}</span><span class="verb">{createWords[1]}</span></span></button>{/if}
  </div>
</div>
{#if slug==='products'}<CatalogReferenceBanner {data}/>{/if}
{#if !rows.length&&!filtered&&!createBlocked}<WorkflowGuide {data}/>{/if}
{#if slug==='credit-offsets'}<CreditOffset {data}/>{/if}
{#if canUpload&&(uploading||!rows.length&&!filtered)}<UploadPanel {data} importMode={slug!=='documents'} entityType={uploadCustomer?'customers':undefined} entityId={uploadCustomer?.id} entityName={uploadCustomer?.name}/>{/if}
{#if slug==='dispatch'}<DispatchCalendar {data} oncreate={canCreate?createDispatch:undefined}/>{:else if slug==='stock'}<SlabStore {data} oncreate={canCreate?()=>openEditor():undefined}/>{/if}
{#if plainList}<section class="records-workspace" aria-label={module.label}>
  <div class="tools">
    <form class="find" onsubmit={search} role="search">
      <div class="search-field">
        <Icon name="search" size={19}/>
        <label class="sr-only" for="record-search">{module.label} durchsuchen</label>
        <input id="record-search" type="search" autocomplete="off" enterkeyhint="search" bind:value={query} oninput={typed} placeholder={['customers','suppliers'].includes(slug)?'Name, Ort, Telefon oder E-Mail':module.fields.some(field=>field.key==='customer_id')?'Bezeichnung, Nummer oder Kunde':'Suchen'}/>
      </div>
    </form>
    <button type="button" class="btn ghost record-filter-toggle" aria-expanded={filtersOpen} aria-controls="record-filters" onclick={()=>filtersOpen=!filtersOpen}><Icon name="filter" size={18}/><span>Filter</span></button>
    <div class="looks wide">{@render looksAndSelection()}</div>
  </div>
  <ListFilters states={stateMarks} quick={quickMarks} chosen={chosenMarks} views={viewMarks}/>
  <div id="record-filters" class="record-filters well" hidden={!filtersOpen}>
    <div class="looks narrow">{@render looksAndSelection()}{#if canExport}<button type="button" class="btn ghost" onclick={()=>exporting=true}><Icon name="download" size={18}/>Export</button>{/if}</div>
    <div class="choices">
      <div class="field"><label for="record-status">Status filtern</label>
        <select use:searchableSelect={status} id="record-status" class="field-control" bind:value={status} onchange={()=>void apply(false)}><option value="">Alle Status</option>{#each availableStatuses as item}<option value={item}>{statusName(item)}</option>{/each}</select></div>
      {#if people.length>1}<div class="field"><label for="record-person">Zuständig</label>
        <select use:searchableSelect={param('assigned_to')} id="record-person" class="field-control" value={param('assigned_to')??''} onchange={event=>void apply(false,{assigned_to:event.currentTarget.value||null})}><option value="">Alle Personen</option>{#each people as person (person.id)}<option value={person.id}>{person.name}</option>{/each}</select></div>{/if}
      {#if units.length}<div class="field"><label for="record-unit">Geschäftsbereich</label>
        <select use:searchableSelect={param('business_unit')} id="record-unit" class="field-control" value={param('business_unit')??''} onchange={event=>void apply(false,{business_unit:event.currentTarget.value||null})}><option value="">Alle Bereiche</option>{#each units as unit}<option value={unit}>{display(unit,'business_unit')}</option>{/each}</select></div>{/if}
      {#if slug!=='dispatch'}<div class="field"><label for="record-from">{period} ab</label><input id="record-from" type="date" value={param('from')??''} max={param('to')??undefined} onchange={event=>{if(event.currentTarget.validity.valid)void apply(false,{from:event.currentTarget.value||null});}}/></div>
      <div class="field"><label for="record-to">{period} bis</label><input id="record-to" type="date" value={param('to')??''} min={param('from')??undefined} onchange={event=>{if(event.currentTarget.validity.valid)void apply(false,{to:event.currentTarget.value||null});}}/></div>{/if}
    </div>
    <div class="own-view">
      <details><summary>Aktuelle Filter als Ansicht speichern</summary><form class="name-view" onsubmit={saveView}><div class="field"><label for="view-name">Name der Ansicht</label><input id="view-name" bind:value={viewName} placeholder="Zum Beispiel Offene Vorgänge"/></div><button class="btn">Ansicht speichern</button></form></details>
      {#if viewError}<p class="field-error" role="alert">{viewError}</p>{:else if viewMessage}<p role="status">{viewMessage}</p>{/if}
      {#if currentView}<button type="button" class="text-link" onclick={removeView}>Ansicht „{currentView.name}“ entfernen</button>{/if}
      {#if filtered}<a class="text-link" href={resetHref()}>Alle Filter aufheben</a>{/if}
    </div>
  </div>
  {#if contextCustomer||param('metric')}<div class="about">
    {#if param('metric')}<p>{metricHelp[param('metric')??'']??'Diese Auswahl stammt aus der Auswertung.'}</p>{/if}
    {#if contextCustomer}<a class="text-link" href={`/customers/${contextCustomer.id}`}><Icon name="back" size={16}/>Zur Kundenübersicht</a>{/if}
  </div>{/if}
  {#if rows.length}
    {#if look==='pictures'}<RecordPictures {data} {module} rows={ordered} {today} {may}/>
    {:else if look==='board'}<RecordBoard {data} {module} rows={ordered} states={[...new Set([...workflow,...Object.keys(statusCounts)])]} counts={statusCounts} filtered={!!param('status')} {today} {may} {actionsFor} onaction={(action,row)=>start(action,[row])} statusHref={value=>hrefWith({status:value})}/>
    {:else}<div class="layout" class:previewing={!!preview}>
      <div class="record-rows">
        <RecordTable {data} {module} rows={ordered} {columns} {today} {may} {selecting} {selected} previewId={preview?.id??''} ontoggle={toggle} onall={checked=>selected=checked?rows.map(row=>row.id):[]} onpreview={previewable&&!selecting?row=>previewId=row?.id??'':undefined}/>
        <RecordCards {data} {module} rows={ordered} {columns} {today} {may} {selecting} {selected} ontoggle={toggle}/>
      </div>
      {#if preview}<div class="aside"><RecordPreview {data} {module} row={preview} {columns} {today} {may} onclose={closePreview}/></div>{/if}
    </div>{/if}
  {:else}<div class="empty-state">
    <h2>{filtered?'Dazu gibt es keinen Eintrag':showsArchive?'Das Archiv ist leer':'Hier ist noch nichts angelegt'}</h2>
    <p>{filtered?'Vielleicht ist das Wort anders geschrieben, oder ein Filter ist zu eng.':canCreate?`Mit „${createLabel}“ legen Sie den ersten Eintrag an.`:canUpload?'Laden Sie oben die erste Datei hoch.':emptyHint}</p>
    {#if filtered}<a class="btn" href={resetHref()}>Alle Filter aufheben</a>{:else if canCreate}<button class="btn primary" onclick={()=>openEditor()}><Icon name="plus" size={18}/>{createLabel}</button>{/if}
  </div>{/if}
  {#if param('cursor')||data.summary?.hasMore}<nav class="pages" aria-label="Weitere Seiten">
    {#if look==='board'}<p>Die Tafel zeigt {rows.length} Einträge auf einmal, die neuesten zuerst.</p>{/if}
    {#if param('cursor')}<a class="btn" href={currentViewHref}>Zum Anfang</a>{/if}
    {#if data.summary?.hasMore}<a class="btn" href={nextHref()}>{look==='board'?'Weitere Einträge':'Nächste 25 Einträge'}<Icon name="chevron" size={17}/></a>{/if}
  </nav>{/if}
  {#if selecting}<div class="notice selection raised" role="region" aria-label="Auswahl bearbeiten">
    <p aria-live="polite">{selected.length?`${selected.length} ${selected.length===1?'Eintrag':'Einträge'} ausgewählt`:'Einträge antippen, um sie auszuwählen'}</p>
    {#if selected.length}<div class="bulk">{#each bulkActions as action (action.name)}<button class="btn small" onclick={()=>start(action,rows.filter(row=>selected.includes(row.id)))}>{action.label}</button>{:else}<span>Für diese Auswahl gibt es keinen gemeinsamen Schritt.</span>{/each}<button class="btn small ghost" onclick={()=>selected=[]}>Auswahl aufheben</button></div>{/if}
  </div>{/if}
</section>{/if}
{#if editor}<RecordEditor {data} initialValues={editorInitial} returnTo={receivingOrder?id=>`/purchase-orders/${receivingOrder}?receive=${id}`:undefined} onclose={()=>{editor=false;receivingOrder='';}}/>{/if}
{#if activeAction}<ActionDialog {data} action={activeAction} records={actionRows} onclose={()=>activeAction=null} onsaved={()=>{showSavedToast(actionRows.length>1?`${activeAction?.label}: ${actionRows.length} Einträge erledigt.`:actionDoneText(activeAction!));selected=[];}}/>{/if}
{#if exporting}<ExportDialog {data} filters={exportFilters} onclose={()=>exporting=false}/>{/if}

{#snippet looksAndSelection()}
  {#if rows.length&&module.actions.length&&look==='list'}<button type="button" class="btn ghost" aria-pressed={selecting} onclick={()=>{selecting=!selecting;previewId='';if(!selecting)selected=[];}}>{selecting?'Fertig':'Auswählen'}</button>{/if}
  {#if looks.length>1&&!docked}<ViewSwitch label="Darstellung" value={look} options={looks.map(value=>({value,...lookNames[value]}))} onchange={show}/>{/if}
{/snippet}

<style>
  .list-heading { align-items: flex-start; }
  .result { margin-top: 6px; font-size: 1.0625rem; }
  .tools { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 8px; margin-bottom: 14px; }
  .find { flex: 1 1 260px; max-width: 520px; }
  .looks { display: flex; align-items: center; gap: 8px; margin-left: auto; }
  .looks.narrow { display: none; }
  .record-filter-toggle[aria-expanded=true], .looks .btn[aria-pressed=true] { background: var(--accent-wash); color: var(--forest); }
  .record-filters { display: grid; gap: 18px; margin-top: 12px; padding: 18px; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--surface-shadow); }
  .record-filters .btn:not(.ghost) { background: var(--wash); }
  .record-filters[hidden] { display: none; }
  .choices { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 14px 16px; }
  .own-view { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 24px; }
  .own-view summary { min-height: 44px; align-content: center; font-weight: 550; }
  .own-view details[open] { flex: 1 1 100%; }
  .name-view { display: flex; align-items: flex-end; flex-wrap: wrap; gap: 10px; padding: 6px 0; }
  .name-view .field { flex: 0 1 20rem; }
  .about { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 24px; margin-top: 12px; }
  .about p { max-width: 80ch; }
  .layout { margin-top: 14px; }
  .record-rows { container: records / inline-size; min-width: 0; }
  .pages { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px; padding: 26px 0 0; }
  .pages p { flex: 1 0 100%; color: var(--muted); text-align: center; }
  .selection { position: sticky; bottom: 16px; z-index: 5; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px 20px; margin: 18px 0 0; padding: 12px 16px; background: var(--surface-raised); box-shadow: var(--overlay-shadow); }
  .selection p { color: var(--ink); font-weight: 600; }
  .selection .btn:not(:global(.primary, .danger, .ghost)) { background: var(--wash); }
  .bulk { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
  .aside :global(.preview) { max-height: calc(100dvh - var(--topbar) - 36px); }
  @media (min-width: 1360px) {
    .layout.previewing { display: grid; grid-template-columns: minmax(0, 1fr) 400px; align-items: start; gap: 32px; }
    .aside { position: sticky; top: calc(var(--topbar) + 18px); }
  }
  @media (max-width: 1359.9px) {
    .aside { position: fixed; inset: calc(var(--topbar) + 10px) 14px auto auto; z-index: 28; width: min(400px, calc(100vw - 28px)); }
    .aside :global(.preview) { box-shadow: var(--overlay-shadow); }
  }
  @media (max-width: 760px) {
    /* Title and the one action share the first line, so the first entries stand on the first screen. */
    .list-heading { align-items: flex-start; gap: 12px; margin-bottom: 18px; }
    /* Starts from its longest word: a title that needs the row for itself sends the buttons below. */
    .list-heading > div:first-child { flex: 1 1 min-content; }
    .list-heading h1 { padding-top: 4px; overflow-wrap: break-word; }
    .page-heading-actions { width: auto; gap: 8px; }
    .page-heading-actions .btn { flex: none; min-height: 44px; padding-inline: 14px 17px; border-radius: 22px; }
    /* Saving a list as a file is desk work; beside the filters of the list it stays within reach. */
    .plain .export { display: none; }
    .export span, .create:has(.verb:not(:empty)) .thing { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .verb { display: inline-block; }
    .verb::first-letter { text-transform: uppercase; }
    .result { margin-top: 4px; font-size: 1rem; }
    .tools { gap: 4px; margin-bottom: 10px; }
    .tools { flex-wrap: nowrap; }
    .find { flex: 1; max-width: none; min-width: 0; }
    .record-filter-toggle { flex: none; width: 48px; margin-right: -8px; border-radius: 50%; min-height: 48px; padding: 0; justify-content: center; }
    .record-filter-toggle span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    /* On the phone the looks move into the panel; the first entries belong on the first screen. */
    .looks.wide { display: none; }
    .looks.narrow { display: flex; flex-wrap: wrap; margin: 0 -10px 0 0; justify-content: space-between; flex-direction: row-reverse; }
    .looks.narrow:not(:has(*)) { display: none; }
    .record-filters { padding: 16px; }
    .selection { bottom: calc(var(--bar-room) + 6px); z-index: 25; }
  }
</style>
