import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import pg from 'pg';
import {backupState,readMigrations,runMaintenance} from './maintenance.mjs';
import {verifyRelease} from './verify-release-database.mjs';

type Runner=(name:string,run:()=>Promise<void>)=>Promise<void>;
/** Rehearses a production release against the disposable test database; every rehearsal ends without a trace. */
export async function maintenanceIntegration(test:Runner,scope:{tenantId:string;legalEntityId:string}){
 assert(process.env.DATABASE_MIGRATION_URL&&process.env.VERCEL_ENV!=='production'&&process.env.APP_ENV!=='production','Only against a disposable database.');
 await test('A production build stops when the database lacks a migration of its release',async()=>{
  const db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();
  try{
   const sources=await readMigrations('packages/db/migrations'),extra={name:'9998_later.sql',sql:'SELECT 1',checksum:'0'};
   assert.deepEqual(await verifyRelease(db,sources),{verified:sources.length,newer:0});assert.equal((await verifyRelease(db,sources.slice(0,-1))).newer,1);
   await assert.rejects(()=>verifyRelease(db,[...sources,extra]),/missing in the database: 9998_later\.sql/);
   await assert.rejects(()=>verifyRelease(db,[{...sources[0]!,checksum:'0'},...sources.slice(1)]),/differ from this release: 0001/);
   await assert.rejects(()=>db.query("DELETE FROM schema_migrations WHERE name='none'"),(error:any)=>error.code==='42501');
  }finally{await db.end();}
 });
 await test('A release applies its migrations completely or not at all',async()=>{
  const db=new pg.Client({connectionString:process.env.DATABASE_MIGRATION_URL});await db.connect();
  try{
   const sources=await readMigrations('packages/db/migrations'),table='rehearsal_'+randomUUID().slice(0,8),next=(name:string,sql:string)=>({name,sql,checksum:createHash('sha256').update(sql).digest('hex')});
   const run=(extra:ReturnType<typeof next>[],unscopedTables:string[]=[],base=sources)=>runMaintenance(db,[...base,...extra],{...scope,unscopedTables,lastMigration:[...base,...extra].at(-1)!.name});
   const untouched=async()=>{assert.equal((await db.query('SELECT to_regclass($1) t',[table])).rows[0].t,null);assert.equal((await db.query('SELECT count(*)::int n FROM schema_migrations')).rows[0].n,sources.length);};
   assert.deepEqual((await run([])).applied,[]);assert(Array.isArray((await backupState(db)).jobs));
   const create=next('9998_rehearsal.sql',`CREATE TABLE ${table}(id uuid PRIMARY KEY,tenant_id uuid NOT NULL);GRANT SELECT,INSERT ON ${table} TO schubert_app`);
   await assert.rejects(()=>run([create,next('9999_broken.sql','SELECT * FROM does_not_exist')]),/9999_broken\.sql; code 42P01/);await untouched();
   await assert.rejects(()=>run([create]),/Row security missing/);await untouched();
   // A table of its own, so the check does not depend on what the fixture happens to contain.
   const kept=table+'_kept';await db.query(`CREATE TABLE ${kept}(id int PRIMARY KEY);INSERT INTO ${kept} VALUES(1),(2)`);
   try{await assert.rejects(()=>run([next('9998_loss.sql',`DELETE FROM ${kept} WHERE id=1`)]),new RegExp('Records would be lost: '+kept));assert.equal((await db.query(`SELECT count(*)::int n FROM ${kept}`)).rows[0].n,2);await untouched();}
   finally{await db.query(`DROP TABLE ${kept}`);}
   await assert.rejects(()=>run([next('9998_commit.sql','SELECT 1;\nCOMMIT;')]),/must not end the transaction/);
   await assert.rejects(()=>run([],[],sources.slice(0,-1)),/ahead of this release/);
   await assert.rejects(()=>run([],[],[{...sources[0]!,checksum:'0'},...sources.slice(1)]),/An applied migration changed/);
   await assert.rejects(()=>runMaintenance(db,sources,{...scope,unscopedTables:[],lastMigration:'0001'}),/Unexpected release/);await untouched();
   assert((await db.query('SELECT count(*)::int n FROM legal_entities')).rows[0].n>0);
  }finally{await db.end();}
 });
}
