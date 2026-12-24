<script lang="ts">
  import {refreshAll} from '$app/navigation';
  import {display, permitted} from '#lib/client/api.ts';
  import {currencyAmount} from '#lib/client/finance.ts';
  import {entryDay} from '#lib/client/money-view.ts';
  import {scrollRegion} from '#lib/client/scroll-region.ts';
  import {dayOf} from '#lib/client/today.ts';
  import type {AppData, Row} from '#lib/client/types.ts';
  import EmailOutbox from './EmailOutbox.svelte';
  import Icon from './Icon.svelte';
  import PaidShare from './office/PaidShare.svelte';
  import Status from './Status.svelte';
  /** What a money record is about: the open amount, a booking from the statement, a reminder, or the package for the tax office. */
  let {data}: {data: AppData} = $props();
  const slug = $derived(data.module?.slug || ''), record = $derived(data.detail || {}), today = $derived(dayOf(data.summary?.now ?? new Date()));
  const transactions = $derived(data.related?.bank_transactions || []), exportItems = $derived(data.related?.datev_export_items || []), dunningEvents = $derived(data.related?.dunning_events || []);
  const packageUrl = $derived(data.summary?.packageDownloadUrl || (record.document_id && slug === 'datev' ? `/api/v1/documents/${record.document_id}/download` : null));
  const reading = $derived(['processing', 'queued', 'running'].includes(record.status));
  const reminder = $derived(slug === 'dunning' ? data.summary?.reminder as Row | undefined : undefined);
  let mailOpen = $state(false);
  const settled = $derived(!!reminder && !(Number(reminder.open_amount) > 0) && record.status !== 'closed');
  const canMail = $derived(permitted(data, 'billing') && !!reminder?.party_id && !settled && !record.blocked && record.status !== 'closed');
  // The message is filed with the customer; only this reminder's own PDFs can be attached.
  const mailData = $derived({...data, module: {...data.module!, slug: 'customers'}, detail: {...record, id: reminder?.party_id}} as AppData);
  const latestLetter = $derived((data.related?.mail_attachments ?? []).find(file => file.id === record.document_id)?.current_version_id as string | undefined);
  const mailStart = $derived({recipient: reminder?.party_email, subject: `${Number(record.stage) > 1 ? 'Mahnung' : 'Zahlungserinnerung'} zu Rechnung ${reminder?.invoice_number ?? ''}`, body: `Guten Tag,\n\nzu unserer Rechnung ${reminder?.invoice_number ?? ''} ist noch ein Betrag von ${currencyAmount(reminder?.open_amount, reminder?.currency)} offen. Das Schreiben finden Sie im Anhang. Bitte zahlen Sie bis ${display(record.next_due_date, 'date')}.\n\nMit freundlichen Grüßen\n${data.user?.name ?? ''}`, attachments: latestLetter ? [latestLetter] : []});
  const isOpen = $derived(Number(record.open_amount) !== 0), receivable = $derived(slug === 'receivables');
  const due = $derived(isOpen && record.due_date ? entryDay(String(record.due_date).slice(0, 10) < today ? 'overdue' : 'ordered', {id: '', title: null, number: null, party: null, amount: null, currency: null, status: null, day: String(record.due_date)}, today) : null);
  const partnerHref = $derived(record.party_id && permitted(data, receivable ? 'crm' : 'purchasing') ? `/${receivable ? 'customers' : 'suppliers'}/${record.party_id}` : null);
  const sourceName = (item: Row) => item.document_number || item.invoice_number || item.snapshot?.number || item.snapshot?.invoice?.number || item.snapshot?.invoice_number || 'Beleg';
  const sourceUrl = (item: Row) => item.invoice_id ? `/invoices/${item.invoice_id}` : item.supplier_invoice_id ? `/supplier-invoices/${item.supplier_invoice_id}` : item.payment_id ? `/payments/${item.payment_id}` : undefined;
</script>

{#snippet fact(name: string, text: string, href: string | null | undefined = null)}<div><dt>{name}</dt><dd>{#if href}<a class="text-link" {href}>{text}</a>{:else}{text}{/if}</dd></div>{/snippet}

{#if slug === 'receivables' || slug === 'payables'}<section class="panel money-part" aria-labelledby="money-part">
  <header class="panel-header"><h2 id="money-part">{isOpen ? receivable ? 'Was noch fehlt' : 'Was noch zu bezahlen ist' : 'Erledigt'}</h2></header>
  <div class="main"><PaidShare total={record.original_amount} open={record.open_amount} currency={record.currency} late={!!due?.late}/>
    {#if due}<p class:late={due.late}>{due.late ? due.text : `Fällig am ${display(record.due_date, 'date')}`}</p>{/if}
    {#if record.disputed}<div class="notice warning"><Icon name="alert"/><div>Strittig. Dieser Betrag wird nicht automatisch angemahnt.</div></div>{/if}</div>
  <dl class="facts">
    {@render fact(receivable ? 'Kunde' : 'Lieferant', record.party_name || String(display(record.party_id, 'party_id', data)), partnerHref)}
    {@render fact('Beleg', record.document_number || record.invoice_number || 'Ursprünglichen Beleg öffnen', record.invoice_id ? `/${receivable ? 'invoices' : 'supplier-invoices'}/${record.invoice_id}` : null)}
    {@render fact('Betrag des Belegs', currencyAmount(record.original_amount, record.currency))}
  </dl>
  <p class="quiet">Gezählt sind gebuchte Zahlungen und Verrechnungen. Der ursprüngliche Beleg bleibt unverändert.</p>
</section>
{:else if slug === 'bank-accounts'}<section class="panel money-part" aria-labelledby="money-part">
  <header class="panel-header"><h2 id="money-part">Bankverbindung</h2></header>
  <dl class="facts">{@render fact('Kontoinhaber', record.holder || record.bank_holder || 'Nicht eingetragen')}{@render fact('IBAN', record.iban || 'Nicht eingetragen')}{@render fact('BIC', record.bic || 'Nicht eingetragen')}{@render fact('Bestätigt am', String(display(record.verified_at, 'verified_at')))}{@render fact('Gültig ab', String(display(record.valid_from, 'date')))}</dl>
  <p class="quiet">Die eigene Bankverbindung ändern Sie in den Betriebseinstellungen. Dort bestätigen Sie die Änderung mit Ihrem Passwort.</p>
</section>
{:else if slug === 'bank-transactions'}<section class="panel money-part" aria-labelledby="money-part">
  <header class="panel-header"><h2 id="money-part">Laut Kontoauszug</h2><Status value={record.status}/></header>
  <div class="main"><p class="figure" class:out={Number(record.amount) < 0}>{currencyAmount(record.amount, record.currency)}</p><p>{Number(record.amount) < 0 ? 'Ausgang' : 'Eingang'} am {display(record.booking_date, 'date')}{record.counterparty ? `, ${Number(record.amount) < 0 ? 'an' : 'von'} ${record.counterparty}` : ''}</p>
    {#if record.duplicate_of_id}<div class="notice warning"><Icon name="alert"/><div>Diese Buchung könnte schon einmal eingelesen sein. Vergleichen Sie den Auszug mit der vorhandenen Buchung, bevor Sie sie übernehmen.</div></div>{/if}</div>
  <dl class="facts">{@render fact('Verwendungszweck', record.reference || 'Im Auszug nicht angegeben')}{#if record.value_date}{@render fact('Wertstellung', String(display(record.value_date, 'date')))}{/if}{#if record.counterparty_iban}{@render fact('IBAN der Gegenseite', record.counterparty_iban)}{/if}</dl>
  {#if record.payment_id}<a class="btn" href={`/payments/${record.payment_id}`}>Gebuchte Zahlung öffnen<Icon name="chevron" size={17}/></a>{:else}<p class="quiet">Noch nicht als Zahlung gebucht. Mit „Als Zahlung übernehmen“ wählen Sie Geschäftspartner und offenen Beleg.</p>{/if}
</section>
{:else if slug === 'credit-offsets'}<section class="panel money-part" aria-labelledby="money-part">
  <header class="panel-header"><h2 id="money-part">Verrechnung</h2></header>
  <div class="main"><p class="figure">{currencyAmount(record.amount, record.currency)}</p><p>{record.party_name || display(record.party_id, 'party_id', data)}</p></div>
  <dl class="facts">{#each [{key: 'positive_id', label: 'Offener Beleg'}, {key: 'negative_id', label: 'Verrechnete Gutschrift'}] as field}{@render fact(field.label, String(display(record[field.key], field.key, data)), `/${record.target_kind === 'payable' ? 'payables' : 'receivables'}/${record[field.key]}`)}{/each}{@render fact('Grundlage', record.reason || 'Nicht eingetragen')}</dl>
</section>
{:else if slug === 'bank-imports'}<section class="panel money-part" aria-labelledby="money-part">
  <header class="panel-header"><h2 id="money-part">Buchungen aus diesem Auszug{#if transactions.length}<span class="count">{transactions.length}</span>{/if}</h2></header>
  {#if transactions.length}<p class="quiet">Jede Buchung wird einzeln geprüft und erst dann als Zahlung übernommen.</p><ul>{#each transactions as item (item.id)}<li><a href={`/bank-transactions/${item.id}`}>
      <span class="what"><strong>{item.counterparty || item.reference || 'Kontobuchung'}</strong><span>{[display(item.booking_date, 'date'), item.counterparty ? item.reference : ''].filter(Boolean).join(', ')}</span>{#if item.duplicate_of_id}<span class="warn">Vielleicht schon eingelesen</span>{/if}</span>
      <Status value={item.status}/><span class="amount">{currencyAmount(item.amount, item.currency)}</span></a></li>{/each}</ul>
  {:else}<p class="quiet">{reading ? 'Der Auszug wird gerade eingelesen. Gebucht ist noch nichts.' : 'Noch nichts eingelesen. Prüfen Sie den Auszug und das Konto, dann lesen Sie ihn ein.'}</p>{#if reading}<button type="button" class="btn" onclick={() => refreshAll()}><Icon name="refresh" size={17}/>Stand aktualisieren</button>{/if}{/if}
</section>
{:else if slug === 'datev'}<section class="panel money-part" aria-labelledby="money-part">
  <header class="panel-header"><h2 id="money-part">Paket für die Kanzlei</h2></header>
  {#if packageUrl}<p>Buchungsstapel und Belege in einer ZIP-Datei.</p><a class="btn primary" href={packageUrl} data-sveltekit-reload download><Icon name="download" size={17}/>DATEV-Paket herunterladen</a>{#if !record.import_confirmed_at}<p class="quiet">Hat die Kanzlei das Paket eingelesen, bestätigen Sie das hier. Erst dann gilt die Übergabe als abgeschlossen.</p>{/if}
  {:else}<p class="quiet">Das Paket gibt es noch nicht. Prüfen Sie den Zeitraum und erzeugen Sie dann den Stapel.</p>{/if}
  {#if record.import_confirmed_at}<p class="settled"><Icon name="check" size={18}/>{`Von der Kanzlei eingelesen, bestätigt am ${display(record.import_confirmed_at, 'date')}`}</p>{/if}
  {#if exportItems.length}<div class="table-scroll bookings" use:scrollRegion={'Beträge'}><table class="data-table"><thead><tr><th scope="col">Beleg</th><th scope="col" class="number">Betrag</th><th scope="col">Konto</th><th scope="col">Gegenkonto</th><th scope="col">Steuerschlüssel</th></tr></thead><tbody>{#each exportItems as item}<tr><td>{#if sourceUrl(item)}<a class="text-link" href={sourceUrl(item)}>{sourceName(item)}</a>{:else}{sourceName(item)}{/if}</td><td class="number">{currencyAmount(item.amount, item.currency || 'EUR')}</td><td data-label="Konto">{item.account || 'Fehlt'}</td><td data-label="Gegenkonto">{item.counter_account || 'Fehlt'}</td><td data-label="Steuerschlüssel">{item.tax_key || 'Ohne'}</td></tr>{/each}</tbody></table></div>{/if}
</section>
{:else if slug === 'dunning'}<section class="panel money-part" aria-labelledby="money-part">
  <header class="panel-header"><h2 id="money-part">{reminder ? reminder.party_name : 'Zahlungserinnerung'}</h2></header>
  {#if reminder}<div class="main"><p class="figure" class:late={!settled}>{currencyAmount(reminder.open_amount, reminder.currency)}</p><p>{settled ? 'Die Rechnung ist nicht mehr offen.' : `noch offen, war fällig am ${display(reminder.due_date, 'date')}`}</p></div>
    <dl class="facts">{@render fact('Rechnung', String(reminder.invoice_number ?? 'Öffnen'), `/receivables/${reminder.open_item_id}`)}{@render fact('Neue Frist', String(display(record.next_due_date, 'date')))}</dl>{/if}
  {#if settled}<div class="notice info"><Icon name="check"/><div>Es braucht keine weitere Erinnerung. Sie können das Mahnverfahren beenden.</div></div>{/if}
  {#if record.blocked}<div class="notice warning"><Icon name="lock"/><div>{`Gesperrt, es wird nicht weiter gemahnt.${record.notes ? ` Grund: ${record.notes}` : ''}`}</div></div>{/if}
  {#if record.status === 'closed' && record.notes}<p>{`Beendet: ${record.notes}`}</p>{/if}
  {#if dunningEvents.length}<ul>{#each dunningEvents as event}<li class="letter"><span class="what"><strong>{Number(event.stage) > 1 ? `${event.stage}. Mahnschreiben` : 'Zahlungserinnerung'}</strong><span>{`Erstellt am ${display(event.created_at, 'date')}${event.snapshot?.next_due_date ? `, zahlbar bis ${display(event.snapshot.next_due_date, 'date')}` : ''}`}</span></span>{#if event.document_id}<a class="btn small" href={`/api/v1/documents/${event.document_id}/download?inline=1`} target="_blank" rel="noreferrer" data-sveltekit-reload><Icon name="file" size={17}/>PDF ansehen</a>{:else}<span class="quiet">PDF wird erstellt</span>{/if}</li>{/each}</ul>
    {#if record.document_id && canMail}<p class="quiet">Das Schreiben geht nicht von selbst raus. Drucken Sie es aus oder senden Sie es als <span class="whole">E-Mail</span>. Die nächste Mahnung ist möglich, sobald die Frist abgelaufen ist.</p><button class="btn" type="button" aria-expanded={mailOpen} aria-controls="reminder-mail" onclick={() => (mailOpen = !mailOpen)}><Icon name="mail" size={17}/>Per E-Mail senden</button>{#if mailOpen}<div id="reminder-mail"><EmailOutbox data={mailData} start={mailStart}/></div>{/if}{/if}
  {:else}<p class="quiet">Noch kein Schreiben erstellt.</p>{/if}
</section>{/if}

<style>
  .money-part { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; } .money-part > .btn { justify-self: start; } .money-part .notice { margin: 0; }
  .count { margin-left: 9px; color: var(--muted); font-size: 1rem; font-weight: 500; }
  .main { display: grid; gap: 12px; padding: 4px 0; } .main .late { color: var(--danger); font-weight: 600; } .figure { font-family: var(--font-display); font-size: var(--type-record, 1.875rem); font-weight: 600; line-height: 1.15; font-variant-numeric: tabular-nums; } .main .figure + p { margin-top: -8px; color: var(--muted); }
  .facts { margin: 0; border-top: 1px solid var(--line-soft); } .facts > div { display: grid; grid-template-columns: minmax(130px, 32%) minmax(0, 1fr); gap: 2px 16px; align-items: baseline; padding: 11px 0; border-bottom: 1px solid var(--line-soft); } dt { color: var(--muted); } dd { min-width: 0; margin: 0; overflow-wrap: anywhere; }
  .quiet { color: var(--muted); line-height: 1.5; } .settled { display: flex; align-items: center; gap: 8px; color: var(--success, var(--forest)); font-weight: 600; }
  ul { margin: 0; padding: 0; border-top: 1px solid var(--line-soft); list-style: none; } li { border-bottom: 1px solid var(--line-soft); } li a:not(.btn), .letter { display: grid; grid-template-columns: minmax(0, 1fr) auto 128px; align-items: center; gap: 6px 20px; min-height: 60px; padding: 9px 0; color: inherit; } .letter { grid-template-columns: minmax(0, 1fr) auto; }
  .what { display: grid; min-width: 0; line-height: 1.45; overflow-wrap: anywhere; } .what strong { font-weight: 600; } .what > span { color: var(--muted); font-size: var(--type-note); } .what .warn { color: var(--warning); } .amount { font-weight: 600; font-variant-numeric: tabular-nums; text-align: right; }
  @media (hover: hover) { li a:not(.btn):hover strong { color: var(--forest); } }
  @media (max-width: 600px) { li a:not(.btn) { grid-template-columns: minmax(0, 1fr) auto; } li a:not(.btn) > :global(.status) { grid-row: 2; } .amount { grid-column: 2; grid-row: 1; } }
  .whole, .bookings td:first-child { white-space: nowrap; }
  /* On the phone one booking takes two rows: voucher and amount, below them the accounts. */
  @media (max-width: 600px) {
    .bookings thead { display: none; } .bookings :is(table, tbody) { display: block; width: 100%; min-width: 0; }
    .bookings tr { display: grid; grid-template-columns: auto auto minmax(0, 1fr); align-items: baseline; gap: 6px 16px; padding: 13px 0; border-bottom: 1px solid var(--line); }
    .bookings td { display: block; min-width: 0; padding: 0; border: 0; } .bookings .number + td[data-label] { padding-left: 0; } .bookings td:first-child { grid-column: 1 / 3; font-weight: 600; } .bookings .number { font-weight: 600; }
    .bookings td[data-label]::before { content: attr(data-label); display: block; color: var(--muted); font-size: var(--type-note); }
  }
</style>
