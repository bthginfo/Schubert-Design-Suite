import type {ActorContext} from '@schubert/contracts';
import {moduleBySlug} from '@schubert/contracts';
import {ident,rows,type DbClient} from '@schubert/db';
import {documentReadPredicate} from './document-access.js';
import {amountsHidden} from './queries.js';

/** The list itself already shows these names to everyone who may read the record; every other target needs its own permission. */
const listedReferences=['customers','suppliers','parties','team','orders','products','stock','invoices','work-packages'];
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const allowed=(ctx:ActorContext,permission:string)=>ctx.permissions.includes(permission)||ctx.permissions.includes(permission+'.read');

/** Readable "number · name" for referenced records, limited to what the person may read. Unknown or withheld targets are simply missing. */
export async function referenceNames(db:DbClient,ctx:ActorContext,slug:string,ids:string[]){
 const target=moduleBySlug(slug);
 if(!ids.length||!listedReferences.includes(slug)&&slug!=='users'&&!(target?allowed(ctx,target.permission):slug==='design-revisions'?allowed(ctx,'planning'):slug==='report-rules'||slug==='finance-rules'?allowed(ctx,'finance')||slug==='finance-rules'&&allowed(ctx,'billing'):slug==='planning-projects'&&allowed(ctx,'planning')))return new Map<string,string>();
 if(slug==='bank-accounts'&&amountsHidden(ctx))return new Map<string,string>();
 const special:Record<string,string>={
  users:'SELECT u.id,u.name FROM "user" u JOIN memberships m ON m.user_id=u.id WHERE u.id=ANY($1::text[]) AND $2::uuid IS NOT NULL',
  parties:'SELECT id,name FROM parties WHERE id=ANY($1::uuid[]) AND(legal_entity_id=$2 OR legal_entity_id IS NULL)',
  documents:`SELECT id,COALESCE(name,original_name) name FROM documents WHERE id=ANY($1::uuid[]) AND(legal_entity_id=$2 OR legal_entity_id IS NULL) AND ${documentReadPredicate(ctx)}`,
  'document-versions':`SELECT v.id,concat(d.name,' · Version ',v.revision) name FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.id=ANY($1::uuid[]) AND(d.legal_entity_id=$2 OR d.legal_entity_id IS NULL) AND ${documentReadPredicate(ctx,'d')}`,
  'design-revisions':"SELECT r.id,concat(p.name,' · Revision ',r.revision_number) name FROM design_revisions r JOIN design_variants v ON v.id=r.variant_id JOIN planning_projects p ON p.id=v.planning_project_id WHERE r.id=ANY($1::uuid[]) AND(p.legal_entity_id=$2 OR p.legal_entity_id IS NULL)",
  'report-rules':'SELECT id,name FROM rule_versions WHERE id=ANY($1::uuid[]) AND(legal_entity_id=$2 OR legal_entity_id IS NULL)','finance-rules':'SELECT id,name FROM rule_versions WHERE id=ANY($1::uuid[]) AND(legal_entity_id=$2 OR legal_entity_id IS NULL)',
  'manufacturer-assets':'SELECT id,name FROM manufacturer_assets WHERE id=ANY($1::uuid[]) AND(legal_entity_id=$2 OR legal_entity_id IS NULL)',
  'planning-projects':'SELECT id,name FROM planning_projects WHERE id=ANY($1::uuid[]) AND legal_entity_id=$2',
  receivables:"SELECT r.id,concat_ws(' · ',i.number,p.name) name FROM receivables r JOIN invoices i ON i.id=r.invoice_id JOIN parties p ON p.id=r.party_id WHERE r.id=ANY($1::uuid[]) AND r.legal_entity_id=$2",
  'bank-accounts':"SELECT id,concat_ws(' · ',holder,'IBAN …'||right(iban,4)) name FROM bank_account_versions WHERE id=ANY($1::uuid[]) AND(legal_entity_id=$2 OR legal_entity_id IS NULL)",
 };
 const sql=special[slug==='customers'||slug==='suppliers'?'parties':slug]??(target&&`SELECT id,concat_ws(' · ',number,COALESCE(name,title)) name FROM ${ident(target.table)} WHERE id=ANY($1::uuid[]) AND(legal_entity_id=$2 OR legal_entity_id IS NULL)`);
 if(!sql)return new Map<string,string>();
 return new Map((await rows<{id:string;name:string|null}>(db,sql,[ids,ctx.legalEntityId])).filter(row=>row.name).map(row=>[row.id,row.name!]));
}
