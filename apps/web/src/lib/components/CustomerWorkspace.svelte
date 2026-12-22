<script lang="ts">
  import {tick} from 'svelte';
  import {page} from '$app/state';
  import {goto} from '$app/navigation';
  import type {CustomerWorkspaceSection} from '@schubert/contracts';
  import type {AppData, Row} from '#lib/client/types.ts';
  import {display, recordName, permitted} from '#lib/client/api.ts';
  import {createHref} from '#lib/client/create-context.ts';
  import Icon from './Icon.svelte';
  import Status from './Status.svelte';
  import RecordEditor from './RecordEditor.svelte';
  import PortalManagement from './PortalManagement.svelte';
  import RecordDetail from './RecordDetail.svelte';

  let {data}: {data: AppData} = $props();
  let editing = $state(false);
  const customer = $derived(data.detail!);
  const sections: CustomerWorkspaceSection[] = $derived(data.summary.customerWorkspace?.sections ?? []);
  const nextActions=$derived(data.summary.customerWorkspace?.nextActions??[]);
  const selected = $derived(sections.find(section => section.key === page.url.searchParams.get('bereich')));
  const detailed = $derived(page.url.searchParams.get('ansicht') === 'akte' || page.url.searchParams.has('tab'));
  const current = $derived(sections.filter(section => ['orders','inquiries','quotes'].includes(section.key))
    .flatMap(section => section.items.filter(item => !['completed','cancelled','closed','archived','won','lost','accepted','expired','superseded','rejected'].includes(item.status))
      .slice(0,3).map(item => ({...item, section}))).slice(0,6));
  const incoming = $derived((data.related?.messages ?? []).filter((message: Row) => message.from_customer).length + (data.related?.portal_declarations ?? []).length);
  const descriptions: Record<string,string> = {
    orders:'laufend', inquiries:'offen', quotes:'in Bearbeitung', studio:'aktive Entwürfe', documents:'im Kundenordner', invoices:'in Vorbereitung',
  };
  async function select(section?: CustomerWorkspaceSection) {
    const params = new URLSearchParams();if(section) params.set('bereich',section.key);
    await goto(`/customers/${customer.id}${params.size?'?'+params:''}`,{reset:false});
    await tick();
    const heading=document.getElementById(section?'customer-records-title':'customer-name');
    heading?.focus({preventScroll:true});
    heading?.scrollIntoView({block:window.matchMedia('(max-width:760px)').matches?'start':'nearest',behavior:'auto'});
  }
  function href(section: CustomerWorkspaceSection, item: Row) {return `/${section.slug}/${item.id}`;}
</script>

{#if detailed}
  <a class="text-link mb" href={`/customers/${customer.id}`}><Icon name="back" size={16}/>Zur Kundenübersicht</a>
  <RecordDetail {data}/>
{:else}
  <div class="customer-workspace" data-customer-area={selected?.key ?? 'overview'}>
    <header class="customer-heading">
      <div class="customer-identity"><div><h1 id="customer-name" tabindex="-1">{customer.name}</h1><p>{[customer.number,[customer.street,[customer.postal_code,customer.city].filter(Boolean).join(' ')].filter(Boolean).join(', '),customer.phone,customer.email].filter(Boolean).join(' · ')}</p></div></div>
      <div class="customer-actions">
        {#if customer.phone}<a class="btn contact-action" href={`tel:${String(customer.phone).replace(/[^+\d]/g,'')}`}><Icon name="phone" size={15}/>Anrufen</a>{/if}
        {#if customer.street||customer.city}<a class="btn contact-action" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([customer.street,[customer.postal_code,customer.city].filter(Boolean).join(' ')].filter(Boolean).join(', '))}`} target="_blank" rel="noreferrer"><Icon name="map" size={15}/>Route</a>{/if}
        {#if permitted(data,'crm')}<a class="btn primary" href={createHref('inquiries',{customer_id:customer.id})}><Icon name="plus" size={16}/>Anfrage anlegen</a>{/if}
        {#if permitted(data,'crm')}<button class="btn" onclick={()=>editing=true}><Icon name="edit" size={15}/>Kundendaten</button>{:else}<a class="btn" href={`/customers/${customer.id}?ansicht=akte`}>Kundendaten</a>{/if}
      </div>
    </header>

    {#if !selected}<section class="customer-next" aria-labelledby="customer-next-title"><h2 id="customer-next-title">Als Nächstes</h2>{#if nextActions.length}<div>{#each nextActions as action}<a class="next-action" href={action.href}><span class="next-action-copy"><strong>{action.title}</strong><span>{action.detail}</span><small>{action.owner??'Noch nicht zugewiesen'} · {action.dueDate?'Termin '+display(action.dueDate,'date'):'Ohne festen Termin'}</small></span><span class="next-action-end">{#if action.overdue}<small class="overdue">Überfällig</small>{/if}<span>{action.action}<Icon name="arrow" size={14}/></span></span></a>{/each}</div>{:else}<p class="next-empty">Keine offenen Aufgaben oder Rückmeldungen in den Vorgängen, die Sie sehen dürfen.</p>{/if}</section>{/if}
    <nav class="customer-tiles" aria-label="Vorgänge dieses Kunden">
      {#each sections as section}<button class="customer-tile" class:chosen={selected?.key===section.key} aria-pressed={selected?.key===section.key} onclick={()=>select(section)}>
        <span class="tile-label">{section.label}</span>
        <strong>{section.total}</strong>
        <span class="tile-description">{section.key==='documents'?(section.total===1?'Datei':'Dateien'):section.active?`${section.active} ${descriptions[section.key]||'aktiv'}`:'keine offen'}</span>
      </button>{/each}
    </nav>

    <div class="customer-columns"><section class="panel customer-focus" aria-label={selected?.label??'Aktuelle Vorgänge'}>
      <header class="panel-header"><div><h2 id="customer-records-title" tabindex="-1">{selected?.label??'Aktuelle Vorgänge'}</h2><p>{selected?'Die zuletzt bearbeiteten Vorgänge dieses Kunden.':'Was gerade läuft, ohne zwischen Bereichen zu wechseln.'}</p></div>{#if selected}<button class="text-link" onclick={()=>select()}>Zur Übersicht</button>{/if}</header>
      <div class="panel-body">
        {#if selected}
          {#each selected.items as item}<a class="customer-record" href={href(selected,item)}><span class="record-symbol"><Icon name={selected.icon} size={19}/></span><span class="record-copy"><strong>{recordName(item)}</strong><small>{item.number&&item.number!==item.title?item.number+' · ':''}{item.due_date?'Termin '+display(item.due_date,'date'):item.updated_at?'Bearbeitet '+display(item.updated_at,'updated_at'):selected.label}</small></span><Status value={item.status}/><Icon name="chevron" size={16}/></a>{:else}<div class="customer-empty"><Icon name={selected.icon} size={25}/><h3>Noch keine {selected.label}</h3><p>{selected.key==='studio'?'Planungen erscheinen hier, sobald sie mit einem Auftrag, Objekt oder einer Grabstätte dieses Kunden verbunden sind.':`Hier finden Sie künftig die ${selected.label} zu ${customer.name}.`}</p></div>{/each}
          <div class="customer-list-actions"><a class="btn" href={selected.href}>Alle {selected.label} ansehen<Icon name="arrow" size={15}/></a>
            {#if ['inquiries','quotes','orders','invoices'].includes(selected.key)&&permitted(data,({inquiries:'crm',quotes:'sales',orders:'orders',invoices:'billing'} as Record<string,string>)[selected.key])}<a class="btn primary" href={createHref(selected.key,{customer_id:customer.id})}><Icon name="plus" size={15}/>{({inquiries:'Anfrage',quotes:'Angebot',orders:'Auftrag',invoices:'Rechnung'} as Record<string,string>)[selected.key]} anlegen</a>{/if}
          </div>
        {:else}
          {#each current as item}<a class="customer-record" href={href(item.section,item)}><span class="record-symbol"><Icon name={item.section.icon} size={19}/></span><span class="record-copy"><small>{item.section.label}</small><strong>{recordName(item)}</strong><small>{item.due_date?'Termin '+display(item.due_date,'date'):item.number||'Ohne festen Termin'}</small></span><Status value={item.status}/><Icon name="chevron" size={16}/></a>{:else}<div class="customer-empty"><Icon name="briefcase" size={27}/><h3>Bereit für das nächste Vorhaben</h3><p>Beginnen Sie mit einer Anfrage. Kunde und Kontaktdaten werden direkt übernommen.</p>{#if permitted(data,'crm')}<a class="btn primary" href={createHref('inquiries',{customer_id:customer.id})}>Erste Anfrage anlegen<Icon name="arrow" size={15}/></a>{/if}</div>{/each}
        {/if}
      </div>
    </section>

    <aside class="customer-side">
      <section class="panel"><header class="panel-header"><h2>Kontakt</h2></header><div class="panel-body contact-details">
        {#if customer.phone}<a href={'tel:'+customer.phone}><span>Telefon</span><strong>{customer.phone}</strong></a>{/if}
        {#if customer.email}<a href={'mailto:'+customer.email}><span>E-Mail</span><strong>{customer.email}</strong></a>{/if}
        {#if customer.street||customer.city}<p><span>Adresse</span><strong>{#if customer.street}{customer.street}<br/>{/if}{[customer.postal_code,customer.city].filter(Boolean).join(' ')}</strong></p>{/if}
        {#if !customer.phone&&!customer.email&&!customer.city}<p class="small muted">Kontaktdaten können Sie über „Kundendaten“ ergänzen.</p>{/if}
        <a class="text-link" href={`/customers/${customer.id}?tab=communication`}>Notizen und Nachrichten{#if incoming}{' '}({incoming} vom Kunden){/if}<Icon name="arrow" size={15}/></a>
        <a class="text-link" href={`/customers/${customer.id}?ansicht=akte`}>Vollständige Kundenakte<Icon name="arrow" size={15}/></a>

      </div></section>
      {#if permitted(data,'portal.publish')}<PortalManagement {data}/>{/if}
      {#if customer.notes}<section class="panel"><header class="panel-header"><h2>Gut zu wissen</h2></header><div class="panel-body"><p class="customer-note">{customer.notes}</p></div></section>{/if}
    </aside></div>
  </div>
{/if}
{#if editing}<RecordEditor {data} record={customer} onclose={()=>editing=false}/>{/if}

<style>
  #customer-records-title, #customer-name { scroll-margin-top: 90px; }
  .customer-heading { display: flex; align-items: center; justify-content: space-between; gap: 24px; margin-bottom: 20px; }
  .customer-heading h1 { font-size: 28px; line-height: 1.2; overflow-wrap: anywhere; }
  .customer-identity { min-width: 0; }
  .customer-identity p { margin-top: 3px; font-size: 15px; line-height: 1.55; overflow-wrap: anywhere; }
  .customer-actions { display: flex; flex: none; flex-wrap: wrap; gap: 8px; }
  @media (min-width: 761px) { .contact-action { display: none; } }
  .customer-next { margin-bottom: 20px; padding: 16px 20px; border: 1px solid var(--line); border-radius: var(--radius-panel); background: var(--paper); }
  .customer-next h2 { font-size: 18px; }
  .next-empty { margin-top: 3px; font-size: 15px; }
  .next-action { display: flex; align-items: center; justify-content: space-between; gap: 18px; margin-inline: -20px; padding: 12px 20px; border-bottom: 1px solid var(--line-soft); }
  .next-action:first-child { margin-top: 8px; border-top: 1px solid var(--line-soft); }
  .next-action:last-child { margin-bottom: -16px; border-bottom: 0; }
  .next-action:hover { background: var(--accent-wash); }
  .next-action-copy { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
  .next-action-copy strong { font-size: 15.5px; font-weight: 600; }
  .next-action-copy > span, .next-action-copy small { color: var(--muted); font-size: 14px; }
  .next-action-end { display: grid; justify-items: end; gap: 4px; flex: none; color: var(--forest); font-size: 15px; font-weight: 550; }
  .next-action-end > span { display: flex; align-items: center; gap: 7px; }
  .next-action .overdue { color: var(--danger); font-size: 14px; font-weight: 600; }
  .customer-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); margin-bottom: 20px; border: 1px solid var(--line); border-radius: var(--radius-panel); background: var(--paper); overflow: hidden; }
  .customer-tile { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: baseline; gap: 0 10px; min-width: 0; padding: 13px 18px 12px; text-align: left; box-shadow: -1px 0 0 var(--line-soft), 0 -1px 0 var(--line-soft); }
  .customer-tile:hover { background: var(--accent-wash); }
  .customer-tile.chosen { background: var(--accent-wash); box-shadow: inset 0 -3px 0 var(--forest), -1px 0 0 var(--line-soft); }
  .customer-tile:focus-visible, .next-action:focus-visible, .customer-record:focus-visible { outline-offset: -3px; }
  /* Read as „Aufträge 1“, shown with the number first. */
  .customer-tile strong { order: -1; font-family: var(--font-display); font-size: 24px; font-weight: 600; line-height: 1.25; font-variant-numeric: tabular-nums; }
  .tile-label { font-size: 15.5px; font-weight: 600; overflow-wrap: anywhere; }
  .tile-description { grid-column: 1 / -1; color: var(--muted); font-size: 14px; line-height: 1.45; }
  .customer-columns { display: grid; grid-template-columns: minmax(0, 1fr) 310px; align-items: start; gap: 20px; }
  .customer-side { display: grid; gap: 20px; }
  .customer-focus .panel-body { padding: 0; }
  .customer-record { display: flex; align-items: center; gap: 14px; min-width: 0; padding: 12px 20px; border-bottom: 1px solid var(--line-soft); }
  .customer-record:hover { background: var(--accent-wash); }
  .record-symbol { display: grid; place-items: center; flex: none; color: var(--muted); }
  .record-copy { display: grid; gap: 1px; flex: 1; min-width: 0; }
  .record-copy strong { font-size: 15.5px; font-weight: 600; line-height: 1.4; overflow-wrap: anywhere; }
  .record-copy small { color: var(--muted); font-size: 14px; line-height: 1.45; }
  .customer-record > :global(svg) { flex: none; color: var(--muted); }
  .customer-empty { max-width: 52ch; margin: auto; padding: 30px 20px; text-align: center; }
  .customer-empty > :global(svg) { margin: auto; color: var(--muted); }
  .customer-empty h3 { margin-top: 12px; font-size: 17px; }
  .customer-empty p { margin: 6px 0 16px; font-size: 15px; }
  .customer-list-actions { display: flex; flex-wrap: wrap; gap: 10px; padding: 14px 20px; }
  .contact-details { display: grid; gap: 14px; }
  .contact-details > a:not(.text-link), .contact-details > p { display: grid; gap: 1px; min-width: 0; }
  .contact-details span { color: var(--muted); font-size: 14px; }
  .contact-details strong { color: var(--ink); font-size: 15px; font-weight: 500; line-height: 1.55; overflow-wrap: anywhere; }
  .customer-note { font-size: 15px; line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere; }
  @media (max-width: 1050px) { .customer-heading { align-items: flex-start; flex-wrap: wrap; gap: 14px; } .customer-columns { grid-template-columns: minmax(0, 1fr) 260px; } }
  @media (max-width: 760px) {
    .customer-heading { margin-bottom: 16px; }
    .customer-heading h1 { font-size: 24px; }
    .customer-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); width: 100%; }
    .customer-actions .btn { min-width: 0; white-space: nowrap; }
    .customer-next { padding: 14px; }
    .next-action { align-items: stretch; flex-direction: column; gap: 8px; margin-inline: -14px; padding-inline: 14px; }
    .next-action:last-child { margin-bottom: -14px; }
    .next-action-end { display: flex; align-items: center; justify-content: space-between; min-height: 28px; }
    .customer-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .customer-tile { padding: 11px 14px; }
    .customer-columns { grid-template-columns: minmax(0, 1fr); gap: 16px; }
    .customer-record { flex-wrap: wrap; gap: 6px 12px; padding: 12px 14px; }
    .customer-record > :global(svg) { display: none; }
    .record-symbol { display: none; }
    .record-copy { flex-basis: 100%; }
    .customer-list-actions { padding: 14px; }
    .customer-list-actions .btn { flex: 1; }
  }
</style>
