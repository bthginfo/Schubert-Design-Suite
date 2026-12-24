<script lang="ts">
  import {refreshAll} from '$app/navigation';
  import {command, display, recordName} from '#lib/client/api.ts';
  import {longDay} from '#lib/client/customer-view.ts';
  import {focusTrap} from '#lib/client/focus-trap.ts';
  import {passphrase} from '#lib/client/passphrase.ts';
  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import type {AppData, Row} from '#lib/client/types.ts';
  import Icon from './Icon.svelte';
  /** What this customer sees in the portal, who can open it, and the way to show something new. */
  let {data}: {data: AppData} = $props();
  type Dialog = 'access' | 'share' | 'design' | 'revoke' | 'withdraw' | null;
  let dialog = $state<Dialog>(null), target = $state<Row | null>(null), busy = $state(false), error = $state(''), notice = $state('');
  let contactName = $state(''), password = $state(''), identity = $state('individual_session'), expires = $state(''), accessId = $state(''), revisionId = $state(''), confirmed = $state(false);
  let created = $state<{url: string; password: string; name: string} | null>(null), copied = $state('');
  const shareable: Record<string, string> = {quotes: 'quote', invoices: 'invoice', documents: 'document', deliveries: 'delivery', acceptances: 'acceptance'};
  const kindNames: Record<string, string> = {quote: 'Angebot', invoice: 'Rechnung', design: 'Entwurf', document: 'Unterlage', delivery: 'Lieferschein', acceptance: 'Abnahme'};
  const routes: Record<string, string> = {quote: 'quotes', invoice: 'invoices', document: 'documents', delivery: 'deliveries', acceptance: 'acceptances', design: 'studio'};
  const record = $derived(data.detail || {}), slug = $derived(data.module?.slug || ''), onCustomer = $derived(slug === 'customers');
  const customerId = $derived(onCustomer ? record.id : record.customer_id || data.summary?.portalCustomerId);
  const accesses = $derived<Row[]>(data.related?.portal_accesses || []), publications = $derived<Row[]>(data.related?.portal_publications || []), designs = $derived<Row[]>(data.related?.portal_designs || []);
  const usable = $derived(accesses.filter(item => !item.revoked_at && (!item.expires_at || new Date(item.expires_at) > new Date()))), closed = $derived(accesses.filter(item => !usable.includes(item)));
  const nameOf = (access: Row | null | undefined) => access?.contact_name || 'Kundenzugang';
  /** Stands that at least one open access does not see yet. */
  const showable = $derived(designs.filter(design => usable.some(access => !sees(access.id, design.revision_id))));
  const sees = (access: string, revision: string) => publications.some(item => item.portal_access_id === access && item.revision_id === revision);
  /** Why this record cannot be shared yet, in words. */
  const blocked = $derived(
    slug === 'quotes' && !['published', 'accepted'].includes(record.status) ? 'Geben Sie das Angebot zuerst frei. Kunden sehen nur freigegebene Fassungen.'
    : slug === 'invoices' && record.artifact_status !== 'archived' ? 'Teilen lässt sich die Rechnung, sobald sie ausgestellt und ihr Original archiviert ist.'
    : slug === 'documents' && !data.summary?.portalDocumentVersionId ? 'Teilen lassen sich nur geprüfte Dateien, die für Kunden bestimmt sind.'
    : ['deliveries', 'acceptances'].includes(slug) && record.status !== 'confirmed' ? 'Bestätigen Sie den Stand zuerst.' : '');
  function show(next: Dialog, item: Row | null = null) {
    dialog = next; target = item; error = ''; notice = ''; confirmed = false; copied = '';
    if (next === 'access') { created = null; contactName = usable.length ? '' : onCustomer ? recordName(record) : ''; password = passphrase(); expires = ''; identity = 'individual_session'; }
    if (next === 'share') accessId = usable.length === 1 ? usable[0]!.id : '';
    if (next === 'design') { revisionId = showable[0]?.revision_id ?? ''; accessId = usable.length === 1 ? usable[0]!.id : ''; }
  }
  async function copy(what: string, text: string) { try { await navigator.clipboard.writeText(text); copied = what; } catch { error = 'Der Browser erlaubt das Kopieren gerade nicht. Markieren Sie den Text und kopieren Sie ihn von Hand.'; } }
  async function run(work: () => Promise<string>, close = true) {
    busy = true; error = '';
    try { notice = await work(); if (close) dialog = null; await refreshAll().catch(() => {}); }
    catch (cause) { error = cause instanceof Error ? cause.message : 'Das hat nicht geklappt. Bitte versuchen Sie es erneut.'; } finally { busy = false; }
  }
  const seenBy = () => nameOf(usable.find(item => item.id === accessId));
  const createAccess = (event: SubmitEvent) => { event.preventDefault(); return run(async () => {
    const result = await command('portal.access.create', undefined, {customer_id: customerId, contact_name: contactName, password, identity_assurance: identity, expires_at: expires ? new Date(expires + 'T23:59:59').toISOString() : undefined});
    created = {url: result.url, password, name: contactName}; return '';
  }, false); };
  const share = (event: SubmitEvent) => { event.preventDefault(); return run(async () => {
    await command('portal.publish', undefined, {portal_access_id: accessId, entity_type: shareable[slug], entity_id: record.id, revision_id: record.revision_id || undefined, document_version_id: data.summary?.portalDocumentVersionId || undefined});
    return `${recordName(record)} ist jetzt für ${seenBy()} im Portal sichtbar.`;
  }); };
  const shareDesign = (event: SubmitEvent) => { event.preventDefault(); const design = designs.find(item => item.revision_id === revisionId); if (!design) return; return run(async () => {
    await command('portal.publish', undefined, {portal_access_id: accessId, entity_type: 'design', entity_id: design.project_id, revision_id: design.revision_id});
    return `Entwurf ${design.revision_number} zu ${design.name} ist jetzt für ${seenBy()} im Portal sichtbar.`;
  }); };
  const revoke = () => run(async () => { await command('portal.access.revoke', target!.id, {}, target!.version); return `Der Zugang von ${nameOf(target)} ist gesperrt.`; });
  const withdraw = () => run(async () => { await command('portal.publication.revoke', target!.id, {}, target!.version); return `${target!.name} ist im Portal nicht mehr sichtbar.`; });
  const heading = $derived(dialog === 'access' ? created ? 'Portalzugang ist angelegt' : 'Portalzugang anlegen' : dialog === 'share' ? 'Für Kunden sichtbar machen' : dialog === 'design' ? 'Entwurf im Portal zeigen' : dialog === 'revoke' ? 'Portalzugang sperren' : 'Aus dem Portal zurückziehen');
</script>

{#snippet failure()}{#if error}<div class="notice error" role="alert"><Icon name="alert"/><div>{error}</div></div>{/if}{/snippet}
{#snippet receiver(help: string)}<div class="field"><label for="portal-access-select">Wer soll es sehen? *</label><select use:searchableSelect={accessId} id="portal-access-select" bind:value={accessId} required><option value="">Zugang auswählen</option>{#each usable as access}<option value={access.id}>{nameOf(access)}</option>{/each}</select><span class="field-help">{help}</span></div>{/snippet}

<section class="panel portal-panel" aria-labelledby="portal-panel-title">
  <header class="panel-header"><h2 id="portal-panel-title">Kundenportal</h2></header>
  {#if notice}<div class="notice info" role="status"><Icon name="check"/><div>{notice}</div></div>{/if}
  {#if !customerId}<p class="quiet">Hier ist noch kein Kunde zugeordnet. Ohne Kunden gibt es keinen Portalzugang.</p>
  {:else}
    {#if publications.length}<ul>{#each publications as item (item.id)}<li>
      <div>{#if onCustomer && routes[item.entity_type]}<a href={`/${routes[item.entity_type]}/${item.entity_id}`}>{item.entity_type === 'design' ? item.name : `${kindNames[item.entity_type]} ${item.name}`}</a>{:else}<strong>{onCustomer ? item.name : 'Im Portal sichtbar'}</strong>{/if}
        <p>{`${item.contact_name}, seit dem ${display(item.published_at, 'date')}${item.replaced ? '. Ältere Fassung, nicht mehr annehmbar' : ''}`}</p></div>
      <button class="btn ghost small" onclick={() => show('withdraw', item)}>Zurückziehen<span class="sr-only">, {item.name}</span></button>
    </li>{/each}</ul>{:else}<p class="quiet">{shareable[slug] ? 'Der Kunde sieht diesen Vorgang noch nicht.' : usable.length ? 'Für den Kunden ist noch nichts sichtbar.' : 'Noch kein Zugang. Im Portal sieht der Kunde Entwürfe, Angebote und Rechnungen und kann sie freigeben.'}</p>{/if}
    {#if shareable[slug]}
      {#if blocked}<p class="quiet">{blocked}</p>
      {:else if usable.length}<button class="btn full" onclick={() => show('share')}><Icon name="link" size={17}/>Für Kunden sichtbar machen</button>
      {:else}<button class="btn full" onclick={() => show('access')}><Icon name="plus" size={17}/>Portalzugang anlegen</button>{/if}
    {/if}
    {#if onCustomer}
      <div class="ways">{#if showable.length}<button class="btn" onclick={() => show('design')}><Icon name="image" size={17}/>Entwurf zeigen</button>{/if}<button class="btn" onclick={() => show('access')}><Icon name="plus" size={17}/>Portalzugang anlegen</button></div>
      {#if usable.length}<h3>Zugänge</h3><ul>{#each usable as access (access.id)}<li><div><strong>{nameOf(access)}</strong><p>{access.identity_assurance === 'shared_access' ? 'Gemeinsamer Zugang' : 'Persönlicher Zugang'}{access.expires_at ? `, bis zum ${display(access.expires_at, 'date')}` : ''}</p></div><button class="btn ghost small" onclick={() => show('revoke', access)}>Sperren<span class="sr-only">, {nameOf(access)}</span></button></li>{/each}</ul>{/if}
      {#if closed.length}<details><summary>{closed.length === 1 ? 'Ein geschlossener Zugang' : `${closed.length} geschlossene Zugänge`}</summary><ul>{#each closed as access (access.id)}<li><div><strong>{nameOf(access)}</strong><p>{access.revoked_at ? `Gesperrt am ${longDay(access.revoked_at)}` : `Abgelaufen am ${longDay(access.expires_at)}`}</p></div></li>{/each}</ul></details>{/if}
    {/if}
  {/if}
</section>

{#if dialog}<div class="modal-backdrop" role="presentation"><div class="modal portal-dialog" role="dialog" aria-modal="true" aria-labelledby="portal-dialog-title" use:focusTrap tabindex="-1" onkeydown={event => { if (event.key === 'Escape' && !busy && !created) dialog = null; }}>
  <header class="modal-header"><h2 id="portal-dialog-title">{heading}</h2><button class="icon-button" aria-label="Schließen" disabled={busy} onclick={() => (dialog = null)}><Icon name="close"/></button></header>
  {#if dialog === 'access' && created}<div class="modal-body">
      {@render failure()}
      <div class="notice warning"><Icon name="alert"/><div>Notieren Sie beides jetzt. Das Passwort wird später nicht mehr angezeigt.</div></div>
      <div class="field"><label for="created-portal-link">Link für {created.name}</label><div class="copy-row"><input id="created-portal-link" value={created.url} readonly/><button type="button" class="btn" onclick={() => copy('link', created!.url)}>{copied === 'link' ? 'Kopiert' : 'Link kopieren'}</button></div></div>
      <div class="field"><label for="created-portal-password">Passwort</label><div class="copy-row"><input id="created-portal-password" value={created.password} readonly/><button type="button" class="btn" onclick={() => copy('password', created!.password)}>{copied === 'password' ? 'Kopiert' : 'Passwort kopieren'}</button></div><span class="field-help">Geben Sie Link und Passwort auf zwei verschiedenen Wegen weiter, zum Beispiel den Link per E-Mail und das Passwort am Telefon.</span></div>
    </div><footer class="modal-footer"><button class="btn" onclick={() => (dialog = null)}>Fertig</button>{#if shareable[slug] && !blocked && usable.length}<button class="btn primary" onclick={() => show('share')}>Weiter: sichtbar machen</button>{:else if showable.length}<button class="btn primary" onclick={() => show('design')}>Weiter: Entwurf zeigen</button>{/if}</footer>
  {:else if dialog === 'access'}<form method="post" onsubmit={createAccess}><div class="modal-body">
      {@render failure()}
      <div class="field"><label for="portal-contact">Name des Kontakts *</label><input id="portal-contact" bind:value={contactName} required autocomplete="off"/></div>
      <div class="field"><label for="portal-identity">Wer nutzt den Zugang? *</label><select use:searchableSelect={identity} id="portal-identity" bind:value={identity}><option value="individual_session">Eine bestimmte Person</option><option value="shared_access">Mehrere Personen gemeinsam</option></select><span class="field-help">{identity === 'shared_access' ? 'Mehrere Personen können lesen und schreiben, aber nichts verbindlich beauftragen oder abnehmen.' : 'Diese Person kann Angebote auch verbindlich annehmen, sobald Ihre Vertragstexte freigegeben sind.'}</span></div>
      <div class="field"><label for="portal-new-password">Portalpasswort *</label><div class="copy-row"><input id="portal-new-password" bind:value={password} autocomplete="off" minlength="15" maxlength="128" required/><button type="button" class="btn" onclick={() => (password = passphrase())}>Anderer Vorschlag</button></div><span class="field-help">Mindestens 15 Zeichen.</span></div>
      <div class="field"><label for="portal-expiry">Gültig bis (freiwillig)</label><input id="portal-expiry" type="date" bind:value={expires}/></div>
    </div><footer class="modal-footer"><button type="button" class="btn" disabled={busy} onclick={() => (dialog = null)}>Abbrechen</button><button class="btn primary" disabled={busy}>{busy ? 'Wird angelegt …' : 'Zugang anlegen'}</button></footer></form>
  {:else if dialog === 'share'}<form method="post" onsubmit={share}><div class="modal-body">
      {@render failure()}
      <div class="action-preview"><h3>{kindNames[shareable[slug]]} {record.number || ''}</h3><p>{recordName(record)}</p></div>
      {@render receiver('Geteilt wird genau dieser Stand mit seinem PDF. Interne Kalkulation und Notizen bleiben intern. Eine E-Mail wird nicht verschickt.')}
      <label class="check-field"><input type="checkbox" bind:checked={confirmed} required/><span>Inhalt und Empfänger stimmen.</span></label>
    </div><footer class="modal-footer"><button type="button" class="btn" disabled={busy} onclick={() => (dialog = null)}>Abbrechen</button><button class="btn primary" disabled={busy || !confirmed || !accessId}>{busy ? 'Wird geteilt …' : 'Sichtbar machen'}</button></footer></form>
  {:else if dialog === 'design'}<form method="post" onsubmit={shareDesign}><div class="modal-body">
      {@render failure()}
      <fieldset><legend>Welcher Entwurf? *</legend>{#each showable as design (design.revision_id)}<label class="choice"><input type="radio" name="portal-design" value={design.revision_id} bind:group={revisionId} required/><span><strong>{design.name}</strong><small>{[`Entwurf ${design.revision_number}`, showable.filter(other => other.project_id === design.project_id).length > 1 ? design.variant_name : '', `vom ${longDay(design.planned_at)}`].filter(Boolean).join(', ')}</small></span></label>{/each}</fieldset>
      {@render receiver('Der Kunde sieht den Entwurf mit Stein und Inschrift, ohne Maße und interne Notizen. Er kann ihn dort freigeben oder eine Änderung wünschen. Eine E-Mail wird nicht verschickt.')}
      <label class="check-field"><input type="checkbox" bind:checked={confirmed} required/><span>Entwurf und Empfänger stimmen.</span></label>
    </div><footer class="modal-footer"><button type="button" class="btn" disabled={busy} onclick={() => (dialog = null)}>Abbrechen</button><button class="btn primary" disabled={busy || !confirmed || !accessId || !revisionId}>{busy ? 'Wird gezeigt …' : 'Im Portal zeigen'}</button></footer></form>
  {:else}<div class="modal-body">
      {@render failure()}
      <p>{dialog === 'revoke' ? `${target?.contact_name || 'Dieser Kontakt'} kann sich danach nicht mehr anmelden und wird sofort abgemeldet. Bereits abgegebene Erklärungen und Nachweise bleiben erhalten. Ein gesperrter Zugang lässt sich nicht wieder öffnen, Sie können aber einen neuen anlegen.` : `${target?.name} verschwindet aus der Ansicht von ${target?.contact_name || 'diesem Kontakt'}. Bereits abgegebene Erklärungen dazu bleiben erhalten. Sie können den Vorgang später erneut teilen.`}</p>
    </div><footer class="modal-footer"><button class="btn" disabled={busy} onclick={() => (dialog = null)}>Abbrechen</button><button class="btn danger" disabled={busy} onclick={dialog === 'revoke' ? revoke : withdraw}>{dialog === 'revoke' ? 'Zugang sperren' : 'Zurückziehen'}</button></footer>{/if}
</div></div>{/if}

<style>
  .portal-panel { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; } .portal-panel > .panel-header { padding-bottom: 12px; } .portal-panel .notice { margin: 0; }
  h3 { margin-top: 10px; font-size: 1rem; font-weight: 600; } .quiet { color: var(--muted); line-height: 1.5; }
  ul { margin: 0; padding: 0; list-style: none; } li { display: flex; align-items: center; justify-content: space-between; gap: 6px 12px; min-height: 56px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); }
  li > div { min-width: 0; overflow-wrap: anywhere; } li a { color: var(--ink); font-weight: 600; } li strong { font-weight: 600; } li p { color: var(--muted); font-size: var(--type-note); line-height: 1.45; } li .btn { flex: none; margin-right: -10px; }
  .ways { display: flex; flex-wrap: wrap; gap: 8px; } details summary { display: inline-flex; align-items: center; min-height: 44px; color: var(--muted); cursor: pointer; }
  .portal-dialog form { display: contents; } .portal-dialog .modal-body { display: grid; grid-template-columns: minmax(0, 1fr); grid-auto-rows: max-content; gap: 20px; } .portal-dialog :is(.field, .notice, .action-preview) { margin: 0; }
  .copy-row { display: flex; gap: 8px; } .copy-row input { flex: 1; min-width: 0; }
  fieldset { display: grid; min-width: 0; margin: 0; padding: 0; border: 0; } legend { margin-bottom: 8px; padding: 0; font-weight: 600; } .choice { display: flex; align-items: center; gap: 14px; min-height: 60px; padding: 8px 14px; border-top: 1px solid var(--line); cursor: pointer; } .choice:first-of-type { border-top: 0; } .choice input { flex: none; width: 20px; height: 20px; accent-color: var(--forest); } .choice span { display: grid; min-width: 0; overflow-wrap: anywhere; } .choice small { color: var(--muted); font-size: var(--type-note); } .choice:has(:checked) { border-radius: var(--radius-control); background: var(--accent-wash); }
  @media (hover: hover) { li a:hover { color: var(--forest); text-decoration: underline; } }
  @media (max-width: 600px) { .copy-row { flex-wrap: wrap; } .copy-row input { flex-basis: 100%; } }
</style>
