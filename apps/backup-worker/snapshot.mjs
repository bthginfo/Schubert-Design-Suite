import pg from 'pg';
export const maxFile=40*1024*1024;
export const check=(ok,code)=>{if(!ok)throw Object.assign(new Error(code),{code});};
/** Always verified TLS; only a database on this very machine, as in a rehearsal, is reached without it. */
export const client=connectionString=>new pg.Client({connectionString,ssl:['localhost','127.0.0.1'].includes(new URL(connectionString).hostname)?undefined:{rejectUnauthorized:true}});
// The audit trail alone grows by many thousand rows a year. The real bound is the size of the compressed snapshot.
const maxTableRows=150000,maxRows=600000;
export async function databaseSnapshot(input){
 const db=client(input.connection);await db.connect();try{
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await db.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.legal_entity_id',$2,true),set_config('app.actor_id','backup-reader',true)",[input.tenantId,input.legalEntityId]);
  const job=(await db.query('SELECT job_type,status,fencing_token,lease_until FROM job_runs WHERE id=$1',[input.jobId])).rows[0];check(job?.job_type==='backup.create'&&job.status==='running'&&String(job.fencing_token)===String(input.fencingToken)&&new Date(job.lease_until)>new Date(),'LIVE_JOB_REQUIRED');
  const columns=(await db.query("SELECT table_name,array_agg(column_name::text) columns,array_agg(column_name::text) FILTER(WHERE data_type IN('numeric','bigint')) numeric_columns FROM information_schema.columns JOIN information_schema.tables USING(table_schema,table_name) WHERE table_schema='public' AND table_type='BASE TABLE' GROUP BY table_name HAVING bool_or(column_name='tenant_id') ORDER BY table_name")).rows;
  const excluded=new Set(['user','portal_token_index','portal_session_index']),selected=columns.filter(t=>!excluded.has(t.table_name));for(const t of selected)check(/^[a-z_][a-z0-9_]*$/.test(t.table_name),'SCHEMA_IDENTIFIER');
  const query=selected.map(t=>`SELECT '${t.table_name}' table_name,COALESCE(jsonb_agg(to_jsonb(t)${t.numeric_columns?.length?'||jsonb_build_object('+t.numeric_columns.map(c=>`'${c}',t."${c}"::text`).join(',')+')':''}),'[]'::jsonb) records FROM(SELECT * FROM "${t.table_name}" WHERE tenant_id=$1${t.table_name==='legal_entities'?' AND id=$2':t.columns.includes('legal_entity_id')?' AND(legal_entity_id=$2 OR legal_entity_id IS NULL)':''} LIMIT ${maxTableRows+1})t`).join(' UNION ALL ');
  const data=(await db.query(query,[input.tenantId,input.legalEntityId])).rows,tables=Object.fromEntries(data.map(t=>[t.table_name,t.records]));
  // As JSON from the database itself: a JavaScript date would cut the microseconds.
  const exact=async sql=>(await db.query('SELECT to_jsonb(t) record FROM('+sql+')t',[input.tenantId])).rows.map(row=>row.record);
  tables.tenants=await exact('SELECT * FROM tenants WHERE id=$1');
  tables.user=await exact('SELECT * FROM "user" WHERE tenant_id=$1');
  tables.account=await exact('SELECT a.* FROM account a JOIN "user" u ON u.id=a."userId" WHERE u.tenant_id=$1');
  // Ephemeral sessions and reset tokens are deliberately revoked after a restore.
  for(const t of ['portal_token_index'])tables[t]=await exact(`SELECT * FROM "${t}" WHERE tenant_id=$1`);
  const schema=(await db.query('SELECT name,checksum,applied_at FROM schema_migrations ORDER BY name')).rows,snapshotAt=(await db.query('SELECT transaction_timestamp() at')).rows[0].at;
  check(Object.values(tables).every(rows=>rows.length<=maxTableRows),'BACKUP_TABLE_LIMIT');const rowCount=Object.values(tables).reduce((n,r)=>n+r.length,0);check(rowCount<=maxRows,'BACKUP_ROW_LIMIT');
  await db.query('COMMIT');const files=new Map();for(const b of tables.blob_objects??[])if(b.status!=='deleted'&&b.storage_key)files.set(b.storage_key,{storageKey:b.storage_key,contentHash:b.content_hash,byteLength:Number(b.size_bytes)});for(const a of tables.archive_objects??[])if(a.status==='archived')files.set(a.object_key,{storageKey:a.object_key,contentHash:a.content_hash,byteLength:Number(a.size_bytes)});
  for(const f of files.values())check(f.storageKey.startsWith(input.tenantId+'/')&&/^[a-f0-9]{64}$/.test(f.contentHash)&&f.byteLength>0&&f.byteLength<=maxFile,'BACKUP_FILE_METADATA');
  return{version:1,tenantId:input.tenantId,legalEntityId:input.legalEntityId,snapshotAt,schema,tables,files:[...files.values()],rowCount,recoveryConfiguration:JSON.parse(process.env.RECOVERY_CONFIGURATION??'{}'),dirtyVersion:tables.backup_states?.[0]?.dirty_version??0,sessionRestorePolicy:'revoke_all',appVersion:process.env.VERCEL_GIT_COMMIT_SHA??'source-build'};
 }finally{await db.end();}
}
