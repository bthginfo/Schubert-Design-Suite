import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import type {ActorContext} from '@schubert/contracts';
import {baseData,executeCommand,loadPage,planPictureSource,sharedPlan,shareToken} from '@schubert/application';
import {insert,withTenant} from '@schubert/db';
import {planningDraftOperations} from '../packages/ai/src/planning-draft.js';

/** Pictures of plans follow the access rules of the plan itself, on every page and at their own address. */
export async function planPicturesIntegration(actor:(role:string)=>ActorContext,test:(label:string,run:()=>Promise<void>)=>Promise<void>){
 const owner=actor('Owner'),office=actor('Office'),employee=actor('Employee'),workshop=actor('Workshop'),finance=actor('Finance'),dispatcher=actor('Dispatcher');
 const run=(ctx:ActorContext,name:string,payload:Record<string,unknown>,record?:any)=>executeCommand(ctx,{name,id:record?.id,expectedVersion:record?.version,idempotencyKey:randomUUID(),payload});
 const page=(ctx:ActorContext,path:string)=>{const url=new URL('https://test.invalid/'+path);url.searchParams.set('check',randomUUID());return loadPage(ctx,url.pathname.slice(1),url) as Promise<any>;};
 const closed=(ctx:ActorContext,id:string,assignment?:string)=>assert.rejects(()=>planPictureSource(ctx,id,assignment),(error:any)=>error.code==='NOT_FOUND'&&error.status===404);
 const label='TEST Planbild '+randomUUID().slice(0,8),stone={kind:'memorial_assembly',label:'TEST Grabstein',shape:'round_arch',widthMm:'600',heightMm:'900',thicknessMm:'120',base:{widthMm:'700',heightMm:'140',depthMm:'180'},inscription:'MARIA MUSTER',materialWish:'grauer Granit'};
 const customer=await run(owner,'crm.customer.create',{name:label+' Kunde'}),order=await run(owner,'sales.order.create',{title:label,customer_id:customer.id,currency:'EUR'});
 const plan=await run(office,'planning.project.create',{name:label,kind:'memorial',order_id:order.id}),drawn=await run(office,'planning.design.change',{base_revision_id:plan.revision.id,operations:planningDraftOperations({snapshot:plan.revision.snapshot},stone)},plan.variant);
 const assign=(person:ActorContext,status='confirmed')=>withTenant(owner,db=>insert(db,'dispatch_assignments',{...baseData(owner),employee_id:person.employeeId,order_id:order.id,title:label+' Einsatz',status,starts_at:new Date(Date.now()+86_400_000),ends_at:new Date(Date.now()+90_000_000)}));
 const cancel=(id:string)=>withTenant(owner,db=>db.query("UPDATE dispatch_assignments SET status='cancelled' WHERE id=$1",[id]));
 let later:any;
 try{
  await test('Lists and records carry a small picture of their newest plan, never the plan itself',async()=>{
   const list=await page(office,'orders?q='+encodeURIComponent(label)),card=list.pictures[order.id];
   assert.equal(card.id,plan.project.id);assert.equal(card.rev,drawn.revision.id);assert.equal(card.kind,'memorial');assert(card.parts.some((part:any)=>part.as==='stone'));
   const text=JSON.stringify(card);assert(text.length<9000,'a picture card stays small');for(const inner of['MARIA','snapshot','measurements',plan.variant.id])assert(!text.includes(inner));
   assert((await page(office,'studio?q='+encodeURIComponent(label))).pictures[plan.project.id]);
   assert((await page(office,'orders/'+order.id)).pictures[order.id].texts[0].rows,'a record page may show its lettering');
   const source=await planPictureSource(office,plan.project.id);assert.equal(source.rev,drawn.revision.id);assert.deepEqual(source.snapshot,drawn.revision.snapshot);
  });
  await test('A foreign business, a foreign legal entity and unknown addresses get no plan picture',async()=>{
   for(const stranger of[{...owner,tenantId:randomUUID()},{...owner,legalEntityId:randomUUID()}])await closed(stranger,plan.project.id);
   await closed(owner,randomUUID());await closed(owner,'../secrets');await closed(owner,plan.project.id+"' OR 1=1");
  });
  await test('A role without planning access sees neither picture nor source, not even through a customer link',async()=>{
   for(const role of[finance,dispatcher])await closed(role,plan.project.id);
   // A dispatcher sees the order, but not its plan.
   const list=await page(dispatcher,'orders?q='+encodeURIComponent(label));assert(list.records.some((row:any)=>row.id===order.id));assert.deepEqual(list.pictures,{});
   const share=await run(office,'planning.share.create',{variant_id:plan.variant.id,revision_id:drawn.revision.id,name:'Entwurf für Sie',valid_days:30,show_dimensions:false}),token=shareToken(share.id,office.tenantId);
   assert.equal((await sharedPlan(token,undefined,randomUUID()) as any).state,'open');
   // The link opens its own page only. Neither its token nor its record is a key to the internal picture.
   for(const id of[token,share.id,plan.project.id])await closed(finance,id);
   await run(office,'planning.share.revoke',{},share);
  });
  await test('Field roles see only the approved plan of their own confirmed assignment',async()=>{
   await closed(employee,plan.project.id);await closed(workshop,plan.project.id);
   const own=await assign(workshop),colleague=await assign(employee,'draft');
   try{
    await closed(workshop,plan.project.id,own.id);assert.equal((await page(workshop,'assignments/'+own.id)).pictures[own.id],undefined,'a plan without approval stays closed');
    await run(office,'planning.approval.create',{variant_id:plan.variant.id,revision_id:drawn.revision.id,kind:'design',statement:'TEST: Gestaltung bestätigt.'});
    later=await run(office,'planning.design.change',{base_revision_id:drawn.revision.id,operations:[{type:'set_inscription_text',elementId:drawn.revision.snapshot.elements.find((element:any)=>element.kind==='inscription').id,exactText:'SPÄTERE FASSUNG'}]},drawn.variant);
    const seen=await planPictureSource(workshop,plan.project.id,own.id);assert.equal(seen.rev,drawn.revision.id);assert(!JSON.stringify(seen).includes('SPÄTERE FASSUNG'));assert(!JSON.stringify(seen).includes(plan.variant.id),'internal references stay on the server');
    assert.equal((await page(workshop,'assignments/'+own.id)).pictures[own.id].rev,drawn.revision.id);
    await closed(workshop,plan.project.id);await closed(workshop,plan.project.id,colleague.id);await closed(workshop,plan.project.id,randomUUID());
    assert.equal((await planPictureSource(office,plan.project.id)).rev,later.revision.id,'the office keeps the current state');
    await cancel(own.id);await closed(workshop,plan.project.id,own.id);
   }finally{await cancel(own.id);await cancel(colleague.id);}
  });
  await test('A fitter who may also plan sees the approved plan beside the own work, and the current state only in the studio',async()=>{
   const own=await assign(employee);
   try{
    const query='?q='+encodeURIComponent(label),card=async(ctx:ActorContext,path:string,id:string)=>(await page(ctx,path)).pictures[id];
    for(const [path,id] of[['assignments/'+own.id,own.id],['orders/'+order.id,order.id],['orders'+query,order.id]]as const)assert.equal((await card(employee,path,id))?.rev,drawn.revision.id,'approved plan on '+path.split('?')[0]);
    assert.equal((await planPictureSource(employee,plan.project.id,own.id)).rev,drawn.revision.id);
    assert.equal((await card(employee,'studio'+query,plan.project.id)).rev,later.revision.id,'the studio shows the state it opens');
    // The office follows the current state everywhere except beside „Freigegebenen Plan öffnen“.
    assert.equal((await card(owner,'assignments/'+own.id,own.id)).rev,drawn.revision.id);assert.equal((await card(owner,'orders/'+order.id,order.id)).rev,later.revision.id);
   }finally{await cancel(own.id);}
  });
 }finally{await withTenant(owner,async db=>{await db.query("UPDATE planning_projects SET status='archived' WHERE id=$1",[plan.project.id]);await db.query("UPDATE orders SET status='cancelled' WHERE id=$1",[order.id]);});}
}
