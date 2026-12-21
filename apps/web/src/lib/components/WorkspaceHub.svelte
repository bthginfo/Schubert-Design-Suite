<script lang="ts">
  import type { AppData } from '#lib/client/types.ts';
  import { permitted, display } from '#lib/client/api.ts';
  import { currencyAmount } from '#lib/client/finance.ts';
  import Icon from './Icon.svelte';

  let { data }: { data: AppData } = $props();
  const workspace = $derived(data.summary.workspace);
  const office = $derived(data.path?.split('?')[0] === 'office' || data.path?.startsWith('/office'));
  const quickActions = $derived([
    ...(office && permitted(data, 'sales') ? [{ label: 'Angebot anlegen', href: '/quotes?create=1', icon: 'plus' }] : []),
    ...(office && permitted(data, 'billing') ? [{ label: 'Rechnungsentwurf', href: '/invoices?create=1', icon: 'file' }] : []),
    ...(!office && permitted(data, 'purchasing') ? [{ label: 'Bestellung anlegen', href: '/purchase-orders?create=1', icon: 'plus' }] : []),
    ...(!office && permitted(data, 'inventory') ? [{ label: 'Lager öffnen', href: '/stock', icon: 'box' }] : []),
  ]);
  const featured = $derived(workspace.cards.slice(0, 2));
  const remaining = $derived(workspace.cards.slice(2));
  type Card = { slug: string; description: string; total: number; open?: boolean; states: { status: string; count: number }[]; amounts: { currency: string; amount: string }[] };
  /** States in the order the work moves through them, not by how many there are. */
  const flow = ['new', 'draft', 'in_review', 'validated', 'approved', 'published', 'open', 'planned', 'submitted', 'ordered', 'sent', 'issued', 'confirmed', 'in_progress', 'partially_received', 'received', 'accepted', 'completed', 'paid', 'closed', 'rejected', 'expired', 'cancelled', 'credited'];
  const place = (status: string) => { const index = flow.indexOf(status); return index < 0 ? flow.length : index; };
  const ordered = (card: Card) => card.states.toSorted((a, b) => place(a.status) - place(b.status));
  function summary(card: Card) {
    if (card.open) return card.total ? `${card.total} ${card.total === 1 ? 'offener Posten' : 'offene Posten'}` : 'Keine offenen Posten';
    if (!card.total) return card.description;
    if (card.states.length < 2) return `${card.total} ${card.total === 1 ? 'Eintrag' : 'Einträge'}`;
    return ordered(card).map(state => `${state.count} ${display(state.status, 'status')}`).join(', ');
  }
  let areaQuery = $state('');
  const extraAreas = $derived(workspace.extra.filter((item: { label: string }) =>
    item.label.toLocaleLowerCase('de').includes(areaQuery.trim().toLocaleLowerCase('de'))));
</script>

<div class="workspace-hub">
  <header class="hub-heading page-heading">
    <div><h1>{workspace.title}</h1><p>{workspace.intro}</p></div>
    {#if quickActions.length}
      <div class="hub-actions">
        {#each quickActions as action, index}
          <a class="btn" class:primary={index === 0} href={action.href}><Icon name={action.icon} size={17}/>{action.label}</a>
        {/each}
      </div>
    {/if}
  </header>

  <div class="hub-cards">
    {#each featured as card}
      <section class="hub-card" aria-labelledby={'hub-' + card.slug}>
        <h2 id={'hub-' + card.slug}><a href={card.href}>{card.label}<Icon name="chevron" size={17}/></a></h2>
        {#if card.states.length}
          <ul class="hub-states">
            {#each ordered(card) as state}
              <li><a href={`/${card.slug}?status=${encodeURIComponent(state.status)}`}><span class="state-count">{state.count}</span>{display(state.status, 'status')}</a></li>
            {/each}
          </ul>
        {:else}<p class="hub-none">{card.description} Noch keine Einträge vorhanden.</p>{/if}
      </section>
    {/each}
  </div>

  {#if remaining.length}
    <nav class="hub-list" aria-label={office ? 'Abrechnung und Finanzen' : 'Einkauf und Bestand'}>
      {#each remaining as card}
        <a class="hub-row" href={card.href}>
          <Icon name={card.icon} size={20}/>
          <span class="row-copy"><strong>{card.label}</strong><small>{summary(card)}</small></span>
          {#if card.amounts.length}<span class="row-count">{#each card.amounts as total}<span>{currencyAmount(total.amount, total.currency)}</span>{/each}</span>{/if}
          <Icon name="chevron" size={17}/>
        </a>
      {/each}
    </nav>
  {/if}

  {#if workspace.extra.length}
    <details class="hub-more">
      <summary>Weitere Bereiche</summary>
      <div class="hub-directory">
        <label class="area-search"><Icon name="search" size={17}/><input type="search" bind:value={areaQuery} placeholder="Bereich suchen" aria-label="Fachaufgabe suchen"/></label>
        <nav aria-label="Weitere Fachaufgaben">
          {#each extraAreas as item}<a href={item.href}>{item.label}<Icon name="chevron" size={15}/></a>{/each}
        </nav>
        {#if !extraAreas.length}<p class="no-areas" role="status">Kein passender Bereich gefunden.</p>{/if}
      </div>
    </details>
  {/if}
  {#if data.navigation.some((item: { slug: string }) => item.slug === 'customers')}
    <a class="hub-customer-link text-link" href="/customers"><Icon name="users" size={17}/>Zu den Kundenakten<Icon name="chevron" size={15}/></a>
  {/if}
</div>

<style>
  .hub-actions { display: flex; flex-wrap: wrap; gap: 8px; flex: none; }
  .hub-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
  .hub-card { min-width: 0; border: 1px solid var(--line); border-radius: var(--radius-panel); background: var(--paper); }
  .hub-card h2 { font-size: 19px; }
  .hub-card h2 a { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 56px; padding: 12px 20px; }
  .hub-card h2 :global(svg), .hub-row :global(svg) { flex: none; color: var(--muted); }
  .hub-card h2 a:hover { color: var(--forest); }
  .hub-states { margin: 0; padding: 0 0 8px; list-style: none; }
  .hub-states a { display: flex; align-items: baseline; gap: 14px; min-height: 42px; padding: 8px 20px; font-size: 15.5px; }
  .hub-states a:hover { background: var(--accent-wash); }
  .hub-card a:focus-visible, .hub-row:focus-visible { outline-offset: -3px; }
  .state-count { min-width: 2.2ch; font-family: var(--font-display); font-size: 19px; font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; }
  .hub-none { padding: 0 20px 20px; font-size: 15px; }
  .hub-list { margin-top: 20px; border: 1px solid var(--line); border-radius: var(--radius-panel); background: var(--paper); overflow: hidden; }
  .hub-row { display: flex; align-items: center; gap: 16px; min-width: 0; min-height: 66px; padding: 11px 20px; }
  .hub-row:hover { background: var(--accent-wash); }
  .hub-row + .hub-row { border-top: 1px solid var(--line-soft); }
  .row-copy { display: grid; gap: 1px; flex: 1; min-width: 0; }
  .row-copy strong { font-size: 16px; font-weight: 600; overflow-wrap: anywhere; }
  .row-copy small { color: var(--muted); font-size: 14.5px; line-height: 1.45; }
  .row-count { display: grid; font-size: 16px; font-weight: 600; text-align: end; font-variant-numeric: tabular-nums; }
  .hub-more { margin-top: 20px; }
  .hub-directory { display: grid; gap: 12px; padding: 4px 4px 12px; }
  .area-search { display: flex; align-items: center; gap: 10px; max-width: 27rem; padding-inline: 12px; border: 1px solid var(--line); border-radius: var(--radius-control); color: var(--muted); background: var(--input-surface); }
  .area-search:focus-within { outline: 2px solid var(--forest); outline-offset: 2px; }
  .area-search input { min-width: 0; width: 100%; min-height: 44px; outline: none; border: 0; box-shadow: none; background: transparent; color: var(--ink); }
  .hub-directory nav { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 4px 14px; }
  .hub-directory nav a { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 44px; padding: 8px; border-radius: 9px; overflow-wrap: anywhere; }
  .hub-directory nav a:hover { background: var(--wash); }
  .no-areas { color: var(--muted); }
  .hub-customer-link { display: flex; width: fit-content; margin-top: 12px; min-height: 44px; }
  @media (max-width: 760px) {
    .hub-actions { width: 100%; }
    .hub-actions :global(.btn) { flex: 1 1 172px; justify-content: center; min-height: 44px; }
    .hub-cards, .hub-directory nav { grid-template-columns: 1fr; }
    .hub-cards { gap: 14px; }
    .hub-list, .hub-more { margin-top: 14px; }
    .hub-card h2 a, .hub-states a, .hub-row { padding-inline: 14px; }
    .hub-states a { min-height: 44px; }
    .hub-row { flex-wrap: wrap; gap: 4px 12px; }
    .area-search input { font-size: 1rem; }
  }
</style>
