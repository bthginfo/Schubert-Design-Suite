import {z} from 'zod';
import {designSnapshotSchema,type ActorContext} from '@schubert/contracts';
import {one,rows,type DbClient} from '@schubert/db';
import {requireRule} from '@schubert/domain';
import {assertOrderScope} from './core.js';
import {planningQuoteDefaults} from './planning-quote-defaults.js';
import {quoteLinesFromPlan,quoteServiceLines,type QuotePrice,type QuoteProduct} from './planning-quote-lines.js';

const uuids=(values:(string|null|undefined)[])=>[...new Set(values)].filter((value):value is string=>z.uuid().safeParse(value).success);
/** Positions of one saved plan state with today's names, prices and company rules. */
export async function planQuoteLines(db:DbClient,ctx:ActorContext,raw:unknown){
 const snapshot=designSnapshotSchema.parse(raw),layers=(element:any)=>[...(element.layers??[]),...(element.floorLayers??[])];
 const stoneIds=uuids(snapshot.elements.flatMap((element:any)=>[element.materialSpecVersionId,...layers(element).map(layer=>layer.materialSpecVersionId)])),productIds=uuids(snapshot.elements.map((element:any)=>element.kind==='catalog_object'?element.productVariantVersionId:null));
 const stones=stoneIds.length?await rows<any>(db,'SELECT v.id,COALESCE(v.name,m.name) name,v.density_kg_m3,v.properties FROM material_spec_versions v JOIN material_specs m ON m.id=v.material_spec_id WHERE v.id=ANY($1::uuid[])',[stoneIds]):[];
 const found=productIds.length?await rows<QuoteProduct&{id:string}>(db,`SELECT v.id,p.id product_id,COALESCE(p.name,v.name) name,m.name manufacturer,v.manufacturer_sku article,v.width_mm::text width,v.depth_mm::text depth,v.height_mm::text height
  FROM product_variant_versions v JOIN product_variants pv ON pv.id=v.product_variant_id JOIN products p ON p.id=pv.product_id LEFT JOIN manufacturers m ON m.id=p.manufacturer_id WHERE v.id=ANY($1::uuid[]) AND p.active IS DISTINCT FROM false`,[productIds]):[];
 const defaults=await planningQuoteDefaults(db,ctx.legalEntityId),serviceIds=uuids([defaults.delivery,defaults.assembly].map(rule=>rule.enabled?rule.product_id:null));
 const services=serviceIds.length?await rows<{id:string;name:string;description:string|null;unit:string|null}>(db,"SELECT id,name,description,unit FROM products WHERE id=ANY($1::uuid[]) AND active IS DISTINCT FROM false AND status NOT IN('deleted','archived','inactive')",[serviceIds]):[];
 const pricedIds=[...new Set([...found.map(item=>item.product_id),...services.map(item=>item.id)])];
 // The same conditions as the price selection inside a position: confirmed, valid today and not replaced.
 const prices=pricedIds.length?await rows<QuotePrice>(db,`SELECT p.id,p.product_id,p.amount::text,p.currency,p.basis_quantity::text,p.unit,p.tax_rate::text,p.min_quantity::text FROM sales_price_versions p JOIN products product ON product.id=p.product_id,(SELECT(now() AT TIME ZONE 'Europe/Berlin')::date AS day) AS today
  WHERE p.product_id=ANY($1::uuid[]) AND p.status='approved' AND p.approved_at IS NOT NULL AND product.active AND product.status NOT IN('deleted','archived','inactive') AND p.valid_from<=today.day AND(p.valid_until IS NULL OR p.valid_until>=today.day)
   AND NOT EXISTS(SELECT 1 FROM sales_price_versions successor WHERE successor.previous_version_id=p.id AND successor.status='approved' AND successor.approved_at IS NOT NULL AND successor.valid_from<=today.day)`,[pricedIds]):[];
 const planned=quoteLinesFromPlan(snapshot,Object.fromEntries(stones.map(stone=>[stone.id,stone])),Object.fromEntries(found.map(item=>[item.id,item])),prices,'EUR',defaults.waste_percent).slice(0,490),extra=quoteServiceLines(planned,defaults,Object.fromEntries(services.map(item=>[item.id,item])),prices,'EUR'),lines=[...planned,...extra.lines];
 return{planned,extra,lines,defaults};
}
/** Editable start values for a quote from one saved plan state. Nothing is written here; saving uses the normal authorized quote command. */
export async function planningQuoteContext(db:DbClient,ctx:ActorContext,url:URL){
 const id=url.searchParams.get('planning_revision_id');if(!id)return null;
 requireRule(z.uuid().safeParse(id).success,'PLANNING_SOURCE','Bitte einen gespeicherten Planstand als Quelle auswählen.',400);
 requireRule(ctx.permissions.includes('sales')&&ctx.permissions.includes('planning'),'FORBIDDEN','Für ein Angebot aus einer Planung benötigen Sie Zugriff auf die Planung und die Angebotsbearbeitung.',403);
 const settings=await rows<{module:string}>(db,"SELECT module FROM module_settings WHERE module IN('planning','sales') AND NOT enabled");
 requireRule(!settings.length,'MODULE_DISABLED','Planungen oder Angebote sind derzeit nicht freigegeben.',403);
 const plan=await one<{snapshot:unknown;revision_number:number;created_at:Date;variant_id:string;variant_name:string|null;variants:number;project_id:string;project_name:string|null;order_id:string|null;inquiry_id:string|null;customer_id:string|null;customer_name:string|null}>(db,
  `SELECT r.snapshot,r.revision_number,r.created_at,v.id variant_id,v.name variant_name,(SELECT count(*)::int FROM design_variants x WHERE x.planning_project_id=p.id) variants,p.id project_id,p.name project_name,p.order_id,p.inquiry_id,c.id customer_id,c.name customer_name
   FROM design_revisions r JOIN design_variants v ON v.id=r.variant_id JOIN planning_projects p ON p.id=v.planning_project_id
   LEFT JOIN orders o ON o.id=p.order_id LEFT JOIN sites s ON s.id=p.site_id LEFT JOIN grave_plots g ON g.id=p.grave_plot_id
   LEFT JOIN parties c ON c.id=COALESCE(o.customer_id,s.customer_id,g.customer_id,p.customer_id) AND c.is_customer AND c.active IS DISTINCT FROM false AND c.status NOT IN('erased','deleted','archived','inactive') AND (c.legal_entity_id=$2 OR c.legal_entity_id IS NULL)
   WHERE r.id=$1 AND p.legal_entity_id=$2 AND p.status<>'deleted'`,[id,ctx.legalEntityId]);
 requireRule(plan,'NOT_FOUND','Dieser Planstand ist nicht verfügbar. Öffnen Sie die Planung und erstellen Sie das Angebot dort erneut.',404);
 if(plan.order_id)await assertOrderScope(db,ctx,plan.order_id);
 const proposed=url.searchParams.get('customer_id');requireRule(!proposed||!plan.customer_id||proposed.toLowerCase()===plan.customer_id,'SOURCE_CUSTOMER_SCOPE','Die Planung gehört zu einem anderen Kunden. Erstellen Sie das Angebot direkt aus der richtigen Planung.',422);
 const {planned,extra,lines,defaults}=await planQuoteLines(db,ctx,plan.snapshot);
 const title=plan.project_name||'Planung',href=`/studio/${plan.project_id}?variant=${plan.variant_id}`,state=`Revision ${plan.revision_number}${plan.variants>1&&plan.variant_name?', '+plan.variant_name:''}`;
 return{values:{...(plan.customer_id?{customer_id:plan.customer_id}:{}),title,notes:`Quelle: Planung ${title}, ${state}\n${href}`},customer:plan.customer_id?{id:plan.customer_id,name:plan.customer_name}:null,
  source:{kind:'planning' as const,id,project_id:plan.project_id,title,number:null,state,href,truncated:false,lines,services:extra.lines.map(line=>line.service!),skipped:extra.skipped,waste:planned.some(line=>line.plannedM2)?{percent:defaults.waste_percent}:null,priced:lines.filter(line=>line.price_version_id).length}};
}
