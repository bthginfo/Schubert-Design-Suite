import type {ActorContext,ModuleDefinition} from '@schubert/contracts';
import {fieldName,isStatusKey,listColumns,moduleBySlug,statusNames,valueName} from '@schubert/contracts';
import {ident,rows,withTenant,type DbClient} from '@schubert/db';
import {requireRule} from '@schubert/domain';
import {documentReadPredicate} from './document-access.js';
import {exportRecords} from './queries.js';
import {referenceNames} from './reference-names.js';

const secretColumns=['password_hash','token_hash','snapshot'];
const headers:Record<string,string>={customer_name:'Kunde',supplier_name:'Lieferant',party_name:'Geschäftspartner',invoice_number:'Belegnummer',action:'Technischer Vorgang',aggregate_type:'Technischer Bereich',aggregate_id:'Technische Kennung',actor_id:'Kennung des Zugangs',selection_ref:'Schriftreferenz',supply_form:'Lieferform',geometry_status:'Geometriestand',rights_status:'Nutzungsrechte',value_date:'Wertstellung',booking_date:'Buchungstag',external_id:'Bankreferenz',bic:'BIC',valid_from:'Gültig ab',revision:'Version',source_revision_id:'Planungsstand',document_id:'Dokument',source_document_version_id:'Originalnachweis',manufacturer_name:'Hersteller',buyer_reference:'Käuferreferenz',blocked:'Gesperrt',disputed:'Strittig',fee:'Gebühr'};
/** Columns whose reference is not an input field of the module. */
const references:Record<string,string>={customer_id:'customers',supplier_id:'suppliers',party_id:'parties',order_id:'orders',employee_id:'team',assigned_to:'team',product_id:'products',document_id:'documents',source_document_version_id:'document-versions',source_revision_id:'design-revisions',receivable_id:'receivables',bank_account_id:'bank-accounts',actor_id:'users'};
/** Coded values that are no selection field of their module. */
const codedColumns=['kind','direction','unit','priority','cost_level','source_system','supply_form'];
const unnamed='Bezeichnung nicht verfügbar';
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const berlin=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
/** Money, quantities and calendar days stay exactly as stored; only codes, truth values and points in time become readable. */
export function exportValue(m:ModuleDefinition,key:string,value:unknown):unknown{
 if(value===null||value===undefined||value==='')return '';
 if(typeof value==='boolean')return value?'Ja':'Nein';
 if(value instanceof Date)return berlin.format(value);
 if(typeof value==='object')return JSON.stringify(value);
 if(isStatusKey(key))return statusNames[String(value)]??value;
 const field=m.fields.find(item=>item.key===key);
 if(field?.type==='select'||codedColumns.includes(key)){const name=valueName(key,value);return name!==String(value)?name:field?.options?.find(option=>option.value===value)?.label??value;}
 return value;
}
/** One list as people read it: German headings, names instead of internal references and the labels of the screen. Rights and money redaction are those of exportRecords. */
export async function exportTable(ctx:ActorContext,slug:string,url:URL){
 const m=moduleBySlug(slug);requireRule(m,'EXPORT_KIND','Exportart ist nicht verfügbar.');
 const records=await exportRecords(ctx,slug,url) as Record<string,any>[],shown=listColumns[slug]??[];
 // First what the list shows, then the remaining details; a name replaces its bare reference.
 const columns=[...new Set([...shown,...m.columns])].filter(key=>!secretColumns.includes(key)&&!shown.includes(key.replace(/_id$/,'_name'))&&!(key==='id')||shown.includes(key));
 const sourceKey=(key:string)=>['customer_name','supplier_name','party_name'].includes(key)?key.replace(/_name$/,'_id'):key;
 const referenceOf=(key:string)=>{const source=sourceKey(key);return source!==key?references[source]:m.fields.find(field=>field.key===key)?.reference??references[key];};
 const names=await withTenant(ctx,async db=>{
  const wanted=new Map<string,Set<string>>(),want=(reference:string|undefined,id:unknown)=>{if(!reference||typeof id!=='string'||reference!=='users'&&!uuid(id))return;const ids=wanted.get(reference)??new Set<string>();ids.add(id);wanted.set(reference,ids);};
  for(const record of records)for(const key of columns){want(referenceOf(key),record[sourceKey(key)]);}
  const found=new Map<string,Map<string,string>>();for(const [reference,ids] of wanted)found.set(reference,await referenceNames(db,ctx,reference,[...ids]));return found;
 });
 const cell=(record:Record<string,any>,key:string):unknown=>{
  const reference=referenceOf(key);
  // The audit names the record in its own column and keeps the recorded identifier as evidence.
  if(slug==='audit'&&key==='aggregate_id')return record[key]??'';
  if(!reference)return key.endsWith('_id')&&uuid(record[key])?unnamed:exportValue(m,key,record[key]);
  if(sourceKey(key)!==key&&record[key])return record[key];
  const id=record[sourceKey(key)];if(!id)return '';
  return names.get(reference)?.get(id)??(uuid(id)?unnamed:id);
 };
 return {columns,headers:Object.fromEntries(columns.map(key=>[key,m.fields.find(field=>field.key===key)?.label??headers[key]??fieldName(key)])),records:records.map(record=>Object.fromEntries(columns.map(key=>[key,cell(record,key)])))};
}
