type Result = Record<string, any> | null | undefined;

/** What has happened, in the past tense. Every action offered on a record has an entry or follows a rule below. */
const done: Record<string, string> = {
  'crm.inquiry.qualifying': 'Die Anfrage ist in Klärung.',
  'crm.inquiry.planning': 'Die Planung hat begonnen.',
  'crm.inquiry.quoted': 'Als angeboten vermerkt.',
  'crm.inquiry.won': 'Als gewonnen vermerkt.',
  'crm.inquiry.lost': 'Als verloren vermerkt.',
  'crm.inquiry.paused': 'Die Anfrage ist pausiert.',
  'sales.quote.review': 'Zur Prüfung vorgelegt.',
  'sales.quote.revise': 'Eine neue Fassung ist zum Bearbeiten offen.',
  'sales.quote.accept': 'Annahme dokumentiert.',
  'sales.quote.reject': 'Absage vermerkt.',
  'workforce.leave.withdraw': 'Antrag zurückgezogen.',
  'billing.payment.allocation.reverse': 'Zuordnung gelöst. Der Beleg ist wieder offen.',
  'billing.payment.return': 'Verbunden. Beide Zahlungen sind abgeglichen.',
  'sales.change.accept': 'Nachtrag beauftragt.',
  'sales.order.organize': 'Gespeichert.',
  'sales.order.complete': 'Auftrag abgeschlossen.',
  'sales.delivery.confirmed': 'Empfang dokumentiert.',
  'projects.acceptance.confirmed': 'Abnahme dokumentiert.',
  'billing.payment.allocate': 'Zahlung zugeordnet.',
  'billing.payment.update': 'Notiz gespeichert.',
  'billing.invoice.correct': 'Die Korrektur ist als Entwurf angelegt.',
  'purchasing.invoice.allocate': 'Kosten zugeordnet.',
  'purchasing.order.confirm_delivery': 'Liefertermin bestätigt.',
  'purchasing.goods.receive': 'Wareneingang gebucht.',
  'purchasing.order.close': 'Bestellung abgeschlossen.',
  'catalog.price_import.stage': 'Die Datei wird analysiert.',
  'catalog.price_import.approve': 'Preise aktiviert.',
  'catalog.price_import.rollback': 'Der vorherige Preisstand gilt wieder.',
  'catalog.price_import.close': 'Die übrigen Zeilen sind verworfen.',
  'catalog.sales_price.revise': 'Ein neuer Preisstand ist als Entwurf angelegt.',
  'catalog.material.activate': 'Der Materialstand wird jetzt verwendet.',
  'catalog.product_variant.activate': 'Die technische Version ist aktiv.',
  'catalog.asset.verify': 'Prüfung gespeichert.',
  'finance.receivable.dispute': 'Gespeichert. Der Stand der Forderung ist aktualisiert.',
  'finance.bank.import.stage': 'Der Kontoauszug wird eingelesen.',
  'finance.bank.import.restart': 'Der Kontoauszug wird erneut eingelesen.',
  'finance.bank.transaction.ignore': 'Buchung zurückgestellt.',
  'finance.dunning.case.advance': 'Erinnerung erstellt. Das PDF steht gleich unter Dokumente.',
  'finance.dunning.case.block': 'Mahnsperre geändert.',
  'finance.dunning.case.close': 'Mahnverfahren abgeschlossen.',
  'finance.datev.prepare': 'Der Stapel wird erzeugt.',
  'finance.period.lock': 'Periode gesperrt.',
  'finance.period.unlock': 'Periode wieder geöffnet.',
  'inventory.stock.reserve': 'Material reserviert.',
  'inventory.stock.move': 'Bewegung gebucht.',
  'inventory.stock.release': 'Reservierung freigegeben.',
  'inventory.stock.value': 'Istkosten eingetragen. Der Bestand kann jetzt zugeschnitten werden.',
  'inventory.cutting.complete': 'Zuschnitt dokumentiert.',
  'inventory.count.prepare': 'Zählung gestartet.',
  'inventory.count.close': 'Inventur abgeschlossen.',
  'migration.import.stage': 'Die Datei wird eingelesen.',
  'migration.import.commit': 'Geprüfte Zeilen übernommen.',
  'migration.import.rollback': 'Unverarbeitete Entwürfe zurückgenommen.',
  'workforce.dispatch.draft': 'Der Einsatz ist wieder offen. Jetzt bearbeiten und erneut bestätigen.',
  'system.job.retry': 'Der Schritt wird erneut ausgeführt.',
  'communication.notification.read': 'Als gelesen markiert.',
  'documents.document.rename': 'Anzeigename geändert.',
  'documents.document.archive': 'Ins Archiv verschoben.',
  'documents.document.unarchive': 'Aus dem Archiv zurückgeholt.',
};

/** Say what actually happened instead of one generic confirmation for every action. */
export function actionDoneText(action: { name: string; label: string }, result?: Result, currentNumber?: string) {
  const { name } = action;
  const created = result?.number && result.number !== currentNumber ? ` ${result.number} wurde angelegt.` : '';
  if (name === 'billing.invoice.validate') return result?.validation_report?.blocking?.length ? 'Geprüft. Es fehlen noch Angaben.' : 'Geprüft. Alle Angaben sind vollständig.';
  if (name === 'sales.quote.accept' && result?.number) return `Annahme dokumentiert. Auftrag ${result.number} angelegt.`;
  if (done[name]) return done[name] + (name === 'sales.order.organize' ? '' : created);
  if (/\.reject$/.test(name)) return 'Abgelehnt. Die Begründung ist gespeichert.';
  if (/\.(approve|approved)$/.test(name)) return (/freigeb/i.test(action.label) ? 'Freigegeben.' : 'Genehmigt.') + created;
  if (/\.(cancel|cancelled|void)$/.test(name)) return 'Storniert. Der Grund ist im Verlauf gespeichert.';
  if (/\.(confirm|confirmed)$/.test(name)) return 'Bestätigt.' + created;
  if (/\.(publish|published)$/.test(name)) return 'Veröffentlicht.' + created;
  if (/\.(issue|issued)$/.test(name)) return 'Ausgestellt.' + created;
  if (/\.in_progress$/.test(name)) return 'In Arbeit.';
  if (/\.done$/.test(name)) return 'Als erledigt gemeldet.';
  return `Erledigt: ${action.label}.` + created;
}
