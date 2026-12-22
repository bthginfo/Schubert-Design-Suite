import {createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
import {hashPassword,verifyPassword} from 'better-auth/crypto';
import {z} from 'zod';
import type {ActorContext} from '@schubert/contracts';
import {getPool,one,rows,withTenant} from '@schubert/db';
import {assertPermission,assertVersion,DomainError,requireRule} from '@schubert/domain';
import {assertOrderScope,getRecord,hash,register} from './core.js';
import {publicMaterials,publicSnapshot,materialIds} from './planning-share-view.js';

const DAY=86_400_000;
function sign(text:string){requireRule(process.env.BETTER_AUTH_SECRET,'AUTH_CONFIGURATION','Sicherer Linkschlüssel ist nicht eingerichtet.',503);return createHmac('sha256',process.env.BETTER_AUTH_SECRET).update(text).digest('base64url');}
/** The link can be derived again for authorised staff; the database only knows its hash. */
export function shareToken(shareId:string,tenantId:string){return shareId+'.'+sign('design-share:'+tenantId+':'+shareId);}
const unlockValue=(share:{id:string;password_hash:string})=>sign('design-share-open:'+share.id+':'+share.password_hash);

register('planning.share.create','portal.publish',async r=>{
 assertPermission(r.ctx.permissions,'planning');
 const p=z.strictObject({variant_id:z.uuid(),revision_id:z.uuid(),name:z.string().trim().min(1).max(150),message:z.string().trim().max(1000).nullable().optional(),valid_days:z.number().int().min(1).max(365),show_dimensions:z.boolean(),password:z.string().min(8).max(128).nullable().optional(),image_version_ids:z.array(z.uuid()).max(12).default([])}).parse(r.payload);
 const variant=await getRecord(r.db,'design_variants',p.variant_id),revision=await getRecord(r.db,'design_revisions',p.revision_id),project=await getRecord(r.db,'planning_projects',variant.planning_project_id);
 requireRule(revision.variant_id===variant.id,'SHARE_SCOPE','Dieser Planungsstand gehört nicht zur gewählten Variante.');requireRule(!project.legal_entity_id||project.legal_entity_id===r.ctx.legalEntityId,'ENTITY_SCOPE','Diese Planung gehört zu einer anderen Einheit.',403);
 if(project.order_id)await assertOrderScope(r.db,r.ctx,project.order_id);
 requireRule(!['archived','deleted','inactive'].includes(project.status),'PLAN_STATE','Eine archivierte Planung kann nicht geteilt werden.',409);
 requireRule(publicSnapshot(revision.snapshot).elements.length,'SHARE_EMPTY','Der Entwurf enthält noch nichts, was gezeigt werden kann.');
 const images=[...new Set(p.image_version_ids)];if(images.length){const found=await rows<any>(r.db,"SELECT v.id FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.id=ANY($1::uuid[]) AND (d.entity_type IN('studio','planning_projects') AND d.entity_id=$2 OR d.entity_type='design_revision' AND EXISTS(SELECT 1 FROM design_revisions dr JOIN design_variants dv ON dv.id=dr.variant_id WHERE dr.id=d.entity_id AND dv.planning_project_id=$2)) AND d.status='available' AND d.mime_type IN('image/jpeg','image/png','image/webp')",[images,project.id]);requireRule(found.length===images.length,'SHARE_IMAGE','Nur geprüfte Bilder dieser Planung können geteilt werden.');}
 const id=randomUUID(),tokenHash=hash(shareToken(id,r.ctx.tenantId));
 const share=await r.insert('design_shares',{id,name:p.name,message:p.message||null,variant_id:variant.id,revision_id:revision.id,content_hash:revision.content_hash,show_dimensions:p.show_dimensions,image_version_ids:images,token_hash:tokenHash,password_hash:p.password?await hashPassword(p.password):null,expires_at:new Date(Date.now()+p.valid_days*DAY),status:'active'});
 await r.db.query('INSERT INTO design_share_index(token_hash,tenant_id,legal_entity_id,share_id)VALUES($1,$2,$3,$4)',[tokenHash,r.ctx.tenantId,r.ctx.legalEntityId,id]);
 return publicShare(share);
});
register('planning.share.revoke','portal.publish',async r=>{
 const share=await getRecord(r.db,'design_shares',r.command.id,true);assertVersion(share.version,r.command.expectedVersion);requireRule(!share.revoked_at,'SHARE_REVOKED','Dieser Link ist bereits gesperrt.',409);
 await r.db.query('DELETE FROM design_share_index WHERE share_id=$1',[share.id]);return publicShare(await r.update('design_shares',share.id,{revoked_at:new Date(),status:'revoked'},share.version));
});
/** Staff view without hashes. */
function publicShare(share:any){const {token_hash,password_hash,...rest}=share;return{...rest,protected:!!password_hash};}
export async function studioShares(db:any,ctx:ActorContext,variantIds:string[]){
 if(!ctx.permissions.includes('portal.publish')||!variantIds.length||!process.env.BETTER_AUTH_SECRET)return[];
 const found=await rows<any>(db,'SELECT s.*,r.revision_number FROM design_shares s JOIN design_revisions r ON r.id=s.revision_id WHERE s.variant_id=ANY($1::uuid[]) ORDER BY s.created_at DESC LIMIT 40',[variantIds]);
 return found.map(share=>({...publicShare(share),path:share.revoked_at?null:'/ansicht/'+shareToken(share.id,ctx.tenantId)}));
}

export type ShareState='missing'|'locked'|'open';
async function findShare(token:string,correlationId:string){
 if(!/^[\w-]{36}\.[\w-]{43}$/.test(token))return null;
 const index=(await getPool().query('SELECT tenant_id,legal_entity_id,share_id FROM design_share_index WHERE token_hash=$1',[hash(token)])).rows[0];if(!index)return null;
 const ctx:ActorContext={tenantId:index.tenant_id,legalEntityId:index.legal_entity_id,actorId:'share:'+index.share_id,actorType:'portal_shared',role:'Portal',permissions:[],permissionVersion:1,employeeId:null,correlationId,identityAssurance:'shared_access'};
 const share=await withTenant(ctx,db=>one<any>(db,'SELECT * FROM design_shares WHERE id=$1 AND revoked_at IS NULL AND expires_at>now()',[index.share_id]));return share?{ctx,share}:null;
}
function unlocked(share:any,cookie:string|undefined){if(!share.password_hash)return true;const wanted=Buffer.from(unlockValue(share)),given=Buffer.from(cookie??'');return wanted.length===given.length&&timingSafeEqual(wanted,given);}
/** Checks the password of one link. The answer is a cookie value bound to this link and this password. */
export async function unlockShare(token:string,password:string,correlationId:string){
 const found=await findShare(token,correlationId);if(!found?.share.password_hash){await hashPassword('timing-padding-design-share');throw new DomainError('SHARE_PASSWORD','Das Passwort stimmt nicht oder der Link ist abgelaufen.',401);}
 requireRule(await verifyPassword({password,hash:found.share.password_hash}),'SHARE_PASSWORD','Das Passwort stimmt nicht oder der Link ist abgelaufen.',401);
 return{value:unlockValue(found.share),expiresAt:new Date(Math.min(Date.now()+DAY,new Date(found.share.expires_at).getTime()))};
}
export async function sharedPlan(token:string,cookie:string|undefined,correlationId:string,count=true){
 const found=await findShare(token,correlationId);if(!found)return{state:'missing' as const};const {ctx,share}=found;
 return withTenant(ctx,async db=>{
  const company=await one<any>(db,'SELECT company_name FROM legal_entities WHERE id=$1',[ctx.legalEntityId]),sender=company?.company_name??null;
  if(!unlocked(share,cookie))return{state:'locked' as const,company:sender};
  const revision=await one<any>(db,'SELECT snapshot,content_hash,revision_number,created_at FROM design_revisions WHERE id=$1',[share.revision_id]);if(!revision||revision.content_hash!==share.content_hash)return{state:'missing' as const};
  const snapshot=publicSnapshot(revision.snapshot,share.show_dimensions),ids=materialIds(snapshot);
  const materials=ids.length?publicMaterials(await rows<any>(db,'SELECT v.id,COALESCE(v.name,m.name) name,v.properties FROM material_spec_versions v JOIN material_specs m ON m.id=v.material_spec_id WHERE v.id=ANY($1::uuid[])',[ids])):[];
  if(count)await db.query('UPDATE design_shares SET opened_count=opened_count+1,last_opened_at=now() WHERE id=$1',[share.id]);
  return{state:'open' as const,company:sender,name:share.name,message:share.message,expiresAt:share.expires_at,revisionNumber:revision.revision_number,plannedAt:revision.created_at,showDimensions:share.show_dimensions,imageCount:share.image_version_ids.length,snapshot,materials};
 });
}
/** Photo of the real slab that the shared plan shows on its stones. */
export async function sharedSlab(token:string,cookie:string|undefined,position:number,correlationId:string){
 const missing=()=>new DomainError('NOT_FOUND','Dieses Bild ist nicht verfügbar.',404),found=await findShare(token,correlationId);if(!found||!unlocked(found.share,cookie))throw missing();
 return withTenant(found.ctx,async db=>{
  const revision=await one<any>(db,'SELECT snapshot,content_hash FROM design_revisions WHERE id=$1',[found.share.revision_id]);if(!revision||revision.content_hash!==found.share.content_hash)throw missing();
  if(!publicSnapshot(revision.snapshot).slabPhotos?.some(photo=>photo.sourceDocumentVersionId==='slab-'+position))throw missing();
  const file=await one<any>(db,"SELECT d.mime_type,b.* FROM document_versions v JOIN documents d ON d.id=v.document_id JOIN blob_objects b ON b.id=v.blob_object_id WHERE v.id=$1 AND d.status='available' AND d.mime_type IN('image/jpeg','image/png','image/webp')",[revision.snapshot.slabPhotos[position].sourceDocumentVersionId]);if(!file)throw missing();return{...file,context:found.ctx};
 });
}
/** Storage location of one shared picture, or a refusal. */
export async function sharedImage(token:string,cookie:string|undefined,position:number,correlationId:string){
 const found=await findShare(token,correlationId);requireRule(found&&unlocked(found.share,cookie),'NOT_FOUND','Dieses Bild ist nicht verfügbar.',404);const id=found.share.image_version_ids[position];requireRule(id,'NOT_FOUND','Dieses Bild ist nicht verfügbar.',404);
 return withTenant(found.ctx,async db=>{const file=await one<any>(db,"SELECT d.mime_type,b.* FROM document_versions v JOIN documents d ON d.id=v.document_id JOIN blob_objects b ON b.id=v.blob_object_id WHERE v.id=$1 AND d.status='available'",[id]);requireRule(file,'NOT_FOUND','Dieses Bild ist nicht verfügbar.',404);return{...file,context:found.ctx};});
}
