import { GERMAN, one, rows, type DbClient } from '@schubert/db';
import { activeStatusSql, type ActorContext, type DesignSnapshot } from '@schubert/contracts';
import { ownTaskRoles } from '@schubert/domain';
import { workshopList } from '@schubert/geometry';
import { needsAssignedOrder } from './core.js';
import { dispatchBoard, type DispatchBoard } from './dispatch-board.js';
import { materialIds } from './planning-share-view.js';
import { amountsHidden, integrations } from './queries.js';

/**
 * What a person needs to see first in the morning: what waits for a decision, who works where today, which plans
 * were worked on last and, in the workshop, the piece that comes next. Read only; every part asks for the same
 * right as the area it leads to, and nothing here is estimated or made up.
 */
export type WaitingKind = 'leave' | 'time' | 'quote_review' | 'quote_send' | 'quote_expiring' | 'inquiry_new' | 'inquiry_contact' | 'supplier_invoice' | 'invoice_issue' | 'overdue' | 'payment' | 'payment_rest';
/** One matter that waits for a person. `due` is a calendar day, `total` counts all of this kind. */
export type Waiting = { kind: WaitingKind; id: string; title: string; person: string | null; due: string | null; until: string | null; amount: string | null; currency: string | null; days: number | null; total: number };
export type TodayPiece = { order_id: string; assignment_id: string; revision_id: string; revision_number: number; approved_at: string; material: string | null; finishes: string[]; size: string; label: string; pieces: number };
export type Today = {
  waiting: Waiting[];
  away: { name: string; starts_on: string; ends_on: string }[];
  overdue: { currency: string; amount: string }[];
  backlog: { currency: string; amount: string }[];
  board: DispatchBoard | null;
  pieces: TodayPiece[];
};

const berlin = "(now() AT TIME ZONE 'Europe/Berlin')";
const day = `${berlin}::date`;
const startOfDay = `(date_trunc('day',${berlin}) AT TIME ZONE 'Europe/Berlin')`;
const place = "nullif(concat_ws(', ',nullif(s.street,''),nullif(concat_ws(' ',s.postal_code,s.city),'')),'')";
const list = (name: string, sql: string) => `COALESCE((SELECT jsonb_agg(x) FROM (${sql}) x),'[]'::jsonb) ${name}`;
const none = (name: string) => `'[]'::jsonb ${name}`;

export async function todayDetails(db: DbClient, ctx: ActorContext): Promise<{ today: Today; related: Record<string, any[]> }> {
  const has = (permission: string) => ctx.permissions.includes(permission) || ctx.permissions.includes(permission + '.read');
  const field = needsAssignedOrder(ctx.role), dispatch = has('dispatch'), orders = has('orders'), crm = has('crm'), finance = has('finance');
  const ownTasks = ownTaskRoles.includes(ctx.role), sums = finance && !amountsHidden(ctx);
  // $1 company, $2 own employee record, $3 signed-in person. Permissions are decided here and never come from the request.
  const waiting: string[] = [];
  // Only what a person may decide waits for them; reading along, as the tax adviser does, is no reason to be asked.
  const may = (permission: string) => ctx.permissions.includes(permission);
  const wait = (kind: WaitingKind, columns: string, from: string, order: string, limit = 5) => waiting.push(
    `(SELECT '${kind}' kind,${columns},count(*) OVER()::int total FROM ${from} ORDER BY ${order} LIMIT ${limit})`);
  if (may('time.approve')) {
    wait('leave', "l.id,e.name title,NULL::text person,l.starts_on::text due,l.ends_on::text until,NULL::text amount,NULL::text currency,l.days::float days",
      "leave_requests l JOIN employees e ON e.id=l.employee_id WHERE l.legal_entity_id=$1 AND l.status='requested' AND l.employee_id IS DISTINCT FROM $2", 'l.starts_on,l.id', 8);
    wait('time', "t.id,e.name title,NULL::text person,t.starts_on::text due,t.ends_on::text until,NULL::text amount,NULL::text currency,NULL::float days",
      "time_submissions t JOIN employees e ON e.id=t.employee_id WHERE t.legal_entity_id=$1 AND t.status='submitted' AND t.employee_id IS DISTINCT FROM $2", 't.starts_on,t.id', 3);
  }
  const quote = "q.id,COALESCE(nullif(q.title,''),q.number,'Angebot') title,c.name person";
  if (may('sales')) {
    wait('quote_review', `${quote},q.valid_until::text due,NULL::text until,q.net_total::text amount,q.currency,NULL::float days`,
      "quotes q LEFT JOIN parties c ON c.id=q.customer_id WHERE q.legal_entity_id=$1 AND q.status='under_review'", 'q.updated_at,q.id');
    wait('quote_send', `${quote},NULL::text due,NULL::text until,q.net_total::text amount,q.currency,NULL::float days`,
      "quotes q LEFT JOIN parties c ON c.id=q.customer_id WHERE q.legal_entity_id=$1 AND q.status='approved'", 'q.updated_at,q.id');
    wait('quote_expiring', `${quote},q.valid_until::text due,NULL::text until,q.net_total::text amount,q.currency,NULL::float days`,
      `quotes q LEFT JOIN parties c ON c.id=q.customer_id WHERE q.legal_entity_id=$1 AND q.status='published' AND q.valid_until BETWEEN ${day} AND ${day}+7`, 'q.valid_until,q.id');
  }
  if (may('crm')) {
    const inquiry = "i.id,COALESCE(nullif(i.title,''),i.number,'Anfrage') title,c.name person";
    wait('inquiry_new', `${inquiry},NULL::text due,NULL::text until,NULL::text amount,NULL::text currency,NULL::float days`,
      "inquiries i LEFT JOIN parties c ON c.id=i.customer_id WHERE i.legal_entity_id=$1 AND i.status='new'", 'i.created_at,i.id');
    wait('inquiry_contact', `${inquiry},i.next_contact::text due,NULL::text until,NULL::text amount,NULL::text currency,NULL::float days`,
      `inquiries i LEFT JOIN parties c ON c.id=i.customer_id WHERE i.legal_entity_id=$1 AND i.status IN('qualifying','planning','quoted') AND i.next_contact<=${day}+7`, 'i.next_contact,i.id');
  }
  if (may('finance')) {
    wait('supplier_invoice', "i.id,COALESCE(nullif(i.title,''),i.supplier_number,'Eingangsrechnung') title,s.name person,i.due_date::text due,NULL::text until,i.gross_total::text amount,i.currency,NULL::float days",
      "supplier_invoices i LEFT JOIN parties s ON s.id=i.supplier_id WHERE i.legal_entity_id=$1 AND i.status IN('received','needs_review')", 'i.due_date NULLS LAST,i.id');
    wait('overdue', "r.id,COALESCE(i.number,'Rechnung') title,p.name person,r.due_date::text due,NULL::text until,r.open_amount::text amount,r.currency,NULL::float days",
      `receivables r JOIN invoices i ON i.id=r.invoice_id JOIN parties p ON p.id=r.party_id WHERE r.legal_entity_id=$1 AND r.open_amount>0 AND r.transferred_to_id IS NULL AND r.due_date<${day}`, 'r.due_date,r.id');
    // Two matters with a list each: money without an invoice, and money of which a part is still open.
    for (const [kind, status] of [['payment', 'unallocated'], ['payment_rest', 'partially_allocated']] as const) wait(kind, "p.id,COALESCE(nullif(p.reference,''),p.number,'Zahlung') title,c.name person,p.booking_date::text due,NULL::text until,p.amount::text amount,p.currency,NULL::float days",
      `payments p LEFT JOIN parties c ON c.id=p.party_id WHERE p.legal_entity_id=$1 AND p.status='${status}'`, 'p.booking_date,p.id', 3);
  }
  if (may('billing.invoice.issue')) wait('invoice_issue', "i.id,COALESCE(nullif(i.title,''),'Rechnung') title,c.name person,i.due_date::text due,NULL::text until,i.gross_total::text amount,i.currency,NULL::float days",
    "invoices i LEFT JOIN parties c ON c.id=i.customer_id WHERE i.legal_entity_id=$1 AND i.status='validated'", 'i.updated_at,i.id');

  const customer = 'c.name customer_name', order = 'o.number order_number,o.title order_title';
  // Work of the system that did not succeed can be started again right from the task, by whoever may do that at all.
  const stopped = "(SELECT jsonb_build_object('id',j.id,'version',j.version,'status',j.status,'type',j.job_type,'reason',j.last_error) FROM job_runs j WHERE t.action_link='/jobs/'||j.id AND j.legal_entity_id=t.legal_entity_id) job";
  // Leading people see their own tasks, the ones nobody has taken and what is late; everyone else all they may read.
  // The page loads the most pressing dozen, the totals count the rest as well.
  const near = ctx.role === 'Office' || ownTasks ? 't.id IS NOT NULL' : `(t.assigned_to=$2 OR t.assigned_to IS NULL OR t.due_date<${day}) IS TRUE`;
  const planScope = `p.legal_entity_id=$1 AND p.status NOT IN('deleted','cancelled','archived')
      ${field ? "AND (p.order_id IS NULL OR EXISTS(SELECT 1 FROM dispatch_assignments a WHERE a.order_id=p.order_id AND a.employee_id=$2 AND a.status NOT IN('cancelled','deleted')))" : ''}`;
  const facts = await one<any>(db, `SELECT
    ${waiting.length ? list('waiting', waiting.join(' UNION ALL ')) : none('waiting')},
    ${orders || dispatch ? list('assignments', `SELECT a.id,a.version,a.title,a.status,a.starts_at,a.ends_at,a.location,a.order_id,a.employee_id,a.work_package_id,(a.employee_id=$2) IS TRUE mine,
      e.name employee_name,${order},${customer},COALESCE(nullif(a.location,''),${place},nullif(concat_ws(', ',y.name,y.city),'')) place,g.grave_number,
      CASE WHEN a.employee_id=$2 THEN c.phone END contact_phone,w.name work_name,w.kind work_kind,q.name equipment_name
      FROM dispatch_assignments a JOIN orders o ON o.id=a.order_id AND o.legal_entity_id=a.legal_entity_id LEFT JOIN employees e ON e.id=a.employee_id LEFT JOIN parties c ON c.id=o.customer_id
      LEFT JOIN sites s ON s.id=o.site_id LEFT JOIN grave_plots g ON g.id=o.grave_plot_id LEFT JOIN cemeteries y ON y.id=g.cemetery_id
      LEFT JOIN work_packages w ON w.id=a.work_package_id LEFT JOIN equipment q ON q.id=a.equipment_id
      WHERE a.legal_entity_id=$1 AND a.status NOT IN('cancelled','deleted') AND a.ends_at>${startOfDay} AND a.starts_at<${startOfDay}+interval '8 days'
      ${dispatch ? '' : 'AND a.employee_id=$2'} ORDER BY a.starts_at,a.id LIMIT 80`) : none('assignments')},
    ${has('tasks') ? list('tasks', `SELECT t.id,t.version,t.title,t.description,t.status,t.due_date::text,t.priority,t.order_id,t.assigned_to,e.name assigned_name,(t.assigned_to=$2) IS TRUE mine,t.created_at,${stopped},
      count(*) FILTER(WHERE ${near}) OVER()::int near_total,count(*) FILTER(WHERE t.due_date<${day}) OVER()::int late_total,count(*) FILTER(WHERE t.due_date=${day} AND ${near}) OVER()::int today_total,${orders ? `o.title order_title,${customer}` : 'NULL order_title,NULL customer_name'}
      FROM tasks t LEFT JOIN employees e ON e.id=t.assigned_to ${orders ? `LEFT JOIN orders o ON o.id=t.order_id AND o.legal_entity_id=t.legal_entity_id ${field ? "AND EXISTS(SELECT 1 FROM dispatch_assignments a WHERE a.order_id=o.id AND a.employee_id=$2 AND a.status NOT IN('cancelled','deleted'))" : ''} LEFT JOIN parties c ON c.id=o.customer_id` : ''} WHERE t.legal_entity_id=$1 AND ${activeStatusSql('tasks', 't.status')} ${ownTasks ? 'AND t.assigned_to=$2' : ''}
      ORDER BY (t.assigned_to=$2) IS TRUE DESC,${near} DESC,t.due_date NULLS LAST,CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 ELSE 2 END,t.created_at,t.id LIMIT 12`) : none('tasks')},
    ${field && orders ? list('packages', `SELECT w.id,w.version,w.name,w.kind,w.status,w.due_date::text,w.planned_hours::text,w.completion_criteria,w.order_id,${order},${customer},o.due_date::text order_due,(w.assigned_to=$2) IS TRUE mine
      FROM work_packages w JOIN orders o ON o.id=w.order_id AND o.legal_entity_id=w.legal_entity_id LEFT JOIN parties c ON c.id=o.customer_id
      WHERE w.legal_entity_id=$1 AND w.status IN('open','in_progress') AND o.status NOT IN('completed','cancelled','deleted')
      AND (w.assigned_to=$2 OR EXISTS(SELECT 1 FROM dispatch_assignments d WHERE d.employee_id=$2 AND d.status NOT IN('cancelled','deleted') AND (d.work_package_id=w.id OR (w.assigned_to IS NULL AND d.order_id=w.order_id))))
      ORDER BY w.status='in_progress' DESC,(w.assigned_to=$2) IS TRUE DESC,w.due_date NULLS LAST,w.created_at,w.id LIMIT 8`) : none('packages')},
    ${has('planning') ? list('plans', `SELECT p.id,p.name,p.kind,p.status,p.updated_at,p.order_id,(p.updated_by=$3) IS TRUE mine,(SELECT count(*)::int FROM planning_projects p WHERE ${planScope}) total,${orders ? order : 'NULL order_number,NULL order_title'},${crm || orders ? `COALESCE(${orders ? 'c.name' : 'NULL'},${crm ? 'd.name' : 'NULL'})` : 'NULL'} customer_name,
      CASE WHEN r.id IS NULL THEN 'empty' WHEN r.released THEN 'released' WHEN r.approved THEN 'approved' WHEN r.earlier THEN 'changed' WHEN r.seen THEN 'seen' WHEN r.shared THEN 'shared' ELSE 'draft' END state
      FROM planning_projects p LEFT JOIN orders o ON o.id=p.order_id AND o.legal_entity_id=p.legal_entity_id LEFT JOIN parties c ON c.id=o.customer_id LEFT JOIN parties d ON d.id=p.customer_id
      LEFT JOIN LATERAL(SELECT v.head_revision_id id,
        EXISTS(SELECT 1 FROM manufacturing_releases m WHERE m.revision_id=v.head_revision_id AND m.status='released') released,
        EXISTS(SELECT 1 FROM design_approvals f WHERE f.revision_id=v.head_revision_id AND f.kind='design' AND f.status='approved') approved,
        EXISTS(SELECT 1 FROM design_approvals f WHERE f.variant_id=v.id AND f.kind='design' AND f.status='approved') earlier,
        EXISTS(SELECT 1 FROM design_shares l WHERE l.variant_id=v.id AND l.revoked_at IS NULL AND l.expires_at>now()) shared,
        EXISTS(SELECT 1 FROM design_shares l WHERE l.variant_id=v.id AND l.revoked_at IS NULL AND l.opened_count>0) seen
        FROM design_variants v WHERE v.planning_project_id=p.id AND v.head_revision_id IS NOT NULL ORDER BY v.created_at,v.id LIMIT 1) r ON true
      WHERE ${planScope}
      ORDER BY (p.updated_by=$3) IS TRUE DESC,p.updated_at DESC,p.id LIMIT 8`) : none('plans')},
    ${ctx.permissions.includes('time.approve') || has('hr') ? list('away', `SELECT e.name,l.starts_on::text,l.ends_on::text FROM leave_requests l JOIN employees e ON e.id=l.employee_id
      WHERE l.legal_entity_id=$1 AND l.status='approved' AND l.starts_on<=${day}+7 AND l.ends_on>=${day} ORDER BY l.starts_on,e.name ${GERMAN},l.id LIMIT 80`) : none('away')},
    ${sums ? list('overdue', `SELECT currency,sum(open_amount)::text amount FROM receivables WHERE legal_entity_id=$1 AND open_amount>0 AND transferred_to_id IS NULL AND due_date<${day} GROUP BY currency ORDER BY currency`) : none('overdue')},
    ${sums ? list('backlog', `SELECT currency,sum(budget_net)::text amount FROM orders WHERE legal_entity_id=$1 AND ${activeStatusSql('orders')} AND budget_net IS NOT NULL GROUP BY currency ORDER BY currency`) : none('backlog')},
    ${day}::text today,$1::uuid company,$2::uuid employee,$3::text actor`, [ctx.legalEntityId, ctx.employeeId ?? null, ctx.actorId]);

  // Starting again does not help as long as the service behind it is missing. Who may not start work only learns that it waits.
  for (const task of facts.tasks as any[]) if (task.job) {
    const { id, version, status, type, reason } = task.job, missing = status === 'unavailable' ? missingService(reason) : null;
    task.job = has('system') ? { id, version, status, type, reason, missing } : { status, type, missing };
  }
  // The same rule as for every list: these roles never see amounts, also not with an additional right.
  if (amountsHidden(ctx)) for (const item of facts.waiting) item.amount = null;
  const tomorrow = new Date(Date.parse(facts.today + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);
  const running = (facts.assignments as any[]).filter(item => new Date(item.starts_at) < new Date(Date.parse(facts.today + 'T00:00:00Z') + 86400000));
  return {
    today: {
      waiting: facts.waiting, away: facts.away, overdue: facts.overdue, backlog: facts.backlog,
      board: dispatch ? await dispatchBoard(db, ctx, { from: facts.today, to: tomorrow }, running) : null,
      pieces: field && ctx.employeeId ? await nextPieces(db, ctx, [...new Set([...facts.packages, ...running].map((item: any) => item.order_id as string))].slice(0, 4)) : [],
    },
    related: { tasks: facts.tasks, dispatch_assignments: facts.assignments, work_packages: facts.packages, planning_projects: facts.plans },
  };
}

/** The service a stopped job named, as long as it is still not set up. */
const services: [RegExp, string, string][] = [
  [/dateispeicher/i, 'storage', 'Dateispeicher'], [/smtp|e-mail/i, 'mail', 'E-Mail-Versand'], [/viren/i, 'scanner', 'Dateiprüfung'],
  [/openai|sprachdienst/i, 'media', 'Bilddienst'], [/anthropic|assistent|\bki\b/i, 'ai', 'KI-Dienst'], [/worker|render/i, 'renderer', 'Bilddienst'],
];
export function missingService(reason: string | null, available: Record<string, { available: boolean }> = integrations()): string | null {
  const service = services.find(([name]) => name.test(reason ?? ''));
  return service && !available[service[1]]?.available ? service[2] : null;
}

/** Stone, finish and size of the largest piece, taken from the plan that was approved for the person's own assignment. */
export async function nextPieces(db: DbClient, ctx: ActorContext, orderIds: string[]): Promise<TodayPiece[]> {
  if (!orderIds.length) return [];
  const plans = await rows<{ order_id: string; assignment_id: string; revision_id: string; revision_number: number; approved_at: string; snapshot: DesignSnapshot }>(db, `
    SELECT DISTINCT ON (a.order_id) a.order_id, a.id assignment_id, r.id revision_id, r.revision_number, f.created_at approved_at, r.snapshot
    FROM dispatch_assignments a JOIN planning_projects p ON p.order_id = a.order_id AND p.legal_entity_id = a.legal_entity_id
    JOIN design_variants v ON v.planning_project_id = p.id JOIN design_revisions r ON r.variant_id = v.id
    JOIN design_approvals f ON f.variant_id = v.id AND f.revision_id = r.id AND f.content_hash = r.content_hash AND f.kind = 'design' AND f.status = 'approved'
    WHERE a.legal_entity_id = $1 AND a.employee_id = $2 AND a.order_id = ANY($3::uuid[]) AND a.status NOT IN ('draft', 'cancelled', 'deleted')
    ORDER BY a.order_id, f.created_at DESC, a.starts_at DESC`, [ctx.legalEntityId, ctx.employeeId, orderIds]);
  const ids = [...new Set(plans.flatMap(plan => materialIds(plan.snapshot)))];
  const names = ids.length ? await rows<any>(db, 'SELECT id, name, density_kg_m3 FROM material_spec_versions WHERE id = ANY($1::uuid[])', [ids]) : [];
  const materials = Object.fromEntries(names.map(item => [item.id, item]));
  return plans.flatMap(({ snapshot, ...plan }) => {
    // An old plan without a usable list simply shows no facts; the page must not fail because of it.
    try {
      const stones = workshopList(snapshot, materials).rows, first = stones.toSorted((a, b) => Number(b.areaM2) - Number(a.areaM2))[0];
      return first ? [{ ...plan, label: first.label, material: first.material, finishes: first.finishes, size: [first.lengthMm, first.widthMm, first.thicknessMm].filter(Boolean).join(' × ') + ' mm', pieces: stones.length }] : [];
    } catch { return []; }
  });
}
