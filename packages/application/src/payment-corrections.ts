import {z} from 'zod';
import type {ActorContext} from '@schubert/contracts';
import {one,rows,type DbClient} from '@schubert/db';
import {assertVersion,dec,money,requireRule} from '@schubert/domain';
import {getRecord,register,type Runtime} from './core.js';
import {berlinDay} from './business-day.js';

/** What a payment is used for: allocations that still count and the repayments it belongs to. */
export async function paymentUsed(db:DbClient,paymentId:string){
 const used=await one<{amount:string}>(db,`SELECT((SELECT COALESCE(sum(amount),0) FROM effective_payment_allocations WHERE payment_id=$1)+(SELECT COALESCE(sum(amount),0) FROM payment_returns WHERE original_payment_id=$1 OR return_payment_id=$1))::text amount`,[paymentId]);
 return dec(used!.amount);
}
async function refreshPayment(r:Runtime,payment:any){
 const used=await paymentUsed(r.db,payment.id);
 return r.update('payments',payment.id,{status:used.eq(0)?'unallocated':used.eq(payment.amount)?'allocated':'partially_allocated'},payment.version);
}
async function openPeriod(r:Runtime,on:string){
 const closed=await one(r.db,'SELECT id FROM accounting_periods WHERE locked AND starts_on<=$1::date AND ends_on>=$1::date',[on]);
 requireRule(!closed,'ACCOUNTING_PERIOD_LOCKED','Die Buchungsperiode ist gesperrt. Eine Freigabe der Kanzlei einholen.');
}
/** The booked allocation stays as it is. The reversing entry opens the document again. */
async function reverseAllocation(r:Runtime,allocation:any,reason:string){
 const receivable=allocation.target_kind==='receivable',table=receivable?'receivables':'payables',item=await getRecord(r.db,table,receivable?allocation.receivable_id:allocation.payable_id,true);
 requireRule(!item.transferred_to_id,'PAYMENT_TRANSFERRED','Diese Zahlung ist bereits in einer Schlussrechnung angerechnet. Zuerst die Schlussrechnung berichtigen, danach lässt sich die Zuordnung lösen.',409);
 await r.insert('payment_allocation_reversals',{allocation_id:allocation.id,effective_on:berlinDay(),reason,status:'confirmed'});
 const open=money(dec(item.open_amount).add(dec(allocation.amount).mul(dec(item.original_amount).lt(0)?-1:1))),status=dec(open).eq(item.original_amount)?'open':dec(open).eq(0)?'paid':'partially_paid';
 await r.update(table,item.id,{open_amount:open,status},item.version);
 await r.update(receivable?'invoices':'supplier_invoices',item.invoice_id,{payment_status:status});
}
const reasonText=z.string().trim().min(3).max(2000);
register('billing.payment.allocation.reverse','finance',async r=>{
 const payment=await getRecord(r.db,'payments',r.command.id,true);assertVersion(payment.version,r.command.expectedVersion);
 const p=z.object({allocation_id:z.uuid(),reason:reasonText}).parse(r.payload),allocation=await getRecord(r.db,'payment_allocations',p.allocation_id);
 requireRule(allocation.payment_id===payment.id,'PAYMENT_SCOPE','Diese Zuordnung gehört nicht zu dieser Zahlung.');
 requireRule(!await one(r.db,'SELECT id FROM payment_allocation_reversals WHERE allocation_id=$1',[allocation.id]),'ALLOCATION_REVERSED','Diese Zuordnung wurde bereits gelöst.',409);
 await openPeriod(r,berlinDay());await reverseAllocation(r,allocation,p.reason);return refreshPayment(r,payment);
});
/** Money that went back: a returned debit opens its invoice again, a repaid surplus only settles both payments. */
register('billing.payment.return','finance',async r=>{
 const back=await getRecord(r.db,'payments',r.command.id,true);assertVersion(back.version,r.command.expectedVersion);
 const p=z.object({original_payment_id:z.uuid(),kind:z.enum(['returned','refund']),reason:reasonText}).parse(r.payload);
 requireRule(p.original_payment_id!==back.id,'PAYMENT_RETURN_SCOPE','Zwei verschiedene Zahlungen auswählen.');let original=await getRecord(r.db,'payments',p.original_payment_id,true);
 requireRule(original.party_id===back.party_id&&original.currency===back.currency&&original.legal_entity_id===back.legal_entity_id&&original.direction!==back.direction,'PAYMENT_RETURN_SCOPE','Beide Zahlungen müssen denselben Geschäftspartner und dieselbe Währung haben und in entgegengesetzte Richtung gehen.');
 requireRule(original.booking_date<=back.booking_date,'PAYMENT_RETURN_ORDER','Die Rückzahlung kann nicht vor der ursprünglichen Zahlung gebucht sein. Die Verbindung an der späteren Zahlung herstellen.');
 await openPeriod(r,berlinDay());const free=dec(back.amount).minus(await paymentUsed(r.db,back.id));
 requireRule(free.gt(0),'PAYMENT_NOTHING_OPEN','Diese Zahlung ist bereits vollständig zugeordnet.');
 if(p.kind==='returned'){
  requireRule(free.gte(original.amount),'PAYMENT_RETURN_PARTIAL','Die Rückzahlung ist kleiner als die ursprüngliche Zahlung. Zuerst an der ursprünglichen Zahlung die betroffene Zuordnung lösen und die Zahlungen dann als Erstattung verbinden.');
  for(const allocation of await rows<any>(r.db,'SELECT * FROM effective_payment_allocations WHERE payment_id=$1 ORDER BY id',[original.id]))await reverseAllocation(r,allocation,p.reason);
 }
 const open=dec(original.amount).minus(await paymentUsed(r.db,original.id));
 requireRule(open.gt(0),'PAYMENT_RETURN_USED','Die ursprüngliche Zahlung ist noch vollständig mit Belegen verrechnet. Bei einer Rücklastschrift „Rücklastschrift“ wählen, sonst zuerst die Zuordnung lösen.');
 await r.insert('payment_returns',{original_payment_id:original.id,return_payment_id:back.id,kind:p.kind,amount:money(open.lt(free)?open:free),reason:p.reason,status:'confirmed'});
 await refreshPayment(r,original);return refreshPayment(r,back);
});
/** Where the money of one payment went, or which payments settled one open item. */
export async function paymentUses(db:DbClient,ctx:ActorContext,slug:string,record:any){
 const column=({payments:'payment_id',receivables:'receivable_id',payables:'payable_id'} as Record<string,string>)[slug];if(!column||!ctx.permissions.includes('finance'))return null;
 const allocations=await rows<any>(db,`SELECT a.id,a.amount::text,a.created_at,a.target_kind,COALESCE(a.receivable_id,a.payable_id) target_id,p.id payment_id,p.number payment_number,p.booking_date,p.direction,COALESCE(i.number,s.number,s.supplier_number) document_number,x.reason reversed_reason,x.effective_on reversed_on,(o.transferred_to_id IS NOT NULL) transferred
  FROM payment_allocations a JOIN payments p ON p.id=a.payment_id LEFT JOIN receivables o ON o.id=a.receivable_id LEFT JOIN invoices i ON i.id=o.invoice_id LEFT JOIN payables y ON y.id=a.payable_id LEFT JOIN supplier_invoices s ON s.id=y.invoice_id LEFT JOIN payment_allocation_reversals x ON x.allocation_id=a.id
  WHERE a.${column}=$1 AND a.legal_entity_id=$2 ORDER BY a.created_at,a.id LIMIT 200`,[record.id,ctx.legalEntityId]);
 if(slug!=='payments')return{allocations,returns:[],counterparts:[],free:null};
 const returns=await rows<any>(db,`SELECT t.id,t.kind,t.amount::text,t.reason,t.created_at,o.id payment_id,o.number payment_number,o.booking_date,(t.return_payment_id=$1) is_return FROM payment_returns t JOIN payments o ON o.id=CASE WHEN t.return_payment_id=$1 THEN t.original_payment_id ELSE t.return_payment_id END WHERE $1 IN(t.original_payment_id,t.return_payment_id) AND t.legal_entity_id=$2 ORDER BY t.created_at,t.id LIMIT 100`,[record.id,ctx.legalEntityId]);
 const free=dec(record.amount).minus(await paymentUsed(db,record.id));
 // Offered are earlier payments of the same partner in the other direction that are not already fully returned.
 const counterparts=free.gt(0)?await rows<any>(db,`SELECT p.id,p.number,p.amount::text,p.booking_date,p.reference,p.status,(p.amount=$5::numeric) same_amount FROM payments p WHERE p.party_id=$1 AND p.currency=$2 AND p.direction<>$3 AND p.booking_date<=$4::date AND p.legal_entity_id=$6
  AND p.amount>(SELECT COALESCE(sum(amount),0) FROM payment_returns WHERE original_payment_id=p.id OR return_payment_id=p.id) ORDER BY(p.amount=$5::numeric) DESC,p.booking_date DESC,p.id LIMIT 6`,[record.party_id,record.currency,record.direction,record.booking_date,record.amount,ctx.legalEntityId]):[];
 return{allocations,returns,counterparts,free:money(free)};
}
