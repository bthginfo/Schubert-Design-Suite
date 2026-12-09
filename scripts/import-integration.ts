import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {withTenant,insertMany,one,rows} from '@schubert/db';
import {baseData,executeCommand,referenceSearch} from '@schubert/application';
import {stageImportRows,readDelimitedTable} from '../packages/application/src/import-staging.js';
import type {ActorContext} from '@schubert/contracts';

/** Bytes as a German Windows program writes them (Windows-1252). */
const windows=(text:string)=>Uint8Array.from([...text].map(char=>char.charCodeAt(0)));
export async function importIntegration(actor:(role:string)=>ActorContext,test:(label:string,run:()=>Promise<void>)=>Promise<void>){
 const owner=actor('Owner'),employee=actor('Employee');
 const run=(name:string,payload:Record<string,unknown>,record?:any)=>executeCommand(owner,{name,id:record?.id,expectedVersion:record?.version,idempotencyKey:randomUUID(),payload});
 const record=(table:string,id:string)=>withTenant(owner,db=>one<any>(db,'SELECT * FROM '+table+' WHERE id=$1',[id]));
 /** A batch whose file has been read: staging itself is exercised against PostgreSQL, the private file store is not needed. */
 async function stage(marker:string,name:string,mapping:Record<string,string>,csv:string){
  const batchId=randomUUID(),jobId=randomUUID();
  await withTenant(owner,async db=>{await insertMany(db,'import_batches',[{...baseData(owner),id:batchId,name,source_system:'diestein',import_kind:'customers',mapping,status:'processing'}]);await insertMany(db,'job_runs',[{...baseData(owner),id:jobId,name:'Synthetic staging '+marker,job_type:'migration.stage',payload:{batchId},status:'running',fencing_token:1,lease_until:new Date(Date.now()+60000)}]);});
  await stageImportRows(owner,await record('job_runs',jobId),await record('import_batches',batchId),'import_batches',readDelimitedTable(windows(csv)),'synthetic-'+marker);
  return{batchId,jobId,staged:await withTenant(owner,db=>rows<any>(db,'SELECT * FROM staging_records WHERE batch_id=$1 ORDER BY row_number',[batchId]))};
 }
 await test('A column-mapped DIESTEIN customer list stages with its values, is recognised again and never accepts a row without its number',async()=>{
  const marker=randomUUID().slice(0,8),number='SYN-'+marker+'-1',csv=`KdNr;Name1;Straße;PLZ;Ort\r\n${number};Synthetik Müller ${marker};Hauptstraße 1;85049;Ingolstadt\r\n;Synthetik ohne Nummer ${marker};Weg 2;85049;Ingolstadt\r\n`,batches:string[]=[],jobs:string[]=[];
  try{
   // The earlier editor saved {Quellspalte: Zielfeld}; such a batch must keep working.
   const first=await stage(marker,'Synthetische DIESTEIN-Kundenliste '+marker,{KdNr:'legacy_id',Name1:'name','Straße':'street',PLZ:'postal_code',Ort:'city'},csv);batches.push(first.batchId);jobs.push(first.jobId);
   assert.equal(first.staged.length,2);const [good,missing]=first.staged;
   assert.deepEqual(good.data,{legacy_id:number,name:'Synthetik Müller '+marker,street:'Hauptstraße 1',postal_code:'85049',city:'Ingolstadt'});assert.equal(good.legacy_id,number);assert.deepEqual(good.errors,[]);assert.equal(good.status,'matched');
   assert.deepEqual(missing.errors,['Zeile 3: Die DIESTEIN-Nummer fehlt. Ohne sie kann der Eintrag später nicht wiedererkannt werden.']);assert.equal(missing.legacy_id,null);assert.equal(missing.status,'needs_review');
   let batch=await record('import_batches',first.batchId);assert.equal(batch.status,'needs_review');assert.deepEqual(batch.mapping,{legacy_id:'KdNr',name:'Name1',street:'Straße',postal_code:'PLZ',city:'Ort'});assert.equal(batch.validation_report.needsReview,1);
   await assert.rejects(()=>run('migration.import.commit',{row_ids:[good.id,missing.id]},batch),(error:any)=>error.code==='IMPORT_ROWS');
   await assert.rejects(()=>run('migration.import.row.update',{entity_type:'customers',data:{name:'Synthetik ohne Nummer '+marker}},missing),(error:any)=>error.code==='IMPORT_ROW'&&error.message==='Zeile 3: Die DIESTEIN-Nummer fehlt. Ohne sie kann der Eintrag später nicht wiedererkannt werden.');
   const fixed=await run('migration.import.row.update',{entity_type:'customers',data:{legacy_id:'SYN-'+marker+'-2',name:'Synthetik ohne Nummer '+marker}},missing);assert.equal(fixed.legacy_id,'SYN-'+marker+'-2');assert.equal(fixed.status,'reviewed');
   batch=await run('migration.import.commit',{row_ids:[good.id]},await record('import_batches',first.batchId));assert.equal(batch.validation_report.imported,1);assert.equal(batch.status,'needs_review');
   const party=await withTenant(owner,db=>one<any>(db,'SELECT p.* FROM parties p JOIN legacy_id_map m ON m.entity_id=p.id WHERE m.source_system=$1 AND m.entity_type=$2 AND m.legacy_id=$3',['diestein','customers',number]));
   assert.equal(party.name,'Synthetik Müller '+marker);assert.equal(party.street,'Hauptstraße 1');assert.equal(party.postal_code,'85049');assert.equal(party.is_customer,true);
   // The same export again, now with the mapping the editor produces today: one customer, one documented duplicate.
   const second=await stage(marker,'Synthetische Wiederholung '+marker,{legacy_id:'KdNr',name:'Name1',street:'Straße',postal_code:'PLZ',city:'Ort'},csv);batches.push(second.batchId);jobs.push(second.jobId);
   assert.deepEqual(second.staged[0].data,good.data);const repeated=await run('migration.import.commit',{row_ids:[second.staged[0].id]},await record('import_batches',second.batchId));
   assert.equal(repeated.validation_report.imported,0);assert.equal(repeated.validation_report.duplicates,1);
   assert.equal((await withTenant(owner,db=>one<any>(db,'SELECT count(*)::int n FROM parties WHERE name=$1',['Synthetik Müller '+marker]))).n,1);
  }finally{await withTenant(owner,async db=>{const parties=await rows<any>(db,'SELECT entity_id FROM legacy_id_map WHERE batch_id=ANY($1::uuid[])',[batches]);await db.query('DELETE FROM legacy_id_map WHERE batch_id=ANY($1::uuid[])',[batches]);await db.query('DELETE FROM staging_records WHERE batch_id=ANY($1::uuid[])',[batches]);await db.query('DELETE FROM parties WHERE id=ANY($1::uuid[])',[parties.map(row=>row.entity_id)]);await db.query('DELETE FROM job_runs WHERE id=ANY($1::uuid[])',[jobs]);await db.query('DELETE FROM import_batches WHERE id=ANY($1::uuid[])',[batches]);});}
 });
 await test('Import batches can be picked for the cutover only with the import permission, and a draft keeps source and content editable',async()=>{
  const marker='Synthetic picker '+randomUUID(),batchId=randomUUID();
  await withTenant(owner,db=>insertMany(db,'import_batches',[{...baseData(owner),id:batchId,name:marker,source_system:'csv',import_kind:'customers',mapping:{},status:'draft'}]));
  try{
   const found=await referenceSearch(owner,'imports',{q:marker}) as any[];assert(found.some(row=>row.id===batchId&&String(row.name).includes(marker)));
   assert(!employee.permissions.includes('imports'));await assert.rejects(()=>referenceSearch(employee,'imports',{q:marker}),(error:any)=>error.code==='FORBIDDEN'&&error.status===403);
   for(const ctx of [{...owner,legalEntityId:randomUUID()},{...owner,tenantId:randomUUID()}])assert(!((await referenceSearch(ctx,'imports',{q:marker})) as any[]).some(row=>row.id===batchId));
   const updated=await run('migration.import.update',{name:marker,source_system:'diestein',import_kind:'suppliers',mapping:{legacy_id:'LiefNr',name:'Firma'}},await record('import_batches',batchId));
   assert.equal(updated.source_system,'diestein');assert.equal(updated.import_kind,'suppliers');assert.deepEqual(updated.mapping,{legacy_id:'LiefNr',name:'Firma'});
   await assert.rejects(()=>run('migration.import.update',{name:marker,source_system:'unbekannt'},updated));
  }finally{await withTenant(owner,db=>db.query('DELETE FROM import_batches WHERE id=$1',[batchId]));}
 });
}
