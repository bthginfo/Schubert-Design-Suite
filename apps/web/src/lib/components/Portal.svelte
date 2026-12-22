<script lang="ts">
  import {scrollRegion} from '#lib/client/scroll-region.ts';
  import { onMount } from 'svelte';
  import { refreshAll } from '$app/navigation';
  import { calculateLines } from '@schubert/domain';
  import type { AppData, Row } from '#lib/client/types.ts';
  import { request, display, recordName } from '#lib/client/api.ts';
  import { searchableSelect } from '#lib/client/searchable-select.ts';
  import { focusTrap } from '#lib/client/focus-trap.ts';
  import Icon from './Icon.svelte';
  import Status from './Status.svelte';
  import PortalUpload from './PortalUpload.svelte';
  import PortalDeclarations from './PortalDeclarations.svelte';
  let { data }: { data: AppData } = $props();
  type Declaration = { kind: string; label: string; button: string; done?: string; text: (item: Row) => string; note?: string };
  const saved = 'Wir speichern Ihre Erklärung zusammen mit dem hier angezeigten Stand. Einen Nachweis als PDF finden Sie danach in diesem Bereich.';
  const named = (item: Row) => (item.number ? item.number + ' · ' : '') + recordName(item);
  /** Every binding text is shown in full and can be extended; only a change request starts empty. */
  const declarations: Declaration[] = [
    { kind: 'quote_acceptance', label: 'Angebot verbindlich annehmen', button: 'Zahlungspflichtig beauftragen', done: 'Angenommen', text: (item) => `Ich nehme das Angebot ${named(item)} in der angezeigten Fassung verbindlich an.` },
    { kind: 'design', label: 'Gestaltung freigeben', button: 'Diese Gestaltung freigeben', done: 'Gestaltung freigegeben', text: () => 'Ich gebe die angezeigte Gestaltung frei.', note: 'Die Freigabe gilt für die Gestaltung. Die technische Prüfung für die Fertigung übernimmt Schubert.' },
    { kind: 'inscription', label: 'Inschrift bestätigen', button: 'Wortlaut und Schreibweise bestätigen', done: 'Inschrift bestätigt', text: () => 'Wortlaut und Schreibweise der angezeigten Inschrift sind richtig.', note: 'Bitte prüfen Sie jeden Namen, jedes Datum und jedes Satzzeichen. So wird die Inschrift ausgeführt.' },
    { kind: 'delivery', label: 'Lieferung bestätigen', button: 'Diesen Lieferumfang bestätigen', done: 'Lieferung bestätigt', text: () => 'Ich habe die angezeigte Lieferung erhalten.' },
    { kind: 'acceptance', label: 'Werkleistung abnehmen', button: 'Werkleistung abnehmen', done: 'Abgenommen', text: () => 'Ich nehme die angezeigte Leistung ab.' },
    { kind: 'change_request', label: 'Änderung wünschen', button: 'Änderungswunsch senden', text: () => '', note: 'Ihr Wunsch ändert noch nichts am Angebot oder Entwurf. Schubert meldet sich mit einem neuen Stand.' },
    { kind: 'withdrawal', label: 'Vertrag widerrufen', button: 'Widerruf bestätigen', done: 'Widerruf eingegangen', text: (item) => `Hiermit widerrufe ich den Vertrag zu ${named(item)}.`, note: 'Ihr Widerruf geht sofort bei Schubert ein. Den Eingangsnachweis finden Sie danach in diesem Bereich.' }
  ];
  const kindNames: Record<string, string> = { quote: 'Angebot', invoice: 'Rechnung', design: 'Entwurf', document: 'Unterlage', delivery: 'Lieferung', acceptance: 'Abnahme' };
  let password = $state(''), busy = $state(false), ready = $state(false), error = $state(''), notice = $state('');
  let body = $state(''), senderName = $state(''), senderInitialized = $state(false), messageKey = $state('');
  let selected: Row | null = $state(null), declarationKind = $state(''), declarationKey = $state(''), statement = $state(''), confirmed = $state(false), selectedOptions: number[] = $state([]);
  let selectedProject = $state('');
  const token = $derived(data.path.split('/').filter(Boolean)[1] || '');
  const authenticated = $derived(!!data.summary?.portalAuthenticated);
  const shared = $derived(data.summary?.identityAssurance === 'shared_access');
  const publications = $derived(data.related?.publications || []);
  const messages = $derived(data.related?.messages || []);
  const projects = $derived(data.related?.projects || []);
  const visible = $derived(selectedProject ? publications.filter((item: Row) => item.order_id === selectedProject) : publications);
  const declaration = $derived(declarations.find((item) => item.kind === declarationKind));
  const optionLines: Row[] = $derived(((selected as Row | null)?.lines || []).filter((line: Row) => line.optional));
  const optionTotals = $derived.by(() => {
    if (declarationKind !== 'quote_acceptance' || !optionLines.length) return null;
    try { return calculateLines(((selected as Row | null)?.lines || []).map((line: Row) => ({ ...line, selected: line.optional ? selectedOptions.includes(line.position) : true })) as any); } catch { return null; }
  });
  onMount(() => { messageKey = crypto.randomUUID(); ready = true; });
  $effect(() => { if (authenticated && !senderInitialized && !shared && data.summary?.contactName) { senderName = data.summary.contactName; senderInitialized = true; } });
  const allowed = (item: Row) => declarations.filter((entry) => item.allowed_actions?.includes(entry.kind));
  const lead = (item: Row) => allowed(item).find((entry) => !['change_request', 'withdrawal'].includes(entry.kind))?.kind;
  const failure = (cause: unknown, fallback: string) => cause instanceof Error ? cause.message : fallback;
  async function login(event: SubmitEvent) {
    event.preventDefault(); busy = true; error = '';
    try { await request('/api/v1/portal/login', { token, password }); password = ''; await refreshAll().catch(() => {}); }
    catch (cause) { error = failure(cause, 'Der Zugang konnte nicht geöffnet werden.'); } finally { busy = false; }
  }
  async function logout() {
    if (busy) return; busy = true; error = '';
    try { await request('/api/v1/portal/logout', {}); password = ''; senderName = ''; senderInitialized = false; selected = null; notice = ''; await refreshAll(); }
    catch (cause) { error = failure(cause, 'Der Zugang konnte nicht geschlossen werden.'); } finally { busy = false; }
  }
  async function send(event: SubmitEvent) {
    event.preventDefault(); busy = true; error = ''; notice = '';
    try { await request('/api/v1/portal/messages', { body, sender_name: senderName, idempotencyKey: messageKey }); body = ''; messageKey = crypto.randomUUID(); notice = 'Ihre Nachricht ist bei Schubert eingegangen.'; await refreshAll().catch(() => {}); }
    catch (cause) { error = failure(cause, 'Die Nachricht konnte nicht gesendet werden.'); } finally { busy = false; }
  }
  function open(item: Row, kind: string) {
    selected = item; declarationKind = kind; declarationKey = crypto.randomUUID(); confirmed = false; error = ''; notice = '';
    statement = declarations.find((entry) => entry.kind === kind)!.text(item);
    selectedOptions = (item.lines || []).filter((line: Row) => line.optional && line.selected).map((line: Row) => line.position);
  }
  async function declare(event: SubmitEvent) {
    event.preventDefault(); if (!selected || !confirmed) return; busy = true; error = '';
    try {
      await request('/api/v1/portal/declarations', { kind: declarationKind, publication_id: selected.id, statement, person_name: senderName, confirmed: true, idempotencyKey: declarationKey, selected_options: declarationKind === 'quote_acceptance' ? selectedOptions : undefined });
      notice = declarationKind === 'withdrawal' ? 'Ihr Widerruf ist eingegangen. Der Eingangsnachweis wird unten bereitgestellt.' : declarationKind === 'change_request' ? 'Ihr Änderungswunsch ist bei Schubert eingegangen.' : 'Vielen Dank. Ihre Erklärung ist gespeichert, der Nachweis wird unten bereitgestellt.';
      selected = null; await refreshAll().catch(() => {}); window.scrollTo({ top: 0 });
    } catch (cause) { error = failure(cause, 'Ihre Erklärung konnte nicht gespeichert werden. Laden Sie die Seite neu und prüfen Sie den aktuellen Stand.'); } finally { busy = false; }
  }
</script>

{#snippet amounts(item: Row)}
  <dl class="portal-totals">
    <div><dt>Summe netto</dt><dd>{display(item.net_total, 'net_total')}</dd></div>
    <div><dt>Umsatzsteuer</dt><dd>{display(item.tax_total, 'tax_total')}</dd></div>
    <div class="total"><dt>Gesamtpreis</dt><dd>{display(item.gross_total, 'gross_total')}</dd></div>
  </dl>
{/snippet}

<div class="portal-shell">
  <header class="portal-topbar">
    <div class="brand"><div class="brand-name">SCHUBERT</div><div class="brand-sub">Ihr Projektbereich</div></div>
    {#if authenticated}<button class="btn small" disabled={busy || !ready} onclick={logout}><Icon name="logout" size={15} />Abmelden</button>{/if}
  </header>

  {#if !authenticated}
    <form class="portal-login" onsubmit={login}>
      <h1>Ihr Projektbereich</h1>
      <p class="mt">Hier finden Sie Angebote, Entwürfe und Unterlagen zu Ihrem Vorhaben. Das Passwort haben Sie von Schubert erhalten.</p>
      {#if error}<div class="notice error mt" role="alert">{error}</div>{/if}
      {#if token}
        <div class="field"><label for="portal-password">Portalpasswort</label><input id="portal-password" type="password" bind:value={password} autocomplete="current-password" required /></div>
        <button class="btn primary full" disabled={busy || !ready}>{busy ? 'Zugang wird geprüft …' : 'Projektbereich öffnen'}<Icon name="arrow" size={16} /></button>
      {:else}<div class="notice warning mt">Der Link ist unvollständig. Öffnen Sie bitte genau den Link, den Sie von Schubert erhalten haben.</div>{/if}
    </form>
  {:else}
    <main class="portal-content">
      <div class="page-heading"><div>
        <h1>{shared || !data.summary?.contactName ? 'Ihr Vorhaben' : `Guten Tag, ${data.summary.contactName}`}</h1>
        <p>Alles, was Schubert zu Ihrem Vorhaben für Sie bereitgestellt hat.</p>
      </div></div>
      {#if error && !selected}<div class="notice error" role="alert"><Icon name="alert" /><div>{error}</div></div>{/if}
      {#if notice}<div class="notice info" role="status"><Icon name="check" /><div>{notice}</div></div>{/if}
      {#if shared}<div class="notice info"><Icon name="users" /><div>Diesen Zugang nutzen mehrere Personen. Nennen Sie bei Nachrichten bitte Ihren Namen. Zum verbindlichen Beauftragen brauchen Sie einen persönlichen Zugang.</div></div>{/if}
      {#if projects.length > 1}<div class="field mb"><label for="portal-project">Vorhaben</label><select use:searchableSelect={selectedProject} id="portal-project" bind:value={selectedProject}><option value="">Alle Vorhaben</option>{#each projects as project}<option value={project.id}>{recordName(project)}</option>{/each}</select></div>{/if}

      {#each visible as item (item.id)}<article class="publication">
        <header><div><p class="publication-context">{kindNames[item.entity_type] || 'Unterlage'}{item.number ? ' ' + item.number : ''} vom {display(item.published_at, 'date')}</p><h2>{recordName(item)}</h2></div>
          {#if item.entity_type === 'invoice' && item.payment_status === 'paid'}<Status value="paid" />{/if}</header>
        {#if item.accuracy_label}<p class="small muted">{item.accuracy_label}</p>{/if}
        {#each item.inscriptions || [] as inscription}<section class="action-preview mt"><p class="publication-context">Inschrift</p><p class="publication-body inscription">{inscription.text}</p></section>{/each}
        {#if item.lines?.length}<div class="table-scroll mt portal-lines" use:scrollRegion={'Positionen'}><table class="data-table"><thead><tr><th>Leistung</th><th class="number">Menge</th><th class="number">Einzelpreis</th><th class="number">Betrag netto</th></tr></thead><tbody>{#each item.lines as line}<tr class:unselected={line.optional && !line.selected}>
          <td>{line.description}{#if line.optional}<p class="record-subtitle">{line.selected ? 'Option, im Preis enthalten' : 'Option, nicht im Preis enthalten'}</p>{/if}</td>
          <td class="number">{display(line.quantity, 'quantity')} {display(line.unit)}</td><td class="number unit-price">{display(line.unit_price, 'unit_price')}</td><td class="number">{display(line.net_amount, 'net_total')}</td>
        </tr>{/each}</tbody></table></div>{/if}
        {#if item.entity_type === 'quote'}{@render amounts(item)}
        {:else if item.gross_total}<dl class="portal-totals"><div class="total"><dt>Rechnungsbetrag</dt><dd>{display(item.gross_total, 'gross_total')}</dd></div>{#if item.payment_status !== 'paid' && item.payable_total}<div><dt>Zu zahlen{item.due_date ? ' bis ' + display(item.due_date, 'date') : ''}</dt><dd>{display(item.payable_total, 'gross_total')}</dd></div>{/if}</dl>{/if}
        {#if item.terms}<p class="publication-body">{item.terms}</p>{/if}
        {#if item.state === 'open'}<p class="portal-state">Gültig bis {display(item.valid_until, 'date')}.{#if !item.allowed_actions?.includes('quote_acceptance')}{' '}Zum Beauftragen senden Sie uns das unterschriebene Angebot zurück oder schreiben Sie uns eine Nachricht.{/if}</p>
        {:else if item.state === 'expired'}<p class="portal-state problem">Dieses Angebot ist am {display(item.valid_until, 'date')} abgelaufen. Schreiben Sie uns, wenn Sie es noch annehmen möchten.</p>
        {:else if item.state === 'replaced'}<p class="portal-state problem">Es gibt eine neuere Fassung dieses Angebots. Diese hier gilt nicht mehr.</p>
        {:else if item.state === 'closed'}<p class="portal-state">Dieses Angebot ist nicht mehr aktuell.</p>
        {:else if item.state === 'accepted' && !item.declared?.length}<p class="portal-state done"><Icon name="check" size={16} />Beauftragt{item.order_number ? `, Auftrag ${item.order_number}` : ''}</p>{/if}
        {#each item.declared || [] as entry}<p class="portal-state done"><Icon name="check" size={16} />{declarations.find((row) => row.kind === entry.kind)?.done} am {display(entry.received_at, 'date')}</p>{/each}
        <div class="publication-actions">
          {#each allowed(item).filter((entry) => entry.kind !== 'withdrawal') as entry}<button class="btn" class:primary={entry.kind === lead(item) || entry.kind === 'inscription'} disabled={busy || !ready} onclick={() => open(item, entry.kind)}>{entry.label}</button>{/each}
          {#if item.download_url}<a class="btn" data-sveltekit-reload download href={item.download_url}><Icon name="download" size={16} />PDF herunterladen</a>{/if}
          {#if item.allowed_actions?.includes('withdrawal')}<button class="btn quiet" disabled={busy || !ready} onclick={() => open(item, 'withdrawal')}>Vertrag widerrufen</button>{/if}
        </div>
      </article>{/each}
      {#if !visible.length}<section class="panel"><div class="empty-state"><div class="empty-icon"><Icon name="file" /></div><h3>Noch keine Unterlagen</h3><p>Sobald Schubert etwas für Sie bereitstellt, steht es hier. Bei Fragen schreiben Sie uns einfach eine Nachricht.</p></div></section>{/if}

      <section class="panel mt"><header class="panel-header"><h2>Nachrichten</h2></header><div class="panel-body">
        {#each messages as message (message.id)}<article class="portal-message" class:company={message.from_company}><strong>{message.from_company ? 'Schubert' + (message.sender_name ? `, ${message.sender_name}` : '') : message.sender_name || 'Sie'}</strong><span class="small muted">{display(message.created_at, 'created_at')}</span><div>{message.body}</div></article>{/each}
        <form onsubmit={send}>
          {#if shared}<div class="field mb"><label for="portal-name">Ihr Name *</label><input id="portal-name" bind:value={senderName} autocomplete="name" required /></div>{/if}
          <div class="field"><label for="portal-message">Ihre Nachricht *</label><textarea id="portal-message" bind:value={body} required></textarea></div>
          <button class="btn primary mt" type="submit" disabled={busy || !ready}>{busy && !selected ? 'Wird gesendet …' : 'Nachricht senden'}</button>
        </form>
      </div></section>
      <PortalUpload {publications} />
      <PortalDeclarations declarations={data.related?.declarations || []} />
    </main>
  {/if}
  <footer class="portal-footer"><a class="text-link" href="/withdrawal">Vertrag ohne Anmeldung widerrufen</a></footer>
</div>

{#if selected && declaration}<div class="modal-backdrop" role="presentation"><div class="modal" role="dialog" use:focusTrap aria-modal="true" aria-labelledby="portal-declaration-title" tabindex="-1" onkeydown={(event) => { if (event.key === 'Escape' && !busy) selected = null; }}>
  <header class="modal-header"><h2 id="portal-declaration-title">{declaration.label}</h2><button class="icon-button" aria-label="Schließen" disabled={busy} onclick={() => (selected = null)}><Icon name="close" /></button></header>
  <form onsubmit={declare} style="display:contents"><div class="modal-body">
    {#if error}<div class="notice error" role="alert">{error}</div>{/if}
    <div class="action-preview"><h3>{named(selected)}</h3>
      {#if declarationKind === 'inscription'}{#each selected.inscriptions || [] as inscription}<p class="publication-body inscription">{inscription.text}</p>{/each}{/if}
      {#if declarationKind === 'quote_acceptance'}<ul class="portal-scope">{#each (selected.lines || []).filter((line: Row) => !line.optional) as line}<li>{line.description} <span class="muted">({display(line.quantity, 'quantity')} {display(line.unit)})</span></li>{/each}</ul>{/if}
      {#if selected.terms && declarationKind === 'quote_acceptance'}<p class="small mt" style="white-space:pre-wrap">{selected.terms}</p>{/if}
      {#if selected.download_url}<a class="text-link mt" data-sveltekit-reload download href={selected.download_url}>PDF zum Nachlesen herunterladen<Icon name="download" size={14} /></a>{/if}
    </div>
    {#if declarationKind === 'quote_acceptance'}
      {#if optionLines.length}<fieldset class="portal-options"><legend>Möchten Sie etwas dazu?</legend>{#each optionLines as line}<label class="check-field"><input type="checkbox" value={line.position} bind:group={selectedOptions} /><span>{line.description}<span class="field-help">{display(line.quantity, 'quantity')} {display(line.unit)}, je {display(line.unit_price, 'unit_price')} netto</span></span></label>{/each}</fieldset>
        {#if optionTotals}{@render amounts(optionTotals)}{:else}<div class="notice warning">Der Gesamtpreis lässt sich gerade nicht berechnen. Bitte fragen Sie bei Schubert nach.</div>{/if}
      {:else}{@render amounts(selected)}{/if}
    {/if}
    <div class="field mb"><label for="declaration-name">Ihr vollständiger Name *</label><input id="declaration-name" bind:value={senderName} autocomplete="name" required minlength="2" /></div>
    <div class="field"><label for="declaration-statement">{declarationKind === 'change_request' ? 'Was soll geändert werden? *' : 'Ihre Erklärung *'}</label><textarea id="declaration-statement" bind:value={statement} required minlength="5" rows={declarationKind === 'change_request' ? 5 : 3}></textarea>{#if declarationKind !== 'change_request'}<span class="field-help">Sie können den Text ergänzen.</span>{/if}</div>
    <label class="check-field mt"><input type="checkbox" bind:checked={confirmed} required /><span>{declarationKind === 'withdrawal' ? 'Ich möchte diesen Vertrag widerrufen.' : declarationKind === 'change_request' ? 'Die Angaben sind vollständig und können so an Schubert gehen.' : 'Ich habe alles geprüft und darf diese Erklärung abgeben.'}</span></label>
    <p class="field-help mt">{declaration.note || saved}</p>
  </div><footer class="modal-footer"><button class="btn" type="button" disabled={busy} onclick={() => (selected = null)}>Abbrechen</button><button class="btn primary" type="submit" disabled={busy || !confirmed || (declarationKind === 'quote_acceptance' && optionLines.length > 0 && !optionTotals)}>{busy ? 'Wird gespeichert …' : declaration.button}</button></footer></form>
</div></div>{/if}

<style>
  .portal-login h1 { font-size: 28px; }
  .publication header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
  .publication-context { color: var(--muted); font-size: 14px; margin-bottom: 4px; }
  .inscription { font-size: 19px; color: var(--ink); }
  .unselected { color: var(--muted); }
  .portal-totals { margin: 18px 0 0 auto; width: min(100%, 340px); display: grid; gap: 6px; font-size: 15px; }
  .portal-totals > div { display: flex; justify-content: space-between; gap: 20px; }
  .portal-totals dd { margin: 0; font-variant-numeric: tabular-nums; }
  .portal-totals .total { font-weight: 600; font-size: 18px; padding-top: 8px; border-top: 1px solid var(--line); }
  .portal-state { margin-top: 18px; font-size: 15px; line-height: 1.55; }
  .portal-state.problem { color: var(--danger); }
  .portal-state.done { display: flex; align-items: center; gap: 8px; font-weight: 600; color: var(--forest); }
  .btn.quiet { border-color: transparent; background: none; color: var(--muted); margin-left: auto; }
  .portal-message strong { margin-right: 10px; }
  .portal-message > div { margin-top: 6px; line-height: 1.6; }
  .portal-message.company { padding-left: 16px; border-left: 3px solid var(--forest); }
  .portal-message:last-of-type { margin-bottom: 22px; }
  .portal-scope { margin: 12px 0 0; padding-left: 18px; display: grid; gap: 5px; line-height: 1.5; }
  .portal-options { border: 0; padding: 0; margin: 22px 0; display: grid; gap: 12px; }
  .portal-options legend { font-weight: 600; margin-bottom: 12px; }
  .portal-options .field-help { display: block; }
  .modal .portal-totals { margin-bottom: 24px; }
  @media (max-width: 760px) {
    .publication-actions .btn { width: 100%; }
    .unit-price { display: none !important; }
    .btn.quiet { margin-left: 0; }
  }
</style>
