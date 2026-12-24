import { ident, one, rows, type DbClient } from '@schubert/db';
import { activeStatusSql, type ActorContext, type ModuleDefinition } from '@schubert/contracts';
import { needsAssignedOrder } from './core.js';
import { orderProgress } from './order-progress.js';
import { dueWhere, filteredWhere } from './read-filters.js';

/**
 * What a list tells beyond the stored columns: the state of the work behind an order, who it waits for, the next
 * visit, and how many entries the quick filters would leave. Read only; every fact needs the right of the area it
 * comes from, and rows only ever receive facts about themselves.
 */
const has = (ctx: ActorContext, permission: string) => ctx.permissions.includes(permission) || ctx.permissions.includes(permission + '.read');
const uuid = (value: string | null) => !!value && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);

/** An order whose positions and accepted changes come to nothing, for example goodwill work: no invoice is missing. */
const freeOfCharge = `(EXISTS(SELECT 1 FROM order_lines l WHERE l.parent_id=orders.id AND l.line_type='item')
        AND NOT EXISTS(SELECT 1 FROM order_lines l WHERE l.parent_id=orders.id AND l.net_amount<>0 AND(NOT l.optional OR l.selected))
        AND NOT EXISTS(SELECT 1 FROM change_orders c WHERE c.order_id=orders.id AND c.status='accepted' AND c.amount_net<>0))`;
/** A sent quote without an answer, or a plan the customer can see but has not approved. */
const quoteOut = "SELECT q.updated_at FROM quotes q WHERE q.order_id=orders.id AND q.status='published'";
const planOut = `SELECT l.created_at updated_at FROM planning_projects p JOIN design_variants v ON v.planning_project_id=p.id JOIN design_shares l ON l.variant_id=v.id AND l.revision_id=v.head_revision_id
  WHERE p.order_id=orders.id AND p.status NOT IN('archived','deleted','cancelled') AND l.revoked_at IS NULL AND l.expires_at>now()
  AND NOT EXISTS(SELECT 1 FROM design_approvals f WHERE f.revision_id=v.head_revision_id AND f.kind='design' AND f.status='approved')`;

/** Condition for „Wartet auf Kunden“; null where the list or the person has nothing to wait for. */
export function waitingWhere(ctx: ActorContext, slug: string): string | null {
  if (slug === 'quotes') return "status='published'";
  if (slug !== 'orders') return null;
  const reasons = [has(ctx, 'sales') && quoteOut, has(ctx, 'planning') && planOut].filter(Boolean);
  return reasons.length ? `(${activeStatusSql('orders')} AND (${reasons.map(reason => `EXISTS(${reason})`).join(' OR ')}))` : null;
}
/** The filter as part of the query; a request without the right for it finds nothing instead of everything. */
export function waitingScope(ctx: ActorContext, slug: string, url: URL) {
  return url.searchParams.get('waiting') === 'customer' ? ' AND ' + (waitingWhere(ctx, slug) ?? 'false') : '';
}

export type QuickCounts = { mine?: number; week?: number; late?: number; waiting?: number };
/** How many entries a quick filter leaves when somebody taps it now: every other filter stays, also the other quick ones. */
export async function quickCounts(db: DbClient, ctx: ActorContext, m: ModuleDefinition, url: URL, scope: string, scopeParams: unknown[]): Promise<QuickCounts> {
  const plain = new URL(url), hasPerson = m.fields.some(field => field.key === 'assigned_to');
  for (const key of ['assigned_to', 'due']) plain.searchParams.delete(key);
  const params: any[] = [...scopeParams], where = scope + filteredWhere(m, plain, params), counts: string[] = [];
  const person = hasPerson ? url.searchParams.get('assigned_to') : null, chosen = url.searchParams.get('due');
  let own = '';
  // A person that is not a key is refused by the query of the list itself.
  if (person && uuid(person)) { params.push(person); own = ` AND assigned_to=$${params.length}`; }
  const day = chosen === 'week' || chosen === 'late' ? dueWhere(m.slug, chosen) : null, due = day ? ` AND ${day}` : '', customer = waitingScope(ctx, m.slug, url);
  if (ctx.employeeId && hasPerson) {
    params.push(ctx.employeeId);
    counts.push(`count(*) FILTER(WHERE assigned_to=$${params.length}${due}${customer})::int mine`);
  }
  for (const when of ['week', 'late'] as const) {
    const pressing = dueWhere(m.slug, when);
    if (pressing) counts.push(`count(*) FILTER(WHERE ${pressing}${own}${customer})::int ${when}`);
  }
  const waiting = waitingWhere(ctx, m.slug);
  if (waiting) counts.push(`count(*) FILTER(WHERE ${waiting}${own}${due})::int waiting`);
  return counts.length ? (await one<QuickCounts>(db, `SELECT ${counts.join(',')} FROM ${ident(m.table)} WHERE ${where}`, params)) ?? {} : {};
}

/** Completes the rows of a list in place. */
export async function listDetails(db: DbClient, ctx: ActorContext, slug: string, records: Record<string, any>[]) {
  const ids = records.map(record => record.id).filter(uuid);
  if (!ids.length) return;
  const byId = new Map(records.map(record => [record.id, record]));
  const add = (facts: Record<string, any>[]) => { for (const { id, ...values } of facts) Object.assign(byId.get(id) ?? {}, values); };
  if (slug === 'orders') {
    for (const [id, progress] of await orderProgress(db, ctx, ids)) Object.assign(byId.get(id) ?? {}, progress);
    // People see the next visit they may see in the schedule: all of them, or only their own.
    const field = needsAssignedOrder(ctx.role), all = has(ctx, 'dispatch');
    add(await rows(db, `SELECT orders.id,
      ${has(ctx, 'sales') ? `(${quoteOut} ORDER BY q.updated_at DESC LIMIT 1)` : 'NULL'} quote_waiting_since,
      ${has(ctx, 'planning') && !field ? `(${planOut} ORDER BY l.created_at DESC LIMIT 1)` : 'NULL'} plan_waiting_since,
      (SELECT max(r.acceptance_date)::text FROM acceptance_reports r WHERE r.order_id=orders.id AND r.status='confirmed') accepted_on,
      ${has(ctx, 'finance') || has(ctx, 'sales') ? freeOfCharge : 'NULL'} free_of_charge,
      w.name work_name,w.kind work_kind,w.status work_status,v.id visit_id,v.title visit_title,v.starts_at visit_at,v.status visit_status,v.employee_name visit_person
      FROM orders
      LEFT JOIN LATERAL(SELECT p.name,p.kind,p.status FROM work_packages p WHERE p.order_id=orders.id AND p.status IN('open','in_progress') ORDER BY p.status='in_progress' DESC,p.due_date NULLS LAST,p.created_at,p.id LIMIT 1) w ON true
      LEFT JOIN LATERAL(SELECT d.id,d.title,d.starts_at,d.status,e.name employee_name FROM dispatch_assignments d LEFT JOIN employees e ON e.id=d.employee_id
        WHERE d.order_id=orders.id AND d.ends_at>now() AND d.status NOT IN('cancelled','deleted') ${all ? '' : 'AND d.employee_id=$3'} ORDER BY d.starts_at,d.id LIMIT 1) v ON true
      WHERE orders.id=ANY($1::uuid[]) AND orders.legal_entity_id=$2`, [ids, ctx.legalEntityId, ...(all ? [] : [ctx.employeeId ?? null])]));
  }
  // A correction counts from its issue; until the office has cleared both, the stored payment state still says open.
  if (slug === 'invoices') add(await rows(db, `SELECT i.id,i.gross_total<=sum(abs(x.gross_total)) corrected FROM invoices i JOIN invoices x ON x.corrects_invoice_id=i.id AND x.issued_at IS NOT NULL
    WHERE i.id=ANY($1::uuid[]) AND i.legal_entity_id=$2 AND i.kind NOT IN('correction','credit') GROUP BY i.id`, [ids, ctx.legalEntityId]));
  if (slug === 'customers') {
    const orders = has(ctx, 'orders') && !needsAssignedOrder(ctx.role), sales = has(ctx, 'sales');
    if (orders || sales) add(await rows(db, `SELECT parties.id,
      ${orders ? `(SELECT count(*)::int FROM orders o WHERE o.customer_id=parties.id AND o.legal_entity_id=$2 AND ${activeStatusSql('orders', 'o.status')})` : 'NULL'} running_orders,
      ${sales ? `(SELECT count(*)::int FROM quotes q WHERE q.customer_id=parties.id AND q.legal_entity_id=$2 AND ${activeStatusSql('quotes', 'q.status')})` : 'NULL'} running_quotes
      FROM parties WHERE parties.id=ANY($1::uuid[])`, [ids, ctx.legalEntityId]));
  }
  if (slug === 'suppliers' && has(ctx, 'purchasing')) add(await rows(db, `SELECT parties.id,(SELECT count(*)::int FROM purchase_orders b WHERE b.supplier_id=parties.id AND b.legal_entity_id=$2 AND ${activeStatusSql('purchase-orders', 'b.status')}) running_purchases
    FROM parties WHERE parties.id=ANY($1::uuid[])`, [ids, ctx.legalEntityId]));
  // The order behind a piece of work, for everybody who already sees that piece. Workshop and assembly learn whose order
  // it is only where they work themselves, by a visit or a work package; elsewhere number and title are enough.
  if (['work-packages', 'defects', 'deliveries', 'acceptances', 'change-orders'].includes(slug)) {
    const orderIds = [...new Set(records.map(record => record.order_id).filter(uuid))];
    if (orderIds.length) {
      const field = needsAssignedOrder(ctx.role), own = `EXISTS(SELECT 1 FROM dispatch_assignments d WHERE d.order_id=o.id AND d.employee_id=$3 AND d.status NOT IN('cancelled','deleted'))
        OR EXISTS(SELECT 1 FROM work_packages w WHERE w.order_id=o.id AND w.assigned_to=$3 AND w.status NOT IN('cancelled','deleted'))`;
      const found = new Map((await rows<any>(db, `SELECT o.id,o.title order_title,o.number order_number,${field ? `CASE WHEN ${own} THEN c.name END` : 'c.name'} customer_name FROM orders o LEFT JOIN parties c ON c.id=o.customer_id
        WHERE o.id=ANY($1::uuid[]) AND o.legal_entity_id=$2`, [orderIds, ctx.legalEntityId, ...(field ? [ctx.employeeId ?? null] : [])])).map(({ id, ...order }) => [id, order]));
      for (const record of records) Object.assign(record, found.get(record.order_id) ?? {});
    }
  }
}
