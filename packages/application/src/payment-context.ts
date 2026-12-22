import type {ActorContext} from '@schubert/contracts';
import {one,type DbClient} from '@schubert/db';
import {dec,money} from '@schubert/domain';

const uuid=(value:string|null)=>value&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)?value:null;
const allowed=(ctx:ActorContext)=>ctx.permissions.includes('finance');

/** Start values for a payment that begins at an open document. The person still enters the actual booking date and saves. */
export async function openItemPaymentContext(db:DbClient,ctx:ActorContext,url:URL){
  if(!allowed(ctx))return null;
  for(const [table,documents] of [['receivables','invoices'],['payables','supplier_invoices']] as const){
    const id=uuid(url.searchParams.get(table==='receivables'?'receivable_id':'payable_id'));if(!id)continue;
    const item=await one<{party_id:string;open_amount:string;currency:string;number:string|null}>(db,`SELECT o.party_id,o.open_amount::text,o.currency,i.number FROM ${table} o JOIN ${documents} i ON i.id=o.invoice_id WHERE o.id=$1 AND o.legal_entity_id=$2 AND o.open_amount<>0 AND o.transferred_to_id IS NULL`,[id,ctx.legalEntityId]);
    if(!item)return null;
    // A credit balance flows in the opposite direction.
    const incoming=(table==='receivables')===dec(item.open_amount).gt(0);
    return{party_id:item.party_id,direction:incoming?'incoming':'outgoing',amount:money(dec(item.open_amount).abs()),currency:item.currency,reference:item.number??''};
  }
  return null;
}
