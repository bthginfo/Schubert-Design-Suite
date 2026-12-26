<script lang="ts">
  import {display, permitted} from '#lib/client/api.ts';
  import {currencyAmount} from '#lib/client/finance.ts';
  import {dayOf} from '#lib/client/today.ts';
  import type {AppData} from '#lib/client/types.ts';
  import Icon from './Icon.svelte';
  import MoneyStages from './office/MoneyStages.svelte';
  /** The door to an area. In the office it opens with where the money stands; below, every list with the states its papers are in. */
  let {data}: {data: AppData} = $props();
  type Card = {slug: string; label: string; icon: string; href: string; description: string; total: number; open?: boolean; states: {status: string; count: number}[]; amounts: {currency: string; amount: string}[]};
  const workspace = $derived(data.summary.workspace), cards = $derived<Card[]>(workspace.cards), money = $derived(workspace.money ?? []);
  const office = $derived(!!data.path?.startsWith('office') || !!data.path?.startsWith('/office'));
  const quickActions = $derived([
    ...(office && permitted(data, 'sales') ? [{label: 'Angebot anlegen', href: '/quotes?create=1', icon: 'plus'}] : []),
    ...(office && permitted(data, 'billing') ? [{label: 'Rechnungsentwurf', href: '/invoices?create=1', icon: 'file'}] : []),
    ...(!office && permitted(data, 'purchasing') ? [{label: 'Bestellung anlegen', href: '/purchase-orders?create=1', icon: 'plus'}] : []),
    ...(!office && permitted(data, 'inventory') ? [{label: 'Lager öffnen', href: '/stock', icon: 'box'}] : []),
  ]);
  /** States in the order the work moves through them, not by how many there are. */
  const flow = ['new', 'draft', 'in_review', 'under_review', 'validated', 'approved', 'published', 'open', 'planned', 'submitted', 'ordered', 'sent', 'issued', 'available', 'active', 'unallocated', 'confirmed', 'reserved', 'in_progress', 'partially_received', 'received', 'partially_allocated', 'allocated', 'accepted', 'completed', 'paid', 'closed', 'rejected', 'expired', 'cancelled', 'credited'];
  const place = (status: string) => { const index = flow.indexOf(status); return index < 0 ? flow.length : index; };
  const ordered = (card: Card) => card.states.toSorted((a, b) => place(a.status) - place(b.status));
  const nouns = /^(Zählung|Übergabe|Datei|Kosten|Entfernung|Stand|Quelle|Ergebnis|Periode|Aufmaß|Bedarf|Bestellung|Arbeit|Nacharbeit|Rückfrage|Herstellerangabe|Prüfung|Pause|Konflikt|Anmeldung|Angebot|Import)/;
  /** „5 Entwürfe“, „1 freigegeben“, „14 noch nicht zugeordnet“: after a number only a noun keeps its capital. */
  const word = (entry: Card['states'][number]) => { const name = display(entry.status, 'status'); return entry.status === 'draft' ? entry.count === 1 ? 'Entwurf' : 'Entwürfe' : nouns.test(name) ? name : name.charAt(0).toLocaleLowerCase('de') + name.slice(1); };
  const nothing = (card: Card) => card.open ? 'Keine offenen Posten' : 'Noch keine Einträge';
  const openItems = (card: Card) => `${card.total} ${card.total === 1 ? 'offener Posten' : 'offene Posten'}`;
  let areaQuery = $state('');
  const extraAreas = $derived(workspace.extra.filter((item: {label: string}) => item.label.toLocaleLowerCase('de').includes(areaQuery.trim().toLocaleLowerCase('de'))));
</script>

<div class="workspace-hub">
  <header class="page-heading">
    <h1>{workspace.title}</h1>
    {#if quickActions.length}<div class="hub-actions page-heading-actions">{#each quickActions as action, index (action.href)}<a class="btn" class:primary={index === 0} href={action.href}><Icon name={action.icon} size={18}/>{action.label}</a>{/each}</div>{/if}
  </header>

  {#if money.length}<MoneyStages stages={money} today={dayOf(Date.now())}/>{/if}

  <section aria-labelledby={money.length ? 'hub-lists' : undefined} aria-label={money.length ? undefined : 'Listen'}>
    {#if money.length}<h2 id="hub-lists">Alle Listen</h2>{/if}
    <ul class="panel hub-list">
      <!-- The whole line opens the list; a state inside it opens the same list, already filtered. -->
      {#each cards as card, index (card.slug)}<li class={index < 2 ? 'hub-card' : 'hub-row'}>
        <span class="sign" aria-hidden="true"><Icon name={card.icon} size={22}/></span>
        <div class="copy"><a class="whole" href={card.href}>{card.label}</a><p>{card.description}</p></div>
        {#if card.open && card.total}<p class="amounts">{#each card.amounts as total (total.currency)}<strong>{currencyAmount(total.amount, total.currency)}</strong>{/each}<span>{openItems(card)}</span></p>
        {:else if card.states.length}<ul class="hub-states" aria-label={`${card.label} nach Stand`}>{#each ordered(card) as entry (entry.status)}<li><a href={`/${card.slug}?status=${encodeURIComponent(entry.status)}`}><strong>{entry.count}</strong>{' '}<span>{word(entry)}</span></a></li>{/each}</ul>
        {:else}<p class="none">{nothing(card)}</p>{/if}
        <span class="go" aria-hidden="true"><Icon name="chevron" size={18}/></span>
      </li>{/each}
    </ul>
  </section>

  {#if workspace.extra.length}<details class="hub-more">
    <summary>Weitere Bereiche</summary>
    <div class="hub-directory">
      <label class="search-field area-search"><Icon name="search" size={19}/><input type="search" bind:value={areaQuery} placeholder="Bereich suchen" aria-label="Fachaufgabe suchen"/></label>
      <nav aria-label="Weitere Fachaufgaben">{#each extraAreas as item (item.href)}<a href={item.href}>{item.label}<Icon name="chevron" size={17}/></a>{/each}</nav>
      {#if !extraAreas.length}<p class="none" role="status">Kein passender Bereich gefunden.</p>{/if}
    </div>
  </details>{/if}
  {#if data.navigation.some((item: {slug: string}) => item.slug === 'customers')}<a class="hub-customer-link text-link" href="/customers"><Icon name="users" size={18}/>Zu den Kundenakten<Icon name="chevron" size={17}/></a>{/if}
</div>

<style>
  h2 { margin-bottom: 14px; font-size: var(--type-section); }
  .hub-list { margin: 0; padding-block: 8px; list-style: none; }
  .hub-list > li { position: relative; display: grid; grid-template-columns: 22px minmax(220px, 1fr) minmax(0, 1.35fr) 18px; align-items: center; gap: 6px 20px; min-height: 76px; margin-inline: -12px; padding: 12px; border-radius: 16px; }
  .hub-list > li + li::before { content: ''; position: absolute; inset: 0 12px auto; height: 1px; background: var(--line-soft); }
  .sign, .go { display: grid; color: var(--muted); } .sign { color: var(--forest); }
  .copy { min-width: 0; } .copy p { color: var(--muted); font-size: var(--type-note); line-height: 1.45; }
  .whole { font-size: var(--type-card); font-weight: 600; overflow-wrap: anywhere; } .whole::after { content: ''; position: absolute; inset: 0; border-radius: var(--radius-control); } .whole:focus-visible { outline: none; } .whole:focus-visible::after { outline: 2px solid var(--forest); outline-offset: -2px; }
  .hub-states { display: grid; grid-template-columns: repeat(auto-fill, minmax(176px, 1fr)); gap: 2px 8px; margin: 0; padding: 0; list-style: none; } .hub-states li:only-child { grid-column: 1 / -1; justify-self: start; }
  .hub-states a { position: relative; z-index: 1; display: flex; align-items: baseline; gap: 8px; min-height: 44px; padding: 9px 12px; border-radius: var(--radius-control); line-height: 1.35; }
  .hub-states strong { font-family: var(--font-display); font-size: var(--type-section); font-weight: 600; font-variant-numeric: tabular-nums; } .hub-states span { min-width: 0; color: var(--muted); overflow-wrap: anywhere; hyphens: auto; }
  .amounts { display: grid; padding-left: 12px; } .amounts strong { font-family: var(--font-display); font-size: var(--type-section); font-weight: 600; font-variant-numeric: tabular-nums; } .amounts span { color: var(--muted); font-size: var(--type-note); }
  .none { color: var(--muted); } .hub-list .none { padding-left: 12px; }
  .hub-more { margin-top: 28px; }
  .hub-directory { display: grid; gap: 14px; padding: 6px 0 12px; } .area-search { max-width: 27rem; }
  .hub-directory nav { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 32px; }
  .hub-directory nav a { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 52px; border-bottom: 1px solid var(--line-soft); overflow-wrap: anywhere; } .hub-directory nav a > :global(svg) { flex: none; color: var(--muted); }
  .hub-customer-link { display: flex; width: fit-content; min-height: 48px; margin-top: 16px; }
  @media (hover: hover) { .hub-list > li:hover { background: var(--accent-wash); } .hub-list > li:hover .whole, .hub-directory nav a:hover { color: var(--forest); } .hub-states a:hover { background: var(--surface-raised); box-shadow: var(--contact); } .hub-states a:hover span { color: var(--ink); } }
  @media (max-width: 1000px) { .hub-directory nav { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 760px) {
    .hub-actions { width: 100%; } .hub-actions .btn { flex: 1 1 auto; justify-content: center; padding-inline: 12px; white-space: nowrap; } .hub-actions .btn > :global(svg) { display: none; }
    .hub-list > li { grid-template-columns: 22px minmax(0, 1fr) 18px; align-items: start; gap: 4px 14px; padding-block: 14px 10px; } .sign { padding-top: 3px; } .go { grid-column: 3; grid-row: 1; padding-top: 5px; } .copy { grid-column: 2; grid-row: 1; }
    .hub-states, .amounts, .hub-list .none { grid-column: 2 / -1; } .hub-states { grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); margin-left: -10px; } .hub-states a { padding-inline: 10px; } .amounts, .hub-list .none { padding: 4px 0; }
    .hub-directory nav { grid-template-columns: minmax(0, 1fr); }
  }
</style>
