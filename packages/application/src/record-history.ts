import { rows, type DbClient } from '@schubert/db';
import { commandName, type ActorContext, type HistoryEntry, type HistoryKind } from '@schubert/contracts';
import { ownTaskRoles } from '@schubert/domain';

/**
 * Everything that happened around one record in one line of time: its own log, the log of the records that belong to
 * it, visits, messages, documents and payments. It only adds words to records the page has already loaded and checked
 * (`related`); further queries stay below those ids and need the right of the area they come from.
 */
const has = (ctx: ActorContext, permission: string) => ctx.permissions.includes(permission) || ctx.permissions.includes(permission + '.read');

/** Finished deeds instead of command names. What is not listed here is only told on its own record. */
const deeds: Record<string, [title: string, kind: HistoryKind]> = {
  'crm.customer.create': ['Kunde angelegt', 'contact'], 'crm.customer.update': ['Kundendaten geändert', 'contact'],
  'purchasing.supplier.create': ['Lieferant angelegt', 'contact'], 'purchasing.supplier.update': ['Lieferantendaten geändert', 'contact'],
  'crm.inquiry.create': ['Anfrage aufgenommen', 'offer'], 'crm.inquiry.update': ['Anfrage ergänzt', 'offer'], 'crm.inquiry.qualifying': ['Anfrage in Klärung', 'offer'], 'crm.inquiry.planning': ['Anfrage in Planung', 'offer'],
  'crm.inquiry.quoted': ['Anfrage angeboten', 'offer'], 'crm.inquiry.won': ['Anfrage gewonnen', 'offer'], 'crm.inquiry.lost': ['Anfrage verloren', 'offer'], 'crm.inquiry.paused': ['Anfrage ruht', 'offer'],
  'sales.quote.create': ['Angebot begonnen', 'offer'], 'sales.quote.update': ['Angebot geändert', 'offer'], 'sales.quote.revise': ['Neue Fassung des Angebots begonnen', 'offer'], 'sales.quote.review': ['Angebot zur Prüfung gegeben', 'offer'],
  'sales.quote.approve': ['Angebot intern freigegeben', 'offer'], 'sales.quote.publish': ['Angebot verbindlich gemacht', 'offer'], 'sales.quote.accept': ['Angebot angenommen', 'offer'], 'sales.quote.reject': ['Angebot abgelehnt', 'offer'],
  'sales.order.create': ['Auftrag angelegt', 'order'], 'sales.order.update': ['Angaben zum Auftrag geändert', 'order'], 'sales.order.confirm': ['Auftrag bestätigt', 'order'], 'sales.order.complete': ['Auftrag abgeschlossen', 'order'],
  'sales.order.organize': ['Zuständigkeit oder Termin geändert', 'order'], 'sales.order.cancel': ['Auftrag storniert', 'order'],
  'sales.change.create': ['Nachtrag begonnen', 'offer'], 'sales.change.update': ['Nachtrag geändert', 'offer'], 'sales.change.accept': ['Nachtrag beauftragt', 'offer'],
  'sales.delivery.create': ['Lieferschein angelegt', 'acceptance'], 'sales.delivery.confirmed': ['Empfang bestätigt', 'acceptance'],
  'projects.acceptance.create': ['Abnahme vorbereitet', 'acceptance'], 'projects.acceptance.confirmed': ['Abnahme unterschrieben', 'acceptance'],
  'projects.package.create': ['Arbeit eingeplant', 'work'], 'projects.package.update': ['Arbeitspaket geändert', 'work'], 'projects.package.in_progress': ['Arbeit begonnen', 'work'], 'projects.package.done': ['Arbeit fertig', 'work'],
  'projects.defect.create': ['Mangel aufgenommen', 'work'], 'projects.defect.update': ['Mangel ergänzt', 'work'], 'projects.defect.in_progress': ['Mangel in Bearbeitung', 'work'], 'projects.defect.done': ['Mangel behoben', 'work'],
  'workforce.dispatch.create': ['Einsatz geplant', 'work'], 'workforce.dispatch.update': ['Einsatz geändert', 'work'], 'workforce.dispatch.confirmed': ['Einsatz bestätigt', 'work'], 'workforce.dispatch.draft': ['Einsatz zur Umplanung geöffnet', 'work'], 'workforce.dispatch.cancelled': ['Einsatz abgesagt', 'work'],
  'billing.invoice.create': ['Rechnung begonnen', 'invoice'], 'billing.invoice.update': ['Rechnungsentwurf geändert', 'invoice'], 'billing.invoice.validate': ['Rechnungsentwurf geprüft', 'invoice'], 'billing.invoice.issue': ['Rechnung ausgestellt', 'invoice'], 'billing.invoice.correct': ['Korrektur zur Rechnung begonnen', 'invoice'],
  'billing.payment.create': ['Zahlung erfasst', 'invoice'], 'billing.payment.update': ['Notiz zur Zahlung geändert', 'invoice'], 'billing.payment.allocate': ['Zahlung zugeordnet', 'invoice'], 'billing.payment.allocation.reverse': ['Zuordnung gelöst', 'invoice'], 'billing.payment.return': ['Rückzahlung verbunden', 'invoice'],
  'finance.receivable.dispute': ['Strittigkeit geändert', 'invoice'], 'finance.dunning.case.create': ['Zahlungserinnerung vorbereitet', 'invoice'], 'finance.dunning.case.advance': ['Zahlungserinnerung erstellt', 'invoice'], 'finance.dunning.case.block': ['Mahnsperre geändert', 'invoice'], 'finance.dunning.case.close': ['Mahnverfahren beendet', 'invoice'],
  'purchasing.invoice.create': ['Eingangsrechnung erfasst', 'invoice'], 'purchasing.invoice.update': ['Eingangsrechnung geändert', 'invoice'], 'purchasing.invoice.approve': ['Eingangsrechnung freigegeben', 'invoice'], 'purchasing.invoice.allocate': ['Kosten zugeordnet', 'invoice'],
  'purchasing.order.create': ['Bestellung vorbereitet', 'material'], 'purchasing.order.update': ['Bestellung geändert', 'material'], 'purchasing.order.approve': ['Bestellung freigegeben', 'material'], 'purchasing.order.confirm_delivery': ['Liefertermin zugesagt', 'material'], 'purchasing.goods.receive': ['Material eingegangen', 'material'], 'purchasing.order.close': ['Bestellung abgeschlossen', 'material'],
  'inventory.item.create': ['Bestand angelegt', 'material'], 'inventory.item.update': ['Bestand geändert', 'material'], 'inventory.stock.reserve': ['Material reserviert', 'material'], 'inventory.stock.release': ['Reservierung aufgehoben', 'material'], 'inventory.stock.move': ['Bestand bewegt', 'material'], 'inventory.stock.value': ['Kosten nachgetragen', 'material'],
  'planning.project.create': ['Planung begonnen', 'plan'], 'planning.design.change': ['Entwurf bearbeitet', 'plan'], 'planning.approval.create': ['Entwurf freigegeben', 'plan'], 'planning.share.create': ['Kundenlink erstellt', 'plan'], 'planning.share.revoke': ['Kundenlink gesperrt', 'plan'], 'planning.manufacturing.release': ['Fertigung freigegeben', 'plan'],
  'documents.upload.register': ['Dokument abgelegt', 'document'], 'documents.document.rename': ['Dokument umbenannt', 'document'], 'documents.document.archive': ['Ins Archiv verschoben', 'document'], 'documents.document.unarchive': ['Aus dem Archiv geholt', 'document'],
  'communication.task.create': ['Aufgabe angelegt', 'task'], 'communication.task.update': ['Aufgabe geändert', 'task'], 'communication.task.in_progress': ['Aufgabe begonnen', 'task'], 'communication.task.done': ['Aufgabe erledigt', 'task']
};
/** Steps on the way that would only fill the history of the order; their own record still tells them. */
const byTheWay = /\.update$|\.review$|\.validate$|^workforce\.dispatch\.(create|draft)$|^crm\.inquiry\.(qualifying|planning|quoted|paused)$|^sales\.quote\.approve$|^projects\.package\.create$|^communication\.task\.(create|in_progress)$/;
/** The same deed on several things in a row is told once: „Zwei Arbeiten begonnen“. */
const together: Record<string, string> = {
  'crm.inquiry.create': 'Anfragen aufgenommen', 'sales.quote.create': 'Angebote begonnen', 'sales.quote.publish': 'Angebote verbindlich gemacht', 'sales.quote.accept': 'Angebote angenommen', 'sales.quote.reject': 'Angebote abgelehnt',
  'sales.order.create': 'Aufträge angelegt', 'sales.order.confirm': 'Aufträge bestätigt', 'sales.order.complete': 'Aufträge abgeschlossen', 'sales.order.cancel': 'Aufträge storniert', 'sales.change.create': 'Nachträge begonnen', 'sales.change.accept': 'Nachträge beauftragt',
  'sales.delivery.create': 'Lieferscheine angelegt', 'projects.package.in_progress': 'Arbeiten begonnen', 'projects.package.done': 'Arbeiten fertig', 'projects.defect.create': 'Mängel aufgenommen', 'projects.defect.in_progress': 'Mängel in Bearbeitung', 'projects.defect.done': 'Mängel behoben',
  'workforce.dispatch.confirmed': 'Einsätze bestätigt', 'workforce.dispatch.cancelled': 'Einsätze abgesagt', 'billing.invoice.create': 'Rechnungen begonnen', 'billing.invoice.issue': 'Rechnungen ausgestellt',
  'purchasing.order.create': 'Bestellungen vorbereitet', 'purchasing.order.approve': 'Bestellungen freigegeben', 'purchasing.order.close': 'Bestellungen abgeschlossen', 'planning.project.create': 'Planungen begonnen', 'communication.task.done': 'Aufgaben erledigt'
};
const small = ['', '', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Elf', 'Zwölf'];
const undone = /\.(cancel|cancelled|reject|lost|revoke|archive|reverse)$/;
const declared: Record<string, string> = { quote_acceptance: 'Angebot vom Kunden angenommen', design: 'Entwurf vom Kunden freigegeben', inscription: 'Inschrift vom Kunden freigegeben', change_request: 'Änderungswunsch des Kunden', delivery: 'Empfang vom Kunden bestätigt', acceptance: 'Abnahme vom Kunden bestätigt', withdrawal: 'Widerruf des Kunden' };

export type LoggedEvent = { id: string; action: string; at: string | Date; actor?: string | null; record: string; href?: string; name?: string | null; own?: boolean };
const iso = (value: string | Date) => new Date(value).toISOString();
const MINUTE = 60_000;

/** The log in words: small steps in a row become one line, a correction right after creating is part of creating. */
export function historyFromLog(events: LoggedEvent[]): HistoryEntry[] {
  const told: Array<HistoryEntry & { action: string; record: string }> = [];
  for (const event of events.toSorted((a, b) => Date.parse(iso(b.at)) - Date.parse(iso(a.at)))) {
    if (!event.own && (!deeds[event.action] || byTheWay.test(event.action))) continue;
    const [title, kind] = deeds[event.action] ?? [commandName(event.action) ?? 'Vorgang aktualisiert', 'order'], at = iso(event.at), before = told.at(-1);
    // Newest first: `before` is what happened next.
    if (before && before.action === event.action && before.record === event.record && before.actor === (event.actor ?? undefined) && Date.parse(before.at) - Date.parse(at) < 12 * 60 * MINUTE) { before.times = (before.times ?? 1) + 1; continue; }
    if (before && before.record === event.record && /\.create$/.test(event.action) && before.action === event.action.replace(/create$/, 'update') && Date.parse(before.at) - Date.parse(at) < 10 * MINUTE) told.pop();
    const other = told.at(-1), many = together[event.action];
    // The latest one leads; its time stands for all of them.
    if (many && event.name && other && other.action === event.action && other.detail && other.actor === (event.actor ?? undefined) && Date.parse(other.at) - Date.parse(at) < 60 * MINUTE) {
      const items = other.items ?? [{ name: other.detail, ...(other.href ? { href: other.href } : {}) }];
      if (!items.some(item => item.name === event.name && item.href === event.href)) items.push({ name: event.name, ...(event.href ? { href: event.href } : {}) });
      if (items.length > 1) { other.items = items; other.title = `${small[items.length] ?? items.length} ${many}`; continue; }
    }
    told.push({ id: event.id, at, kind, title, action: event.action, record: event.record, ...(event.name && !event.own ? { detail: event.name } : {}), ...(event.actor ? { actor: event.actor } : {}), ...(event.href && !event.own ? { href: event.href } : {}), ...(undone.test(event.action) ? { stopped: true } : {}) });
  }
  return told.map(({ action: _action, record: _record, ...entry }) => { if (!entry.items) return entry; const { detail: _detail, href: _href, ...counted } = entry; return counted; });
}
const key = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}', former = 'Ehemaliges Teammitglied';
/** Nobody can read an internal key. Addresses of a plan or an inquiry become their word, every other key is left out. */
export const withoutKeys = (text: string) => text.replace(new RegExp(`/studio/${key}(?:\\?variant=${key})?`, 'gi'), 'Planung').replace(new RegExp(`/inquiries/${key}`, 'gi'), 'Anfrage').replace(new RegExp(`\\S*${key}\\S*`, 'gi'), '').replace(/ {2,}/g, ' ').trim();
/** The last station of every entry before it leaves the server. */
export const spoken = (entry: HistoryEntry): HistoryEntry => ({
  ...entry, title: withoutKeys(entry.title) || 'Vorgang', ...(entry.detail === undefined ? {} : { detail: withoutKeys(entry.detail) || undefined }),
  ...(entry.actor === undefined ? {} : { actor: new RegExp(key, 'i').test(entry.actor) ? former : entry.actor }), ...(entry.items ? { items: entry.items.map(item => ({ ...item, name: withoutKeys(item.name) || 'Ohne Bezeichnung' })) } : {})
});
/** An internal note keeps the key of its author. Here it gets the name; whoever is gone keeps no name but stays a person of the company. */
const authorKey = (message: any) => typeof message.sender_name === 'string' && (new RegExp(`^${key}$`, 'i').test(message.sender_name) || !message.from_customer && !message.portal_contact && /^[A-Za-z0-9_-]{20,}$/.test(message.sender_name));
export const authorKeys = (messages: any[]): string[] => [...new Set(messages.filter(authorKey).map(message => message.sender_name as string))];
export function nameAuthors(messages: any[], names: Map<string, string>) { for (const message of messages) if (authorKey(message)) message.sender_name = names.get(message.sender_name) ?? former; }
const short = (text: unknown, length = 240) => { const line = String(text ?? '').replace(/\s+/g, ' ').trim(); return line.length > length ? line.slice(0, length).replace(/\s+\S*$/, '') + ' …' : line; };
/** Files that arrived together are one line. */
export function historyFromDocuments(documents: any[]): HistoryEntry[] {
  const told: Array<HistoryEntry & { names: string[]; first: string }> = [];
  for (const document of documents.toSorted((a, b) => Date.parse(iso(b.created_at)) - Date.parse(iso(a.created_at)))) {
    const at = iso(document.created_at), name = document.name || document.original_name || 'Dokument', before = told.at(-1);
    if (before && Date.parse(before.first) - Date.parse(at) < 5 * MINUTE) { before.names.push(name); before.first = at; continue; }
    told.push({ id: 'document:' + document.id, at, kind: 'document', title: '', names: [name], first: at, href: '/documents/' + document.id });
  }
  return told.map(({ names, first: _first, href, ...entry }) => ({ ...entry, title: names.length > 1 ? `${names.length} Dokumente abgelegt` : 'Dokument abgelegt', detail: names.length > 3 ? `${names.slice(0, 2).join(', ')} und ${names.length - 2} weitere` : names.join(', '), ...(names.length === 1 ? { href } : { href: '?tab=documents' }) }));
}
export function historyFromMessages(messages: any[], letters: any[], declarations: any[]): HistoryEntry[] {
  return [
    ...messages.map(message => ({ id: 'message:' + message.id, at: iso(message.created_at), kind: 'message' as const, title: message.from_customer ? 'Nachricht vom Kunden' : message.visibility === 'customer' ? 'Nachricht an den Kunden' : 'Notiz', detail: short(message.body), ...(message.sender_name || message.portal_contact ? { actor: message.portal_contact || message.sender_name } : {}), href: '?tab=communication', ...(message.from_customer ? { customer: true } : {}) })),
    ...letters.filter(letter => letter.sent_at || letter.accepted_at).map(letter => ({ id: 'mail:' + letter.id, at: iso(letter.sent_at ?? letter.accepted_at), kind: 'message' as const, title: 'E-Mail gesendet', detail: short([letter.subject, letter.recipient].filter(Boolean).join(', an ')), href: '?tab=communication' })),
    ...declarations.map(item => ({ id: 'declaration:' + item.id, at: iso(item.received_at), kind: 'message' as const, title: declared[item.kind] ?? 'Erklärung des Kunden', detail: short(item.statement), ...(item.person_name ? { actor: item.person_name } : {}), customer: true, href: '?tab=communication' }))
  ];
}

/** `amounts` is false for roles that never see money, also when they were given a further right. */
export async function recordHistory(db: DbClient, ctx: ActorContext, slug: string, record: any, related: any, amounts = true): Promise<HistoryEntry[]> {
  const list = (key: string): any[] => Array.isArray(related[key]) ? related[key] : [], named = (row: any) => row.title || row.name || row.number || '';
  const own: LoggedEvent[] = list('audit_events').map((event, index) => ({ id: `own:${index}`, action: event.action, at: event.created_at, actor: event.actor_name, record: record.id, own: true }));
  const entries: HistoryEntry[] = [], file = ['orders', 'customers'].includes(slug);
  if (file) {
    const parts: Array<{ id: string; href: string; name: string }> = [], add = (key: string, route: string) => list(key).forEach(row => parts.push({ id: row.id, href: `/${route}/${row.id}`, name: named(row) }));
    for (const [key, route] of [['inquiries', 'inquiries'], ['quotes', 'quotes'], ['orders', 'orders'], ['invoices', 'invoices'], ['purchase_orders', 'purchase-orders'], ['change_orders', 'change-orders'], ['work_packages', 'work-packages'], ['defects', 'defects']] as const) add(key, route);
    const orders = slug === 'orders' ? [record.id] : list('orders').map(row => row.id), office = !ownTaskRoles.includes(ctx.role);
    if (has(ctx, 'dispatch') || slug === 'orders') list('dispatch_assignments').forEach(row => parts.push({ id: row.id, href: has(ctx, 'dispatch') ? '/dispatch/' + row.id : '', name: named(row) }));
    if (has(ctx, 'orders') && orders.length) for (const row of await rows<any>(db, `SELECT id,'deliveries' route,COALESCE(title,name,number) name FROM delivery_notes WHERE order_id=ANY($1::uuid[]) AND legal_entity_id=$2 UNION ALL SELECT id,'acceptances',COALESCE(title,name,number) FROM acceptance_reports WHERE order_id=ANY($1::uuid[]) AND legal_entity_id=$2`, [orders, ctx.legalEntityId])) parts.push({ id: row.id, href: `/${row.route}/${row.id}`, name: row.name });
    const due = (row: any, href: string, person?: string | null) => { if (slug === 'orders' && row.due_date && ['open', 'in_progress'].includes(row.status)) entries.push({ id: 'due:' + row.id, at: String(row.due_date).slice(0, 10) + 'T12:00:00.000Z', due: true, kind: href.startsWith('/tasks') ? 'task' : 'work', title: named(row), href, ...(person ? { actor: person } : {}) }); };
    if (has(ctx, 'tasks') && orders.length) for (const row of await rows<any>(db, `SELECT t.id,COALESCE(t.title,t.name) name,t.status,t.due_date::text due_date,e.name person FROM tasks t LEFT JOIN employees e ON e.id=t.assigned_to WHERE t.order_id=ANY($1::uuid[]) AND t.legal_entity_id=$2${office ? '' : ' AND t.assigned_to=$3'} ORDER BY t.updated_at DESC LIMIT 60`, office ? [orders, ctx.legalEntityId] : [orders, ctx.legalEntityId, ctx.employeeId])) { parts.push({ id: row.id, href: '/tasks/' + row.id, name: row.name }); due(row, '/tasks/' + row.id, row.person); }
    for (const row of list('work_packages')) due({ ...row, due_date: row.due_date instanceof Date ? row.due_date.toISOString() : row.due_date }, '/work-packages/' + row.id, row.assigned_name);
    // The log of a plan is kept per variant, approval and customer link.
    if (has(ctx, 'planning') && (list('planning_projects').length || slug === 'customers' && orders.length)) for (const row of await rows<any>(db, `WITH p AS(SELECT id,name FROM planning_projects WHERE(id=ANY($1::uuid[]) OR order_id=ANY($2::uuid[])) AND legal_entity_id=$3),v AS(SELECT v.id,p.id project,p.name FROM design_variants v JOIN p ON p.id=v.planning_project_id)
      SELECT id,project,name FROM v UNION ALL SELECT a.id,v.project,v.name FROM design_approvals a JOIN v ON v.id=a.variant_id UNION ALL SELECT s.id,v.project,v.name FROM design_shares s JOIN v ON v.id=s.variant_id`, [list('planning_projects').map(row => row.id), slug === 'customers' ? orders : [], ctx.legalEntityId])) parts.push({ id: row.id, href: '/studio/' + row.project, name: row.name });
    if (parts.length) {
      const byId = new Map(parts.map(part => [part.id, part])), told = Object.keys(deeds).filter(action => !byTheWay.test(action));
      const events = await rows<any>(db, `SELECT a.id,a.action,a.aggregate_id,a.created_at,COALESCE(u.name,CASE WHEN a.actor_type='employee' THEN '${former}' END) actor_name FROM audit_events a LEFT JOIN "user" u ON u.id=a.actor_id WHERE a.aggregate_id=ANY($1::uuid[]) AND a.action=ANY($2::text[]) AND(a.legal_entity_id=$3 OR a.legal_entity_id IS NULL) ORDER BY a.created_at DESC,a.audit_sequence DESC LIMIT 200`, [[...byId.keys()], told, ctx.legalEntityId]);
      for (const event of events) { const part = byId.get(event.aggregate_id)!; own.push({ id: event.id, action: event.action, at: event.created_at, actor: event.actor_name, record: part.id, href: part.href || undefined, name: part.name }); }
    }
    const visits = slug === 'orders' ? list('dispatch_assignments') : has(ctx, 'dispatch') && orders.length ? await rows<any>(db, `SELECT id,title,employee_id,starts_at,ends_at,status FROM dispatch_assignments WHERE order_id=ANY($1::uuid[]) AND legal_entity_id=$2 AND status NOT IN('cancelled','deleted') ORDER BY starts_at DESC LIMIT 60`, [orders, ctx.legalEntityId]) : [];
    const people = new Map((await rows<any>(db, 'SELECT id,name FROM employees WHERE id=ANY($1::uuid[])', [[...new Set([...visits, ...list('work_reports')].map(row => row.employee_id).filter(Boolean))]])).map(row => [row.id, row.name]));
    for (const visit of visits) if (!['cancelled', 'deleted'].includes(visit.status) && visit.starts_at) entries.push({ id: 'visit:' + visit.id, at: iso(visit.starts_at), ends: visit.ends_at ? iso(visit.ends_at) : undefined, kind: 'work', title: named(visit) || 'Einsatz', detail: visit.status === 'draft' ? 'Termin noch nicht bestätigt' : undefined, actor: people.get(visit.employee_id), ...(has(ctx, 'dispatch') ? { href: '/dispatch/' + visit.id } : visit.employee_id === ctx.employeeId ? { href: '/assignments/' + visit.id } : {}) });
    for (const report of list('work_reports')) entries.push({ id: 'report:' + report.id, at: iso(report.created_at ?? report.performed_on), kind: 'work', title: 'Rückmeldung von der Arbeit', detail: short(report.description), actor: people.get(report.employee_id) });
    for (const item of list('stock_reservations')) if (item.status === 'active') entries.push({ id: 'reservation:' + item.id, at: iso(item.created_at), kind: 'material', title: 'Material reserviert', detail: item.name ?? undefined });
    const invoices = list('invoices').map(row => row.id);
    if (amounts && has(ctx, 'finance') && invoices.length) for (const payment of await rows<any>(db, 'SELECT a.id,p.id payment_id,p.booking_date,a.created_at,a.amount::text,p.currency FROM effective_payment_allocations a JOIN payments p ON p.id=a.payment_id JOIN receivables r ON r.id=a.receivable_id WHERE r.invoice_id=ANY($1::uuid[]) AND p.legal_entity_id=$2 ORDER BY a.created_at DESC LIMIT 40', [invoices, ctx.legalEntityId])) entries.push({ id: 'payment:' + payment.id, at: iso(payment.created_at), kind: 'invoice', title: 'Zahlung eingegangen', detail: new Intl.NumberFormat('de-DE', { style: 'currency', currency: payment.currency || 'EUR' }).format(Number(payment.amount)), href: '/payments/' + payment.payment_id });
  }
  const authors = authorKeys(list('messages'));
  if (authors.length) nameAuthors(list('messages'), new Map((await rows<any>(db, 'SELECT id,name FROM "user" WHERE id=ANY($1::text[])', [authors])).map(row => [row.id, row.name])));
  entries.push(...historyFromLog(own), ...historyFromDocuments(list('documents')), ...historyFromMessages(list('messages'), list('outgoing_messages'), list('portal_declarations')));
  return entries.toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 160).map(spoken);
}
