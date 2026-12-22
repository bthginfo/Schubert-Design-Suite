import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {rows,one,insertMany} from '@schubert/db';
import {requireRule} from '@schubert/domain';
import {objectShapeSchema} from '@schubert/contracts';
import {D,parseMillimetres} from '@schubert/geometry';
import {register,baseData,hash,type Runtime} from './core.js';
import {publicProducts,PUBLIC_CATALOG_VERSION,type PublicProduct} from './catalog-public-data.js';

const lockCatalog=(r:Runtime)=>r.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['public-catalog:'+r.ctx.tenantId+':'+r.ctx.legalEntityId]);
async function manufacturerId(r:Runtime,name:string){
 const known=await one<{id:string}>(r.db,'SELECT id FROM manufacturers WHERE legal_entity_id=$1 AND lower(name)=lower($2) ORDER BY id LIMIT 1',[r.ctx.legalEntityId,name]);
 return known?.id??(await r.insert('manufacturers',{name,status:'active'})).id as string;
}
/** Stores built-in reference products; returns their immutable version ids by key. */
async function storeReferences(r:Runtime,pending:readonly PublicProduct[]){
 const manufacturerIds=new Map<string,string>();for(const name of new Set(pending.map(p=>p.manufacturer)))manufacturerIds.set(name,await manufacturerId(r,name));
 const base=baseData(r.ctx),products:any[]=[],variants:any[]=[],versions:any[]=[];
 for(const item of pending){
  const productId=randomUUID(),variantId=randomUUID(),versionId=randomUUID(),title=item.manufacturer+' '+item.name;
  products.push({...base,id:productId,name:title,sku:item.article,manufacturer_id:manufacturerIds.get(item.manufacturer),kind:'merchandise',unit:'piece',active:true,status:'active',description:item.notes,width_mm:item.width,depth_mm:item.depth,height_mm:item.height});
  variants.push({...base,id:variantId,product_id:productId,name:'Kataloggrundmodell '+item.article,status:'active',active_version_id:versionId});
  versions.push({...base,id:versionId,product_variant_id:variantId,name:title,manufacturer_sku:item.article,width_mm:item.width,depth_mm:item.depth,height_mm:item.height,installation_type:item.installation,source_url:item.sourceUrl,notes:item.notes,revision:1,status:'source_reference',content_hash:hash(item),approved_at:null,approved_by:null,validation_report:{kind:'manufacturer_public_reference',publicSourceKey:PUBLIC_CATALOG_VERSION+':'+item.key,sourceHash:item.sourceHash,checkedOn:item.checkedOn??'2026-10-18',displayShape:item.shape??null,locator:item.locator,catalogVersion:PUBLIC_CATALOG_VERSION,geometry:'rectangular_envelope',orderingDetailsPending:true}});
 }
 await insertMany(r.db,'products',products);await insertMany(r.db,'product_variants',variants);await insertMany(r.db,'product_variant_versions',versions);return versions;
}
/** Everything at once, or only the brands the company works with. */
register('catalog.reference.import','catalog',async r=>{
 const {manufacturer}=z.strictObject({manufacturer:z.string().trim().min(1).max(120).optional()}).parse(r.payload??{}),chosen=manufacturer?publicProducts.filter(item=>item.manufacturer===manufacturer):publicProducts;requireRule(chosen.length,'NOT_FOUND','Diese Marke ist nicht mehr hinterlegt. Bitte neu auswählen.',404);
 await lockCatalog(r);
 const known=await rows<any>(r.db,"SELECT id,validation_report->>'publicSourceKey' key FROM product_variant_versions WHERE status='source_reference'"),present=new Set(known.map(row=>row.key));
 const pending=chosen.filter(p=>!present.has(PUBLIC_CATALOG_VERSION+':'+p.key));
 if(!pending.length)return{id:known[0]?.id,version:1,added:0,total:chosen.length,command_noop:true};
 const versions=await storeReferences(r,pending);
 return{id:versions[0].id,version:1,added:versions.length,total:chosen.length,sourceVersion:PUBLIC_CATALOG_VERSION};
});
/** One tap in the studio: a found built-in reference becomes a stored, immutable product version. */
register('catalog.reference.adopt','planning',async r=>{
 const {key}=z.strictObject({key:z.string().max(120)}).parse(r.payload),item=publicProducts.find(product=>product.key===key);requireRule(item,'NOT_FOUND','Dieses Produkt ist nicht mehr in der Auswahl. Bitte erneut suchen.',404);
 await lockCatalog(r);const known=await one<any>(r.db,"SELECT id FROM product_variant_versions WHERE status='source_reference' AND validation_report->>'publicSourceKey'=$1",[PUBLIC_CATALOG_VERSION+':'+item!.key]);
 if(known)return{id:known.id,version:1,versionId:known.id,command_noop:true};const[version]=await storeReferences(r,[item!]);return{id:version.id,version:1,versionId:version.id};
});

const size=(label:string)=>z.union([z.string(),z.number()]).transform(String).transform((raw,context)=>{const value=parseMillimetres(raw);if(value===null||new D(value).lte(0)||new D(value).gt(20000)){context.addIssue({code:'custom',message:`${label} als Maß bis 20 m eingeben.`});return z.NEVER;}return value;});
export const ownProductSchema=z.strictObject({
 name:z.string().trim().min(2,'Einen Namen eingeben.').max(150),manufacturer:z.string().trim().max(120).default(''),article:z.string().trim().max(80).default(''),
 width_mm:size('Breite'),depth_mm:size('Tiefe'),height_mm:z.preprocess(value=>value===''?null:value,size('Höhe').nullable()).default(null),
 shape:objectShapeSchema.default('envelope'),source_url:z.string().trim().max(500).refine(value=>!value||/^https:\/\/[^\s]+$/.test(value)&&URL.canParse(value),'Einen vollständigen Link mit https:// eingeben oder das Feld leer lassen.').default(''),
 basis:z.enum(['datasheet','measured','estimate']).default('datasheet'),notes:z.string().trim().max(600).default(''),
});
/** Own products can be placed at once. They stay a consultation reference until a technical release creates a successor version. */
register('catalog.own_product.create','planning',async r=>{
 const p=ownProductSchema.parse(r.payload);await lockCatalog(r);
 const maker=p.manufacturer?await manufacturerId(r,p.manufacturer):null,title=(p.manufacturer&&!p.name.toLowerCase().startsWith(p.manufacturer.toLowerCase())?p.manufacturer+' ':'')+p.name,enteredOn=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date());
 const same=await one<any>(r.db,"SELECT v.id FROM product_variant_versions v JOIN product_variants pv ON pv.active_version_id=v.id JOIN products p ON p.id=pv.product_id WHERE v.legal_entity_id=$1 AND v.status='source_reference' AND lower(v.name)=lower($2) AND COALESCE(v.manufacturer_sku,'')=$3 AND v.width_mm=$4 AND v.depth_mm=$5 AND v.height_mm IS NOT DISTINCT FROM $6::numeric AND p.active IS DISTINCT FROM false AND p.status NOT IN('deleted','inactive','archived') LIMIT 1",[r.ctx.legalEntityId,title,p.article,p.width_mm,p.depth_mm,p.height_mm]);
 if(same)return{id:same.id,version:1,versionId:same.id,command_noop:true};
 const product=await r.insert('products',{name:title,sku:p.article||null,manufacturer_id:maker,kind:'merchandise',unit:'piece',active:true,status:'active',description:p.notes||null,width_mm:p.width_mm,depth_mm:p.depth_mm,height_mm:p.height_mm});
 const versionId=randomUUID(),variant=await r.insert('product_variants',{product_id:product.id,name:p.article?'Ausführung '+p.article:'Eigene Angabe',status:'active',active_version_id:versionId});
 await r.insert('product_variant_versions',{id:versionId,product_variant_id:variant.id,name:title,manufacturer_sku:p.article||null,width_mm:p.width_mm,depth_mm:p.depth_mm,height_mm:p.height_mm,source_url:p.source_url||null,notes:p.notes||null,revision:1,status:'source_reference',content_hash:hash(p),approved_at:null,approved_by:null,validation_report:{kind:'own_product_entry',publicSourceKey:'own:'+versionId,enteredBy:r.ctx.actorId,enteredOn,basis:p.basis,displayShape:p.shape==='envelope'?null:p.shape,geometry:'rectangular_envelope',orderingDetailsPending:true}});
 return{id:versionId,version:1,versionId,productId:product.id};
});
