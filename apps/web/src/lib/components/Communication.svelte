<script lang="ts">
  import { refreshAll } from '$app/navigation';
  import { command, display, permitted } from '#lib/client/api.ts';
  import { searchableSelect } from '#lib/client/searchable-select.ts';
  import type { AppData, Row } from '#lib/client/types.ts';
  import EmailOutbox from './EmailOutbox.svelte';
  let { data }: { data: AppData } = $props();
  let visibility = $state('internal'), accessId = $state(''), body = $state(''), tab = $state('note'), busy = $state(false), error = $state(''), notice = $state('');
  const record = $derived(data.detail || {});
  const slug = $derived(data.module?.slug || '');
  const supplier = $derived(slug === 'suppliers');
  const accesses = $derived((data.related?.portal_accesses || []).filter((item: Row) => !item.revoked_at && (!item.expires_at || new Date(item.expires_at) > new Date())));
  const kinds: Record<string, string> = { quote_acceptance: 'Angebot angenommen', design: 'Gestaltung freigegeben', inscription: 'Inschrift bestätigt', change_request: 'Änderungswunsch', delivery: 'Lieferung bestätigt', acceptance: 'Leistung abgenommen', withdrawal: 'Widerruf' };
  /** Messages and declarations of the customer belong into one history. */
  const history = $derived([
    ...(data.related?.messages || []).map((item: Row) => ({ id: item.id, at: item.created_at, who: author(item), incoming: item.from_customer, body: item.body, order: null as Row | null,
      title: item.from_customer ? 'Nachricht vom Kunden' : item.visibility === 'internal' ? 'Interne Notiz' : item.visibility === 'supplier' ? 'Notiz zum Lieferanten' : item.portal_contact ? `Nachricht an ${item.portal_contact}` : 'Notiz zur Kundenkommunikation' })),
    ...(data.related?.portal_declarations || []).map((item: Row) => ({ id: item.id, at: item.received_at, who: item.person_name, incoming: true, body: item.statement, title: kinds[item.kind] || 'Erklärung', order: item.order_id ? { id: item.order_id, number: item.order_number } as Row : null }))
  ].sort((a, b) => String(b.at).localeCompare(String(a.at))));
  function author(message: Row) {
    const value = message.sender_name || message.author_name;
    if (!value) return 'Mitarbeiter';
    if (/^[A-Za-z0-9_-]{20,}$/.test(value)) return Object.values(data.lookups || {}).flat().find((item) => item.id === value)?.name || 'Mitarbeiter';
    return value;
  }
  $effect(() => { if (visibility === 'customer' && !accessId && accesses.length === 1) accessId = accesses[0].id; });
  async function save(event: SubmitEvent) {
    event.preventDefault(); if (busy) return; busy = true; error = ''; notice = '';
    try {
      await command('communication.message.create', undefined, { order_id: slug === 'orders' ? record.id : record.order_id, customer_id: slug === 'customers' ? record.id : record.customer_id, supplier_id: supplier ? record.id : undefined, portal_access_id: visibility === 'customer' ? accessId : undefined, visibility, body });
      notice = visibility === 'customer' ? `Die Nachricht steht jetzt im Portal von ${accesses.find((item: Row) => item.id === accessId)?.contact_name || 'Ihrem Kunden'}.` : 'Die Notiz ist gespeichert.';
      body = ''; await refreshAll().catch(() => {});
    } catch (cause) { error = cause instanceof Error ? cause.message : 'Das konnte nicht gespeichert werden.'; } finally { busy = false; }
  }
</script>

<section class="panel"><header class="panel-header"><h2>Notizen und Nachrichten</h2></header><div class="panel-body">
  {#if permitted(data, 'sales') || permitted(data, 'billing')}<div class="tabs mb"><button class="tab" class:active={tab === 'note'} onclick={() => (tab = 'note')}>Notiz oder Nachricht</button><button class="tab" class:active={tab === 'email'} onclick={() => (tab = 'email')}>E-Mail</button></div>{/if}
  {#if tab === 'email'}<EmailOutbox {data} />{:else}
    {#if error}<div class="notice error mb" role="alert">{error}</div>{/if}{#if notice}<div class="notice info mb" role="status">{notice}</div>{/if}
    <form onsubmit={save}>
      <div class="field mb"><label for="message-visibility">Für wen? *</label><select use:searchableSelect={visibility} id="message-visibility" bind:value={visibility}><option value="internal">Interne Notiz</option>{#if !supplier && permitted(data, 'portal.publish')}<option value="customer">Nachricht im Kundenportal</option>{/if}{#if supplier && permitted(data, 'purchasing')}<option value="supplier">Notiz zum Lieferanten</option>{/if}</select>
        <span class="field-help">{visibility === 'customer' ? 'Der Kunde liest die Nachricht, wenn er sich im Portal anmeldet. Eine E-Mail wird nicht verschickt.' : 'Bleibt im Betrieb. Es wird nichts verschickt.'}</span></div>
      {#if visibility === 'customer' && !accesses.length}<div class="notice warning">Dieser Kunde hat noch keinen Portalzugang. Legen Sie ihn {#if slug === 'customers'}unter „Kundenportal“ auf dieser Seite{:else}<a class="text-link" href={'/customers/' + (record.customer_id || '')}>in der Kundenakte</a>{/if} an oder schreiben Sie eine E-Mail.</div>
      {:else}
        {#if visibility === 'customer'}<div class="field mb"><label for="message-access">Empfänger im Portal *</label><select use:searchableSelect={accessId} id="message-access" bind:value={accessId} required><option value="">Zugang auswählen</option>{#each accesses as access}<option value={access.id}>{access.contact_name || 'Kundenzugang'}</option>{/each}</select></div>{/if}
        <div class="field"><label for="message-body">{visibility === 'customer' ? 'Nachricht *' : 'Notiz *'}</label><textarea id="message-body" bind:value={body} required maxlength="20000"></textarea></div>
        <button class="btn primary mt" disabled={busy || (visibility === 'customer' && !accessId)}>{busy ? 'Wird gespeichert …' : visibility === 'customer' ? 'Im Portal senden' : 'Notiz speichern'}</button>
      {/if}
    </form>
  {/if}
</div></section>
{#if tab === 'note' && history.length}<section class="panel"><header class="panel-header"><h2>Verlauf</h2><span class="count">{history.length}</span></header><div class="panel-body">{#each history as item (item.id)}<article class="timeline-item" class:incoming={item.incoming}><h3>{item.title}{#if item.order}, <a class="text-link" href={'/orders/' + item.order.id}>Auftrag {item.order.number}</a>{/if}</h3><p>{item.who}, {display(item.at, 'created_at')}</p><p class="message-text">{item.body}</p></article>{/each}</div></section>{/if}

<style>
  .message-text { white-space: pre-wrap; color: var(--ink); }
  .timeline-item.incoming h3 { font-weight: 700; }
</style>
