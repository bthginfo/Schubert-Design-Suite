<script lang="ts">
  import type { Action, AppData, Row } from '#lib/client/types.ts';
  import { currencyAmount } from '#lib/client/finance.ts';
  import { display } from '#lib/client/api.ts';
  import Icon from './Icon.svelte';
  /** Where the money of a payment went, what still is free, and the two ways to put a mistake right. */
  let { data, onaction }: { data: AppData; onaction: (action: Action) => void } = $props();
  const slug = $derived(data.module?.slug ?? '');
  const record = $derived(data.detail ?? {});
  const uses = $derived(data.summary?.paymentUses as { allocations: Row[]; returns: Row[]; counterparts: Row[]; free: string | null });
  const isPayment = $derived(slug === 'payments');
  const amount = (value: unknown) => currencyAmount(value as string, record.currency);
  const incoming = $derived(record.direction === 'incoming');
  const reverse = (item: Row): Action => ({ name: 'billing.payment.allocation.reverse', label: 'Zuordnung lösen', requiresReason: true, preset: { allocation_id: item.id } });
  const connect = (item: Row): Action => ({ name: 'billing.payment.return', label: 'Mit dieser Zahlung verbinden', requiresReason: true, preset: { original_payment_id: item.id },
    fields: [{ key: 'kind', label: 'Was ist passiert?', type: 'select', required: true, options: [
      { value: 'returned', label: 'Rücklastschrift: Die Rechnung ist wieder offen' },
      { value: 'refund', label: 'Erstattung: Es wurde zu viel gezahlt' }] }] });
  const target = (item: Row) => `/${item.target_kind === 'payable' ? 'payables' : 'receivables'}/${item.target_id}`;
</script>

{#if uses && (isPayment || uses.allocations.length)}
  <section class="panel" aria-labelledby="payment-uses">
    <header class="panel-header"><div><h2 id="payment-uses">{isPayment ? 'Verwendung der Zahlung' : 'Zugeordnete Zahlungen'}</h2>{#if isPayment}<p>{Number(uses.free) ? `Noch frei: ${amount(uses.free)}` : 'Vollständig zugeordnet'}</p>{/if}</div></header>
    <div class="panel-body">
      {#if !uses.allocations.length && !uses.returns.length}<p class="small">Noch keinem Beleg zugeordnet.</p>{/if}
      {#if uses.allocations.length || uses.returns.length}<ul class="uses">
        {#each uses.allocations as item (item.id)}<li class:reversed={!!item.reversed_reason}>
          <div>
            {#if isPayment}<a class="text-link" href={target(item)}>{item.document_number || 'Beleg öffnen'}<Icon name="arrow" size={14} /></a>{:else}<a class="text-link" href={`/payments/${item.payment_id}`}>{item.payment_number}<Icon name="arrow" size={14} /></a>{/if}
            <p class="small muted">{#if item.reversed_reason}Gelöst am {display(item.reversed_on, 'date')}: {item.reversed_reason}{:else if item.transferred}In der Schlussrechnung angerechnet{:else}{isPayment ? 'Zugeordnet am ' + display(item.created_at, 'date') : 'Gebucht am ' + display(item.booking_date, 'date')}{/if}</p>
          </div>
          <strong>{amount(item.amount)}</strong>
          {#if isPayment && !item.reversed_reason && !item.transferred}<button class="btn small" type="button" onclick={() => onaction(reverse(item))}>Zuordnung lösen</button>{/if}
        </li>{/each}
        {#each uses.returns as item (item.id)}<li>
          <div><a class="text-link" href={`/payments/${item.payment_id}`}>{item.kind === 'returned' ? 'Rücklastschrift' : 'Erstattung'}, {item.is_return ? 'gehört zu' : 'zurück mit'} {item.payment_number}<Icon name="arrow" size={14} /></a><p class="small muted">{display(item.booking_date, 'date')}: {item.reason}</p></div>
          <strong>{amount(item.amount)}</strong>
        </li>{/each}
      </ul>{/if}
      {#if uses.counterparts.length}<div class="returns">
        <h3>{incoming ? 'Ist das Geld vom Lieferanten zurückgekommen?' : 'Ist das eine Rücklastschrift oder Erstattung?'}</h3>
        <p class="field-help">Dann verbinden Sie diese Zahlung mit der ursprünglichen. Beide gelten danach als erledigt.</p>
        <ul class="uses">{#each uses.counterparts as item (item.id)}<li>
          <div><a class="text-link" href={`/payments/${item.id}`}>{item.number}<Icon name="arrow" size={14} /></a><p class="small muted">{display(item.booking_date, 'date')}{item.reference ? ` · ${item.reference}` : ''}{item.same_amount ? ' · gleicher Betrag' : ''}</p></div>
          <strong>{amount(item.amount)}</strong>
          <button class="btn small" type="button" aria-label={`Mit ${item.number} verbinden`} onclick={() => onaction(connect(item))}>Verbinden</button>
        </li>{/each}</ul>
      </div>{/if}
    </div>
  </section>
{/if}

<style>
  .uses { list-style: none; margin: 0; padding: 0; }
  .uses li { display: flex; align-items: center; gap: 16px; padding: 14px 0; border-bottom: 1px solid var(--line); }
  .uses li:last-child { border-bottom: 0; }
  .uses li > div { flex: 1; min-width: 0; }
  .uses p { margin: 4px 0 0; overflow-wrap: anywhere; }
  .uses strong { white-space: nowrap; font-variant-numeric: tabular-nums; }
  .uses .btn { min-height: 44px; }
  .reversed strong { text-decoration: line-through; color: var(--muted); }
  .returns { margin-top: 18px; padding-top: 18px; border-top: 1px solid var(--line); }
  .returns h3 { margin: 0 0 4px; }
  @media (max-width: 560px) { .uses li { flex-wrap: wrap; } .uses li > div { flex-basis: 60%; } .uses .btn { width: 100%; } }
</style>
