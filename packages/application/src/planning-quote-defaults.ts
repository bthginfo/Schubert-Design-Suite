import {z} from 'zod';
import {GERMAN,one,rows,type DbClient} from '@schubert/db';
import {assertVersion,dec,requireRule} from '@schubert/domain';
import {register} from './core.js';
import type {QuoteServices,QuoteServiceRule} from './planning-quote-lines.js';

/** Own services that can stand for delivery or installation; goods and raw material never do. */
export const quoteServiceKinds=['service','transport','flat_rate','subcontract','machine'];
const rule=z.object({enabled:z.boolean(),product_id:z.uuid().nullable(),basis:z.enum(['fixed','piece','area']),quantity:z.string().regex(/^\d{1,9}(\.\d{1,3})?$/)}).strict();
const input=z.object({waste_percent:z.string().regex(/^\d{1,3}(\.\d{1,2})?$/).nullable(),delivery:rule,assembly:rule}).strict();

export async function planningQuoteDefaults(db:DbClient,legalEntityId:string):Promise<QuoteServices&{version?:number}>{
 const row=await one<any>(db,'SELECT version,waste_percent::text,delivery_enabled,delivery_product_id,delivery_basis,delivery_quantity::text,assembly_enabled,assembly_product_id,assembly_basis,assembly_quantity::text FROM planning_quote_defaults WHERE legal_entity_id=$1',[legalEntityId]);
 const read=(key:'delivery'|'assembly'):QuoteServiceRule=>row?{enabled:row[key+'_enabled'],product_id:row[key+'_product_id'],basis:row[key+'_basis'],quantity:dec(row[key+'_quantity']).toFixed()}:{enabled:true,product_id:null,basis:'fixed',quantity:'1'};
 return{...(row?{version:row.version}:{}),waste_percent:row?.waste_percent?dec(row.waste_percent).toFixed():null,delivery:read('delivery'),assembly:read('assembly')};
}
/** Choice for the settings page, with the number of prices that are approved and valid today. */
export const quoteServiceOptions=(db:DbClient)=>rows<{id:string;name:string;unit:string|null;prices:number}>(db,`SELECT p.id,p.name,p.unit,(SELECT count(*)::int FROM sales_price_versions v WHERE v.product_id=p.id AND v.status='approved' AND v.approved_at IS NOT NULL AND v.valid_from<=(now() AT TIME ZONE 'Europe/Berlin')::date AND(v.valid_until IS NULL OR v.valid_until>=(now() AT TIME ZONE 'Europe/Berlin')::date)) prices
 FROM products p WHERE p.kind=ANY($1::text[]) AND p.active IS DISTINCT FROM false AND p.status NOT IN('deleted','archived','inactive') ORDER BY p.name ${GERMAN} LIMIT 500`,[quoteServiceKinds]);

register('settings.planning_quote.update','admin',async r=>{
 const p=input.parse(r.payload),waste=p.waste_percent&&dec(p.waste_percent).gt(0)?p.waste_percent:null;
 requireRule(!waste||dec(waste).lte(100),'QUOTE_WASTE','Der Verschnitt liegt zwischen 0 und 100 Prozent.');
 for(const item of [p.delivery,p.assembly])requireRule(dec(item.quantity).gt(0),'QUOTE_SERVICE_QUANTITY','Die übliche Menge muss größer als null sein.');
 const ids=[...new Set([p.delivery.product_id,p.assembly.product_id].filter((id):id is string=>!!id))];
 if(ids.length){const found=await rows(r.db,"SELECT id FROM products WHERE id=ANY($1::uuid[]) AND legal_entity_id=$2 AND kind=ANY($3::text[]) AND active IS DISTINCT FROM false AND status NOT IN('deleted','archived','inactive')",[ids,r.ctx.legalEntityId,quoteServiceKinds]);requireRule(found.length===ids.length,'QUOTE_SERVICE_PRODUCT','Bitte eine eigene, aktive Leistung auswählen.');}
 await r.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[r.ctx.legalEntityId+':planning-quote-defaults']);
 const previous=await one<any>(r.db,'SELECT id,version FROM planning_quote_defaults WHERE legal_entity_id=$1 FOR UPDATE',[r.ctx.legalEntityId]);
 // Two people opening the empty settings at the same time must not overwrite each other either.
 if(previous)assertVersion(previous.version,r.command.expectedVersion);
 const fields={waste_percent:waste,...Object.fromEntries((['delivery','assembly'] as const).flatMap(key=>(['enabled','product_id','basis','quantity'] as const).map(name=>[`${key}_${name}`,p[key][name]])))};
 return previous?r.update('planning_quote_defaults',previous.id,fields,previous.version):r.insert('planning_quote_defaults',fields);
});
