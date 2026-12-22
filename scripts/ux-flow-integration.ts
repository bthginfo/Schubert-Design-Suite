import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {withTenant,rows,one,insert,insertMany} from '@schubert/db';
import {executeCommand,loadPage,invalidateReads,baseData,referenceSearch,prepareAssistantContext,assistantInputSchema,applyAIProposal,register} from '@schubert/application';
import {searchPlanningProducts} from '../packages/application/src/catalog-search.js';
import {planningQuoteContext} from '../packages/application/src/planning-quote-context.js';
import {validatePlanningReferences} from '../packages/application/src/planning.js';
import {PUBLIC_CATALOG_VERSION,publicProducts} from '../packages/application/src/catalog-public-data.js';
import {STONE_CATALOG_VERSION,stoneCatalog} from '../packages/application/src/stone-catalog-data.js';
import {rectangleContour} from '@schubert/geometry';
import type {ActorContext} from '@schubert/contracts';
import {planningDraftOperations} from '../packages/ai/src/planning-draft.js';

export async function uxFlowIntegration(actor:(role:string)=>ActorContext,test:(label:string,run:()=>Promise<void>)=>Promise<void>){
 const owner=actor('Owner'),employee=actor('Employee'),workshop=actor('Workshop');
 const call=(ctx:ActorContext,name:string,payload:object={},record?:any,key=randomUUID())=>executeCommand(ctx,{name,payload,id:record?.id,expectedVersion:record?.version,idempotencyKey:key});
 await test('An explicitly aborted PostgreSQL command retries atomically without duplicate business, audit or outbox rows',async()=>{
  let attempts=0;const name='test.deadlock.retry.'+randomUUID().replaceAll('-',''),marker=randomUUID(),key=randomUUID();
  register(name,'orders',async r=>{const row=await r.insert('tasks',{title:'Synthetic deadlock rollback '+marker,status:'open'});if(++attempts===1)await r.db.query("DO $$ BEGIN RAISE EXCEPTION 'synthetic deadlock rollback' USING ERRCODE='40P01'; END $$;");return row;});
  const result=await call(owner,name,{},undefined,key);assert.equal(attempts,2);assert.equal((await call(owner,name,{},undefined,key)).id,result.id);assert.equal(attempts,2);
  const counts=await withTenant(owner,db=>one<any>(db,'SELECT (SELECT count(*)::int FROM tasks WHERE title=$1) tasks,(SELECT count(*)::int FROM audit_events WHERE action=$2) audit,(SELECT count(*)::int FROM outbox_events WHERE event_type=$3) outbox',['Synthetic deadlock rollback '+marker,name,name+'.v1']));assert.deepEqual(counts,{tasks:1,audit:1,outbox:1});
 });
 await test('Real stone reference import is complete, tenant scoped and does not forge technical approvals',async()=>{
  const imported=await call(owner,'catalog.stones.import');assert.equal(imported.total,stoneCatalog.length);
  const found=await withTenant(owner,db=>rows<any>(db,"SELECT * FROM material_spec_versions WHERE properties->>'sourceCatalog'=$1",[STONE_CATALOG_VERSION]));assert.equal(found.length,stoneCatalog.length);assert.ok(found.every(row=>!row.approved_at&&row.status==='source_reference'&&row.properties.sourceUrl.startsWith('https://rossittis.de/material/')&&/^[a-f0-9]{64}$/.test(row.properties.sourceHash)));
  const repeat=await call(owner,'catalog.stones.import');assert.equal(repeat.added,0);await assert.rejects(()=>call(employee,'catalog.stones.import'));
 });
 await test('Expanded onboarding persists later version-3 stations and remains backward compatible',async()=>{
  const prior=await withTenant(owner,db=>one<any>(db,'SELECT * FROM user_onboarding WHERE actor_id=$1',[owner.actorId]));
  const saved=await call(owner,'account.onboarding.update',{status:'deferred',step:19,guideVersion:3},prior);
  assert.equal(saved.guide_version,3);assert.equal(saved.step,19);
  const longest=await call(owner,'account.onboarding.update',{status:'deferred',step:40,guideVersion:4},saved);assert.equal(longest.step,40,'the database accepts every station the command allows');
  const legacy=await call(owner,'account.onboarding.update',{status:'deferred',step:4,guideVersion:2},longest);assert.equal(legacy.guide_version,2);
  await assert.rejects(()=>call(owner,'account.onboarding.update',{status:'deferred',step:41,guideVersion:4},legacy));
 });
 await test('Photo-edit and chat previews retain document binding with separate image resolutions',async()=>{
  // Metadata-only routing fixture. No worker or external storage is invoked by this test.
  const source=await withTenant(owner,async db=>{const common=baseData(owner),blob=await insert(db,'blob_objects',{...common,storage_key:'synthetic-preview-routing/'+randomUUID(),provider:'integration_fixture',content_hash:'a'.repeat(64),mime_type:'image/png',size_bytes:1}),document=await insert(db,'documents',{...common,name:'Synthetic preview-routing metadata',original_name:'synthetic.png',mime_type:'image/png',size_bytes:1,content_hash:blob.content_hash,status:'available'}),version=await insert(db,'document_versions',{...common,document_id:document.id,blob_object_id:blob.id,content_hash:blob.content_hash,revision:1,status:'available'});await db.query('UPDATE documents SET current_version_id=$1 WHERE id=$2',[version.id,document.id]);return{id:version.id,documentId:document.id,blobId:blob.id};});
  try{for(const small of [false,true]){
   const result=await call(owner,'documents.preview',{document_version_id:source.id,page_index:0,ai_preview:small});
   const job=await withTenant(owner,db=>one<any>(db,'SELECT job_type,payload FROM job_runs WHERE id=$1',[result.job_id]));
   assert.equal(job.job_type,'document.preview');assert.equal(job.payload.aiPreview,small);assert.equal(job.payload.documentVersionId,source.id);
   const repeated=await call(owner,'documents.preview',{document_version_id:source.id,page_index:0,ai_preview:small});assert.equal(repeated.job_id,result.job_id);
  }}finally{await withTenant(owner,async db=>{await db.query("DELETE FROM job_runs WHERE payload->>'documentVersionId'=$1",[source.id]);await db.query('UPDATE documents SET current_version_id=NULL WHERE id=$1',[source.documentId]);await db.query('DELETE FROM document_versions WHERE id=$1',[source.id]);await db.query('DELETE FROM documents WHERE id=$1',[source.documentId]);await db.query('DELETE FROM blob_objects WHERE id=$1',[source.blobId]);});}
 });
 await test('Studio search reaches older projects and keyset pagination returns each tied timestamp once',async()=>{
  const prefix='Synthetic search '+randomUUID(),fixtures=Array.from({length:31},(_,i)=>({...baseData(owner),id:randomUUID(),name:prefix+' '+i,kind:'room_plan',status:'draft',updated_at:'2002-01-01T12:00:00.123456Z'}));
  await withTenant(owner,db=>insertMany(db,'planning_projects',fixtures));
  try{
   invalidateReads(owner);const first=await loadPage(owner,'studio',new URL('https://test.invalid/studio?q='+encodeURIComponent(prefix)));assert.equal(first.records.length,25);assert.equal(first.summary.projectHasMore,true);
   const second=await loadPage(owner,'studio',new URL(first.summary.projectNext,'https://test.invalid'));assert.equal(second.records.length,6);assert.equal(second.summary.projectHasMore,false);assert.equal(new Set([...first.records,...second.records].map((r:any)=>r.id)).size,31);
   const exact=await loadPage(owner,'studio',new URL('https://test.invalid/studio?q='+encodeURIComponent(prefix+' 30')));assert.equal(exact.records.length,1);assert.equal(exact.records[0].id,fixtures[30].id);
  }finally{await withTenant(owner,db=>db.query('DELETE FROM planning_projects WHERE id=ANY($1::uuid[])',[fixtures.map(r=>r.id)]));invalidateReads(owner);}
 });
 await test('Month calendar includes more than 25 assignments, overlaps, exclusive boundaries and employee filter',async()=>{
  const seed=Array.from({length:30},(_,i)=>({...baseData(owner),id:randomUUID(),title:'Synthetic calendar '+i,employee_id:employee.employeeId,starts_at:'2003-10-15T08:00:00Z',ends_at:'2003-10-15T09:00:00Z',status:'planned'}));
  const overlap={...seed[0],id:randomUUID(),title:'Synthetic overlap',starts_at:'2003-09-28T10:00:00Z',ends_at:'2003-09-30T10:00:00Z'};
  const boundary={...seed[0],id:randomUUID(),title:'Synthetic boundary',starts_at:'2003-09-28T10:00:00Z',ends_at:'2003-09-28T22:00:00Z'};
  const other={...seed[0],id:randomUUID(),title:'Synthetic other employee',employee_id:owner.employeeId};
  const fixtures=[...seed,overlap,boundary,other],ids=fixtures.map(row=>row.id);
  await withTenant(owner,db=>insertMany(db,'dispatch_assignments',fixtures));
  try{
   invalidateReads(owner);const page=await loadPage(owner,'dispatch',new URL('https://test.invalid/dispatch?mode=month&date=2003-10-15'));
   assert.equal(page.summary.calendar.days.length,42);assert.equal(page.records.length,25);assert(page.related.calendar_assignments.length>=32);assert(page.related.calendar_assignments.some((r:any)=>r.id===overlap.id));assert(!page.related.calendar_assignments.some((r:any)=>r.id===boundary.id));
   const filtered=await loadPage(owner,'dispatch',new URL('https://test.invalid/dispatch?mode=month&date=2003-10-15&employee_id='+employee.employeeId));assert(filtered.related.calendar_assignments.every((r:any)=>r.employee_id===employee.employeeId));assert(!filtered.related.calendar_assignments.some((r:any)=>r.id===other.id));
   const legacy=await loadPage(owner,'dispatch',new URL('https://test.invalid/dispatch?from=2003-09-29&to=2003-10-20'));assert(legacy.related.calendar_assignments.some((r:any)=>r.id===overlap.id),'Old date filters must not discard assignments that started before the view');
   await assert.rejects(()=>loadPage(owner,'dispatch',new URL('https://test.invalid/dispatch?date=2003-02-30')),(error:any)=>error.code==='CALENDAR_DATE');
   await assert.rejects(()=>loadPage(owner,'dispatch',new URL('https://test.invalid/dispatch?from=2003-01-01&to=2003-12-31')),(error:any)=>error.code==='CALENDAR_RANGE');
  }finally{await withTenant(owner,db=>db.query('DELETE FROM dispatch_assignments WHERE id=ANY($1::uuid[])',[ids]));invalidateReads(owner);}
 });
 await test('Companion room and memorial drafts persist as editable, unreviewed revisions with real version checks',async()=>{
  for(const kind of ['room_plan','memorial']){
   const created=await call(owner,'planning.project.create',{name:'Synthetic companion '+kind+' '+randomUUID().slice(0,8),kind});
   const draft=kind==='room_plan'?{kind:'rectangular_room',label:'Badentwurf',clearWidthMm:'4000',clearDepthMm:'6000',heightMm:'2600',wallThicknessMm:'200'}:{kind:'memorial_slab',label:'Grabmalentwurf',widthMm:'800',heightMm:'1200',thicknessMm:'160'};
   const operations=planningDraftOperations({snapshot:created.revision.snapshot},draft),proposal={...baseData(owner),id:randomUUID(),actor_id:owner.actorId,entity_type:'planning',entity_id:created.variant.id,base_version:created.variant.version,action_type:'draft_changes',commands:[{name:'planning.design.change',input:{base_revision_id:created.revision.id,operations}}],missing_inputs:[],validation:{serverGeneratedPlanningDraft:true},expires_at:new Date(Date.now()+300000),status:'proposed'},untrusted={...proposal,id:randomUUID(),commands:[{name:'planning.design.change',input:{base_revision_id:created.revision.id,operations:[{type:'confirm_design_target',measureId:'forged'}]}}],validation:{serverGeneratedPlanningDraft:false}};
   await withTenant(owner,db=>insertMany(db,'ai_proposals',[proposal,untrusted]));await assert.rejects(()=>applyAIProposal(owner,untrusted.id),(error:any)=>error.code==='AI_EDIT_ATTESTATION');const result=await applyAIProposal(owner,proposal.id);
   assert(result.revision.snapshot.elements.length>0);assert(Object.values(result.revision.snapshot.measurements).every((m:any)=>m.reviewStatus==='unreviewed'));assert.equal(result.variant.version,created.variant.version+1);
   assert.throws(()=>planningDraftOperations({snapshot:result.revision.snapshot},draft),(error:any)=>error.code==='AI_DRAFT_SCOPE');
   await assert.rejects(()=>call(owner,'planning.design.change',{base_revision_id:created.revision.id,operations},created.variant));
   const stored=await withTenant(owner,db=>one<any>(db,'SELECT snapshot FROM design_revisions WHERE id=$1',[result.revision.id]));assert.deepEqual(stored.snapshot,result.revision.snapshot);
   const input=assistantInputSchema.parse({message:'Ausgewählte Komponente bearbeiten.',context:{path:'studio/'+created.project.id,variantId:created.variant.id,selected_element_ids:[result.revision.snapshot.elements[0].id]}}),prepared=await prepareAssistantContext(owner,input,'https://test.invalid');assert.deepEqual(prepared.context.selectedElementIds,input.context!.selected_element_ids);
   await assert.rejects(()=>prepareAssistantContext(owner,{...input,context:{...input.context!,selected_element_ids:['foreign:component']}},'https://test.invalid'),(error:any)=>error.code==='AI_ELEMENT_SCOPE');
  }
 });
 await test('A planner finds products by everyday words, adopts one and adds an own one; others stay out',async()=>{
  const found=await searchPlanningProducts(owner,{q:'strassaker laterne'});assert.equal(found.corrected?.toLowerCase(),'strassacker laterne');const lantern=[...found.items,...found.builtIn].find((item:any)=>item.manufacturer_sku==='40418 019 00 0 00') as any;assert(lantern);assert.equal(Number(lantern.height_mm),185);
  const key='strassacker-40418-019-00-0-00',first=await call(owner,'catalog.reference.adopt',{key}),again=await call(owner,'catalog.reference.adopt',{key});assert.equal(again.versionId,first.versionId);
  const stored=await withTenant(owner,db=>one<any>(db,'SELECT status,approved_at,validation_report FROM product_variant_versions WHERE id=$1',[first.versionId]));assert.equal(stored.status,'source_reference');assert.equal(stored.approved_at,null);assert.equal(stored.validation_report.kind,'manufacturer_public_reference');
  await assert.rejects(()=>call(owner,'catalog.reference.adopt',{key:'does-not-exist'}),(error:any)=>error.code==='NOT_FOUND');await assert.rejects(()=>call(workshop,'catalog.reference.adopt',{key}),(error:any)=>error.code==='FORBIDDEN');
  const name='Synthetikwanne '+randomUUID().slice(0,8),payload={name,width_mm:'1812',depth_mm:'807',height_mm:'',shape:'bathtub_oval',basis:'measured'};
  const own=await call(owner,'catalog.own_product.create',payload),same=await call(owner,'catalog.own_product.create',payload);assert.equal(same.versionId,own.versionId);
  const hit=await searchPlanningProducts(owner,{q:name.split(' ')[1]});assert.deepEqual(hit.items.map((item:any)=>item.id),[own.versionId]);assert.equal((hit.items[0] as any).height_mm,null);assert.equal((hit.items[0] as any).validation_report.kind,'own_product_entry');
  // A size alone finds it as well, within the tolerance of a tape measure.
  assert((await searchPlanningProducts(owner,{q:'wanne 181x81 cm'})).items.some((item:any)=>item.id===own.versionId));
  await assert.rejects(()=>withTenant(owner,db=>db.query('UPDATE product_variant_versions SET width_mm=999 WHERE id=$1',[own.versionId])),/public_product_reference_immutable/);
  assert.equal(await withTenant({...owner,legalEntityId:randomUUID()},db=>one(db,'SELECT id FROM product_variant_versions WHERE id=$1',[own.versionId])),null);
  await assert.rejects(()=>call(workshop,'catalog.own_product.create',payload),(error:any)=>error.code==='FORBIDDEN');await assert.rejects(()=>call(owner,'catalog.own_product.create',{...payload,width_mm:'0'}));await assert.rejects(()=>call(owner,'catalog.own_product.create',{...payload,source_url:'http://unsafe.invalid'}));
 });
 await test('A saved plan becomes an editable quote: stones, products and only one confirmed price, within rights and scope',async()=>{
  const office=actor('Office'),customer=await call(owner,'crm.customer.create',{name:'Synthetic Planangebot '+randomUUID().slice(0,8)}),other=await call(owner,'crm.customer.create',{name:'Synthetic Andere '+randomUUID().slice(0,8)}),site=await call(owner,'projects.site.create',{name:'Synthetic Objekt '+randomUUID().slice(0,6),customer_id:customer.id});
  const adopted=await call(owner,'catalog.reference.adopt',{key:'strassacker-40418-019-00-0-00'}),product=await withTenant(owner,db=>one<any>(db,'SELECT p.id FROM product_variant_versions v JOIN product_variants pv ON pv.id=v.product_variant_id JOIN products p ON p.id=pv.product_id WHERE v.id=$1',[adopted.versionId]));
  const project=await call(owner,'planning.project.create',{name:'Synthetic Planangebot '+randomUUID().slice(0,8),kind:'memorial',customer_id:customer.id,site_id:site.id}),shell=planningDraftOperations({snapshot:project.revision.snapshot},{kind:'memorial_slab',label:'Stele',widthMm:'600',heightMm:'900',thicknessMm:'120'}) as any[];
  const first=await call(owner,'planning.design.change',{base_revision_id:project.revision.id,operations:shell},project.variant),lantern=[{type:'add_element',element:{id:randomUUID(),kind:'catalog_object',label:'Laterne',parentId:first.revision.snapshot.frames[0].id,phase:'planned',locked:false,sourceEvidenceVersionIds:[],transform:{position:{xMm:'0',yMm:'0',zMm:'0'},rotationDeg:{x:'0',y:'0',z:'0'}},productVariantVersionId:adopted.versionId,assetVersionId:null,accuracy:'approximate',footprint:rectangleContour('100','110'),connectionElementIds:[],clearanceElementIds:[]}}];
  const plan=await call(owner,'planning.design.change',{base_revision_id:first.revision.id,operations:lantern},first.variant),page=(ctx:any,query:string)=>{invalidateReads(owner);return loadPage(ctx,'quotes',new URL('https://test.invalid/quotes?create=1&planning_revision_id='+query));};
  const before=await page(office,plan.revision.id),source=before.summary.createSource;assert.equal(source.kind,'planning');assert.equal(before.summary.createInitialValues.customer_id,customer.id);assert.equal(source.lines.length,4);assert.deepEqual(source.lines.slice(2).map((line:any)=>line.description),['Lieferung','Montage']);assert(source.lines[0].description.includes('600 × 900 × 120 mm'));assert.equal(source.priced,0);assert(source.lines.every((line:any)=>line.unit_price===undefined));assert.equal(source.lines[1].product_id,product.id);
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date()),draft=await call(owner,'catalog.sales_price.create',{product_id:product.id,name:'Synthetic Verkaufspreis',amount:'312.50',currency:'EUR',basis_quantity:'1',unit:'piece',tax_rate:'19',min_quantity:'0',valid_from:today,price_basis:'Synthetische Preisgrundlage für den Test'});
  assert.equal((await page(office,plan.revision.id)).summary.createSource.priced,0,'An unconfirmed price is never proposed');await call(owner,'catalog.sales_price.approve',{reason:'Synthetische Bestätigung für den Test'},draft);
  const priced=(await page(office,plan.revision.id)).summary,line=priced.createSource.lines[1];assert.equal(line.unit_price,'312.5');assert.equal(line.price_version_id,draft.id);
  const lines=priced.createSource.lines.map((item:any)=>({...item,unit_price:item.unit_price??'1800',tax_rate:item.tax_rate??'19'})),quote=await call(office,'sales.quote.create',{...priced.createInitialValues,currency:'EUR',lines:lines.slice(0,2).map(({plannedM2,countsAsPart,service,key,...item}:any)=>item)});const saved=await loadPage(office,'quotes/'+quote.id,new URL('https://test.invalid/quotes/'+quote.id));assert.equal(Number(saved.detail.net_total),2112.5);assert(saved.detail.notes.includes('/studio/'+project.project.id));
  // Later changes of the plan are named in the open quote, for people who may see both, and without writing anything.
  assert.equal(saved.summary.planChanges,null);const second={...lantern[0]!,element:{...lantern[0]!.element,id:randomUUID(),label:'Laterne 2'}};
  const later=await call(owner,'planning.design.change',{base_revision_id:plan.revision.id,operations:[second]},plan.variant),open=(ctx:any)=>{invalidateReads(owner);return loadPage(ctx,'quotes/'+quote.id,new URL('https://test.invalid/quotes/'+quote.id));};
  const compared=(await open(office)).summary.planChanges;assert.equal(compared.current,later.revision.revision_number);assert.deepEqual(compared.changes.map((item:any)=>[item.kind,item.from,item.to]),[['quantity','1','2']]);
  assert.equal((await open({...office,permissions:office.permissions.filter((item:string)=>item!=='planning')})).summary.planChanges,null);assert.equal((await open(office)).detail.version,saved.detail.version);
  const recent=await searchPlanningProducts(actor('Planner'),{recent:true});assert.equal(recent.items[0].id,adopted.versionId,'The product of the latest plan comes first');assert.equal(new Set(recent.items.map((item:any)=>item.id)).size,recent.items.length);assert.equal((await searchPlanningProducts({...owner,legalEntityId:randomUUID()},{recent:true})).items.length,0);
  await assert.rejects(()=>page(actor('Planner'),plan.revision.id),(error:any)=>error.code==='FORBIDDEN');await assert.rejects(()=>page(office,plan.revision.id+'&customer_id='+other.id),(error:any)=>error.code==='SOURCE_CUSTOMER_SCOPE');await assert.rejects(()=>page(office,randomUUID()),(error:any)=>error.code==='NOT_FOUND');await assert.rejects(()=>page(office,'x'),(error:any)=>error.code==='PLANNING_SOURCE');
  await assert.rejects(()=>withTenant({...office,legalEntityId:randomUUID()},db=>planningQuoteContext(db,{...office,legalEntityId:randomUUID()},new URL('https://test.invalid/quotes?planning_revision_id='+plan.revision.id))),(error:any)=>error.code==='NOT_FOUND');
 });
 await test('Standing choices add delivery and installation to a quote from a plan, with confirmed prices only',async()=>{
  const office=actor('Office'),defaults=()=>withTenant(owner,db=>one<any>(db,'SELECT * FROM planning_quote_defaults WHERE legal_entity_id=$1',[owner.legalEntityId])),kept=await defaults(),suffix=randomUUID().slice(0,6);
  const service=await call(owner,'catalog.product.create',{name:'Synthetic Montagestunde '+suffix,kind:'service',unit:'h',active:true}),goods=await call(owner,'catalog.product.create',{name:'Synthetic Ware '+suffix,kind:'merchandise',unit:'piece',active:true}),today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date());
  const price=await call(owner,'catalog.sales_price.create',{product_id:service.id,name:'Synthetic Stundensatz',amount:'68',currency:'EUR',basis_quantity:'1',unit:'h',tax_rate:'19',min_quantity:'0',valid_from:today,price_basis:'Synthetische Preisgrundlage für den Test'});await call(owner,'catalog.sales_price.approve',{reason:'Synthetische Bestätigung für den Test'},price);
  const payload={waste_percent:'10',delivery:{enabled:false,product_id:null,basis:'fixed',quantity:'1'},assembly:{enabled:true,product_id:service.id,basis:'fixed',quantity:'6.5'}},set=async(value:any)=>call(owner,'settings.planning_quote.update',value,{version:(await defaults())?.version});
  const saved=await set(payload);assert.equal((await defaults()).assembly_product_id,service.id);
  await assert.rejects(()=>call(office,'settings.planning_quote.update',payload,{version:saved.version}),(error:any)=>error.code==='FORBIDDEN');
  await assert.rejects(()=>call(owner,'settings.planning_quote.update',payload,{version:saved.version+7}));
  await assert.rejects(()=>set({...payload,assembly:{...payload.assembly,product_id:goods.id}}),(error:any)=>error.code==='QUOTE_SERVICE_PRODUCT');await assert.rejects(()=>set({...payload,waste_percent:'101'}),(error:any)=>error.code==='QUOTE_WASTE');
  const project=await call(owner,'planning.project.create',{name:'Synthetic Vorgaben '+suffix,kind:'memorial'}),shell=planningDraftOperations({snapshot:project.revision.snapshot},{kind:'memorial_slab',label:'Stele',widthMm:'600',heightMm:'900',thicknessMm:'120'}) as any[],plan=await call(owner,'planning.design.change',{base_revision_id:project.revision.id,operations:shell},project.variant);
  invalidateReads(owner);const source=(await loadPage(office,'quotes',new URL('https://test.invalid/quotes?create=1&planning_revision_id='+plan.revision.id))).summary.createSource;
  assert.deepEqual(source.services,['assembly']);assert.equal(source.lines.length,2);assert.equal(source.lines[1].quantity,'6.5');assert.equal(source.lines[1].unit,'h');assert.equal(source.lines[1].unit_price,'68');assert.equal(source.lines[1].price_version_id,price.id);
  assert.equal(await withTenant({...owner,legalEntityId:randomUUID()},db=>one(db,'SELECT id FROM planning_quote_defaults LIMIT 1',[])),null);
  await set(kept?{waste_percent:kept.waste_percent,delivery:{enabled:kept.delivery_enabled,product_id:kept.delivery_product_id,basis:kept.delivery_basis,quantity:'1'},assembly:{enabled:kept.assembly_enabled,product_id:kept.assembly_product_id,basis:kept.assembly_basis,quantity:'1'}}:{waste_percent:null,delivery:{enabled:true,product_id:null,basis:'fixed',quantity:'1'},assembly:{enabled:true,product_id:null,basis:'fixed',quantity:'1'}});
 });
 await test('An own stone can be planned with at once, stays a design reference and is stored only once',async()=>{
  const name='Synthetikstein '+randomUUID().slice(0,8),payload={name,family:'granit',color:'#5f7461',origin:'Testland'};
  const own=await call(owner,'catalog.own_stone.create',payload),same=await call(owner,'catalog.own_stone.create',payload);assert.equal(same.versionId,own.versionId);assert.equal(own.material.properties.color,'#5f7461');
  const stored=await withTenant(owner,db=>one<any>(db,'SELECT v.status,v.approved_at,m.active_version_id FROM material_spec_versions v JOIN material_specs m ON m.id=v.material_spec_id WHERE v.id=$1',[own.versionId]));assert.deepEqual({...stored},{status:'source_reference',approved_at:null,active_version_id:own.versionId});
  // Without a colour only names with a known appearance are accepted; nothing is guessed silently.
  await assert.rejects(()=>call(owner,'catalog.own_stone.create',{name:'Qwertzstein',family:'granit'}));assert((await call(owner,'catalog.own_stone.create',{name:'Impala Musterplatte '+randomUUID().slice(0,4),family:'granit'})).versionId);
  await assert.rejects(()=>call(workshop,'catalog.own_stone.create',payload),(error:any)=>error.code==='FORBIDDEN');
  assert.equal(await withTenant({...owner,legalEntityId:randomUUID()},db=>one(db,'SELECT id FROM material_spec_versions WHERE id=$1',[own.versionId])),null);
  const project=await call(owner,'planning.project.create',{name:'Synthetic own stone '+randomUUID().slice(0,8),kind:'memorial'}),slab=planningDraftOperations({snapshot:project.revision.snapshot},{kind:'memorial_slab',label:'TEST Stein',widthMm:'800',heightMm:'1200',thicknessMm:'160'}) as any[];
  const drafted=await call(owner,'planning.design.change',{base_revision_id:project.revision.id,operations:slab},project.variant),stone=drafted.revision.snapshot.elements.find((e:any)=>e.kind==='stone_piece');
  const changed=await call(owner,'planning.design.change',{base_revision_id:drafted.revision.id,operations:[{type:'set_stone_spec',elementId:stone.id,materialSpecVersionId:own.versionId}]},drafted.variant);
  assert.equal(changed.revision.snapshot.elements.find((e:any)=>e.id===stone.id).materialSpecVersionId,own.versionId);await assert.rejects(()=>withTenant(owner,db=>validatePlanningReferences(db,owner,changed.revision.snapshot,true)));
  const page=await loadPage(owner,'studio/'+project.project.id,new URL('https://test.invalid/studio/'+project.project.id));assert(page.related.materials.some((m:any)=>m.id===own.versionId&&m.properties.color==='#5f7461'&&!('tenant_id' in m)));
 });
 await test('Names are chosen in German order whatever the collation of the server',async()=>{
  const mark=randomUUID().slice(0,8);for(const name of ['Zeller','Ärmel','anna','Berg','Öhler'])await call(owner,'crm.customer.create',{name:`${name} ${mark}`});
  const found=await referenceSearch(owner,'customers',{q:mark});assert.deepEqual(found.map((row:any)=>row.name.split(' ')[0]),['anna','Ärmel','Berg','Öhler','Zeller']);
 });
 await test('Public manufacturer catalog imports once, retains provenance, plans a real size and blocks technical release',async()=>{
  const imported=await call(owner,'catalog.reference.import');assert(imported.added>=0&&imported.added<=publicProducts.length);
  // Whatever an earlier import left behind, every sourced product is stored exactly once afterwards.
  const stored=await withTenant(owner,db=>rows<any>(db,"SELECT validation_report->>'publicSourceKey' key FROM product_variant_versions WHERE status='source_reference' AND validation_report->>'catalogVersion'=$1",[PUBLIC_CATALOG_VERSION]));assert.deepEqual(stored.map(row=>row.key).sort(),publicProducts.map(item=>PUBLIC_CATALOG_VERSION+':'+item.key).sort());
  const repeated=await call(owner,'catalog.reference.import');assert.equal(repeated.added,0);
  await assert.rejects(()=>call(employee,'catalog.reference.import'),(error:any)=>error.code==='FORBIDDEN');
  const search=await searchPlanningProducts(owner,{q:'253009'});assert.equal(search.items.length,1);const product=search.items[0] as any;assert.equal(Number(product.width_mm),370);assert.equal(Number(product.depth_mm),480);assert.equal(product.height_mm,null);assert.equal(product.status,'source_reference');assert.equal(product.approved_at,null);assert.equal(product.availability_status,'unknown');assert(product.source_url.startsWith('https://pro.duravit.de/'));
  await assert.rejects(()=>withTenant(owner,db=>db.query('UPDATE product_variant_versions SET width_mm=999 WHERE id=$1',[product.id])),/public_product_reference_immutable/);
  assert.equal(await withTenant({...owner,legalEntityId:randomUUID()},db=>one(db,'SELECT id FROM product_variant_versions WHERE id=$1',[product.id])),null);
  const project=await call(owner,'planning.project.create',{name:'Synthetic sourced catalog '+randomUUID().slice(0,8),kind:'room_plan'}),id=randomUUID();
  const operation={type:'add_element',element:{id,kind:'catalog_object',label:'ME by Starck 253009',parentId:project.revision.snapshot.frames[0].id,phase:'planned',locked:false,sourceEvidenceVersionIds:[],transform:{position:{xMm:'0',yMm:'0',zMm:'0'},rotationDeg:{x:'0',y:'0',z:'0'}},productVariantVersionId:product.id,assetVersionId:null,accuracy:'approximate',footprint:rectangleContour('370','480'),connectionElementIds:[],clearanceElementIds:[]}};
  const changed=await call(owner,'planning.design.change',{base_revision_id:project.revision.id,operations:[operation]},project.variant);
  const saved=changed.revision.snapshot,e=saved.elements.find((row:any)=>row.id===id);assert.equal(e.productVariantVersionId,product.id);assert.equal(e.accuracy,'approximate');assert.equal(saved.measurements[e.heightMeasureId].reviewStatus,'unreviewed');
  await assert.rejects(()=>withTenant(owner,db=>validatePlanningReferences(db,owner,saved,true)),(error:any)=>error.code==='CATALOG_APPROVAL');
  const source=await withTenant(owner,db=>one<any>(db,'SELECT * FROM product_variant_versions WHERE id=$1',[product.id]));const revised=await call(owner,'catalog.product_version.revise',{reason:'Synthetic review to add original technical evidence'},source);assert.equal(revised.status,'draft');assert.equal(revised.previous_version_id,product.id);assert.equal(revised.approved_at,null);
 });
}
