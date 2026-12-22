import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import type {ActorContext} from '@schubert/contracts';
import {executeCommand,loadPage,sharedPlan,shareToken,unlockShare} from '@schubert/application';
import {getPool,withTenant} from '@schubert/db';
import {planningDraftOperations} from '../packages/ai/src/planning-draft.js';

/** Read-only links: who may create them, what they show and when they stop working. */
export async function planningShareIntegration(actor:(role:string)=>ActorContext,test:(label:string,run:()=>Promise<void>)=>Promise<void>){
 const office=actor('Office'),run=(ctx:ActorContext,name:string,payload:Record<string,unknown>,record?:any,key=randomUUID())=>executeCommand(ctx,{name,id:record?.id,expectedVersion:record?.version,idempotencyKey:key,payload}),view=(token:string,cookie?:string)=>sharedPlan(token,cookie,randomUUID()) as Promise<any>;
 const plan=await run(office,'planning.project.create',{name:'TEST Kundenlink '+randomUUID().slice(0,8),kind:'memorial'}),operations=planningDraftOperations({snapshot:plan.revision.snapshot},{kind:'memorial_assembly',label:'TEST Grabstein',shape:'round_arch',widthMm:'600',heightMm:'900',thicknessMm:'120',base:{widthMm:'700',heightMm:'140',depthMm:'180'},inscription:'MARIA MUSTER',materialWish:'grauer Granit'});
 const saved=await run(office,'planning.design.change',{base_revision_id:plan.revision.id,operations},plan.variant),input={variant_id:plan.variant.id,revision_id:saved.revision.id,name:'Entwurf für Sie',valid_days:30,show_dimensions:false};
 await test('A read-only link shows exactly the shared revision without internal data and is counted',async()=>{
  const share=await run(office,'planning.share.create',input),token=shareToken(share.id,office.tenantId);assert.equal(share.token_hash,undefined);assert.equal(share.password_hash,undefined);
  const later=await run(office,'planning.design.change',{base_revision_id:saved.revision.id,operations:[{type:'set_inscription_text',elementId:saved.revision.snapshot.elements.find((element:any)=>element.kind==='inscription').id,exactText:'SPÄTERE FASSUNG'}]},saved.variant);assert(later.revision.id);
  const shown=await view(token);assert.equal(shown.state,'open');assert(JSON.stringify(shown).includes('MARIA MUSTER'));assert(!JSON.stringify(shown).includes('SPÄTERE FASSUNG'));for(const secret of[office.tenantId,plan.project.id,saved.revision.id,office.actorId])assert(!JSON.stringify(shown).includes(secret));
  const studio=await loadPage(office,'studio/'+plan.project.id,new URL('https://test.invalid/studio/'+plan.project.id)),listed=(studio as any).related.shares.find((item:any)=>item.id===share.id);assert.equal(listed.opened_count,1);assert.equal(listed.path,'/ansicht/'+token);assert.equal(listed.token_hash,undefined);
 });
 await test('A password, a wrong token, an expired and a revoked link keep the plan closed',async()=>{
  const share=await run(office,'planning.share.create',{...input,password:'geheim-123'}),token=shareToken(share.id,office.tenantId),locked=await view(token);assert.equal(locked.state,'locked');assert.equal(locked.snapshot,undefined);
  await assert.rejects(()=>unlockShare(token,'falsch-123',randomUUID()),(error:any)=>error.code==='SHARE_PASSWORD');const open=await unlockShare(token,'geheim-123',randomUUID());assert.equal((await view(token,open.value)).state,'open');
  const other=await run(office,'planning.share.create',{...input,password:'geheim-123'});assert.equal((await view(shareToken(other.id,office.tenantId),open.value)).state,'locked');
  assert.equal((await view(token.slice(0,-1)+(token.endsWith('A')?'B':'A'))).state,'missing');assert.equal((await view('unsinn')).state,'missing');
  await run(office,'planning.share.revoke',{},share);assert.equal((await view(token,open.value)).state,'missing');await assert.rejects(()=>unlockShare(token,'geheim-123',randomUUID()),(error:any)=>error.code==='SHARE_PASSWORD');
  assert.equal((await getPool().query('SELECT count(*)::int n FROM design_share_index WHERE share_id=$1',[share.id])).rows[0].n,0);
 });
 await test('Only publishing roles create links, foreign revisions and pictures are refused, a shared state stays fixed',async()=>{
  for(const role of['Employee','Planner'])await assert.rejects(()=>run(actor(role),'planning.share.create',input),(error:any)=>error.code==='FORBIDDEN');
  const foreign=await run(office,'planning.project.create',{name:'TEST anderer Plan',kind:'memorial'});await assert.rejects(()=>run(office,'planning.share.create',{...input,revision_id:foreign.revision.id}),(error:any)=>error.code==='SHARE_SCOPE');await assert.rejects(()=>run(office,'planning.share.create',{...input,variant_id:foreign.variant.id,revision_id:foreign.revision.id}),(error:any)=>error.code==='SHARE_EMPTY');
  await assert.rejects(()=>run(office,'planning.share.create',{...input,image_version_ids:[randomUUID()]}),(error:any)=>error.code==='SHARE_IMAGE');
  const key=randomUUID(),first=await run(office,'planning.share.create',input,undefined,key),again=await run(office,'planning.share.create',input,undefined,key);assert.equal(first.id,again.id);
  await assert.rejects(()=>withTenant(office,db=>db.query('UPDATE design_shares SET revision_id=$2 WHERE id=$1',[first.id,plan.revision.id])));
  const stranger={...office,tenantId:randomUUID()};assert.equal(await withTenant(stranger,async db=>(await db.query('SELECT 1 FROM design_shares WHERE id=$1',[first.id])).rowCount),0);
 });
}
