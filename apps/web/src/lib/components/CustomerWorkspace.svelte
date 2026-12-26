<script lang="ts">
  import { tick } from 'svelte';
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import { openPart } from '#lib/client/open-part.ts';
  import type { CustomerWorkspaceItem, CustomerWorkspaceSection, HistoryEntry } from '@schubert/contracts';
  import type { AppData, Row } from '#lib/client/types.ts';
  import { display, permitted, recordName } from '#lib/client/api.ts';
  import { createHref } from '#lib/client/create-context.ts';
  import { nextStep, orderFields, type Step } from '#lib/client/next-step.ts';
  import { keepDots } from '#lib/client/text.ts';
  import { dayOf, dayWord, daysUntil } from '#lib/client/today.ts';
  import Icon from './Icon.svelte';
  import PortalManagement from './PortalManagement.svelte';
  import RecordDetail from './RecordDetail.svelte';
  import RecordEditor from './RecordEditor.svelte';
  import Status from './Status.svelte';
  import History from './record/History.svelte';
  import MoreMenu, { type MenuItem } from './record/MoreMenu.svelte';
  import NextStep from './record/NextStep.svelte';
  import QuickNote from './record/QuickNote.svelte';
  import RecordHead from './record/RecordHead.svelte';
  import Related from './record/Related.svelte';
  import Shelf from './record/Shelf.svelte';
  import RecordImage from './ui/RecordImage.svelte';
  import Stations from './ui/Stations.svelte';
  import StepLine from './ui/StepLine.svelte';

  /** The phone rings and somebody asks for his job: who it is, what runs, what comes next, and everything said so far. */
  let { data }: { data: AppData } = $props();
  let editing = $state(false), startAt = $state('');
  const customer = $derived(data.detail!);
  const now = $derived.by(() => { void data.detail; return Date.now(); }), today = $derived(dayOf(now));
  const may = (permission: string) => permitted(data, permission);
  const reaches = (slug: string) => (data.navigation ?? []).some((area: { slug: string }) => area.slug === slug);
  const sections: CustomerWorkspaceSection[] = $derived(data.summary.customerWorkspace?.sections ?? []);
  const nextActions = $derived(data.summary.customerWorkspace?.nextActions ?? []);
  const area = $derived(page.state.tab ?? page.url.searchParams.get('bereich') ?? '');
  const selected = $derived(sections.find((section) => section.key === area && section.total));
  const detailed = $derived(page.url.searchParams.get('ansicht') === 'akte' || page.url.searchParams.has('tab'));
  const ended = ['completed', 'cancelled', 'closed', 'archived', 'won', 'lost', 'accepted', 'expired', 'superseded', 'rejected'];
  type Entry = { item: CustomerWorkspaceItem; section: CustomerWorkspaceSection };
  const current: Entry[] = $derived(sections.filter((section) => ['orders', 'inquiries', 'quotes'].includes(section.key))
    .flatMap((section) => section.items.filter((item) => !ended.includes(item.status)).slice(0, 4).map((item) => ({ item, section }))).slice(0, 7));
  const shown: Entry[] = $derived(selected ? selected.items.map((item) => ({ item, section: selected })) : current);
  const rest = $derived(sections.filter((section) => ['orders', 'inquiries', 'quotes'].includes(section.key)).reduce((sum, section) => sum + section.total, 0) - current.length);
  const history = $derived((data.related?.history ?? []) as unknown as HistoryEntry[]);
  const incoming = $derived((data.related?.messages ?? []).filter((message: Row) => message.from_customer).length + (data.related?.portal_declarations ?? []).length);
  const documents = $derived<Row[]>(data.related?.documents ?? []);
  const sites = $derived<Row[]>(data.related?.sites ?? []), graves = $derived<Row[]>(data.related?.grave_plots ?? []);

  const address = $derived([customer.street, [customer.postal_code, customer.city].filter(Boolean).join(' ')].filter(Boolean).join(', '));
  const call = $derived(String(customer.phone ?? '').replace(/[^+\d]/g, '')), route = $derived(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`);
  const since = $derived.by(() => { const day = customer.created_at ? dayWord(dayOf(customer.created_at), today) : ''; return day ? `Kunde seit ${/^\d/.test(day) ? 'dem ' : ''}${day}` : ''; });
  const kind = $derived(customer.party_type ? String(display(customer.party_type, 'party_type', data)) : '');

  const words: Record<string, [one: string, many: string]> = { orders: ['laufend', 'laufend'], inquiries: ['offen', 'offen'], quotes: ['in Arbeit', 'in Arbeit'], studio: ['Entwurf', 'Entwürfe'], invoices: ['in Vorbereitung', 'in Vorbereitung'] };
  const count = (section: CustomerWorkspaceSection) => section.key === 'documents' ? (section.total === 1 ? 'Datei' : 'Dateien') : section.active ? `${section.active} ${words[section.key]?.[section.active === 1 ? 0 : 1] ?? 'offen'}` : section.total === 1 ? 'erledigt' : 'alle erledigt';
  /** A drawer stands only for what is there. What is still missing shares one line, and each word begins it. */
  const filled = $derived(sections.filter((section) => section.total)), vacant = $derived(sections.filter((section) => !section.total));
  const starts: Record<string, { label: string; permission: string }> = { inquiries: { label: 'Anfrage anlegen', permission: 'crm' }, quotes: { label: 'Angebot anlegen', permission: 'sales' }, orders: { label: 'Auftrag anlegen', permission: 'orders' }, invoices: { label: 'Rechnung anlegen', permission: 'billing' }, studio: { label: 'Planung beginnen', permission: 'planning' } };
  const startHref = (slug: string) => slug === 'studio' ? '/studio?customer_id=' + customer.id : createHref(slug, { customer_id: customer.id });
  const begin = (key: string) => key === 'documents' ? may('documents.upload') ? { label: 'Datei hinzufügen', href: `/customers/${customer.id}?tab=documents` } : null
    : starts[key] && may(starts[key]!.permission) && (key === 'studio' || reaches(key)) ? { label: starts[key]!.label, href: startHref(key) } : null;
  const menu: MenuItem[] = $derived([
    ...(may('crm') ? [{ label: 'Kundendaten bearbeiten', onpick: () => { editing = true; }, narrow: true }] : []),
    ...(['studio', 'quotes', 'orders'].map(begin).filter((way) => !!way) as MenuItem[]).map((way, index) => ({ ...way, apart: !index }))
  ]);

  /** The most pressing open matter in the same card as on an order. */
  const first = $derived(nextActions[0]);
  const firstStep: Step | null = $derived(first ? { title: first.title, kind: first.overdue ? 'stop' : 'act', field: null, ...(first.dueDate ? { note: due(first.dueDate, first.overdue) } : {}) } : null);
  function due(value: string, late: boolean) { const day = dayWord(String(value).slice(0, 10), today); return late ? `überfällig seit ${day}` : /^\d/.test(day) ? `fällig am ${day}` : `fällig ${day}`; }
  const stepOf = (entry: Entry) => nextStep(entry.section.slug, entry.item as Row, today, may);
  /** One of them is an „Auftrag“, not „Aufträge“. */
  const single = (label: string) => ({ Aufträge: 'Auftrag', Anfragen: 'Anfrage', Angebote: 'Angebot', Planungen: 'Planung', Unterlagen: 'Unterlage', Rechnungen: 'Rechnung' } as Record<string, string>)[label] ?? label;
  const titleOf = (item: CustomerWorkspaceItem) => keepDots(recordName(item as Row, data));
  /** The line below the name: number and the day that counts, never the same word twice. */
  function noteOf({ item, section }: Entry) {
    const day = String((section.key === 'quotes' ? item.valid_until : item.due_date) ?? '').slice(0, 10), over = ended.includes(item.status);
    const moment = day ? `${section.key === 'quotes' ? 'gültig bis' : section.key === 'orders' ? 'Zieltermin' : 'fällig'} ${dayWord(day, today)}` : item.updated_at ? `bearbeitet ${dayWord(dayOf(String(item.updated_at)), today)}` : '';
    return { text: [selected ? '' : single(section.label), item.number && item.number !== item.title ? item.number : '', moment].filter(Boolean).join(', '), late: !!day && !over && section.key !== 'quotes' && daysUntil(day, today) < 0 };
  }

  async function select(key: string) {
    const url = new URL(`/customers/${customer.id}`, page.url.href);
    if (key) url.searchParams.set('bereich', key);
    await openPart(url, { ...page.state, tab: key });
    await tick();
    const heading = document.getElementById('customer-records-title');
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: matchMedia('(max-width:760px)').matches ? 'start' : 'nearest' });
  }
  const openPage = (tab: string) => goto(`/customers/${customer.id}?tab=${tab}`);
</script>

{#if detailed}
  <a class="text-link back" href={`/customers/${customer.id}`}><Icon name="back" size={17} />Zur Kundenübersicht</a>
  <RecordDetail {data} />
{:else}
  <div class="customer-workspace" data-customer-area={selected?.key ?? 'overview'}>
    <RecordHead {data} id={customer.id} slug="customers" title={keepDots(customer.name)}>
      {#snippet about()}
        <p>{[kind, customer.number, since].filter(Boolean).join(', ')}</p>
        <p class="reach">
          {#if customer.phone && call}<a href={'tel:' + call}><Icon name="phone" size={18} />{customer.phone}</a>{/if}
          {#if customer.email}<a href={'mailto:' + customer.email}><Icon name="mail" size={18} />{customer.email}</a>{/if}
          {#if address}<a href={route} target="_blank" rel="noreferrer" title="Karte öffnen"><Icon name="map" size={18} />{address}</a>{/if}
          {#if !customer.phone && !customer.email && !address}{#if may('crm')}<button type="button" class="text-link" onclick={() => { startAt = 'phone'; editing = true; }}><Icon name="plus" size={17} />Telefon oder Adresse ergänzen</button>{:else}Noch keine Kontaktdaten.{/if}{/if}
        </p>
      {/snippet}
      {#snippet actions()}
        {#if may('crm')}<button class="btn beside" onclick={() => (editing = true)}><Icon name="edit" size={16} />Kundendaten</button>{:else}<a class="btn" href={`/customers/${customer.id}?ansicht=akte`}>Kundendaten</a>{/if}
        <MoreMenu items={menu} />
        {#if may('crm')}<a class="btn" href={startHref('inquiries')}><Icon name="plus" size={16} />Anfrage anlegen</a>{/if}
      {/snippet}
      {#snippet next()}
        {#if first && firstStep}<NextStep step={firstStep} door={{ detail: first.detail, owner: first.owner ?? undefined, label: first.action, href: first.href }} onaction={() => {}} />
          {#if nextActions.length > 1}<ul class="also" aria-label="Danach">{#each nextActions.slice(1, 4) as action (action.id)}<li><a href={action.href}><span class="what">{keepDots(action.title)}</span><span class="when" class:late={action.overdue}>{[action.dueDate ? due(action.dueDate, action.overdue) : '', action.owner].filter(Boolean).join(', ')}</span></a></li>{/each}</ul>{/if}
        {/if}
      {/snippet}
    </RecordHead>

    <div class="drawers">
      {#if filled.length}<nav class="customer-tiles" aria-label="Vorgänge dieses Kunden" style:--parts={filled.length} style:--few={Math.min(filled.length, 3)}>
        {#each filled as section (section.key)}<button class="customer-tile" aria-pressed={selected?.key === section.key} onclick={() => select(selected?.key === section.key ? '' : section.key)}>
          <span class="tile-label">{Number(section.total) === 1 ? single(section.label) : section.label}</span>{' '}<strong>{section.total}</strong><span class="tile-description">{count(section)}</span>
        </button>{/each}
      </nav>{/if}
      {#if vacant.length}<p class="vacant">Noch keine {#each vacant as section, index (section.key)}{@const way = begin(section.key)}{index ? index === vacant.length - 1 ? ' und ' : ', ' : ''}{#if way}<a href={way.href} title={way.label}>{section.label}</a>{:else}{section.label}{/if}{/each}.</p>{/if}
    </div>

    <div class="detail-grid file-grid">
      <div class="main-column stack">
        <section class="panel customer-focus" aria-labelledby="customer-records-title">
          <header class="panel-header"><h2 id="customer-records-title" tabindex="-1">{selected?.label ?? 'Aktuelle Vorgänge'}</h2>{#if selected}<button class="text-link" onclick={() => select('')}>Zur Übersicht</button>{/if}</header>
          {#if shown.length}<ul class="matters">{#each shown as entry (entry.item.id)}{@const step = stepOf(entry)}{@const note = noteOf(entry)}<li>
            <a class="customer-record" href={`/${entry.section.slug}/${entry.item.id}`}>
              <RecordImage {data} id={entry.item.id} slug={entry.section.slug} name={titleOf(entry.item)} />
              <span class="copy"><strong>{titleOf(entry.item)}</strong>{#if note.text}<span class="note" class:late={note.late}>{note.text}</span>{/if}</span>
              <span class="step">{#if step}<StepLine {step} />{:else}<Status value={entry.item.status} />{/if}</span>
              {#if entry.section.key === 'orders' && !ended.includes(entry.item.status)}<span class="parts"><Stations facts={orderFields(entry.item as Row, today)} compact /></span>{/if}
            </a></li>{/each}</ul>
          {:else}<p class="nothing">Gerade läuft nichts für diesen Kunden.</p>{/if}
          <p class="doors">
            {#if selected}{@const way = begin(selected.key)}<a class="text-link" href={selected.href}>Alle {selected.label} ansehen</a>{#if way}<a class="text-link" href={way.href}><Icon name="plus" size={17} />{way.label}</a>{/if}
            {:else if rest > 0}<span class="muted">{rest === 1 ? 'Ein weiterer Vorgang steht' : `${rest} weitere Vorgänge stehen`} in den Feldern darüber.</span>{/if}
          </p>
        </section>
        <section class="panel" aria-labelledby="customer-history"><header class="panel-header"><h2 id="customer-history">Verlauf</h2></header>
          {#if may('tasks')}<QuickNote target={{ customer_id: customer.id }} />{/if}
          <History entries={history} {now} onopen={(tab) => void openPage(tab)} first={10} /></section>
      </div>
      <aside class="stack">
        {#if customer.notes}<section class="panel"><header class="panel-header"><h2>Gut zu wissen</h2></header><p class="customer-note">{customer.notes}</p></section>{/if}
        {#if sites.length || !graves.length && reaches('sites')}<Related name="sites" items={sites} {data} {now} title="Objekte" hrefOf={(item) => reaches('sites') ? '/sites/' + item.id : undefined} create={may('crm') && reaches('sites') ? { label: 'Objekt', href: createHref('sites', { customer_id: customer.id }) } : undefined} nothing="Noch kein Haus und keine Baustelle hinterlegt." limit={4} />{/if}
        {#if graves.length}<Related name="grave_plots" items={graves} {data} {now} title="Grabstätten" hrefOf={(item) => reaches('graves') ? '/graves/' + item.id : undefined} limit={4} />{/if}
        <Shelf {documents} loaded={Array.isArray(data.related?.documents)} {data} {now} short onall={() => void openPage('documents')} adding={may('documents.upload')} />
        <p class="panel doors ruled"><a class="text-link" href={`/customers/${customer.id}?tab=communication`}><Icon name="chat" size={18} />Nachrichten und E-Mails{incoming ? ` (${incoming} vom Kunden)` : ''}</a></p>
        {#if may('portal.publish')}<PortalManagement {data} />{/if}
        <p class="doors"><a class="text-link" href={`/customers/${customer.id}?ansicht=akte`}>Vollständige Kundenakte</a></p>
      </aside>
    </div>
  </div>
{/if}
{#if editing}<RecordEditor {data} record={customer} {startAt} onclose={() => { editing = false; startAt = ''; }} />{/if}

<style>
  .back { margin-bottom: 14px; }
  .customer-workspace .reach { display: flex; flex-wrap: wrap; gap: 0 26px; max-width: none; margin-top: 2px; }
  .reach a { display: inline-flex; align-items: center; gap: 9px; min-height: 40px; color: var(--ink); font-size: var(--type-card); overflow-wrap: anywhere; }
  .reach a :global(svg) { flex: none; color: var(--forest); }
  .also { margin: 4px 0 0; padding: 0; list-style: none; }
  .also a { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 20px; min-height: 48px; padding: 8px 20px 8px 42px; border-radius: var(--radius-control); color: var(--ink); }
  .also li + li { border-top: 1px solid var(--line-soft); }
  .also .what { font-weight: 500; overflow-wrap: anywhere; } .also .when { color: var(--muted); }
  .late { color: var(--danger); } .also .when.late { color: var(--danger); }

  /* What there is of this customer, as one row of white tiles; the chosen one takes the accent. */
  .drawers { margin-bottom: 24px; }
  .customer-tiles { display: grid; grid-template-columns: repeat(var(--parts), minmax(0, 1fr)); gap: 12px; max-width: calc(var(--parts) * 232px); }
  .customer-tile { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: baseline; gap: 0 9px; min-width: 0; min-height: 76px; padding: 14px 18px; border-radius: 18px; background: var(--surface-raised); box-shadow: var(--surface-shadow); color: var(--ink); text-align: left; transition: background var(--move-fast) var(--ease); }
  /* Read as „Aufträge 2“, shown with the number first. */
  .customer-tile strong { order: -1; font-size: 1.625rem; font-weight: 700; letter-spacing: -.02em; line-height: 1.2; font-variant-numeric: tabular-nums; }
  .tile-label { font-weight: 600; overflow-wrap: anywhere; }
  .tile-description { grid-column: 1 / -1; color: var(--muted); font-size: var(--type-note); line-height: 1.4; }
  .vacant { margin-top: 14px; color: var(--muted); line-height: 1.6; }
  .vacant a { color: inherit; text-decoration: underline; text-decoration-color: var(--line); text-decoration-thickness: 1px; text-underline-offset: 4px; }
  .customer-tile[aria-pressed='true'] { background: var(--forest); color: var(--on-accent); }
  .customer-tile[aria-pressed='true'] .tile-description { color: inherit; }

  #customer-records-title { outline-offset: 6px; scroll-margin-top: 90px; }
  .file-grid { grid-template-columns: minmax(0, 1fr) 360px; gap: 24px; }
  .matters { margin: 0; padding: 0; list-style: none; }
  .matters li + li { border-top: 1px solid var(--line-soft); }
  .customer-record { display: grid; grid-template-columns: auto minmax(0, 1fr) minmax(170px, 34%); align-items: center; gap: 4px 18px; margin-inline: -12px; padding: 14px 12px; border-radius: var(--radius-control); color: inherit; }
  .copy { display: grid; min-width: 0; line-height: 1.45; overflow-wrap: anywhere; } .copy strong { color: var(--ink); font-weight: 600; }
  .note { color: var(--muted); font-size: var(--type-note); } .note.late { color: var(--danger); }
  .step { min-width: 0; line-height: 1.45; }
  .parts { grid-column: 2 / -1; margin-top: 8px; } .parts :global(.summary) { display: none; }
  .nothing { padding: 0; color: var(--muted); }
  .doors { display: flex; flex-wrap: wrap; align-items: center; gap: 0 24px; } .doors .text-link { min-height: 44px; } .doors:empty { display: none; }
  .ruled { padding-block: 8px; }
  .customer-note { padding-top: 0; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
  @media (hover: hover) {
    .reach a:hover, .also a:hover .what { color: var(--forest); text-decoration: underline; }
    .customer-tile:not([aria-pressed='true']):hover { background: color-mix(in srgb, var(--surface-raised) 95%, var(--ink)); }
    .vacant a:hover { color: var(--forest); text-decoration-color: currentColor; }
    .customer-record:hover { background: var(--accent-wash); } .customer-record:hover strong { color: var(--forest); }
  }
  @media (max-width: 1180px) { .file-grid { grid-template-columns: minmax(0, 1fr) 310px; gap: 20px; } }
  @media (max-width: 1000px) { .file-grid { grid-template-columns: minmax(0, 1fr); } .customer-tiles { grid-template-columns: repeat(var(--few), minmax(0, 1fr)); max-width: none; } }
  @media (max-width: 760px) {
    .reach a { min-height: 44px; flex-basis: 100%; }
    .beside { display: none; }
    .also a { padding-inline: 16px; }
    .drawers { margin-bottom: 20px; } .customer-tiles { gap: 10px; }
    /* Two side by side leave every word whole; an odd one out takes the full row. */
    .customer-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .customer-tile:last-child:nth-child(odd) { grid-column: 1 / -1; }
    .customer-tile { grid-template-columns: minmax(0, 1fr); padding: 14px 14px 13px; }
    .vacant { line-height: 1.5; } .vacant a { padding-block: 10px; }
    .customer-record { grid-template-columns: auto minmax(0, 1fr); align-items: start; } .step { grid-column: 2; } .parts { grid-column: 1 / -1; }
  }
</style>
