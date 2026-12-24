import type {ActorContext} from '@schubert/contracts';
import {rows,type DbClient} from '@schubert/db';

/**
 * The status dimensions of an order besides its commercial status (master specification 7.3). They are read from the
 * records that prove them, so a confirmed appointment, a released plan or a received delivery shows without anyone
 * maintaining a second status. Nothing is written; the stored columns keep only what a command sets explicitly.
 */
export type OrderProgress={planning_status:string|null;procurement_status:string|null;execution_status:string|null;payment_status:string|null;
 /** Work packages and defects that are not finished; an order cannot be closed before both are nought. */open_work:number;open_defects:number};
/**
 * Payment, once nothing is open on the invoices so far:
 * `paid` the invoices cover the value of the order, `rest_unbilled` a part of it was never invoiced, for example a change accepted later,
 * `billed_paid` only advances or partial invoices exist and the final invoice is missing, `corrected` every invoice was taken back completely.
 */
const has=(ctx:ActorContext,p:string)=>ctx.permissions.includes(p)||ctx.permissions.includes(p+'.read');

type Facts={id:string;status:string;plans:number;released:number;outdated:number;survey_open:number;planning_work:number;
 po_draft:number;po_ordered:number;po_partial:number;po_received:number;needs:number;reserved:number;
 packages:number;packages_done:number;packages_running:number;rework:number;appointments:number;defects:number;
 /** Invoices that were not taken back completely, and which of them ask for a final invoice or are one. */standing:number;advances:number;settled:number;
 /** What customers still owe on those. A correction counts from its issue, not only once the office has cleared both against each other. */claims:number;claims_open:number;claims_touched:number;claims_disputed:number;
 /** Net value of the order without what these invoices bill; unknown without an order value. */unbilled:string|null};

export function progressFrom(f:Facts,commercial:boolean):OrderProgress{
 const over=f.status==='completed',cancelled=f.status==='cancelled';
 const planning=f.plans?(f.released===f.plans?'approved':f.outdated?'changed_after_release':'in_planning'):f.survey_open?'survey_open':f.planning_work?'in_planning':over?null:'not_started';
 const orders=f.po_ordered+f.po_partial+f.po_received;
 const procurement=orders
  ?!f.po_draft&&f.po_received===orders?'received':f.po_partial||f.po_received?'partially_received':f.po_draft?'partially_ordered':'ordered'
  :f.po_draft?'order_prepared':f.reserved?'reserved':f.needs?'needed':'no_need';
 const remaining=f.packages-f.packages_done;
 const execution=over?'done'
  :f.packages_running||f.packages_done&&remaining>f.rework?'in_progress'
  :f.packages_done&&f.rework?'rework_open'
  :f.packages&&!remaining?'work_done'
  :f.appointments?'scheduled':'unplanned';
 // Less than one unit of the currency is rounding, not a forgotten position.
 const covered=f.unbilled!==null&&Number(f.unbilled)<1,rest=f.unbilled!==null&&!covered;
 const payment=!commercial?null:!f.claims?'not_invoiced':f.claims_disputed?'disputed':f.claims_open?(f.claims_touched?'partially_paid':'open')
  :!f.standing?'corrected':!f.settled&&(f.advances||!covered)?'billed_paid':rest?'rest_unbilled':'paid';
 return cancelled?{planning_status:null,procurement_status:null,execution_status:null,payment_status:f.claims?payment:null,open_work:0,open_defects:0}
  :{planning_status:planning,procurement_status:procurement,execution_status:execution,payment_status:payment,open_work:remaining,open_defects:f.defects};
}

export async function orderProgress(db:DbClient,ctx:ActorContext,ids:string[]):Promise<Map<string,OrderProgress>>{
 if(!ids.length)return new Map();
 const facts=await rows<Facts>(db,`SELECT o.id,o.status,plan.*,buy.*,need.*,work.*,claim.*,
  (SELECT count(*)::int FROM stock_reservations s WHERE s.order_id=o.id AND s.status='active' AND s.released_at IS NULL) reserved,
  (SELECT count(*)::int FROM dispatch_assignments d WHERE d.order_id=o.id AND d.status NOT IN('draft','cancelled','deleted')) appointments,
  (SELECT count(*)::int FROM defects f WHERE f.order_id=o.id AND f.status<>'done') defects
 FROM orders o
 CROSS JOIN LATERAL(SELECT count(*)::int plans,count(*) FILTER(WHERE r.current)::int released,count(*) FILTER(WHERE r.outdated AND NOT r.current)::int outdated FROM planning_projects p
  CROSS JOIN LATERAL(SELECT COALESCE(bool_or(m.revision_id=v.head_revision_id),false) current,COALESCE(bool_or(m.revision_id IS NOT NULL),false) outdated FROM design_variants v LEFT JOIN manufacturing_releases m ON m.variant_id=v.id AND m.status='released' WHERE v.planning_project_id=p.id)r
  WHERE p.order_id=o.id AND p.status NOT IN('archived','deleted','cancelled'))plan
 CROSS JOIN LATERAL(SELECT count(*) FILTER(WHERE b.status='draft')::int po_draft,count(*) FILTER(WHERE b.status IN('approved','sent','supplier_confirmed'))::int po_ordered,
  count(*) FILTER(WHERE b.status='partially_received')::int po_partial,count(*) FILTER(WHERE b.status='received' OR b.status='closed' AND EXISTS(SELECT 1 FROM goods_receipts g WHERE g.purchase_order_id=b.id))::int po_received FROM purchase_orders b WHERE b.order_id=o.id)buy
 CROSS JOIN LATERAL(SELECT count(*)::int needs FROM material_requirements n WHERE n.order_id=o.id AND n.status NOT IN('cancelled','deleted','fulfilled'))need
 CROSS JOIN LATERAL(SELECT count(*)::int packages,count(*) FILTER(WHERE w.status='done')::int packages_done,count(*) FILTER(WHERE w.status='in_progress')::int packages_running,
  count(*) FILTER(WHERE w.status<>'done' AND w.kind='rework')::int rework,count(*) FILTER(WHERE w.status<>'done' AND w.kind='survey')::int survey_open,count(*) FILTER(WHERE w.kind IN('survey','planning'))::int planning_work
  FROM work_packages w WHERE w.order_id=o.id AND w.status NOT IN('cancelled','deleted'))work
 CROSS JOIN LATERAL(SELECT count(*)::int claims,
  count(*) FILTER(WHERE k.standing)::int standing,count(*) FILTER(WHERE k.standing AND i.kind IN('advance','progress'))::int advances,count(*) FILTER(WHERE k.standing AND i.kind IN('normal','final'))::int settled,
  count(*) FILTER(WHERE k.standing AND k.due>0 AND c.transferred_to_id IS NULL)::int claims_open,count(*) FILTER(WHERE k.standing AND k.due<>k.asked AND(c.transferred_to_id IS NULL OR EXISTS(SELECT 1 FROM effective_payment_allocations a WHERE a.receivable_id=c.id)))::int claims_touched,
  count(*) FILTER(WHERE k.standing AND c.disputed AND k.due>0 AND c.transferred_to_id IS NULL)::int claims_disputed,
  (o.budget_net-COALESCE(sum(i.net_total) FILTER(WHERE k.standing AND i.kind IN('normal','partial','final')),0))::text unbilled
  FROM receivables c JOIN invoices i ON i.id=c.invoice_id
  CROSS JOIN LATERAL(SELECT i.kind NOT IN('correction','credit') AND i.gross_total>COALESCE(sum(abs(x.gross_total)),0) standing,c.open_amount+COALESCE(sum(y.open_amount),0) due,c.original_amount+COALESCE(sum(y.original_amount),0) asked
   FROM invoices x LEFT JOIN receivables y ON y.invoice_id=x.id WHERE x.corrects_invoice_id=i.id AND x.issued_at IS NOT NULL)k
  WHERE i.order_id=o.id)claim
 WHERE o.id=ANY($1::uuid[]) AND o.legal_entity_id=$2`,[ids,ctx.legalEntityId]);
 const commercial=has(ctx,'finance')||has(ctx,'sales');
 return new Map(facts.map(f=>[f.id,progressFrom(f,commercial)]));
}
