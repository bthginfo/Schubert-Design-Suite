import {GERMAN,one,rows,type DbClient} from '@schubert/db';
import type {ActorContext} from '@schubert/contracts';
import {dec} from '@schubert/domain';

type Request={id:string;employee_id:string;kind?:string|null;starts_on:unknown;ends_on:unknown;days:unknown};

/** Work already planned for the person during the requested days. */
export function affectedAssignments(db:DbClient,request:Request){
 return rows<{id:string;title:string|null;starts_at:Date|string;number:string|null}>(db,`SELECT d.id,d.title,d.starts_at,o.number FROM dispatch_assignments d LEFT JOIN orders o ON o.id=d.order_id
   WHERE d.employee_id=$1 AND d.status NOT IN('cancelled','deleted') AND (d.starts_at AT TIME ZONE 'Europe/Berlin')::date<=$3::date
   AND ((d.ends_at-interval '1 microsecond') AT TIME ZONE 'Europe/Berlin')::date>=$2::date ORDER BY d.starts_at,d.id`,[request.employee_id,request.starts_on,request.ends_on]);
}

/** What the approving person needs to see before deciding; the command checks the same facts again. */
export async function leaveDecision(db:DbClient,ctx:ActorContext,request:Request){
 const [assignments,absences,balance]=[
  await affectedAssignments(db,request),
  await rows<{name:string;starts_on:string;ends_on:string;status:string}>(db,`SELECT e.name,to_char(l.starts_on,'YYYY-MM-DD') starts_on,to_char(l.ends_on,'YYYY-MM-DD') ends_on,l.status FROM leave_requests l JOIN employees e ON e.id=l.employee_id
   WHERE l.legal_entity_id=$5 AND l.id<>$4 AND l.employee_id<>$1 AND l.status IN('requested','approved') AND l.starts_on<=$3::date AND l.ends_on>=$2::date ORDER BY l.status,l.starts_on,e.name ${GERMAN} LIMIT 20`,[request.employee_id,request.starts_on,request.ends_on,request.id,ctx.legalEntityId]),
  request.kind==='vacation'?await one<{year:number;entitlement:string|null;ledger:string;drafts:number}>(db,`SELECT y.year::int,(SELECT CASE WHEN count(*)>0 THEN sum(days)::text END FROM leave_entitlements WHERE employee_id=$1 AND year=y.year AND status='approved') entitlement,
   (SELECT COALESCE(sum(days),0)::text FROM leave_ledger WHERE employee_id=$1 AND year=y.year) ledger,(SELECT count(*)::int FROM leave_entitlements WHERE employee_id=$1 AND year=y.year AND status<>'approved') drafts
   FROM(SELECT EXTRACT(year FROM $2::date) AS year)y`,[request.employee_id,request.starts_on]):null];
 const remaining=balance?.entitlement==null?null:dec(balance.entitlement).add(balance.ledger);
 return {own:request.employee_id===ctx.employeeId,assignments,absences,
  balance:balance?{year:balance.year,remaining:remaining?.toString()??null,after:remaining?.minus(String(request.days)).toString()??null,enough:!!remaining?.gte(String(request.days)),draft:balance.drafts>0}:null};
}
