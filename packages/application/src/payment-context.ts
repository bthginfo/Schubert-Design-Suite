import type {ActorContext} from '@schubert/contracts';
import {one,type DbClient} from '@schubert/db';
import {dec,money} from '@schubert/domain';

const uuid=(value:string|null)=>value&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)?value:null;
const allowed=(ctx:ActorContext)=>ctx.permissions.includes('finance');

/** Start values for a reminder that begins at an overdue invoice. Two weeks are a proposal; the person decides the date and saves. */
export async function reminderContext(db:DbClient,ctx:ActorContext,url:URL){
  const id=uuid(url.searchParams.get('receivable_id'));if(!allowed(ctx)||!id)return null;
  const item=await one<{id:string;name:string;next_due_date:string}>(db,`SELECT o.id,concat_ws(' · ',i.number,p.name,'offen '||replace(o.open_amount::text,'.',',')||' '||o.currency) name,((now() AT TIME ZONE 'Europe/Berlin')::date+14)::text next_due_date FROM receivables o JOIN invoices i ON i.id=o.invoice_id JOIN parties p ON p.id=o.party_id WHERE o.id=$1 AND o.legal_entity_id=$2 AND o.open_amount>0 AND NOT COALESCE(o.disputed,false) AND o.transferred_to_id IS NULL`,[id,ctx.legalEntityId]);
  return item?{lookup:{id:item.id,name:item.name},values:{receivable_id:item.id,next_due_date:item.next_due_date}}:null;
}
/** The running reminder of an open item, or whether one can start now. */
export async function reminderState(db:DbClient,receivableId:string){
  return one<{case_id:string|null;overdue:boolean}>(db,`SELECT(SELECT c.id FROM dunning_cases c WHERE c.receivable_id=r.id AND c.status<>'closed' ORDER BY c.created_at DESC LIMIT 1) case_id,(r.open_amount>0 AND NOT COALESCE(r.disputed,false) AND r.transferred_to_id IS NULL AND r.due_date<(now() AT TIME ZONE 'Europe/Berlin')::date) overdue FROM receivables r WHERE r.id=$1`,[receivableId]);
}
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
