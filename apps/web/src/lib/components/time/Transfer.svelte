<script lang="ts">
  import {display, displayTimestamp} from '#lib/client/api.ts';
  import {businessDay, clockTime} from '#lib/client/time-format.ts';
  import type {LocalReceipt} from '#lib/client/offline-time.ts';
  import Icon from '../Icon.svelte';
  import {receiptState} from './receipt-state.ts';
  /** What still lies only on this device, entry by entry, and what has to be settled by a person. */
  let {receipts, syncing, online, storagePersistent, conflicts, today, onsync, onpersist, onsettle}: {receipts: LocalReceipt[]; syncing: boolean; online: boolean; storagePersistent: boolean; conflicts: {id: string; started: string | null}[]; today: string; onsync: () => void; onpersist: () => void; onsettle: (session: string) => void} = $props();
  const pending = $derived(receipts.filter(item => !['confirmed', 'resolved'].includes(item.sync_status))), settled = $derived(receipts.filter(item => item.sync_status === 'resolved'));
  const names: Record<string, string> = {start: 'Arbeit begonnen', pause: 'Pause begonnen', resume: 'Weitergearbeitet', switch: 'Auftrag gewechselt', finish: 'Feierabend'};
</script>
<section class="panel" aria-labelledby="transfer-title">
  <header class="panel-header"><h2 id="transfer-title">{pending.length ? 'Noch zu übertragen' : 'Übertragung'}</h2><button class="btn small" type="button" disabled={syncing} onclick={onsync}><Icon name="refresh" size={16} class={syncing ? 'spin' : ''}/>{syncing ? 'Wird gesendet …' : 'Synchronisieren'}</button></header>
  {#if pending.length}<ul>{#each pending as item (item.command_id)}{@const state = receiptState(item, {syncing, online})}<li><span class="when">{clockTime(item.occurred_at, today)}</span><span class="what">{names[item.command_name.replace('workforce.time.', '')] ?? 'Zeitstempel'}{#if item.error}<small>{typeof item.error === 'string' ? item.error : item.error.message}</small>{/if}</span><span class="status {state.tone}"><span class="status-dot"></span>{state.text}</span></li>{/each}</ul>
  {:else}<p class="all">Alles übertragen. Ihre Zeiten liegen auf dem Server.</p>{/if}
  {#if conflicts.length}<div class="notice warning"><Icon name="alert"/><div>Der Server konnte Einträge nicht zuordnen. Ihre Aufzeichnung bleibt erhalten. Beschreiben Sie kurz, was gilt. Eine andere Person prüft es.</div></div>
    {#each conflicts as item (item.id)}<button class="btn full" type="button" onclick={() => onsettle(item.id)}>{item.started ? `Aufzeichnung vom ${display(item.started, 'date')} klären` : 'Aufzeichnung klären'}</button>{/each}{/if}
  <details><summary>Arbeiten ohne Internet</summary><div class="inside">
    <p>Auf diesem Gerät liegen nur Ihre eigenen Zeiten und die Namen Ihrer Aufträge. Sobald wieder Netz da ist, wird von selbst gesendet, solange die Suite offen ist.</p>
    {#if storagePersistent}<p>Der Browser hebt die Zeiten dauerhaft auf.</p>{:else}<p>Wenn Sie die Browserdaten löschen, gehen nicht übertragene Zeiten verloren.</p><button class="btn" type="button" onclick={onpersist}><Icon name="lock" size={16}/>Dauerhaft aufheben</button>{/if}
    {#if settled.length}<details><summary>Geklärte Aufzeichnungen ({settled.length})</summary><div class="inside">{#each settled.slice(-20) as item (item.command_id)}<p>{displayTimestamp(item.occurred_at)}, freigegeben am {displayTimestamp(item.resolution?.approved_at)}</p><details><summary>Ursprünglicher Eintrag</summary><pre class="json-preview">{JSON.stringify(item, null, 2)}</pre></details>{/each}</div></details>{/if}
  </div></details>
</section>
<style>
  ul { margin: 0; padding: 0; list-style: none; }
  li { display: grid; grid-template-columns: 4rem minmax(0, 1fr) auto; align-items: baseline; gap: 4px 12px; padding: 12px 0; border-bottom: 1px solid var(--line-soft); }
  .when { font-variant-numeric: tabular-nums; }
  small { display: block; color: var(--muted); font-size: var(--type-note); }
  .all { padding-block: 14px; }
  .notice { margin-block: 14px; }
  .btn.full + .btn.full { margin-top: 8px; }
  details { border-bottom: 1px solid var(--line-soft); }
  summary { display: flex; align-items: center; min-height: 48px; }
  .inside { display: grid; justify-items: start; gap: 12px; padding-bottom: 18px; }
  .inside details { width: 100%; border: 0; }
  @media (max-width: 460px) { li { grid-template-columns: 4rem minmax(0, 1fr); } li .status { grid-column: 2; } }
</style>
