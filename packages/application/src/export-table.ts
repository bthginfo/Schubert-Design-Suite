import type {ActorContext,ModuleDefinition} from '@schubert/contracts';
import {fieldName,isStatusKey,listColumns,moduleBySlug,modules,statusNames,valueName} from '@schubert/contracts';
import {ident,rows,withTenant,type DbClient} from '@schubert/db';
import {requireRule} from '@schubert/domain';
import {documentReadPredicate} from './document-access.js';
import {amountsHidden,exportRecords} from './queries.js';

const secretColumns=['password_hash','token_hash','snapshot'];
const headers:Record<string,string>={customer_name:'Kunde',supplier_name:'Lieferant',party_name:'Geschäftspartner',invoice_number:'Belegnummer',action:'Vorgang',aggregate_type:'Bereich',aggregate_id:'Datensatz',actor_id:'Ausgeführt von',selection_ref:'Schriftreferenz',supply_form:'Lieferform',geometry_status:'Geometriestand',rights_status:'Nutzungsrechte',value_date:'Wertstellung',booking_date:'Buchungstag',external_id:'Bankreferenz',bic:'BIC',valid_from:'Gültig ab',revision:'Version',source_revision_id:'Planungsstand',document_id:'Dokument',source_document_version_id:'Originalnachweis',manufacturer_name:'Hersteller',buyer_reference:'Käuferreferenz',blocked:'Gesperrt',disputed:'Strittig',fee:'Gebühr'};
/** Columns whose reference is not an input field of the module. */
const references:Record<string,string>={customer_id:'customers',supplier_id:'suppliers',party_id:'parties',order_id:'orders',employee_id:'team',assigned_to:'team',product_id:'products',document_id:'documents',source_document_version_id:'document-versions',source_revision_id:'design-revisions',receivable_id:'receivables',bank_account_id:'bank-accounts',actor_id:'users'};
/** Coded values that are no selection field of their module. */
const codedColumns=['kind','direction','unit','priority','cost_level','source_system','supply_form'];
/** The list itself already shows these names to everyone who may read the record; every other target needs its own permission. */
const listedReferences=['customers','suppliers','parties','team','orders','products','stock','invoices','work-packages'];
const unnamed='Bezeichnung nicht verfügbar';
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const allowed=(ctx:ActorContext,permission:string)=>ctx.permissions.includes(permission)||ctx.permissions.includes(permission+'.read');

/** Readable "number · name" for referenced records, limited to what the person may read. Unknown or withheld targets are simply missing. */
async function referenceNames(db:DbClient,ctx:ActorContext,slug:string,ids:string[]){
 const target=moduleBySlug(slug);
 if(!ids.length||!listedReferences.includes(slug)&&slug!=='users'&&!(target?allowed(ctx,target.permission):slug==='design-revisions'&&allowed(ctx,'planning')))return new Map<string,string>();
 if(slug==='bank-accounts'&&amountsHidden(ctx))return new Map<string,string>();
 const special:Record<string,string>={
  users:'SELECT u.id,u.name FROM "user" u JOIN memberships m ON m.user_id=u.id WHERE u.id=ANY($1::text[]) AND $2::uuid IS NOT NULL',
  parties:'SELECT id,name FROM parties WHERE id=ANY($1::uuid[]) AND(legal_entity_id=$2 OR legal_entity_id IS NULL)',
  documents:`SELECT id,COALESCE(name,original_name) name FROM documents WHERE id=ANY($1::uuid[]) AND(legal_entity_id=$2 OR legal_entity_id IS NULL) AND ${documentReadPredicate(ctx)}`,
  'document-versions':`SELECT v.id,concat(d.name,' · Version ',v.revision) name FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.id=ANY($1::uuid[]) AND(d.legal_entity_id=$2 OR d.legal_entity_id IS NULL) AND ${documentReadPredicate(ctx,'d')}`,
  'design-revisions':"SELECT r.id,concat(p.name,' · Revision ',r.revision_number) name FROM design_revisions r JOIN design_variants v ON v.id=r.variant_id JOIN planning_projects p ON p.id=v.planning_project_id WHERE r.id=ANY($1::uuid[]) AND(p.legal_entity_id=$2 OR p.legal_entity_id IS NULL)",
  receivables:"SELECT r.id,concat_ws(' · ',i.number,p.name) name FROM receivables r JOIN invoices i ON i.id=r.invoice_id JOIN parties p ON p.id=r.party_id WHERE r.id=ANY($1::uuid[]) AND r.legal_entity_id=$2",
  'bank-accounts':"SELECT id,concat_ws(' · ',holder,'IBAN …'||right(iban,4)) name FROM bank_account_versions WHERE id=ANY($1::uuid[]) AND(legal_entity_id=$2 OR legal_entity_id IS NULL)",
 };
 const sql=special[slug==='customers'||slug==='suppliers'?'parties':slug]??(target&&`SELECT id,concat_ws(' · ',number,COALESCE(name,title)) name FROM ${ident(target.table)} WHERE id=ANY($1::uuid[]) AND(legal_entity_id=$2 OR legal_entity_id IS NULL)`);
 if(!sql)return new Map<string,string>();
 return new Map((await rows<{id:string;name:string|null}>(db,sql,[ids,ctx.legalEntityId])).filter(row=>row.name).map(row=>[row.id,row.name!]));
}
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
 const tableSlug=(table:unknown)=>modules.find(item=>item.table===table)?.slug;
 const names=await withTenant(ctx,async db=>{
  const wanted=new Map<string,Set<string>>(),want=(reference:string|undefined,id:unknown)=>{if(!reference||typeof id!=='string'||reference!=='users'&&!uuid(id))return;const ids=wanted.get(reference)??new Set<string>();ids.add(id);wanted.set(reference,ids);};
  for(const record of records)for(const key of columns){if(key==='aggregate_id')want(tableSlug(record.aggregate_type),record[key]);else want(referenceOf(key),record[sourceKey(key)]);}
  const found=new Map<string,Map<string,string>>();for(const [reference,ids] of wanted)found.set(reference,await referenceNames(db,ctx,reference,[...ids]));return found;
 });
 const cell=(record:Record<string,any>,key:string):unknown=>{
  // The audit keeps its technical identifiers where no readable name is available.
  if(key==='aggregate_type')return record[key]==='parties'?'Geschäftspartner':moduleBySlug(tableSlug(record[key])??'')?.singular??record[key];
  if(key==='aggregate_id')return names.get(tableSlug(record.aggregate_type)??'')?.get(record[key])??record[key];
  const reference=referenceOf(key);
  if(!reference)return key.endsWith('_id')&&uuid(record[key])?unnamed:exportValue(m,key,record[key]);
  if(sourceKey(key)!==key&&record[key])return record[key];
  const id=record[sourceKey(key)];if(!id)return '';
  return names.get(reference)?.get(id)??(uuid(id)?unnamed:id);
 };
 return {columns,headers:Object.fromEntries(columns.map(key=>[key,m.fields.find(field=>field.key===key)?.label??headers[key]??fieldName(key)])),records:records.map(record=>Object.fromEntries(columns.map(key=>[key,cell(record,key)])))};
}
