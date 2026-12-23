import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

/** Every migration file with its checksum, in the order it is applied. */
export async function readMigrations(folder){
 const names=(await readdir(folder)).filter(name=>name.endsWith('.sql')).sort();
 return Promise.all(names.map(async name=>{const sql=await readFile(folder+'/'+name,'utf8');return{name,sql,checksum:createHash('sha256').update(sql).digest('hex')};}));
}
const quoted=name=>{if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name))throw new Error('Unexpected table name');return '"'+name+'"';};
const rows=async(db,sql,values)=>(await db.query(sql,values)).rows;
async function rowCounts(db){
 const tables=(await rows(db,"SELECT c.relname FROM pg_class c WHERE c.relkind='r' AND c.relnamespace='public'::regnamespace AND c.relname<>'schema_migrations' ORDER BY 1")).map(row=>row.relname),counts={};
 for(const table of tables)counts[table]=Number((await rows(db,'SELECT count(*) count FROM '+quoted(table)))[0].count);
 return counts;
}
/**
 * Applies all outstanding migrations of one release in a single transaction. Nothing stays behind when any
 * step or check fails: neither half a schema nor a table without row security, nor a lost business record.
 * `release`: tenantId, legalEntityId, lastMigration, unscopedTables (new tables that knowingly have no tenant policy).
 */
export async function runMaintenance(db,sources,release){
 const applied=[];
 await db.query("SET lock_timeout='8s'; SET statement_timeout='60s'");await db.query('SELECT pg_advisory_lock(4201781)');
 try{
  if(sources.at(-1)?.name!==release.lastMigration)throw new Error('Unexpected release: last migration is '+sources.at(-1)?.name);
  const initial=await rows(db,'SELECT name,checksum FROM schema_migrations ORDER BY name');
  for(const old of initial){const source=sources.find(x=>x.name===old.name);if(!source)throw new Error('The database is ahead of this release: '+old.name);if(source.checksum!==old.checksum)throw new Error('An applied migration changed: '+old.name);}
  const open=sources.filter(x=>!initial.some(y=>y.name===x.name)),newest=initial.at(-1)?.name??'';
  for(const migration of open){if(migration.name<newest)throw new Error('A predecessor is missing: '+migration.name);if(/^\s*(COMMIT|ROLLBACK)\b/im.test(migration.sql))throw new Error('A migration must not end the transaction itself: '+migration.name);}
  const role=(await rows(db,"SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname='schubert_app'"))[0];
  if(!role||role.rolsuper||role.rolbypassrls)throw new Error('Application role privilege mismatch.');
  // Name lists sort in German order. Without this collation every selection field would fail.
  if(!(await rows(db,"SELECT 1 FROM pg_collation WHERE collname='de-x-icu'")).length)throw new Error('German collation de-x-icu is missing.');
  await db.query("SELECT set_config('app.tenant_id',$1,false),set_config('app.legal_entity_id',$2,false)",[release.tenantId,release.legalEntityId]);
  if(!(await rows(db,'SELECT 1 FROM legal_entities WHERE id=$1',[release.legalEntityId])).length)throw new Error('Legal entity not found.');
  const before=await rowCounts(db);let after;
  await db.query('BEGIN');
  try{
   for(const migration of open){
    try{await db.query(migration.sql);await db.query('INSERT INTO schema_migrations(name,checksum)VALUES($1,$2)',[migration.name,migration.checksum]);applied.push(migration.name);}
    catch(error){throw new Error('Migration failed: '+migration.name+'; code '+(error.code??error.message),{cause:error});}
   }
   const backup=(await rows(db,"SELECT 1 FROM pg_roles WHERE rolname='schubert_backup'")).length>0;
   if(backup)await db.query('GRANT SELECT ON ALL TABLES IN SCHEMA public TO schubert_backup');
   after=await rowCounts(db);
   const created=Object.keys(after).filter(table=>!(table in before));
   for(const table of created){
    const state=(await rows(db,"SELECT relrowsecurity r,relforcerowsecurity f,(SELECT count(*) FROM pg_policy WHERE polrelid=c.oid)::int policies FROM pg_class c WHERE oid=$1::regclass",[table]))[0];
    if(!release.unscopedTables.includes(table)&&!(state.r&&state.f&&state.policies))throw new Error('Row security missing: '+table);
    if(!(await rows(db,"SELECT has_table_privilege('schubert_app',$1,'SELECT') ok",[table]))[0].ok)throw new Error('Application cannot read: '+table);
    if(backup){const right=(await rows(db,"SELECT has_table_privilege('schubert_backup',$1,'SELECT') r,has_table_privilege('schubert_backup',$1,'INSERT') w",[table]))[0];if(!right.r||right.w)throw new Error('Backup reader rights are wrong: '+table);}
   }
   for(const [table,count] of Object.entries(before))if(after[table]===undefined||after[table]<count)throw new Error('Records would be lost: '+table);
   await db.query('COMMIT');
   return{applied,verified:sources.length,createdTables:created,changedCounts:Object.fromEntries(Object.entries(after).filter(([table,count])=>table in before&&before[table]!==count).map(([table,count])=>[table,[before[table],count]])),records:Object.values(after).reduce((sum,count)=>sum+count,0)};
  }catch(error){await db.query('ROLLBACK');throw error;}
 }finally{await db.query('SELECT pg_advisory_unlock(4201781)').catch(()=>{});}
}
/** How old the last proven backup is and how the latest attempts ended. Read-only, for the release protocol. */
export async function backupState(db){
 const state=(await rows(db,"SELECT status,last_snapshot_at,dirty_version::text,backed_version::text FROM backup_states ORDER BY updated_at DESC LIMIT 1"))[0]??null;
 const jobs=await rows(db,"SELECT status,left(last_error,200) last_error,updated_at FROM job_runs WHERE job_type='backup.create' ORDER BY updated_at DESC LIMIT 3");
 return{state,jobs};
}
/** The encrypted backup reads as a role of its own, never as the owner. */
export async function ensureBackupReader(db,secret){
 const role=(await rows(db,"SELECT rolsuper,rolcreatedb,rolcreaterole,rolbypassrls FROM pg_roles WHERE rolname='schubert_backup'"))[0];
 if(role&&Object.values(role).some(Boolean))throw new Error('Backup reader privilege drift');
 if(!role){await db.query("CREATE ROLE schubert_backup LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT PASSWORD '"+secret.replaceAll("'","''")+"'");await db.query('ALTER ROLE schubert_backup SET default_transaction_read_only=on');}
 await db.query('GRANT USAGE ON SCHEMA public TO schubert_backup');await db.query('GRANT SELECT ON ALL TABLES IN SCHEMA public TO schubert_backup');await db.query('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO schubert_backup');
}
async function build(){
 if(process.env.VERCEL_ENV!=='production')throw new Error('Maintenance is restricted to a production build.');
 const release=JSON.parse(await readFile('release.json','utf8')),names=Object.keys(process.env).filter(name=>/(^|_)DATABASE_URL_UNPOOLED$/.test(name));
 if(names.length!==1)throw new Error('Exactly one unpooled migration connection is required, found '+names.length+'.');
 const connectionString=process.env[names[0]],target=new URL(connectionString);
 if(target.hostname!==release.host||decodeURIComponent(target.username)==='schubert_app')throw new Error('The connection is not the production owner named in the release.');
 const {default:pg}=await import('pg'),db=new pg.Client({connectionString,ssl:{rejectUnauthorized:true}});await db.connect();
 try{
  if(process.env.BACKUP_DB_PASSWORD)await ensureBackupReader(db,process.env.BACKUP_DB_PASSWORD);
  const evidence={complete:true,commit:release.commit,checkedAt:new Date().toISOString(),...await runMaintenance(db,await readMigrations('migrations'),release),backup:await backupState(db)};
  console.log(JSON.stringify({maintenanceEvidence:evidence}));
  await mkdir('public',{recursive:true});await writeFile('public/index.html','<!doctype html><html lang="de"><meta name="robots" content="noindex"><title>Schemaaktualisierung</title><p>Die Datenbankmigration wurde erfolgreich geprüft.</p></html>');
  await writeFile('public/maintenance.json',JSON.stringify({complete:true,commit:release.commit,applied:evidence.applied}));
 }finally{await db.end();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await build();
