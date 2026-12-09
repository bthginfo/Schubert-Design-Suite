import type {ActorContext} from '@schubert/contracts';
import {parse} from 'csv-parse/sync';
import {canonicalMapping,decodeText,detectDelimiter,importFieldsFor,importFieldLabel,missingLegacyIdMessage,normalizeAmount,normalizeCurrency,normalizeGermanDate,normalizeUnit} from '@schubert/contracts';
import {withTenant,rows,insertMany,update} from '@schubert/db';
import {dec,requireRule} from '@schubert/domain';
import {getRecord,hash,baseData} from './core.js';
import {importKind,importKinds} from './migration.js';
const units=new Set(['piece','mm','m','m2','m3','kg','h','day','package']);
const present=(value:unknown)=>value!==undefined&&value!==null&&String(value).trim()!=='';
const parsed=(mapping:unknown):any=>typeof mapping==='string'?JSON.parse(mapping||'{}'):mapping??{};
/** CSV/text exports as rows: UTF-8 or Windows-1252, separated by semicolon, comma or tab; column titles are trimmed. */
export function readDelimitedTable(bytes:Uint8Array):Record<string,string>[]{const{text}=decodeText(bytes);return parse(text,{columns:(header:string[])=>header.map(name=>String(name).trim()),bom:true,skip_empty_lines:true,delimiter:detectDelimiter(text),max_record_size:200000,to:5001});}
/** Stored mapping as {Zielfeld: Quellspalte}; mappings saved by the earlier editor ({Quellspalte: Zielfeld}) are recognised by the file's real headers. */
export function importMappingFields(mapping:unknown,raw:Record<string,unknown>[],kind?:string):Record<string,string>{
 const value=parsed(mapping),headers=[...new Set(raw.slice(0,20).flatMap(row=>Object.keys(row??{})))];return canonicalMapping(value.fields??value,{headers,kind});
}
/** Applies the confirmed column mapping to the source rows. Without a mapping the source columns are kept as they are. */
export function mapImportRows(raw:Record<string,any>[],mapping:unknown,kind?:string){
 const fields=importMappingFields(mapping,raw,kind),keys=Object.entries(fields).filter(([key])=>!['record_path','entity_type'].includes(key));
 return{fields,rows:raw.map(source=>{const data:Record<string,any>={};if(keys.length){for(const [key,path] of keys)data[key]=source[path]??path.split('.').reduce((object:any,part)=>object&&Object.prototype.hasOwnProperty.call(object,part)?object[part]:undefined,source);}else Object.assign(data,source);return{source,data};})};
}
const alternatives:Record<string,string[]>={customer_legacy_id:['customer_id','party_id'],issued_at:['invoice_date'],title:['name']};
/**
 * Checks one staged row and brings German dates, amounts and units into the stored form.
 * Every finding is one plain sentence that names the row, so the office can correct the source or the row.
 */
export function reviewImportRow(kind:string,input:Record<string,any>,rowNumber:number,sourceSystem?:string,knownLegacyId?:string|null){
 const data={...input},errors:string[]=[],row='Zeile '+rowNumber+': ',fields=importFieldsFor(kind),label=(key:string)=>importFieldLabel(key,kind);
 if(!importKinds.includes(kind as any)){errors.push(row+'Diese Art von Daten kann hier nicht übernommen werden.');return{data,errors,legacyId:null};}
 const legacy=present(data.legacy_id)?String(data.legacy_id):present(data.id)?String(data.id):knownLegacyId??null;if(!legacy)errors.push(missingLegacyIdMessage(rowNumber,sourceSystem));
 for(const field of [...fields,...(kind==='invoices'?[{key:'invoice_date',label:'Rechnungsdatum',type:'date' as const}]:[])]){
  const value=data[field.key];if(!present(value))continue;
  if(field.type==='date'){if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}/.test(value)&&normalizeGermanDate(value))continue;const date=normalizeGermanDate(value);if(date)data[field.key]=date;else errors.push(row+`Das Datum „${String(value)}“ bei „${field.label}“ ist nicht lesbar. Bitte als 31.12.2025 angeben.`);}
  else if(field.type==='amount'){const amount=normalizeAmount(value);if(amount.ok){data[field.key]=amount.value;if(amount.currency&&!present(data.currency)&&fields.some(f=>f.key==='currency'))data.currency=amount.currency;}else errors.push(row+(amount.reason==='ambiguous'?`Der Betrag „${String(value)}“ bei „${field.label}“ ist nicht eindeutig. Bitte mit Komma angeben, zum Beispiel 1.234,00.`:`Der Betrag „${String(value)}“ bei „${field.label}“ ist keine lesbare Zahl.`));}
  else if(field.type==='unit')data[field.key]=normalizeUnit(value);
  else if(field.type==='currency')data[field.key]=normalizeCurrency(value);
 }
 for(const field of fields){if(!field.required||field.key==='legacy_id'||field.key==='unit')continue;if(![field.key,...(alternatives[field.key]??[])].some(key=>present(data[key])))errors.push(row+`„${field.label}“ fehlt.`);}
 if(present(data.email)&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(data.email).trim()))errors.push(row+`Die E-Mail-Adresse „${String(data.email)}“ ist nicht gültig. Bitte berichtigen oder leer lassen.`);
 if(kind==='products'&&!units.has(String(data.unit??'')))errors.push(row+(present(data.unit)?`Die Einheit „${String(data.unit)}“ ist unbekannt.`:'Die Einheit fehlt.')+' Möglich sind Stück, mm, m, m², m³, kg, Stunde, Tag und Pauschale.');
 return{data,errors,legacyId:legacy};
}
export async function stageImportRows(ctx:ActorContext,job:any,batch:any,table:string,raw:any[],sourceHash:string){
 const mapping:any=parsed(job.payload.mapping??batch.mapping),{fields,rows:mapped}=mapImportRows(raw,mapping,table==='price_import_batches'?'prices':importKind(mapping.entity_type??batch.import_kind??'customers'));
 return withTenant(ctx,async db=>{
  const live=await getRecord(db,'job_runs',job.id,true);requireRule(live.status==='running'&&String(live.fencing_token)===String(job.fencing_token)&&new Date(live.lease_until)>new Date(),'STALE_JOB_FENCE','Ein neuer Versuch hat dieses Staging übernommen.',409);
  const current=await getRecord(db,table,batch.id,true);requireRule(current.status==='processing','IMPORT_STATE','Prüfkorb wurde inzwischen geändert.');const childTable=table==='price_import_batches'?'price_import_rows':'staging_records';
  await db.query(`DELETE FROM ${childTable} WHERE batch_id=$1 AND status NOT IN('approved','committed','duplicate')`,[batch.id]);
  const skuList=[...new Set(mapped.map(x=>x.data.sku).filter(Boolean).map(String))];
  const products=table==='price_import_batches'?await rows<any>(db,'SELECT id,sku FROM products WHERE sku=ANY($1::text[])',[skuList]):[],oldPrices=products.length?await rows<any>(db,'SELECT product_id,amount,basis_quantity,unit,currency FROM supplier_price_versions WHERE supplier_id=$1 AND product_id=ANY($2::uuid[]) AND active',[batch.supplier_id,products.map(x=>x.id)]):[];
  const result=mapped.map(({source,data},index)=>{
   const errors:string[]=[],base={...baseData(ctx),batch_id:batch.id,row_number:index+2};
   if(table==='price_import_batches'){
    let amount=null,basis=null;const price=normalizeAmount(data.amount??data.price);try{requireRule(price.ok,'PRICE','Preis prüfen.');amount=dec(price.value).toString();requireRule(dec(amount).gte(0),'PRICE','Preis prüfen.');}catch{errors.push(!price.ok&&price.reason==='ambiguous'?`Der Preis „${String(data.amount??data.price)}“ ist nicht eindeutig. Bitte mit Komma angeben, zum Beispiel 1.234,00.`:'Preis fehlt oder ist ungültig.');}
    try{const quantity=normalizeAmount(data.basis_quantity);requireRule(quantity.ok,'PRICE_BASIS','Preisbasismenge fehlt.');basis=dec(quantity.value).toString();requireRule(dec(basis).gt(0),'PRICE_BASIS','Positive Preisbasismenge angeben.');}catch{errors.push('Preisbasismenge aus der Quelle bestätigen; zum Beispiel 1 Stück oder 1000 mm.');}
    const currency=normalizeCurrency(present(data.currency)?data.currency:price.ok&&price.currency?price.currency:'').trim().toUpperCase(),unit=normalizeUnit(data.unit);if(!/^[A-Z]{3}$/.test(currency))errors.push('Währung aus Quelle bestätigen.');if(!units.has(unit))errors.push('Quelleneinheit eindeutig zuordnen.');const matches=products.filter(x=>x.sku===String(data.sku)),product=matches.length===1?matches[0]:null;if(!product)errors.push(matches.length?'Artikelnummer ist mehrdeutig; exakte Variante zuordnen.':'Exakte Artikelvariante zuordnen.');
    const prior=oldPrices.filter(x=>x.product_id===product?.id&&x.currency===currency&&x.unit===unit);if(prior.length>1)errors.push('Mehrere aktive Preisstände müssen vor dem Import geklärt werden.');
    return{...base,product_id:product?.id??null,sku:data.sku?String(data.sku):null,description:String(data.description??data.name??''),amount,basis_quantity:basis,unit:unit||null,currency:currency||null,previous_amount:prior[0]?.amount??null,source_locator:'Zeile '+(index+2),errors,raw:source,status:errors.length?'needs_review':'matched'};
   }
   const kind=importKind(data.entity_type??mapping.entity_type??batch.import_kind??'customers'),review=reviewImportRow(kind,data,index+2,batch.source_system);
   return{...base,entity_type:kind,legacy_id:review.legacyId,data:review.data,errors:review.errors,status:review.errors.length?'needs_review':'matched'};
  });
  await insertMany(db,childTable,result);await update(db,table,batch.id,{status:'needs_review',...(table==='import_batches'?{checkpoint:raw.length,content_hash:sourceHash,mapping:mapping.fields?{...mapping,fields}:fields,validation_report:{rows:raw.length,needsReview:result.filter(row=>row.errors.length).length,sourceHash,mappingHash:hash(mapping),parserVersion:'bounded-import/1.1'}}:{})},current.version);return{batchId:batch.id,rows:raw.length};
 });
}
