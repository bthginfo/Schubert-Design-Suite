import type {ActorContext} from '@schubert/contracts';
import {rows,type DbClient} from '@schubert/db';
import {dec} from '@schubert/domain';

/** What still fits onto one measured slab; null for goods that are only counted. Mirrors the receipt rule in inventory.ts. */
export const slabRoomSql="CASE WHEN kind IN('slab','remnant') AND width_mm IS NOT NULL AND height_mm IS NOT NULL AND unit IN('m2','piece') THEN GREATEST(CASE unit WHEN 'piece' THEN 1 ELSE width_mm*height_mm/1000000 END-quantity,0) END";
const awaited="status IN('approved','sent','supplier_confirmed','partially_received')";

/** Released orders whose goods are due within a week or overdue, earliest first. A date the supplier confirmed counts before the wish. No prices. */
export async function expectedDeliveries(db:DbClient,ctx:ActorContext){
 const found=await rows<any>(db,`SELECT o.id,o.number,o.title,o.status,s.name supplier_name,to_char(o.expected,'YYYY-MM-DD') expected_on,o.confirmed_delivery_date IS NOT NULL confirmed,count(*) OVER()::int total
  FROM (SELECT *,COALESCE(confirmed_delivery_date,delivery_date) expected FROM purchase_orders WHERE legal_entity_id=$1 AND ${awaited}) o LEFT JOIN parties s ON s.id=o.supplier_id
  WHERE o.expected<=(now() AT TIME ZONE 'Europe/Berlin')::date+7 ORDER BY o.expected,o.created_at LIMIT 6`,[ctx.legalEntityId]);
 return {items:found.map(({total:_,...item})=>item),total:found[0]?.total??0};
}
/** Adds to every open line what is still missing and, when exactly one fits, the stock item to book it into. */
export async function goodsProposals(db:DbClient,ctx:ActorContext,order:any,lines:any[]){
 const open=lines.filter(line=>line.product_id&&(line.line_type??'item')==='item'&&(!line.optional||line.selected));if(!open.length)return;
 const items=await rows<any>(db,`SELECT id,product_id,unit,(${slabRoomSql})::text room FROM stock_items WHERE (legal_entity_id=$1 OR legal_entity_id IS NULL) AND product_id=ANY($2::uuid[]) AND status NOT IN('deleted','archived','blocked') AND COALESCE(currency,'EUR')=$3 AND (${slabRoomSql}) IS DISTINCT FROM 0`,[ctx.legalEntityId,[...new Set(open.map(line=>line.product_id))],order.currency??'EUR']);
 for(const line of open){
  const missing=dec(line.quantity).minus(line.received_quantity??0),fitting=items.filter(item=>item.product_id===line.product_id&&item.unit===line.unit);
  line.open_quantity=missing.gt(0)?missing.toString():'0';line.stock_item_id=null;
  if(missing.gt(0)&&fitting.length===1){const [item]=fitting;line.stock_item_id=item.id;line.proposed_quantity=(item.room!==null&&missing.gt(item.room)?dec(item.room):missing).toString();}
 }
}
