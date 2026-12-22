import{randomUUID}from'node:crypto';
import{rows,insertMany}from'@schubert/db';
import{register,baseData,hash}from'./core.js';
import{stoneCatalog,STONE_CATALOG_VERSION,STONE_CATALOG_EARLIER,type CatalogStone}from'./stone-catalog-data.js';

const facts=(item:CatalogStone)=>({sourceCatalog:STONE_CATALOG_VERSION,sourceKey:item.key,sourceUrl:item.sourceUrl,listingUrl:item.listingUrl,sourceHash:item.sourceHash,checkedOn:item.checkedOn,supplier:item.supplier,stoneType:item.stoneType,family:item.family,origin:item.origin,
 finishes:item.finishes,thickness:item.thickness,aliases:item.aliases,frostResistant:item.frostResistant,acidResistant:item.acidResistant,visualReference:'representative',technicalApproval:false});
const summary=(item:CatalogStone)=>'Öffentliche Handelsbezeichnung · '+item.stoneType+' · '+(item.origin??'Herkunft offen');

/** Adds missing trade names and completes earlier source references. Approved or own material data is never touched. */
register('catalog.stones.import','catalog',async r=>{
 await r.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['stone-catalog:'+r.ctx.tenantId+':'+r.ctx.legalEntityId]);
 const existing=await rows<any>(r.db,"SELECT id,version,status,density_kg_m3,properties FROM material_spec_versions WHERE properties->>'sourceCatalog'=ANY($1) ORDER BY id",[[STONE_CATALOG_VERSION,...STONE_CATALOG_EARLIER]]),present=new Set(existing.map(x=>x.properties.sourceKey)),items=new Map(stoneCatalog.map(x=>[x.key,x])),pending=stoneCatalog.filter(x=>!present.has(x.key));
 const outdated=existing.filter(x=>x.status==='source_reference'&&x.properties.sourceCatalog!==STONE_CATALOG_VERSION&&items.has(x.properties.sourceKey));
 if(!pending.length&&!outdated.length)return{id:existing[0]?.id,version:1,added:0,completed:0,total:stoneCatalog.length,command_noop:true};
 for(const row of outdated){const item=items.get(row.properties.sourceKey)!;await r.update('material_spec_versions',row.id,{properties:{...row.properties,...facts(item)},density_kg_m3:row.density_kg_m3??item.densityKgM3,content_hash:hash(item)},row.version);}
 const common=baseData(r.ctx),materials:any[]=[],versions:any[]=[];
 for(const item of pending){const materialId=randomUUID(),versionId=randomUUID();materials.push({...common,id:materialId,name:item.name,status:'active',notes:summary(item)});versions.push({...common,id:versionId,material_spec_id:materialId,name:item.name+' · Katalogreferenz',revision:1,status:'source_reference',content_hash:hash(item),approved_at:null,density_kg_m3:item.densityKgM3,notes:'Quelle: '+item.sourceUrl+'. Verfügbarkeit, Plattenbild, Oberfläche, Maße und technische Eignung vor Bestellung prüfen.',properties:facts(item)});}
 if(pending.length){await insertMany(r.db,'material_specs',materials);await insertMany(r.db,'material_spec_versions',versions);}
 return{id:versions[0]?.id??outdated[0].id,version:1,added:versions.length,completed:outdated.length,total:stoneCatalog.length,sourceVersion:STONE_CATALOG_VERSION};
});
