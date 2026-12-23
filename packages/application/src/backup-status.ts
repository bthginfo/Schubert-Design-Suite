import type {ActorContext,BackupStatus} from '@schubert/contracts';
import {one,type DbClient} from '@schubert/db';
/** A copy is renewed after six days at the latest. Eight days without one mean that something does not work. */
export const backupLateSql=(alias:string)=>`(COALESCE(${alias}.last_snapshot_at,${alias}.created_at)<now()-interval '8 days')`;
const underway="job_type='backup.create' AND status IN('pending','retry','running')";
/** Proven copies only: a job that was merely started never counts as a backup. */
export async function backupStatus(db:DbClient,ctx:ActorContext):Promise<BackupStatus>{
 const row=await one<any>(db,`SELECT b.last_snapshot_at,b.dirty_version>b.backed_version changed,${backupLateSql('b')} late,(m.manifest->>'rowCount')::int row_count,(m.manifest->>'fileCount')::int file_count FROM backup_states b LEFT JOIN backup_manifests m ON m.id=b.last_manifest_id WHERE b.legal_entity_id=$1`,[ctx.legalEntityId]);
 const last=await one<any>(db,"SELECT id,status FROM job_runs WHERE legal_entity_id=$1 AND job_type='backup.create' ORDER BY created_at DESC LIMIT 1",[ctx.legalEntityId]);
 return{configured:!!process.env.BACKUP_VAULT_URL,lastAt:row?.last_snapshot_at?new Date(row.last_snapshot_at).toISOString():null,records:row?.row_count??null,files:row?.file_count??null,changed:!!row?.changed,late:!!row?.late,running:['pending','retry','running'].includes(last?.status),failedJob:['failed','unavailable'].includes(last?.status)?last.id:null};
}
/** One reminder per missing copy. While a backup of the last day is still on its way, there is nothing to report yet. */
export async function remindOfLateBackup(db:DbClient,ctx:ActorContext){
 const inserted=await db.query(`INSERT INTO outbox_events(tenant_id,legal_entity_id,event_type,aggregate_type,aggregate_id,aggregate_version,event_sequence,actor_id,correlation_id,payload,status) SELECT $1,$2,'system.backup.overdue.v1','backup_states',b.id,b.version,COALESCE((SELECT max(e.event_sequence)+1 FROM outbox_events e WHERE e.aggregate_type='backup_states' AND e.aggregate_id=b.id AND e.aggregate_version=b.version),0),'scheduled-reconciliation',$3,jsonb_build_object('entityId',b.id,'version',b.version,'lastSnapshot',COALESCE(extract(epoch FROM b.last_snapshot_at)::text,'none')),'pending' FROM backup_states b WHERE b.legal_entity_id=$2 AND ${backupLateSql('b')} AND NOT EXISTS(SELECT 1 FROM job_runs WHERE ${underway} AND created_at>now()-interval '1 day') AND NOT EXISTS(SELECT 1 FROM outbox_events e WHERE e.event_type='system.backup.overdue.v1' AND e.aggregate_id=b.id AND e.payload->>'lastSnapshot'=COALESCE(extract(epoch FROM b.last_snapshot_at)::text,'none')) ON CONFLICT DO NOTHING`,[ctx.tenantId,ctx.legalEntityId,ctx.correlationId]);
 return inserted.rowCount??0;
}
