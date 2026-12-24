<script lang="ts">
  import {onMount, untrack} from 'svelte';
  import {usageAmount, usageCount, usageMonth} from '#lib/client/ai-usage.ts';
  import {display, permitted, recordName} from '#lib/client/api.ts';
  import {currencyAmount} from '#lib/client/finance.ts';
  import {lateCommands} from '#lib/client/late-command.svelte.ts';
  import {capital, clockText, counted, daySentence, dayOf, dayWord, fullDate, greeting, jobsAfter, jobsOf, jobSentence, planSentence, queueOf, taskRow, taskSentence, visitsOn, waitingSentence, type QueueRow, type Span, type Waiting} from '#lib/client/today.ts';
  import type {AppData, Row} from '#lib/client/types.ts';
  import Icon from './Icon.svelte';
  import StartGuide from './StartGuide.svelte';
  import Status from './Status.svelte';
  import Continue from './today/Continue.svelte';
  import DayLanes from './today/DayLanes.svelte';
  import DayPlan from './today/DayPlan.svelte';
  import FieldStart from './today/FieldStart.svelte';
  import WorkQueue from './today/WorkQueue.svelte';
  import RecordImage from './ui/RecordImage.svelte';
  /**
   * The sheet of the day. Every role sees the same three things in the same order: one sentence on how things stand,
   * the work that is theirs, and the plans they were busy with. Only what stands in the middle differs.
   */
  let {data}: {data: AppData} = $props();
  // The first picture uses the time of the data, so page and browser agree; afterwards the clock moves on by itself.
  let now = $state(untrack(() => Date.parse(data.summary?.dataAsOf ?? '') || Date.now()));
  onMount(() => { now = Date.now(); const timer = setInterval(() => { now = Date.now(); }, 30_000); return () => clearInterval(timer); });
  const can = (permission: string) => permitted(data, permission) || permitted(data, permission + '.read');
  const role = $derived(data.context?.role ?? ''), field = $derived(['Employee', 'Workshop'].includes(role)), workshop = $derived(role === 'Workshop');
  const today = $derived(dayOf(now)), firstName = $derived(data.user?.name?.trim().split(' ')[0] ?? '');
  const facts = $derived<Row>(data.summary?.today ?? {}), waiting = $derived<Waiting[]>(facts.waiting ?? []);
  const tasks = $derived<Row[]>(can('tasks') ? data.related?.tasks ?? [] : []);
  const openTasks = $derived(can('tasks') ? Math.max(0, Number(data.summary?.openTasks ?? tasks.length) - tasks.filter(task => lateCommands.settled.has('task:' + task.id)).length) : 0);
  const visits = $derived(visitsOn(today, data.related?.dispatch_assignments ?? [])), plans = $derived<Row[]>(data.related?.planning_projects ?? []);
  const packages = $derived<Row[]>(field ? data.related?.work_packages ?? [] : []);
  const jobs = $derived(field ? jobsOf(data.related?.dispatch_assignments ?? [], packages, facts.pieces ?? [], now) : []);
  const deliveries = $derived<{items: Row[]; total: number}>(data.summary?.expectedDeliveries ?? {items: [], total: 0});
  const warnings = $derived<Row[]>(data.summary?.warnings ?? data.related?.data_quality_issues ?? []);
  /** Only the office looks after everybody's tasks. Everyone else sees their own, the ones nobody has taken and what is late. */
  const leads = $derived(['Owner', 'SuperAdmin'].includes(role)), office = $derived(role === 'Office');
  const ownTasks = $derived(office || field || role === 'HR' || role === 'Dispatcher' ? tasks : tasks.filter(task => task.mine || !task.assigned_to || String(task.due_date ?? '9').slice(0, 10) < today));
  const queue = $derived<QueueRow[]>(queueOf(waiting, ownTasks, today));
  /** The page lists the most pressing dozen; the server counts all that belong here. */
  const ownTotal = $derived(Math.max(ownTasks.length, Number(tasks[0]?.near_total) || 0)), teamTasks = $derived(office || field ? 0 : Math.max(0, Number(data.summary?.openTasks ?? tasks.length) - ownTotal));
  /** Only somebody who sees the orders can tell an empty company from one whose work is none of their business. */
  const fresh = $derived(data.connected && !field && can('orders') && !waiting.length && !tasks.length && !visits.length && !plans.length && !Number(data.summary?.activeOrders ?? 0) && !Number(data.summary?.openQuotes ?? 0) && !(data.summary?.receivables?.length));

  const sentence = $derived.by<Span[]>(() => {
    if (fresh) return [{text: 'Hier ist noch alles leer. Drei Schritte, dann können Sie arbeiten.'}];
    if (field) return jobSentence(jobs, now);
    const space: Span = {text: ' '}, join = (...parts: Span[][]) => parts.filter(part => part.length).flatMap((part, index) => index ? [space, ...part] : part);
    const waits = waitingSentence(waiting), due = taskSentence(ownTasks, office ? openTasks : ownTotal, today);
    if (role === 'Dispatcher') return join(daySentence(visits, facts.board?.workTotal ?? 0), waits);
    if (role === 'Planner') return join(planSentence(plans.slice(0, 4)), due);
    if (role === 'HR') return join(waits.length ? waits : [{text: 'Nichts wartet auf Sie.'}], [{text: away.length ? `${capital(away.length === 1 ? 'eine Person ist' : `${away.length} Personen sind`)} heute abwesend.` : 'Heute ist niemand abwesend gemeldet.'}]);
    return join(waits.length || due.length ? waits : [{text: 'Nichts wartet auf Sie.'}], due, can('dispatch') ? daySentence(visits) : []);
  });
  const away = $derived<Row[]>((facts.away ?? []).filter((item: Row) => item.starts_on <= today && item.ends_on >= today)), awaySoon = $derived<Row[]>((facts.away ?? []).filter((item: Row) => item.starts_on > today));

  const entry = $derived(field ? {href: '/time', label: 'Zur Zeiterfassung'}
    : role === 'Dispatcher' && can('dispatch') ? {href: '/dispatch?mode=month', label: 'Einsatzplan öffnen'}
    : role === 'Planner' && can('planning') ? {href: '/studio', label: 'Planungsstudio öffnen'}
    : role === 'Finance' && can('finance') ? {href: '/receivables?status=open', label: 'Offene Forderungen prüfen'}
    : role === 'HR' && can('hr') ? {href: '/leave?status=requested', label: 'Urlaubsanträge prüfen'}
    : openTasks ? {href: '/tasks?status=active', label: 'Aufgaben ansehen'}
    : can('crm') ? {href: '/inquiries', label: 'Anfragen bearbeiten'}
    : can('system') ? {href: '/jobs', label: 'Verarbeitung prüfen'}
    : can('reports') ? {href: '/reports', label: 'Auswertungen öffnen'}
    : {href: '/account', label: 'Meinen Zugang öffnen'});
  const money = (items: {currency: string; amount: string}[] | undefined) => items?.length ? items.map(item => currencyAmount(item.amount, item.currency)).join(', ') : '';
  const sums = $derived([
    {label: 'Aufträge in Arbeit', value: money(facts.backlog), href: '/orders?status=active'},
    {label: 'Offene Rechnungen', value: money(data.summary?.receivables), href: '/receivables?status=open'},
    {label: 'Davon überfällig', value: money(facts.overdue), href: '/receivables?due=late'}
  ].filter(sum => sum.value));
  const starts = $derived([
    {permission: 'crm', href: '/inquiries?create=1', label: 'Anfrage'}, {permission: 'crm', href: '/customers?create=1', label: 'Kunde'}, {permission: 'sales', href: '/quotes?create=1', label: 'Angebot'}, {permission: 'billing', href: '/invoices?create=1', label: 'Rechnung'}
  ].filter(item => role === 'Office' && permitted(data, item.permission)));
  const orders = $derived<Row[]>(can('orders') && !field ? data.related?.orders ?? [] : []), showOrders = $derived(!can('dispatch') && orders.length > 0);
  const side = $derived(can('dispatch') || starts.length > 0 || deliveries.items.length > 0 || role === 'HR' || away.length > 0 || awaySoon.length > 0 || sums.length > 0 || showOrders);
  /** A wish is not a promise: only a date the supplier confirmed is stated as such. */
  const arrival = (row: Row) => row.expected_on < today ? `Überfällig seit ${dayWord(row.expected_on, today)}` : capital(dayWord(row.expected_on, today)) + (row.confirmed ? '' : ', gewünscht');
  const nextJobs = $derived(jobsAfter(jobs, now)), usage = $derived(can('admin.integrations') && Number(data.summary?.aiUsage?.totals?.requests) ? data.summary?.aiUsage : null);
  const pictured = $derived(!!jobs[0] && [jobs[0].visit?.id, jobs[0].work?.id].some(id => id && data.pictures?.[id]));
  const jobDay = (day: string | null, start?: string) => [day ? capital(dayWord(day, today)) : '', start ? `${clockText(start)} Uhr` : ''].filter(Boolean).join(', ');
</script>

{#snippet allTasks()}{#if ownTotal > ownTasks.length}<a class="text-link" href="/tasks?status=active">Alle {openTasks} Aufgaben</a>{/if}{/snippet}
{#snippet standing(parts: Span[])}{#each parts as part}{#if part.href}<a href={part.href}>{part.text}</a>{:else}{part.text}{/if}{/each}{/snippet}
{#snippet goods()}{#if deliveries.items.length}<section class="panel" aria-labelledby="goods-title">
  <header class="panel-header"><h2 id="goods-title">Erwartete Lieferungen</h2><a class="text-link" href="/purchase-orders?status=active">{deliveries.total > deliveries.items.length ? `Alle ${deliveries.total}` : 'Bestellungen'}</a></header>
  <ul class="lines">{#each deliveries.items as delivery (delivery.id)}<li><a href={`/purchase-orders/${delivery.id}`}><span><strong>{recordName(delivery)}</strong><small>{[delivery.supplier_name, delivery.status === 'partially_received' ? 'Rest fehlt' : ''].filter(Boolean).join(', ')}</small></span><span class="when" class:late={delivery.expected_on < today} class:today={delivery.expected_on === today}>{arrival(delivery)}</span></a></li>{/each}</ul>
</section>{/if}{/snippet}
{#snippet recent(lead = false, row = false)}{#if plans.length}<section class="panel" class:leading={lead} id="weiterarbeiten" aria-labelledby="continue-title">
  <header class="panel-header"><h2 id="continue-title">Weiterarbeiten</h2><a class="text-link" href="/studio">{Number(plans[0]?.total) > 4 ? `Alle ${plans[0]!.total} Planungen` : 'Planungsstudio'}</a></header>
  <Continue {data} {plans} {today} {lead} {row}/>
</section>{/if}{/snippet}
{#snippet lastOrders()}{#if showOrders}<section class="panel" aria-labelledby="orders-title">
  <header class="panel-header"><h2 id="orders-title">Zuletzt bearbeitete Aufträge</h2><a class="text-link" href="/orders">Alle Aufträge</a></header>
  <ul class="lines pictured">{#each orders.slice(0, 5) as order (order.id)}<li><a href={`/orders/${order.id}`}><RecordImage {data} id={order.id} slug="orders"/><span><strong>{recordName(order)}</strong><small>{order.customer_name || order.number}</small></span><Status value={order.status}/></a></li>{/each}</ul>
</section>{/if}{/snippet}
{#snippet figures()}{#if sums.length}<section class="panel money" aria-labelledby="money-title"><header class="panel-header"><h2 id="money-title">Geld</h2></header>
  <ul class="lines">{#each sums as sum}<li><a href={sum.href}><span>{sum.label}</span><strong class="amount">{sum.value}</strong></a></li>{/each}</ul></section>{/if}{/snippet}
{#snippet nextDay()}{@const later = (data.related?.dispatch_assignments ?? []).filter((visit: Row) => dayOf(visit.starts_at) > today).toSorted((a: Row, b: Row) => a.starts_at.localeCompare(b.starts_at))[0]}
  {#if later}<p class="quiet">Der nächste Einsatz ist {dayWord(dayOf(later.starts_at), today).replace(/^(?=\p{Lu}|\d)/u, 'am ')} um {clockText(later.starts_at)} Uhr: <a class="text-link" href={`/assignments/${later.id}`}>{later.title || 'Einsatz'}</a></p>{/if}{/snippet}

<div class="page-heading dashboard-heading" data-tour="today-heading">
  <div><h1>{greeting(now)}{firstName ? `, ${firstName}` : ''}.</h1><p class="standing">{@render standing(sentence)}</p></div>
  <div class="page-heading-actions"><time datetime={today}><span class="weekday">{fullDate(now).split(' ')[0]}</span>{' '}{fullDate(now).split(' ').slice(1).join(' ')}</time>{#if !fresh}<a class="btn" class:field-entry={field} href={entry.href}>{entry.label}</a>{/if}</div>
</div>
{#if !data.connected}<div class="notice warning"><Icon name="alert"/><div class="notice-content"><div class="notice-title">Der Betriebsbestand ist noch nicht verbunden</div><p>Verbinden Sie die Datenbank und schließen Sie die einmalige Einrichtung ab. Bis dahin werden keine Geschäftsdaten oder Zahlen vorgetäuscht.</p>{#if can('admin')}<a class="text-link mt" href="/settings">Einrichtung prüfen</a>{/if}</div></div>{/if}
{#each warnings.slice(0, 2) as warning}<a class="notice warning" href={warning.href || (can('reports') ? '/reports' : entry.href)}><Icon name="alert"/><div class="notice-content"><div class="notice-title">{typeof warning === 'string' ? warning : warning.title || warning.message || 'Datenqualität prüfen'}</div>{#if warning.description}<p>{warning.description}</p>{/if}</div></a>{/each}

{#if fresh}<StartGuide {data}/>
{:else if field}
  <div class="field-day" class:slim={!pictured}>
    {#if jobs[0]}{#key jobs[0].key}<FieldStart {data} job={jobs[0]} {now} {today} {workshop}/>{/key}
    {:else}<section class="idle" id="tagesplanung"><p>Sobald die Disposition Sie einteilt, steht Ihr Einsatz hier.</p><a class="btn primary large" href="/time"><Icon name="play" size={20}/>Zeit starten</a></section>{/if}
    <div class="beside">
      {#if nextJobs.length}<section class="panel" aria-labelledby="next-title"><header class="panel-header"><h2 id="next-title">Danach</h2><a class="text-link" href="/work-packages">Alle Arbeiten</a></header>
        <ul class="lines pictured">{#each nextJobs as job (job.key)}<li><a href={job.visit ? `/assignments/${job.visit.id}` : `/work-packages/${job.work!.id}`}><RecordImage {data} id={[job.visit?.id, job.work?.id].find(id => id && data.pictures?.[id])} slug={job.visit ? 'dispatch' : 'work-packages'}/><span><strong>{job.title}</strong><small>{[job.customer || job.order, job.visit?.place].filter(Boolean).join(', ')}</small></span><span class="when" class:late={!!job.day && job.day < today}>{jobDay(job.day, job.visit?.starts_at)}</span></a></li>{/each}</ul></section>{/if}
      {#if tasks.length}<section class="panel" aria-labelledby="queue-title"><header class="panel-header"><h2 id="queue-title">Ihre Aufgaben</h2>{#if openTasks > tasks.length}<a class="text-link" href="/tasks?status=active">Alle {openTasks}</a>{/if}</header><WorkQueue {data} rows={tasks.map(task => taskRow(task, today))} headings={false}/></section>{/if}
      {@render goods()}
    </div>
  </div>
{:else if role === 'Dispatcher'}
  <section class="panel" id="tagesplanung" aria-labelledby="day-title"><header class="panel-header"><h2 id="day-title">Heute im Betrieb</h2><a class="text-link" href="/dispatch">Einsatzplan</a></header>
    {#if visits.length}<DayLanes {data} {visits} {now} {today} people={facts.board?.people ?? []} absences={facts.board?.absences ?? []}/>{:else}{@render nextDay()}{/if}</section>
  <div class="halves">
    <section class="panel" id="ohne-termin" aria-labelledby="open-title"><header class="panel-header"><h2 id="open-title">Noch ohne Termin</h2><a class="text-link" href="/dispatch">Einteilen</a></header>
      {#if facts.board?.work?.length}<ul class="tray well">{#each facts.board.work.slice(0, 6) as work (work.id)}<li><a href={`/work-packages/${work.id}`}>{#if data.pictures?.[work.plan_id]}<RecordImage {data} id={work.plan_id} slug="work-packages"/>{/if}<span><strong>{work.name}</strong><small>{work.customer_name ?? work.order_title ?? work.order_number}</small></span>{#if work.due_date}<span class="when" class:late={work.due_date < today} class:today={work.due_date === today}>{work.due_date < today ? 'überfällig' : `bis ${dayWord(work.due_date, today)}`}</span>{/if}</a></li>{/each}</ul>
      {:else}<p class="quiet">Jede offene Arbeit hat einen Termin.</p>{/if}</section>
    <section class="panel" id="wartet" aria-labelledby="queue-title"><header class="panel-header"><h2 id="queue-title">Wartet auf Sie</h2>{@render allTasks()}</header><WorkQueue {data} rows={queue} headings={false}/></section>
  </div>
{:else}
  {#if role === 'Planner'}{@render recent(true)}{/if}
  <div class="day" class:single={!side}>
    <section class="panel" id="wartet" aria-labelledby="queue-title">
        <header class="panel-header"><h2 id="queue-title">{office ? 'Was ansteht' : 'Wartet auf Sie'}</h2>{@render allTasks()}</header>
        <WorkQueue {data} rows={queue}/>
        {#if teamTasks > 0}<p class="quiet"><a class="text-link" href="/tasks?status=active">{capital(counted(teamTasks, ownTasks.length ? 'eine weitere Aufgabe' : 'eine Aufgabe', ownTasks.length ? 'weitere Aufgaben' : 'Aufgaben'))}</a> {teamTasks === 1 ? 'liegt' : 'liegen'} im Team.</p>{/if}
      </section>
    {#if side}<div class="column side">
      {#if can('dispatch')}<section class="panel" id="tagesplanung" aria-labelledby="day-title"><header class="panel-header"><h2 id="day-title">Heute im Betrieb</h2><a class="text-link" href="/dispatch">Einsatzplan</a></header>
        {#if visits.length}<DayPlan {data} {visits} {now} {today}/>{:else}<p class="quiet">Heute ist kein Einsatz geplant.</p>{@render nextDay()}{/if}</section>{/if}
      {#if starts.length}<section class="panel" aria-labelledby="new-title"><header class="panel-header"><h2 id="new-title">Neu anlegen</h2></header><div class="starts">{#each starts as start}<a class="btn" href={start.href} aria-label={`${start.label} anlegen`}><Icon name="plus" size={18}/>{start.label}</a>{/each}</div></section>{/if}
      {#if role === 'HR' || (away.length || awaySoon.length) && !can('dispatch')}<section class="panel" aria-labelledby="away-title"><header class="panel-header"><h2 id="away-title">Abwesend</h2><a class="text-link" href="/leave">Urlaub &amp; Abwesenheit</a></header>
        {#if away.length || awaySoon.length}<ul class="lines">{#each [...away, ...awaySoon].slice(0, 10) as person}<li><span class="plain"><span><strong>{person.name}</strong></span><span class="when">{person.starts_on <= today ? `bis ${dayWord(person.ends_on, today)}` : `ab ${dayWord(person.starts_on, today)}`}</span></span></li>{/each}</ul>{#if away.length + awaySoon.length > 10}<p class="quiet"><a class="text-link" href="/leave">{capital(counted(away.length + awaySoon.length - 10, 'eine weitere Abwesenheit', 'weitere Abwesenheiten'))}</a> in den nächsten sieben Tagen.</p>{/if}{:else}<p class="quiet">In den nächsten sieben Tagen ist niemand abwesend gemeldet.</p>{/if}</section>{/if}
      {@render goods()}
      {@render lastOrders()}
      {@render figures()}
    </div>{/if}
    {#if can('dispatch')}{@render recent()}{/if}
  </div>
  {#if role !== 'Planner' && !can('dispatch')}{@render recent(false, true)}{/if}
{/if}

<footer class="data-stamp"><span>Stand {clockText(data.summary?.dataAsOf ?? now)} Uhr</span>{#if usage}<a class="text-link" href="/settings?tab=usage">KI-Verbrauch im {usageMonth(usage.period)}: {usage.totals.requests && usage.totals.missing_cost === usage.totals.requests ? 'Kosten noch offen' : `${usageAmount(usage.totals.cost)} geschätzt`} für {Number(usage.totals.requests) === 1 ? 'eine Anfrage' : `${usageCount(usage.totals.requests)} Anfragen`}</a>{/if}</footer>

<style>
  .dashboard-heading { align-items: flex-start; margin-bottom: 36px; }
  h1 { font-size: var(--type-stage); line-height: 1.08; }
  /* The sentence is what a person reads first. It carries the way to everything it names. */
  .standing { max-width: 46ch; margin-top: 12px; color: var(--ink); font-size: clamp(1.1875rem, 1.05rem + .55vw, 1.4375rem); line-height: 1.42; }
  .standing a { text-decoration: underline; text-decoration-color: color-mix(in srgb, var(--forest) 55%, transparent); text-decoration-thickness: 2px; text-underline-offset: 5px; }
  .dashboard-heading .page-heading-actions { flex-direction: column; align-items: flex-end; gap: 16px; padding-top: 8px; }
  time { color: var(--muted); font-size: 1.0625rem; }
  .day { display: grid; grid-template-columns: minmax(0, 1.18fr) minmax(0, 1fr); grid-template-rows: auto 1fr; align-items: start; gap: 48px 64px; }
  /* The side runs along both sections of the main column; on the phone it follows the first one. */
  .side { grid-area: 1 / 2 / 3 / 3; }
  .day.single { grid-template-columns: minmax(0, 860px); }
  .beside, .column { display: grid; gap: 44px; min-width: 0; }
  .halves { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; gap: 48px 64px; margin-top: 48px; }
  .leading { margin-bottom: 52px; }
  .day + :global(.panel) { margin-top: 52px; }
  .field-day { display: grid; gap: 44px; }
  .field-day .beside { grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); align-items: start; gap: 40px 64px; }
  @media (min-width: 1181px) { .slim:has(.beside > *) { grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); align-items: start; gap: 44px 56px; } .slim .beside { grid-template-columns: minmax(0, 1fr); } }
  .slim:not(:has(.beside > *)) { max-width: 900px; }
  .idle { display: grid; justify-items: start; gap: 18px; }
  .quiet { padding: 18px 0 4px; }
  .lines, .tray { margin: 0; padding: 0; list-style: none; }
  .lines li { border-bottom: 1px solid var(--line-soft); }
  .lines a, .plain, .tray a { display: flex; align-items: center; gap: 16px; min-height: 64px; padding: 10px 0; }
  .lines a > span:not(.when):not(:global(.record-image)):not(:global(.status)), .plain > span:first-child, .tray a > span:not(.when):not(:global(.record-image)) { display: grid; flex: 1; min-width: 0; }
  .lines strong, .tray strong { font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
  small { color: var(--muted); line-height: 1.4; overflow-wrap: anywhere; }
  .when { flex: none; color: var(--muted); font-variant-numeric: tabular-nums; text-align: right; }
  .when.today { color: var(--warning); font-weight: 600; }
  .when.late { color: var(--danger); font-weight: 600; }
  /* Work without a date lies in the tray beside the lanes until someone takes it out. */
  .tray { display: grid; gap: 8px; margin-top: 14px; padding: 10px; }
  .tray a { min-height: 62px; padding: 8px 14px; border-radius: 6px; background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); }
  .starts { display: flex; flex-wrap: wrap; gap: 10px; padding-top: 16px; }
  .amount { font-family: var(--font-display); font-size: 1.25rem; font-stretch: 104%; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .data-stamp { justify-content: space-between; gap: 6px 24px; }
  .data-stamp .text-link { color: var(--muted); font-size: inherit; font-weight: 400; }
  @media (hover: hover) {
    .standing a:hover { color: var(--forest); text-decoration-color: currentColor; }
    .lines a:hover strong { color: var(--forest); }
    .tray a:hover { background: color-mix(in srgb, var(--surface-raised) 92%, var(--ink)); }
  }
  @media (max-width: 1180px) { .day, .halves { gap: 44px 40px; } }
  @media (max-width: 1000px) { .day, .day.single, .halves { grid-template-columns: minmax(0, 1fr); grid-template-rows: none; } .side { grid-area: auto; } }
  @media (max-width: 760px) {
    .dashboard-heading { flex-direction: column; gap: 14px; margin-bottom: 24px; }
    .dashboard-heading .page-heading-actions { flex-flow: row wrap; align-items: center; justify-content: space-between; gap: 8px 16px; width: 100%; padding: 0; }
    .dashboard-heading .page-heading-actions .btn { flex: 0 1 auto; width: auto; }
    .weekday { display: none; }
    .pictured a { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 14px; }
    .pictured a > :global(:last-child) { grid-column: 2; justify-self: start; text-align: left; }
    .tray a { flex-wrap: wrap; }
    .tray a > span:not(.when):not(:global(.record-image)) { flex-basis: 60%; }
    time { order: -1; }
    .field-entry { display: none; }
    .standing { margin-top: 8px; }
    .beside, .column, .field-day { gap: 34px; }
    .halves { margin-top: 34px; }
    .leading { margin-bottom: 34px; }
  }
</style>
