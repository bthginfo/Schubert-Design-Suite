<script lang="ts">

  import {currencyAmount} from '#lib/client/finance.ts';
  import AiUsageSummary from './AiUsageSummary.svelte';
  import type {AppData,Row} from '#lib/client/types.ts';import {display,recordName,permitted} from '#lib/client/api.ts';import Icon from './Icon.svelte';import Status from './Status.svelte';import StartGuide from './StartGuide.svelte';
  let {data}:{data:AppData}=$props();
  const can=(permission:string)=>permitted(data,permission)||permitted(data,permission+'.read');
  const employee=$derived(['Employee','Workshop','employee','workshop'].includes(data.context?.role||''));
  // Field roles get their own day in „Heute für Sie“; the office agenda stays for dispatch.
  const canOrders=$derived(can('orders'));const canAgenda=$derived(can('dispatch')&&!employee);
  const today=$derived(new Intl.DateTimeFormat('de-DE',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Berlin'}).format(new Date()));
  const firstName=$derived(data.user?.name?.trim().split(' ')[0]||'');
  const berlinDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'});
  const berlinTime=new Intl.DateTimeFormat('de-DE',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Berlin'});
  const todayKey=$derived(berlinDay.format(new Date(data.summary.dataAsOf??Date.now())));
  const agenda=$derived((data.related.dispatch_assignments??[]).filter((row:Row)=>berlinDay.format(new Date(row.starts_at))<=todayKey&&berlinDay.format(new Date(Date.parse(row.ends_at)-1))>=todayKey));
  const agendaCount=$derived(Number(agenda[0]?.today_count??agenda.length));
  const tasks=$derived(can('tasks')?(data.related?.tasks||data.summary?.tasks||[]):[]);
  const taskCount=$derived(can('tasks')?Number(data.summary?.openTasks??tasks.length):0);
  const orders=$derived(canOrders?(data.related?.orders||data.summary?.recentOrders||data.records||[]):[]);
  const warnings=$derived(data.summary?.warnings||data.related?.data_quality_issues||[]);
  const metrics=$derived(data.summary?.metrics||{});const approvedHours=$derived(data.summary?.approvedHours==null?'—':new Intl.NumberFormat('de-DE',{maximumFractionDigits:2}).format(Number(data.summary.approvedHours))+' h');
  const leaveDays=$derived(Number(data.summary?.leaveBalance??0).toLocaleString('de-DE',{maximumFractionDigits:2})+(Number(data.summary?.leaveBalance)===1?' Tag':' Tage'));
  const metricItems=$derived(employee?[{label:'Eigene Einsätze heute',value:agendaCount,caption:'Geplante Termine',href:'#tagesplanung'},{label:'Offene Rückmeldungen',value:taskCount,caption:'Ihre nächsten Schritte',href:'/tasks?status=active'},{label:'Freigegebene Stunden',value:approvedHours,caption:'Freigegebener Gesamtstand',href:'/time'},{label:'Urlaub verfügbar',value:data.summary?.leaveBalance!=null?leaveDays:'—',caption:'Bestätigter Anspruch',href:'/leave'}]:[
    {permission:'orders',label:'Laufende Aufträge',value:metrics.activeOrders??data.summary?.activeOrders??orders.filter((o:Row)=>!['completed','closed','cancelled'].includes(o.status)).length,caption:'Alle berechtigten Vorgänge',href:'/orders?status=active'},
    {permission:'sales',label:'Angebote in Bearbeitung',value:metrics.openQuotes??data.summary?.openQuotes??'—',caption:'Entwurf, Prüfung oder offen',href:'/quotes?status=active'},
    {permission:'finance',label:'Offene Forderungen',value:data.summary.receivables?.length?data.summary.receivables.map((balance:Row)=>currencyAmount(balance.amount,balance.currency)).join(' · '):currencyAmount(0,data.settings?.currency||'EUR'),caption:'Offene Beträge je Währung',href:'/receivables?status=open'},
    {permission:'time.approve',label:'Offene Urlaubsanträge',value:data.summary?.pendingLeave??'—',caption:'Warten auf Ihre Entscheidung',href:'/leave?status=requested'},
    {permission:'tasks',label:'Offene Aufgaben',value:taskCount,caption:'Aufgaben und Rückfragen',href:'/tasks?status=active'},
    ...(!canOrders&&can('time')?[{permission:'time',label:'Freigegebene Stunden',value:approvedHours,caption:'Mein bestätigter Zeitstand',href:'/time'},{permission:'time',label:'Urlaub verfügbar',value:data.summary?.leaveBalance!=null?leaveDays:'—',caption:'Mein bestätigter Anspruch',href:'/leave'}]:[])
  ].filter(metric=>can(metric.permission)));
  const role=$derived(data.context?.role);
  const entry=$derived(employee?{href:'/time',label:'Zur Zeiterfassung'}
    :role==='Dispatcher'&&can('dispatch')?{href:'/dispatch?mode=month',label:'Einsatzplan öffnen'}
    :role==='Planner'&&can('planning')?{href:'/studio',label:'Planungsstudio öffnen'}
    :role==='Finance'&&can('finance')?{href:'/receivables?status=open',label:'Offene Forderungen prüfen'}
    :role==='HR'&&can('hr')?{href:'/leave?status=requested',label:'Urlaubsanträge prüfen'}
    :taskCount?{href:'/tasks?status=active',label:'Aufgaben ansehen'}
    :can('crm')?{href:'/inquiries',label:'Anfragen bearbeiten'}
    :can('system')?{href:'/jobs',label:'Verarbeitung prüfen'}
    :can('reports')?{href:'/reports',label:'Auswertungen öffnen'}
    :{href:'/account',label:'Meinen Zugang öffnen'});
  const quickLinks=$derived((employee?[{permission:'time',href:'/time',icon:'clock',name:'Arbeitszeit erfassen'},{permission:'time',href:'/leave',icon:'calendar',name:'Urlaub beantragen'},{permission:'documents',href:'/documents',icon:'file',name:'Meine Arbeitsunterlagen'}]:[{permission:'crm',href:'/inquiries',icon:'plus',name:'Eine neue Anfrage aufnehmen'},{permission:'hr',href:'/team',icon:'users',name:'Team & Personalakten öffnen'},{permission:'planning',href:'/studio',icon:'pen',name:'Im Planungsstudio arbeiten'},{permission:'documents',href:'/documents',icon:'upload',name:'Dokumente aufnehmen'},{permission:'finance',href:'/supplier-invoices',icon:'file',name:'Eingangsbelege prüfen'},{permission:'time',href:'/time',icon:'clock',name:'Arbeitszeit erfassen'},{permission:'system',href:'/settings?tab=system',icon:'refresh',name:'System & Dienste öffnen'},{permission:'reports',href:'/reports',icon:'chart',name:'Auswertungen öffnen'}]).filter(link=>can(link.permission)&&link.href!==entry.href).slice(0,4));
  function time(value:any){return value&&!Number.isNaN(Date.parse(value))?berlinTime.format(new Date(value)):'—';}
  const byStart=(a:Row,b:Row)=>String(a.starts_at).localeCompare(String(b.starts_at));
  const workPackages=$derived(employee?(data.related?.work_packages??[]):[]);
  const nextAssignment=$derived(employee?(data.related?.dispatch_assignments??[]).filter((row:Row)=>berlinDay.format(new Date(row.starts_at))>todayKey).toSorted(byStart)[0]??null:null);
  const berlinDate=new Intl.DateTimeFormat('de-DE',{weekday:'short',day:'2-digit',month:'2-digit',timeZone:'Europe/Berlin'});
  function dayAndTime(value:any){if(!value||Number.isNaN(Date.parse(value)))return '—';const day=berlinDay.format(new Date(value)),tomorrow=berlinDay.format(new Date(Date.parse(todayKey+'T12:00:00Z')+86400000));return (day===tomorrow?'Morgen':berlinDate.format(new Date(value)))+', '+time(value);}
  const dueDay=(row:Row)=>row.due_date?String(row.due_date).slice(0,10):'';
  const isLate=(row:Row)=>!!dueDay(row)&&dueDay(row)<todayKey;const isToday=(row:Row)=>dueDay(row)===todayKey;
  function dueText(value:any){if(!value)return '';const day=String(value).slice(0,10);return day<todayKey?'Überfällig seit '+display(day,'due_date'):day===todayKey?'Heute fällig':'Fällig am '+display(day,'due_date');}
  const deliveries=$derived<{items:Row[];total:number}>(data.summary?.expectedDeliveries??{items:[],total:0});
  /** A wish is not a promise: only a date the supplier confirmed is stated as such. */
  function arrival(row:Row){const day=display(row.expected_on,'due_date');return row.expected_on<todayKey?'Überfällig seit '+day:(row.expected_on===todayKey?'Heute':'Am '+day)+(row.confirmed?'':' gewünscht');}
  const fieldSummary=$derived([agenda.length?`${agendaCount} ${agendaCount===1?'Einsatz':'Einsätze'}`:'',workPackages.length?`${workPackages.length} ${workPackages.length===1?'Arbeitspaket':'Arbeitspakete'}`:'',tasks.length?`${taskCount} ${taskCount===1?'Aufgabe':'Aufgaben'}`:''].filter(Boolean).join(' · '));
  /** A company without any business yet gets the first steps instead of a page of zeros. */
  const fresh=$derived(data.connected&&!employee&&!orders.length&&!tasks.length&&!agenda.length&&!data.summary?.receivables?.length&&metricItems.every((item:{value:unknown})=>['0','—','0,00 €'].includes(String(item.value).replace(/\u00a0/g,' '))||String(item.value).startsWith('0 ')));
</script>
{#snippet agendaList()}<div class="agenda">{#each [...agenda].sort((a:Row,b:Row)=>String(a.start_at||a.starts_at).localeCompare(String(b.start_at||b.starts_at))) as appointment}<article class="agenda-row"><time class="agenda-time">{berlinDay.format(new Date(appointment.starts_at))<todayKey?'Seit Vortag':time(appointment.starts_at)}</time><div class="agenda-marker"></div><div><a class="agenda-title" href={`/assignments/${appointment.id}`}>{recordName(appointment)}</a><p class="agenda-sub">{appointment.order_name||[appointment.order_number,appointment.order_title].filter(Boolean).join(' · ')||display(appointment.order_id,'order_id',data)}{appointment.location?` · ${appointment.location}`:''}</p>{#if appointment.status==='draft'}<span class="status warning agenda-status">Noch nicht bestätigt</span>{/if}</div></article>{/each}</div>{/snippet}
{#snippet expectedGoods()}{#if deliveries.items.length}<section class="panel" aria-labelledby="goods-title">
  <header class="panel-header"><h2 id="goods-title">Erwartete Lieferungen</h2><a class="text-link" href="/purchase-orders?status=active">{deliveries.total>deliveries.items.length?`Alle ${deliveries.total} ansehen`:'Bestellungen'}<Icon name="chevron" size={15}/></a></header>
  <ul class="work-list stacked">{#each deliveries.items as delivery}<li><a href={`/purchase-orders/${delivery.id}`}><span class="work-copy"><strong>{recordName(delivery)}</strong><span>{[delivery.supplier_name,delivery.number,delivery.status==='partially_received'?'Rest fehlt':''].filter(Boolean).join(', ')}</span></span><span class="work-due" class:late={delivery.expected_on<todayKey} class:today={delivery.expected_on===todayKey}>{arrival(delivery)}</span></a></li>{/each}</ul>
</section>{/if}{/snippet}
{#snippet todayAgenda()}{#if agenda.length}<section class="panel" id="tagesplanung"><header class="panel-header"><div><h2>{employee?'Meine Einsätze heute':'Heute im Betrieb'}</h2><p>{agendaCount>agenda.length?`Die ersten ${agenda.length} von ${agendaCount} Einsätzen heute`:'Termine und Einsätze in zeitlicher Reihenfolge'}</p></div>{#if can('dispatch')}<a class="text-link" href="/dispatch">Einsatzplan<Icon name="arrow" size={14}/></a>{/if}</header>{@render agendaList()}</section>{:else}<section class="agenda-empty" id="tagesplanung" aria-label={employee?'Meine Einsätze heute':'Heute im Betrieb'}><Icon name="calendar" size={20}/><div><h3>Heute noch ohne feste Termine</h3><p>{employee?'Sobald Sie für heute eingeteilt sind, erscheint Ihr Einsatz hier.':'Neue Einsätze für Werkstatt, Aufmaß oder Montage können Sie im Einsatzplan anlegen.'}</p></div><a class="text-link" href={can('dispatch')?'/dispatch':'/orders'}>{can('dispatch')?'Zum Einsatzplan':'Meine Aufträge öffnen'}<Icon name="arrow" size={15}/></a></section>{/if}{/snippet}

<div class="page-heading dashboard-heading" data-tour="today-heading">
  <div><h1>Guten Tag{firstName?`, ${firstName}`:''}.</h1><p>{today}</p></div>
  <a class="btn primary" href={fresh&&can('crm')?'/customers?create=1':entry.href}>{fresh&&can('crm')?'Ersten Kunden anlegen':entry.label}<Icon name="arrow" size={16}/></a>
</div>
{#if !data.connected}<div class="notice warning"><Icon name="alert"/><div class="notice-content"><div class="notice-title">Der Betriebsbestand ist noch nicht verbunden</div><p>Verbinden Sie die Datenbank und schließen Sie die einmalige Einrichtung ab. Bis dahin werden keine Geschäftsdaten oder Zahlen vorgetäuscht.</p>{#if can('admin')}<a class="text-link mt" href="/settings">Einrichtung prüfen<Icon name="arrow" size={14}/></a>{/if}</div></div>{/if}

{#if fresh}<StartGuide {data}/>{/if}

{#if employee}<section class="panel field-today" id="tagesplanung" aria-labelledby="field-today-title">
  <header class="panel-header"><div><h2 id="field-today-title">Heute für Sie</h2><p>{fieldSummary||'Einsätze, Arbeitspakete und Aufgaben für Ihren Tag'}</p></div></header>
  {#if agenda.length||workPackages.length||tasks.length}
    <h3 class="field-group-title">Einsätze heute</h3>
    {#if agenda.length}{@render agendaList()}{#if agendaCount>agenda.length}<p class="field-note">Die ersten {agenda.length} von {agendaCount} Einsätzen heute.</p>{/if}
    {:else}<p class="field-note">Heute ist für Sie kein fester Einsatz geplant.</p>{/if}
    {#if workPackages.length}<h3 class="field-group-title">Offene Arbeitspakete</h3>{#each workPackages.slice(0,5) as item}<a class="task-row" href={`/work-packages/${item.id}`}><div class="task-icon"><Icon name="briefcase" size={16}/></div><div><h3>{recordName(item)}</h3><p>{[item.order_number,item.order_title].filter(Boolean).join(' · ')||'Auftrag'}</p><p>{[display(item.kind),item.status==='in_progress'?'In Arbeit':'',dueText(item.due_date),item.mine?'Ihnen zugeteilt':''].filter(Boolean).join(' · ')}</p></div><Icon name="chevron" size={14} class="chevron"/></a>{/each}{#if workPackages.length>5}<a class="text-link field-more" href="/work-packages">Weitere Arbeitspakete<Icon name="arrow" size={14}/></a>{/if}{/if}
    {#if tasks.length}<h3 class="field-group-title">Ihre Aufgaben</h3>{#each tasks.slice(0,4) as task}<a class="task-row" href={`/tasks/${task.id}`}><div class="task-icon"><Icon name="check" size={16}/></div><div><h3>{recordName(task)}</h3><p>{task.urgency||'Kein Termin festgelegt'}{#if task.priority&&task.priority!=='normal'} · {display(task.priority)}{/if}</p>{#if task.source_label}<p>{task.source_label}</p>{/if}</div><Icon name="chevron" size={14} class="chevron"/></a>{/each}{#if taskCount>4}<a class="text-link field-more" href="/tasks">Alle {taskCount} Aufgaben<Icon name="arrow" size={14}/></a>{/if}{/if}
  {:else}<div class="empty-state compact field-empty"><div class="empty-icon"><Icon name="calendar"/></div><h3>Heute ist nichts eingeplant</h3><p>Zeit starten oder bei der Disposition melden.</p><a class="btn" href="/time"><Icon name="play" size={15}/>Zeit starten</a></div>{/if}
  {#if !agenda.length&&nextAssignment}<p class="field-next"><Icon name="calendar" size={15}/><span>Nächster Einsatz: <a class="text-link" href={`/assignments/${nextAssignment.id}`}>{recordName(nextAssignment)}</a> · {dayAndTime(nextAssignment.starts_at)}</span></p>{/if}
</section>{/if}


{#if metricItems.length&&!fresh}<nav class="figures" aria-label="Überblick">{#each metricItems as metric}<a href={metric.href}><span class="figure-label">{metric.label}</span><span class="figure-value">{metric.value}</span></a>{/each}</nav>{/if}

<div class="dashboard-columns" class:single-column={fresh&&!warnings.length||!canAgenda&&!canOrders&&(employee||!can('tasks'))}>
  <div class="stack">
    {#if employee}{@render expectedGoods()}{/if}
    {#if (can('tasks')&&!employee&&!fresh)||warnings.length}<section class="panel" aria-labelledby="tasks-title">
      <header class="panel-header"><h2 id="tasks-title">Offene Aufgaben</h2>{#if can('tasks')&&!employee&&taskCount}<a class="text-link" href="/tasks?status=active" aria-label={'Alle '+taskCount+' offenen Aufgaben'}>Alle {taskCount} ansehen<Icon name="chevron" size={15}/></a>{/if}</header>
      <ul class="work-list">
        {#each warnings.slice(0,2) as warning}<li><a href={warning.href||(can('reports')?'/reports':entry.href)}><span class="work-copy"><strong>{typeof warning==='string'?warning:warning.title||warning.message||'Datenqualität prüfen'}</strong><span>{typeof warning==='object'&&warning.description?warning.description:'Grundlage vor Freigabe vervollständigen.'}</span></span><span class="work-due late">Prüfen</span></a></li>{/each}
        {#each (employee?[]:tasks).slice(0,6) as task}<li><a href={`/tasks/${task.id}`}><span class="work-copy"><strong>{recordName(task)}</strong>{#if task.source_label||task.assigned_to}<span>{[task.source_label,task.assigned_to?display(task.assigned_to,'assigned_to',data).replace(/^\S*\d\S* · /,''):''].filter(Boolean).join(', ')}</span>{/if}</span><span class="work-due" class:late={isLate(task)} class:today={isToday(task)}>{dueText(task.due_date)||(task.priority&&task.priority!=='normal'?display(task.priority):'Ohne Termin')}</span></a></li>{/each}
      </ul>
      {#if !tasks.length&&!warnings.length}<p class="quiet-note">Keine offenen Aufgaben.</p>{/if}
    </section>{/if}
    {#if canOrders&&!fresh}<section class="panel" aria-labelledby="orders-title">
      <header class="panel-header"><h2 id="orders-title">{employee?'Meine Aufträge':'Zuletzt bearbeitete Aufträge'}</h2><a class="text-link" href="/orders">Alle Aufträge<Icon name="chevron" size={15}/></a></header>
      {#if orders.length}<ul class="work-list">{#each orders.slice(0,6) as order}<li><a href={`/orders/${order.id}`}><span class="work-copy"><strong>{recordName(order)}</strong><span>{[order.number,order.customer_name||(order.customer_id?display(order.customer_id,'customer_id',data):'')].filter(Boolean).join(', ')}</span></span>{#if order.due_date&&!['completed','cancelled'].includes(order.status)}<span class="work-due" class:late={isLate(order)}>{dueText(order.due_date)}</span>{/if}<Status value={order.status||order.planning_status}/></a></li>{/each}</ul>
      {:else}<p class="quiet-note">{employee?'Ihre zugewiesenen Aufträge erscheinen hier.':'Noch keine Aufträge. Aus einem angenommenen Angebot entsteht der Auftrag automatisch.'}</p>{/if}
    </section>{/if}
  </div>
  <div class="stack">
    {#if canAgenda&&!fresh}{@render todayAgenda()}{/if}
    {#if !employee}{@render expectedGoods()}{/if}
    <section class="panel" aria-labelledby="quick-title"><header class="panel-header"><h2 id="quick-title">Schnellzugriff</h2></header><div class="quick-links">{#each quickLinks as link}<a class="quick-link" href={link.href}><Icon name={link.icon} size={19}/>{link.name}</a>{/each}{#if !quickLinks.length}<a class="quick-link" href="/account"><Icon name="users" size={19}/>Meinen Zugang verwalten</a>{/if}</div></section>
  </div>
</div>
{#if can('admin.integrations')&&data.summary?.aiUsage}<div class="dashboard-usage"><AiUsageSummary usage={data.summary.aiUsage} compact/></div>{/if}
<div class="data-stamp">Datenstand: {(data.summary?.dataAsOf||data.summary?.asOf)?display(data.summary.dataAsOf||data.summary.asOf,'updated_at'):data.connected?'aktueller berechtigter Datenbestand':'noch keine Verbindung'} · Zeitzone Europe/Berlin</div>

<style>
.figures{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin-bottom:20px;border:1px solid var(--line);border-radius:var(--radius-panel);background:var(--paper);overflow:hidden}
.figures a{display:flex;flex-direction:column;justify-content:space-between;gap:2px;min-width:0;padding:13px 20px 12px;box-shadow:-1px 0 0 var(--line-soft),0 -1px 0 var(--line-soft)}
.figures a:hover{background:var(--accent-wash)}.figures a:focus-visible{outline-offset:-3px}
.figure-label{color:var(--muted);font-size:14.5px;line-height:1.35}
.figure-value{font-family:var(--font-display);font-stretch:104%;font-size:25px;font-weight:600;line-height:1.25;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.dashboard-columns{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(290px,1fr);align-items:start;gap:20px}
.dashboard-columns.single-column{grid-template-columns:minmax(0,1fr);max-width:900px}
.stack{gap:20px}
.work-list{margin:0;padding:0;list-style:none}
.work-list li+li{border-top:1px solid var(--line-soft)}
.work-list a{display:flex;align-items:center;gap:16px;min-height:58px;padding:10px 20px}
.work-list a:hover{background:var(--accent-wash)}.work-list a:focus-visible{outline-offset:-3px}
.work-list li:last-child a{border-radius:0 0 9px 9px}
.work-copy{display:grid;gap:1px;flex:1;min-width:0}
.work-copy strong{font-size:15.5px;font-weight:600;line-height:1.4;overflow-wrap:anywhere}
.work-copy span{color:var(--muted);font-size:14px;line-height:1.45;overflow-wrap:anywhere}
.work-due{flex:none;color:var(--muted);font-size:14px;text-align:right}
.work-due.today{color:var(--warning);font-weight:600}.work-due.late{color:var(--danger);font-weight:600}
.stacked a{flex-wrap:wrap;gap:2px 16px}.stacked .work-copy{flex-basis:100%}.stacked .work-due{text-align:left}
.quiet-note{padding:18px 20px;font-size:15px}
@media(max-width:1000px){.dashboard-columns{grid-template-columns:minmax(0,1fr)}}
@media(max-width:760px){.figures{grid-template-columns:repeat(2,minmax(0,1fr));margin-bottom:16px}.figures a{padding:12px 14px}.figure-value{font-size:22px}.dashboard-columns,.stack{gap:16px}.work-list a{flex-wrap:wrap;gap:4px 12px;padding:12px 14px}.work-copy{flex:1 1 100%}.work-due{text-align:left}.quiet-note{padding:16px 14px}}
.field-today{margin-bottom:24px}.field-group-title{margin:0;padding:16px 22px 0;color:var(--muted);font-size:14px;font-weight:600;letter-spacing:0}.field-today .agenda{padding:14px 22px 20px}.field-today .task-row{min-height:44px}
.field-note{margin:0;padding:10px 22px 16px;color:var(--muted);font-size:14px;line-height:1.6}.field-more{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 22px}
.field-next{display:flex;align-items:flex-start;gap:8px;margin:0;padding:14px 22px 18px;border-top:1px solid var(--line-soft,var(--line));font-size:14px;line-height:1.6}.field-next :global(svg){flex:none;margin-top:3px;color:var(--muted)}.field-next .text-link{display:inline;font-weight:600}
.field-empty .btn{min-height:44px}@media(max-width:760px){.field-today{margin-bottom:22px}.field-group-title,.field-note,.field-next{padding-inline:17px}.field-today .agenda{padding-inline:17px}.field-more{padding-inline:17px}}</style>
