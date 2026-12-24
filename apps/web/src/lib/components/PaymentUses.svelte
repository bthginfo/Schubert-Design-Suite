<script lang="ts">
  import {display} from '#lib/client/api.ts';
  import {currencyAmount} from '#lib/client/finance.ts';
  import type {Action, AppData, Row} from '#lib/client/types.ts';
  import PaidShare from './office/PaidShare.svelte';
  /** Where the money of a payment went, what still is free, and the two ways to put a mistake right. */
  let {data, onaction}: {data: AppData; onaction: (action: Action) => void} = $props();
  const slug = $derived(data.module?.slug ?? ''), record = $derived(data.detail ?? {});
  const uses = $derived(data.summary?.paymentUses as {allocations: Row[]; returns: Row[]; counterparts: Row[]; free: string | null});
  const isPayment = $derived(slug === 'payments'), incoming = $derived(record.direction === 'incoming');
  const amount = (value: unknown) => currencyAmount(value as string, record.currency);
  const reverse = (item: Row): Action => ({name: 'billing.payment.allocation.reverse', label: 'Zuordnung lösen', requiresReason: true, preset: {allocation_id: item.id}});
  const connect = (item: Row): Action => ({name: 'billing.payment.return', label: 'Mit dieser Zahlung verbinden', requiresReason: true, preset: {original_payment_id: item.id},
    fields: [{key: 'kind', label: 'Was ist passiert?', type: 'select', required: true, options: [
      {value: 'returned', label: 'Rücklastschrift: Die Rechnung ist wieder offen'},
      {value: 'refund', label: 'Erstattung: Es wurde zu viel gezahlt'}]}]});
  const target = (item: Row) => `/${item.target_kind === 'payable' ? 'payables' : 'receivables'}/${item.target_id}`;
  const story = (item: Row) => item.reversed_reason ? `Gelöst am ${display(item.reversed_on, 'date')}: ${item.reversed_reason}`
    : item.transferred ? 'In der Schlussrechnung angerechnet'
    : isPayment ? `Zugeordnet am ${display(item.created_at, 'date')}` : `Gebucht am ${display(item.booking_date, 'date')}`;
</script>

{#if uses && (isPayment || uses.allocations.length)}<section class="panel" aria-labelledby="payment-uses">
  <header class="panel-header"><h2 id="payment-uses">{isPayment ? 'Wofür das Geld verwendet ist' : 'Zahlungen dazu'}</h2></header>
  {#if isPayment}<div class="share"><PaidShare total={record.amount} open={uses.free} currency={record.currency} settled="Zugeordnet" left="Noch frei"/></div>{/if}
  {#if uses.allocations.length || uses.returns.length}<ul>
    {#each uses.allocations as item (item.id)}<li class:reversed={!!item.reversed_reason}>
      <div><a class="text-link" href={isPayment ? target(item) : `/payments/${item.payment_id}`}>{isPayment ? item.document_number || 'Beleg öffnen' : item.payment_number}</a><p>{story(item)}</p></div>
      <strong>{amount(item.amount)}</strong>
      {#if isPayment && !item.reversed_reason && !item.transferred}<button class="btn small" type="button" onclick={() => onaction(reverse(item))}>Zuordnung lösen</button>{/if}</li>{/each}
    {#each uses.returns as item (item.id)}<li>
      <div><a class="text-link" href={`/payments/${item.payment_id}`}>{`${item.kind === 'returned' ? 'Rücklastschrift' : 'Erstattung'}, ${item.is_return ? 'gehört zu' : 'zurück mit'} ${item.payment_number}`}</a><p>{`${display(item.booking_date, 'date')}: ${item.reason}`}</p></div>
      <strong>{amount(item.amount)}</strong></li>{/each}
  </ul>{:else}<p class="quiet">Noch keinem Beleg zugeordnet.</p>{/if}
  {#if uses.counterparts.length}<div class="returns">
    <h3>{incoming ? 'Ist das Geld vom Lieferanten zurückgekommen?' : 'Ist das eine Rücklastschrift oder Erstattung?'}</h3>
    <p class="quiet">Dann verbinden Sie diese Zahlung mit der ursprünglichen. Beide gelten danach als erledigt.</p>
    <ul>{#each uses.counterparts as item (item.id)}<li>
      <div><a class="text-link" href={`/payments/${item.id}`}>{item.number}</a><p>{[display(item.booking_date, 'date'), item.reference, item.same_amount ? 'gleicher Betrag' : ''].filter(Boolean).join(', ')}</p></div>
      <strong>{amount(item.amount)}</strong>
      <button class="btn small" type="button" aria-label={`Mit ${item.number} verbinden`} onclick={() => onaction(connect(item))}>Verbinden</button></li>{/each}</ul>
  </div>{/if}
</section>{/if}

<style>
  .share { padding: 4px 0 18px; } .quiet { color: var(--muted); line-height: 1.5; }
  ul { margin: 0; padding: 0; border-top: 1px solid var(--line-soft); list-style: none; }
  li { display: flex; align-items: center; gap: 6px 20px; min-height: 60px; padding: 9px 0; border-bottom: 1px solid var(--line-soft); }
  li > div { flex: 1; min-width: 0; overflow-wrap: anywhere; } li p { color: var(--muted); font-size: var(--type-note); line-height: 1.45; }
  strong { font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; } .reversed strong { color: var(--muted); text-decoration: line-through; }
  .btn { min-height: 44px; }
  .returns { margin-top: 28px; } h3 { font-size: var(--type-card); font-weight: 600; } .returns .quiet { margin: 2px 0 12px; }
  @media (max-width: 560px) { li { flex-wrap: wrap; } li > div { flex-basis: 55%; } li .btn { width: 100%; } }
</style>
