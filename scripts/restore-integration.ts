import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {databaseSnapshot} from '../apps/backup-worker/snapshot.mjs';
import {restoreTables} from './lib/restore-tables.js';

type Runner=(name:string,run:()=>Promise<void>)=>Promise<void>;
/** Every schema change is read by the backup and restored again. Files, encryption and the deletion journal are covered by restore-exercise.ts. */
export async function restoreIntegration(test:Runner,scope:{tenantId:string;legalEntityId:string}){
 const target=process.env.DATABASE_MIGRATION_URL;assert(target&&process.env.VERCEL_ENV!=='production'&&process.env.APP_ENV!=='production','Only against a disposable database.');
 await test('A backup of the present schema restores completely, row by row and with every foreign key',async()=>{
  const db=new pg.Client({connectionString:target});await db.connect();const jobId=randomUUID(),schema='restore_'+randomUUID().replaceAll('-','');
  try{
   if(!(await db.query("SELECT 1 FROM pg_roles WHERE rolname='schubert_backup'")).rowCount)await db.query('CREATE ROLE schubert_backup NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT');
   await db.query('GRANT USAGE ON SCHEMA public TO schubert_backup');await db.query('GRANT SELECT ON ALL TABLES IN SCHEMA public TO schubert_backup');
   // The integration checks deliberately register originals that never existed; the backup rightly refuses them.
   await db.query('BEGIN');await db.query("SET LOCAL session_replication_role=replica");await db.query("UPDATE blob_objects SET status='deleted' WHERE status<>'deleted' AND(storage_key NOT LIKE tenant_id||'/%' OR content_hash!~'^[a-f0-9]{64}$')");await db.query("UPDATE archive_objects SET status='deleted' WHERE status='archived' AND(object_key NOT LIKE tenant_id||'/%' OR content_hash!~'^[a-f0-9]{64}$')");await db.query('COMMIT');
   await db.query("INSERT INTO job_runs(id,tenant_id,legal_entity_id,name,job_type,payload,status,fencing_token,lease_until)VALUES($1,$2,$3,'Wiederherstellungsprobe','backup.create','{}','running',1,now()+interval '5 minutes')",[jobId,scope.tenantId,scope.legalEntityId]);
   const reader=new URL(target!);reader.searchParams.set('options','-c role=schubert_backup -c default_transaction_read_only=on');
   const taken=await databaseSnapshot({...scope,jobId,fencingToken:'1',connection:reader.toString()}),snapshot=JSON.parse(JSON.stringify(taken)) as typeof taken;
   const base=(await db.query("SELECT c.relname FROM pg_class c JOIN pg_attribute a ON a.attrelid=c.oid AND a.attname='tenant_id' WHERE c.relkind='r' AND c.relnamespace='public'::regnamespace")).rows.map(row=>row.relname as string);
   assert.deepEqual(base.filter(name=>!(name in snapshot.tables)),['portal_session_index']);for(const name of ['tenants','account'])assert(snapshot.tables[name]!.length>0,name);
   await db.query('BEGIN');const restored=await restoreTables(db,schema,snapshot.tables);assert(restored.tables>200&&restored.foreignKeys>400,JSON.stringify(restored));
   for(const name of Object.keys(snapshot.tables)){
    const lost=(await db.query(`SELECT count(*)::int n FROM(SELECT to_jsonb(r) FROM "${schema}"."${name}" r EXCEPT SELECT to_jsonb(p) FROM public."${name}" p)x`)).rows[0].n;assert.equal(lost,0,'Restored values differ: '+name);
    if(base.includes(name)){const own=(await db.query("SELECT 1 FROM pg_attribute WHERE attrelid=$1::regclass AND attname='legal_entity_id'",['public.\"'+name+'\"'])).rowCount&&name!=='user';const all=(await db.query(`SELECT count(*)::int n FROM public."${name}" WHERE tenant_id=$1`+(name==='legal_entities'?' AND id=$2':own?' AND(legal_entity_id=$2 OR legal_entity_id IS NULL)':' AND $2::uuid IS NOT NULL'),[scope.tenantId,scope.legalEntityId])).rows[0].n;assert.equal(snapshot.tables[name]!.length,all,'The backup reader does not see every row: '+name);}
   }
  }finally{await db.query('ROLLBACK').catch(()=>{});await db.query('DELETE FROM job_runs WHERE id=$1',[jobId]).catch(()=>{});await db.end();}
 });
}
