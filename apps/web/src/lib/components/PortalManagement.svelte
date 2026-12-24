<script lang="ts">
  import { refreshAll } from '$app/navigation';
  import { command, display, recordName } from '#lib/client/api.ts';
  import type { AppData, Row } from '#lib/client/types.ts';
  import { searchableSelect } from '#lib/client/searchable-select.ts';
  import { focusTrap } from '#lib/client/focus-trap.ts';
  import { passphrase } from '#lib/client/passphrase.ts';
  import Icon from './Icon.svelte';
  import Status from './Status.svelte';
  let { data }: { data: AppData } = $props();
  type Dialog = 'access' | 'share' | 'revoke' | 'withdraw' | null;
  let dialog: Dialog = $state(null), target: Row | null = $state(null), busy = $state(false), error = $state(''), notice = $state('');
  let contactName = $state(''), password = $state(''), identity = $state('individual_session'), expires = $state(''), accessId = $state(''), confirmed = $state(false);
  let created: { url: string; password: string; name: string } | null = $state(null), copied = $state('');
  const shareable: Record<string, string> = { quotes: 'quote', invoices: 'invoice', documents: 'document', deliveries: 'delivery', acceptances: 'acceptance' };
  const kindNames: Record<string, string> = { quote: 'Angebot', invoice: 'Rechnung', design: 'Entwurf', document: 'Unterlage', delivery: 'Lieferschein', acceptance: 'Abnahme' };
  const routes: Record<string, string> = { quote: 'quotes', invoice: 'invoices', document: 'documents', delivery: 'deliveries', acceptance: 'acceptances' };
  const record = $derived(data.detail || {});
  const slug = $derived(data.module?.slug || '');
  const customerId = $derived(slug === 'customers' ? record.id : record.customer_id || data.summary?.portalCustomerId);
  const accesses = $derived(data.related?.portal_accesses || []);
  const usable = $derived(accesses.filter((item: Row) => !item.revoked_at && (!item.expires_at || new Date(item.expires_at) > new Date())));
  const publications = $derived(data.related?.portal_publications || []);
  /** Why this record cannot be shared yet, in words. */
  const blocked = $derived(
    slug === 'quotes' && !['published', 'accepted'].includes(record.status) ? 'Geben Sie das Angebot zuerst frei. Kunden sehen nur freigegebene Fassungen.'
    : slug === 'invoices' && record.artifact_status !== 'archived' ? 'Teilen lässt sich die Rechnung, sobald sie ausgestellt und ihr Original archiviert ist.'
    : slug === 'documents' && !data.summary?.portalDocumentVersionId ? 'Teilen lassen sich nur geprüfte Dateien, die für Kunden bestimmt sind.'
    : ['deliveries', 'acceptances'].includes(slug) && record.status !== 'confirmed' ? 'Bestätigen Sie den Stand zuerst.' : '');
  function show(next: Dialog, item: Row | null = null) {
    dialog = next; target = item; error = ''; notice = ''; confirmed = false; copied = '';
    if (next === 'access') { created = null; contactName = ''; password = passphrase(); expires = ''; identity = 'individual_session'; }
    if (next === 'share') accessId = usable.length === 1 ? usable[0].id : '';
  }
  async function copy(what: string, text: string) { try { await navigator.clipboard.writeText(text); copied = what; } catch { error = 'Der Browser erlaubt das Kopieren gerade nicht. Markieren Sie den Text und kopieren Sie ihn von Hand.'; } }
  async function run(work: () => Promise<string>, close = true) {
    busy = true; error = '';
    try { notice = await work(); if (close) dialog = null; await refreshAll().catch(() => {}); }
    catch (cause) { error = cause instanceof Error ? cause.message : 'Das hat nicht geklappt. Bitte versuchen Sie es erneut.'; } finally { busy = false; }
  }
  const createAccess = (event: SubmitEvent) => { event.preventDefault(); return run(async () => {
    const result = await command('portal.access.create', undefined, { customer_id: customerId, contact_name: contactName, password, identity_assurance: identity, expires_at: expires ? new Date(expires + 'T23:59:59').toISOString() : undefined });
    created = { url: result.url, password, name: contactName }; return '';
  }, false); };
  const share = (event: SubmitEvent) => { event.preventDefault(); return run(async () => {
    await command('portal.publish', undefined, { portal_access_id: accessId, entity_type: shareable[slug], entity_id: record.id, revision_id: record.revision_id || undefined, document_version_id: data.summary?.portalDocumentVersionId || undefined });
    return `${recordName(record)} ist jetzt für ${usable.find((item: Row) => item.id === accessId)?.contact_name || 'den Kunden'} im Portal sichtbar.`;
  }); };
  const revoke = () => run(async () => { await command('portal.access.revoke', target!.id, {}, target!.version); return `Der Zugang von ${target!.contact_name || 'diesem Kontakt'} ist gesperrt.`; });
  const withdraw = () => run(async () => { await command('portal.publication.revoke', target!.id, {}, target!.version); return `${target!.name} ist im Portal nicht mehr sichtbar.`; });
</script>

<section class="panel">
  <header class="panel-header"><h2>Kundenportal</h2></header>
  <div class="panel-body portal-panel">
    {#if notice}<div class="notice info" role="status">{notice}</div>{/if}
    {#if !customerId}<p class="small">Hier ist noch kein Kunde zugeordnet. Ohne Kunden gibt es keinen Portalzugang.</p>
    {:else}
      {#if publications.length}<ul class="shared">{#each publications as item (item.id)}<li>
        <div>{#if slug === 'customers' && routes[item.entity_type]}<a class="text-link" href={`/${routes[item.entity_type]}/${item.entity_id}`}>{kindNames[item.entity_type]} {item.name}</a>{:else}<strong>{slug === 'customers' ? item.name : 'Im Portal sichtbar'}</strong>{/if}
          <p>{item.contact_name}, seit {display(item.published_at, 'date')}{item.replaced ? '. Ältere Fassung, nicht mehr annehmbar' : ''}</p></div>
        <button class="btn small" onclick={() => show('withdraw', item)}>Zurückziehen</button>
      </li>{/each}</ul>{:else}<p class="small">{shareable[slug] ? 'Der Kunde sieht diesen Vorgang noch nicht.' : 'Für den Kunden ist noch nichts sichtbar.'}</p>{/if}
      {#if shareable[slug]}
        {#if blocked}<p class="field-help">{blocked}</p>
        {:else if usable.length}<button class="btn full" onclick={() => show('share')}><Icon name="link" size={16} />Für Kunden sichtbar machen</button>
        {:else}<button class="btn full" onclick={() => show('access')}><Icon name="plus" size={16} />Portalzugang anlegen</button>{/if}
      {/if}
      {#if slug === 'customers'}
        {#if accesses.length}<h3>Zugänge</h3><ul class="shared">{#each accesses as access (access.id)}<li><div><strong>{access.contact_name || 'Kundenzugang'}</strong><p>{access.identity_assurance === 'shared_access' ? 'Gemeinsamer Zugang' : 'Persönlicher Zugang'}{access.expires_at ? `, bis ${display(access.expires_at, 'date')}` : ''}</p></div>
          {#if access.revoked_at}<Status value="blocked" />{:else}<button class="btn small" onclick={() => show('revoke', access)}>Sperren</button>{/if}</li>{/each}</ul>{/if}
        <button class="btn full" onclick={() => show('access')}><Icon name="plus" size={16} />Portalzugang anlegen</button>
      {/if}
    {/if}
  </div>
</section>

{#if dialog}<div class="modal-backdrop" role="presentation"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="portal-dialog-title" use:focusTrap tabindex="-1" onkeydown={(event) => { if (event.key === 'Escape' && !busy && !created) dialog = null; }}>
  <header class="modal-header"><h2 id="portal-dialog-title">{dialog === 'access' ? (created ? 'Portalzugang ist angelegt' : 'Portalzugang anlegen') : dialog === 'share' ? 'Für Kunden sichtbar machen' : dialog === 'revoke' ? 'Portalzugang sperren' : 'Aus dem Portal zurückziehen'}</h2><button class="icon-button" aria-label="Schließen" disabled={busy} onclick={() => (dialog = null)}><Icon name="close" /></button></header>
  {#if dialog === 'access' && created}<div class="modal-body">
      {#if error}<div class="notice error" role="alert">{error}</div>{/if}
      <div class="notice warning"><Icon name="alert" /><div>Notieren Sie beides jetzt. Das Passwort wird später nicht mehr angezeigt.</div></div>
      <div class="field mb"><label for="created-portal-link">Link für {created.name}</label><div class="copy-row"><input id="created-portal-link" value={created.url} readonly /><button type="button" class="btn" onclick={() => copy('link', created!.url)}>{copied === 'link' ? 'Kopiert' : 'Link kopieren'}</button></div></div>
      <div class="field"><label for="created-portal-password">Passwort</label><div class="copy-row"><input id="created-portal-password" value={created.password} readonly /><button type="button" class="btn" onclick={() => copy('password', created!.password)}>{copied === 'password' ? 'Kopiert' : 'Passwort kopieren'}</button></div><span class="field-help">Geben Sie Link und Passwort auf zwei verschiedenen Wegen weiter, zum Beispiel den Link per E-Mail und das Passwort am Telefon.</span></div>
    </div><footer class="modal-footer"><button class="btn" onclick={() => (dialog = null)}>Fertig</button>{#if shareable[slug] && !blocked && usable.length}<button class="btn primary" onclick={() => show('share')}>Weiter: sichtbar machen</button>{/if}</footer>
  {:else if dialog === 'access'}<form method="post" onsubmit={createAccess} style="display:contents"><div class="modal-body">
      {#if error}<div class="notice error" role="alert">{error}</div>{/if}
      <div class="field mb"><label for="portal-contact">Name des Kontakts *</label><input id="portal-contact" bind:value={contactName} required autocomplete="off" /></div>
      <div class="field mb"><label for="portal-identity">Wer nutzt den Zugang? *</label><select use:searchableSelect={identity} id="portal-identity" bind:value={identity}><option value="individual_session">Eine bestimmte Person</option><option value="shared_access">Mehrere Personen gemeinsam</option></select><span class="field-help">{identity === 'shared_access' ? 'Mehrere Personen können lesen und schreiben, aber nichts verbindlich beauftragen oder abnehmen.' : 'Diese Person kann Angebote auch verbindlich annehmen, sobald Ihre Vertragstexte freigegeben sind.'}</span></div>
      <div class="field mb"><label for="portal-new-password">Portalpasswort *</label><div class="copy-row"><input id="portal-new-password" bind:value={password} autocomplete="off" minlength="15" maxlength="128" required /><button type="button" class="btn" onclick={() => (password = passphrase())}>Anderer Vorschlag</button></div><span class="field-help">Mindestens 15 Zeichen.</span></div>
      <div class="field"><label for="portal-expiry">Gültig bis (optional)</label><input id="portal-expiry" type="date" bind:value={expires} /></div>
    </div><footer class="modal-footer"><button type="button" class="btn" disabled={busy} onclick={() => (dialog = null)}>Abbrechen</button><button class="btn primary" disabled={busy}>{busy ? 'Wird angelegt …' : 'Zugang anlegen'}</button></footer></form>
  {:else if dialog === 'share'}<form method="post" onsubmit={share} style="display:contents"><div class="modal-body">
      {#if error}<div class="notice error" role="alert">{error}</div>{/if}
      <div class="action-preview"><h3>{kindNames[shareable[slug]]} {record.number || ''}</h3><p class="small">{recordName(record)}</p></div>
      <div class="field"><label for="portal-access-select">Wer soll es sehen? *</label><select use:searchableSelect={accessId} id="portal-access-select" bind:value={accessId} required><option value="">Zugang auswählen</option>{#each usable as access}<option value={access.id}>{access.contact_name || 'Kundenzugang'}</option>{/each}</select><span class="field-help">Geteilt wird genau dieser Stand mit seinem PDF. Interne Kalkulation und Notizen bleiben intern. Eine E-Mail wird nicht verschickt.</span></div>
      <label class="check-field mt"><input type="checkbox" bind:checked={confirmed} required /><span>Inhalt und Empfänger stimmen.</span></label>
    </div><footer class="modal-footer"><button type="button" class="btn" disabled={busy} onclick={() => (dialog = null)}>Abbrechen</button><button class="btn primary" disabled={busy || !confirmed || !accessId}>{busy ? 'Wird geteilt …' : 'Sichtbar machen'}</button></footer></form>
  {:else}<div class="modal-body">
      {#if error}<div class="notice error" role="alert">{error}</div>{/if}
      <p>{dialog === 'revoke' ? `${target?.contact_name || 'Dieser Kontakt'} kann sich danach nicht mehr anmelden und wird sofort abgemeldet. Bereits abgegebene Erklärungen und Nachweise bleiben erhalten. Ein gesperrter Zugang lässt sich nicht wieder öffnen, Sie können aber einen neuen anlegen.` : `${target?.name} verschwindet aus der Ansicht von ${target?.contact_name || 'diesem Kontakt'}. Bereits abgegebene Erklärungen dazu bleiben erhalten. Sie können den Vorgang später erneut teilen.`}</p>
    </div><footer class="modal-footer"><button class="btn" disabled={busy} onclick={() => (dialog = null)}>Abbrechen</button><button class="btn danger" disabled={busy} onclick={dialog === 'revoke' ? revoke : withdraw}>{dialog === 'revoke' ? 'Zugang sperren' : 'Zurückziehen'}</button></footer>{/if}
</div></div>{/if}

<style>
  .portal-panel { display: grid; gap: 14px; }
  .portal-panel h3 { font-size: 14px; margin-top: 6px; }
  .shared { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
  .shared li { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; font-size: 14px; }
  .shared .btn { white-space: nowrap; flex: none; }
  .shared li > div { min-width: 0; overflow-wrap: anywhere; }
  .shared p { color: var(--muted); margin-top: 3px; line-height: 1.45; }
  .copy-row { display: flex; gap: 8px; }
  .copy-row input { flex: 1; min-width: 0; }
  @media (max-width: 600px) { .copy-row { flex-wrap: wrap; } .copy-row input { flex-basis: 100%; } }
</style>
