import {z} from 'zod';
import type {ActorContext} from '@schubert/contracts';
import {one,rows,type DbClient} from '@schubert/db';
import {requireRule} from '@schubert/domain';

/**
 * Editable start values for an invoice draft created from an order. Billing may invoice an order
 * without permission to open the order workspace, so the agreed positions are read here once.
 * Saving still uses the normal authorized invoice command; nothing is written by this read.
 */
export async function orderInvoiceContext(db:DbClient,ctx:ActorContext,url:URL){
  const id=url.searchParams.get('order_id');
  if(!id||url.searchParams.get('source')!=='order')return null;
  requireRule(z.uuid().safeParse(id).success,'ORDER_SOURCE','Bitte einen vorhandenen Auftrag als Quelle auswählen.',400);
  requireRule(ctx.permissions.includes('billing'),'FORBIDDEN','Für eine Rechnung aus einem Auftrag benötigen Sie die Rechnungsbearbeitung.',403);
  const order=await one<{id:string;number:string|null;title:string|null;currency:string|null;customer_id:string|null}>(db,
    `SELECT id,number,title,currency,customer_id FROM orders WHERE id=$1 AND legal_entity_id=$2 AND status NOT IN('deleted')`,[id,ctx.legalEntityId]);
  requireRule(order,'NOT_FOUND','Der Auftrag ist nicht verfügbar.',404);
  const lines=await rows<Record<string,unknown>>(db,
    `SELECT position,description,quantity::text,unit,unit_price::text,tax_rate::text,discount_percent::text,line_type,optional,selected,product_id,tax_category,tax_exemption_reason
     FROM order_lines WHERE parent_id=$1 ORDER BY position`,[order.id]);
  // An accepted change order is part of the agreement. Its positions follow the original scope; one without positions is named for manual entry.
  const changes=await rows<{id:string;number:string|null;title:string|null;amount_net:string|null;line_count:number}>(db,
    `SELECT c.id,c.number,c.title,c.amount_net::text,(SELECT count(*)::int FROM change_order_lines l WHERE l.parent_id=c.id) line_count
     FROM change_orders c WHERE c.order_id=$1 AND c.status='accepted' ORDER BY c.accepted_at NULLS FIRST,c.created_at,c.id`,[order.id]);
  const changeLines=changes.length?await rows<Record<string,unknown>>(db,
    `SELECT l.position,l.description,l.quantity::text,l.unit,l.unit_price::text,l.tax_rate::text,l.discount_percent::text,l.line_type,l.optional,l.selected,l.product_id,l.tax_category,l.tax_exemption_reason
     FROM change_order_lines l JOIN change_orders c ON c.id=l.parent_id WHERE c.order_id=$1 AND c.status='accepted' ORDER BY c.accepted_at NULLS FIRST,c.created_at,c.id,l.position`,[order.id]):[];
  const scope:Record<string,unknown>[]=[...lines,...changeLines].map((line,index)=>({...line,position:index+1}));
  // Drafts count as well: two people may prepare the same invoice. A fully cancelled invoice bills nothing any more.
  const billed=await rows<{id:string;number:string|null;kind:string;status:string;gross_total:string;currency:string}>(db,
    `SELECT i.id,i.number,i.kind,i.status,COALESCE(i.gross_total,0)::text gross_total,i.currency FROM invoices i
     WHERE i.order_id=$1 AND i.legal_entity_id=$2 AND i.kind NOT IN('correction','credit') AND i.status NOT IN('deleted','cancelled')
      AND (i.issued_at IS NULL OR i.gross_total>(SELECT COALESCE(sum(abs(x.gross_total)),0) FROM invoices x WHERE x.corrects_invoice_id=i.id AND x.issued_at IS NOT NULL))
     ORDER BY i.created_at,i.id`,[order.id,ctx.legalEntityId]);
  return {order,lines:scope,changes,billed};
}
