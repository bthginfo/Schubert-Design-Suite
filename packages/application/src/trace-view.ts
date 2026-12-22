import type {ActorContext} from '@schubert/contracts';
import {commandName,modules,recordKindName} from '@schubert/contracts';
import {rows,type DbClient} from '@schubert/db';
import {documentReadPredicate} from './document-access.js';
import {referenceNames} from './reference-names.js';

const allowed=(ctx:ActorContext,permission:string)=>ctx.permissions.includes(permission)||ctx.permissions.includes(permission+'.read');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const services:Record<string,string>={'job-worker':'Automatische Verarbeitung',system:'System'};

/** Names for a recorded event. Recorded identifiers stay untouched beside them; targets outside the reader's rights stay unnamed. */
async function describeAudit(db:DbClient,ctx:ActorContext,records:any[]){
 const target=(record:any)=>modules.find(module=>module.table===record.aggregate_type&&allowed(ctx,module.permission)&&(!module.hr||allowed(ctx,'hr')));
 const wanted=new Map<string,Set<string>>();
 for(const record of records){const module=target(record);if(module&&uuid.test(record.aggregate_id??''))wanted.set(module.slug,(wanted.get(module.slug)??new Set()).add(record.aggregate_id));}
 const names=new Map<string,string>();for(const [slug,ids] of wanted)for(const [id,name] of await referenceNames(db,ctx,slug,[...ids]))names.set(id,name);
 const actors=await referenceNames(db,ctx,'users',[...new Set(records.map(record=>record.actor_id).filter(Boolean))]);
 for(const record of records){
  const module=target(record),name=names.get(record.aggregate_id),kind=recordKindName(record.aggregate_type);
  record.action_name=commandName(record.action)??'Vorgang ohne Kurznamen';
  record.record_name=[kind,name].filter(Boolean).join(' · ')||null;
  record.actor_name=actors.get(record.actor_id)??services[record.actor_id]??(record.actor_type==='system'?'System':'Nicht mehr vorhandener Zugang');
  if(module&&name)record.record_href=`/${module.slug}/${record.aggregate_id}`;
 }
}
/** A stored version is recognised by its document. */
async function describeDocumentVersions(db:DbClient,ctx:ActorContext,records:any[]){
 const found=new Map((await rows<any>(db,`SELECT d.id,COALESCE(d.name,d.original_name) name FROM documents d WHERE d.id=ANY($1::uuid[]) AND(d.legal_entity_id=$2 OR d.legal_entity_id IS NULL) AND ${documentReadPredicate(ctx,'d')}`,[records.map(record=>record.document_id).filter(Boolean),ctx.legalEntityId])).map(row=>[row.id,row.name]));
 for(const record of records){const name=found.get(record.document_id);record.document_name=name??'Dokument nicht freigegeben';if(name)record.record_href='/documents/'+record.document_id;}
}
export async function describeTrace(db:DbClient,ctx:ActorContext,slug:string|undefined,records:any[]){
 if(!records.length)return;
 if(slug==='audit')await describeAudit(db,ctx,records);
 if(slug==='document-versions')await describeDocumentVersions(db,ctx,records);
}
