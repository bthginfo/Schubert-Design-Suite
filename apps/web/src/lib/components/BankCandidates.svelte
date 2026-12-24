<script lang="ts">
  import {display} from '#lib/client/api.ts';
  import {currencyAmount} from '#lib/client/finance.ts';
  import type {AppData, Row} from '#lib/client/types.ts';
  import Icon from './Icon.svelte';
  /** Documents that fit a booking from the bank statement. Choosing one fills the form below; nothing is booked yet. */
  let {data, record = {}, payload = $bindable()}: {data: AppData; record?: Row; payload: Row} = $props();
  const candidates = $derived<Row[]>(data.related?.candidates || record.candidates || []);
  function choose(candidate: Row) { payload = {...payload, party_id: candidate.party_id, target_kind: candidate.target_kind, target_id: candidate.target_id}; }
</script>

<section class="bank-candidates" aria-labelledby="bank-candidates"><h3 id="bank-candidates">Welcher Beleg passt dazu?</h3>
  {#if record.duplicate_of_id}<div class="notice warning"><Icon name="alert"/><div>Diese Buchung könnte schon einmal eingelesen sein. Vergleichen Sie den Auszug. Ist sie doppelt, stellen Sie sie mit einer Begründung zurück.</div></div>{/if}
  {#if candidates.length}<p>Vergleichen Sie Name, Betrag und Verwendungszweck. Gebucht wird erst, wenn Sie unten bestätigen.</p>
    <ul>{#each candidates as candidate (candidate.target_id)}{@const chosen = payload.target_id === candidate.target_id}<li><button type="button" aria-pressed={chosen} onclick={() => choose(candidate)}>
      <span class="mark" aria-hidden="true">{#if chosen}<Icon name="check" size={16}/>{/if}</span>
      <span class="what"><strong>{candidate.party_name || display(candidate.party_id, 'party_id', data)}</strong><span>{`${candidate.target_kind === 'payable' ? 'Eingangsrechnung' : 'Rechnung'} ${candidate.document_number || 'ohne Nummer'}`}</span>{#if candidate.reasons?.length}<span>{candidate.reasons.join(', ')}</span>{/if}</span>
      <span class="amount">{`${currencyAmount(candidate.outstanding, candidate.currency)} offen`}</span></button></li>{/each}</ul>
  {:else}<p>Kein Beleg passt eindeutig. Wählen Sie unten den Geschäftspartner und, wenn Sie ihn kennen, den offenen Beleg. Eine ungeklärte Zahlung darf vorerst ohne Beleg bleiben.</p>{/if}
</section>

<style>
  .bank-candidates { margin-bottom: 24px; } h3 { font-size: var(--type-card); font-weight: 600; } p { margin-top: 2px; color: var(--muted); line-height: 1.5; } .notice { margin: 12px 0; }
  ul { display: grid; gap: 6px; margin: 14px 0 0; padding: 6px; border-radius: var(--radius-panel); background: var(--well); box-shadow: var(--pressed); list-style: none; }
  button { display: grid; grid-template-columns: 24px minmax(0, 1fr) auto; align-items: center; gap: 4px 12px; width: 100%; min-height: 64px; padding: 10px 14px 10px 12px; border: 0; border-radius: var(--radius-control); background: none; color: var(--ink); font: inherit; text-align: left; cursor: pointer; }
  button[aria-pressed='true'] { background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); }
  .mark { display: grid; place-items: center; width: 22px; height: 22px; border: 1.5px solid var(--field-edge); border-radius: 50%; background: var(--input-surface); color: var(--on-accent); } [aria-pressed='true'] .mark { border-color: var(--forest); background: var(--forest); }
  .what { display: grid; min-width: 0; line-height: 1.45; overflow-wrap: anywhere; } .what strong { font-weight: 600; } .what > span { color: var(--muted); font-size: var(--type-note); } .amount { font-weight: 600; font-variant-numeric: tabular-nums; }
  @media (hover: hover) { button:not([aria-pressed='true']):hover { background: color-mix(in srgb, var(--surface-raised) 55%, transparent); } }
  @media (max-width: 560px) { button { grid-template-columns: 24px minmax(0, 1fr); } .amount { grid-column: 2; } }
</style>
