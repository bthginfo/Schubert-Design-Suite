import {GERMAN,rows,type DbClient} from '@schubert/db';
import type {ActorContext} from '@schubert/contracts';
import {documentReadPredicate} from './document-access.js';

export type StoreReservation={order_id:string;order_number:string|null;order_title:string|null;quantity:string};
export type StoreItem={
 id:string;version:number;number:string|null;name:string;kind:string|null;status:string;
 quantity:string;reserved_quantity:string;unit:string|null;currency:string;
 width_mm:string|null;height_mm:string|null;thickness_mm:string|null;grain_direction:string|null;
 lot_number:string|null;defects:string|null;product_name:string|null;surface:string|null;location_id:string|null;location_name:string|null;
 /** Straightened photograph of this very slab, taken in the suite. Everything else is a sample of the kind of stone. */
 photo_version_id:string|null;
 reservations:StoreReservation[]|null;
};
export type SlabStore={items:StoreItem[];total:number;used:number};

export const SLAB_STORE_LIMIT=400;

/**
 * Everything that stands in the store, for the drawn racks. A list page only knows its first rows, but the question
 * „is there a slab large enough“ needs all of them at once. Read only, without costs, and with the filters of the list.
 * `where` and `params` come from the list query on stock_items.
 */
export async function slabStore(db:DbClient,ctx:ActorContext,where:string,params:unknown[]):Promise<SlabStore>{
 const documents=ctx.permissions.includes('documents')||ctx.permissions.includes('documents.read');
 const found=await rows<StoreItem&{store_total:number}>(db,`WITH chosen AS(
   SELECT stock_items.*,count(*) OVER()::int store_total FROM stock_items WHERE ${where} AND quantity>0
   ORDER BY (kind IS DISTINCT FROM 'quantity') DESC,COALESCE(name,title,number) ${GERMAN},id LIMIT ${SLAB_STORE_LIMIT}
  )
  SELECT s.id,s.version,s.number,COALESCE(nullif(trim(s.name),''),nullif(trim(s.title),''),s.number,'Ohne Bezeichnung') AS name,s.kind,s.status,
   s.quantity::text,s.reserved_quantity::text,s.unit,trim(s.currency) currency,s.width_mm::text,s.height_mm::text,s.thickness_mm::text,s.grain_direction::text,
   nullif(trim(s.lot_number),'') lot_number,nullif(trim(s.defects),'') defects,p.name product_name,nullif(trim(p.surface),'') surface,s.location_id,l.name location_name,s.store_total,
   photo.version_id photo_version_id,held.reservations
  FROM chosen s LEFT JOIN products p ON p.id=s.product_id LEFT JOIN stock_locations l ON l.id=s.location_id
  LEFT JOIN LATERAL(SELECT d.current_version_id version_id FROM documents d WHERE ${documents?'TRUE':'FALSE'} AND d.entity_type='stock' AND d.entity_id=s.id AND d.status='available' AND d.archived IS NOT TRUE
   AND d.mime_type='image/jpeg' AND d.original_name ~ '^Platte .* [0-9,]+ x [0-9,]+ mm\\.jpg$' AND ${documentReadPredicate(ctx,'d')} ORDER BY d.created_at DESC,d.id LIMIT 1) photo ON TRUE
  LEFT JOIN LATERAL(SELECT jsonb_agg(jsonb_build_object('order_id',r.order_id,'order_number',o.number,'order_title',o.title,'quantity',r.quantity::text) ORDER BY r.created_at) reservations
   FROM stock_reservations r LEFT JOIN orders o ON o.id=r.order_id WHERE r.stock_item_id=s.id AND r.status='active') held ON TRUE
  ORDER BY (s.kind IS DISTINCT FROM 'quantity') DESC,s.name ${GERMAN},s.id`,params);
 const used=await rows<{used:number}>(db,`SELECT count(*)::int used FROM stock_items WHERE ${where} AND quantity<=0`,params);
 return {items:found.map(({store_total,...item})=>item),total:found[0]?.store_total??0,used:used[0]?.used??0};
}
