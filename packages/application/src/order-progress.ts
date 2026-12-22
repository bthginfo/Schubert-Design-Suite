import type {ActorContext} from '@schubert/contracts';
import {rows,type DbClient} from '@schubert/db';

/**
 * The status dimensions of an order besides its commercial status (master specification 7.3). They are read from the
 * records that prove them, so a confirmed appointment, a released plan or a received delivery shows without anyone
 * maintaining a second status. Nothing is written; the stored columns keep only what a command sets explicitly.
 */
export type OrderProgress={planning_status:string|null;procurement_status:string|null;execution_status:string|null;payment_status:string|null};
/** `billed_paid`: every invoice so far is paid, but only advances or partial invoices exist; the order is not settled yet. */
const has=(ctx:ActorContext,p:string)=>ctx.permissions.includes(p)||ctx.permissions.includes(p+'.read');

type Facts={id:string;status:string;plans:number;released:number;outdated:number;survey_open:number;planning_work:number;
 po_draft:number;po_ordered:number;po_partial:number;po_received:number;needs:number;reserved:number;
 packages:number;packages_done:number;packages_running:number;rework:number;appointments:number;
 claims:number;claims_open:number;claims_touched:number;claims_disputed:number;settled:number};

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
 const payment=!commercial?null:!f.claims?'not_invoiced':f.claims_disputed?'disputed':!f.claims_open?(f.settled?'paid':'billed_paid'):f.claims_touched?'partially_paid':'open';
 return cancelled?{planning_status:null,procurement_status:null,execution_status:null,payment_status:f.claims?payment:null}
  :{planning_status:planning,procurement_status:procurement,execution_status:execution,payment_status:payment};
}

export async function orderProgress(db:DbClient,ctx:ActorContext,ids:string[]):Promise<Map<string,OrderProgress>>{
 if(!ids.length)return new Map();
 const facts=await rows<Facts>(db,`SELECT o.id,o.status,plan.*,buy.*,need.*,work.*,claim.*,
  (SELECT count(*)::int FROM stock_reservations s WHERE s.order_id=o.id AND s.status='active' AND s.released_at IS NULL) reserved,
  (SELECT count(*)::int FROM dispatch_assignments d WHERE d.order_id=o.id AND d.status NOT IN('draft','cancelled','deleted')) appointments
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
 CROSS JOIN LATERAL(SELECT count(*)::int claims,count(*) FILTER(WHERE c.open_amount<>0 AND c.transferred_to_id IS NULL)::int claims_open,count(*) FILTER(WHERE c.open_amount<>c.original_amount AND(c.transferred_to_id IS NULL OR EXISTS(SELECT 1 FROM effective_payment_allocations a WHERE a.receivable_id=c.id)))::int claims_touched,count(*) FILTER(WHERE c.disputed AND c.open_amount<>0 AND c.transferred_to_id IS NULL)::int claims_disputed,
  count(*) FILTER(WHERE i.kind IN('normal','final') AND i.gross_total>(SELECT COALESCE(sum(abs(x.gross_total)),0) FROM invoices x WHERE x.corrects_invoice_id=i.id AND x.issued_at IS NOT NULL))::int settled
  FROM receivables c JOIN invoices i ON i.id=c.invoice_id WHERE i.order_id=o.id)claim
 WHERE o.id=ANY($1::uuid[]) AND o.legal_entity_id=$2`,[ids,ctx.legalEntityId]);
 const commercial=has(ctx,'finance')||has(ctx,'sales');
 return new Map(facts.map(f=>[f.id,progressFrom(f,commercial)]));
}
