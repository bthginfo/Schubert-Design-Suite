import {GERMAN,rows,type DbClient} from '@schubert/db';
import {activeStatusSql,type ActorContext} from '@schubert/contracts';

type Period={from:string;to:string;employee?:string};
type Planned={id:string;employee_id?:string|null};

export type BoardPerson={id:string;name:string;team:string|null};
/** Dispatchers see that a person is away or has asked to be, never the reason. */
export type BoardAbsence={employee_id:string;status:'approved'|'requested';starts_on:string;ends_on:string};
export type BoardWork={
 id:string;name:string;kind:string|null;status:string;planned_hours:string|null;due_date:string|null;assigned_to:string|null;
 order_id:string;order_number:string|null;order_title:string|null;customer_name:string|null;place:string|null;plan_id:string|null;
};
export type BoardContext={id:string;order_number:string|null;order_title:string|null;customer_name:string|null;place:string|null;equipment_name:string|null;work_name:string|null;work_kind:string|null;plan_id:string|null};
export type DispatchBoard={people:BoardPerson[];absences:BoardAbsence[];work:BoardWork[];workTotal:number;contexts:BoardContext[]};

const place=(site:string)=>`nullif(concat_ws(', ',nullif(${site}.street,''),nullif(concat_ws(' ',${site}.postal_code,${site}.city),'')),'')`;
/** The newest plan of the order. Only people who may open plans get its reference. */
const plan=(order:string,allowed:string)=>`CASE WHEN ${allowed}::boolean THEN (SELECT pp.id FROM planning_projects pp WHERE pp.order_id=${order} AND pp.legal_entity_id=$1 AND pp.status NOT IN('deleted','cancelled','archived') ORDER BY pp.updated_at DESC,pp.id LIMIT 1) END`;

/**
 * What the planning board needs beside the assignments: who can be planned, who is away, and which open work still has no date.
 * Read only and limited to people who may plan; every change still runs through the workforce.dispatch commands.
 */
export async function dispatchBoard(db:DbClient,ctx:ActorContext,period:Period,assignments:Planned[]):Promise<DispatchBoard>{
 const plans=ctx.permissions.includes('planning')||ctx.permissions.includes('planning.read'),planned=[...new Set(assignments.map(item=>item.employee_id).filter(Boolean))];
 const people=await rows<BoardPerson>(db,`SELECT id,COALESCE(nullif(name,''),number,'Ohne Namen') AS name,nullif(trim(team_name),'') team FROM employees
   WHERE legal_entity_id=$1 AND ((active AND status NOT IN('inactive','deleted','archived') AND (employment_end IS NULL OR employment_end>=$2::date)) OR id=ANY($3::uuid[]))
   AND ($4::uuid IS NULL OR id=$4::uuid)
   ORDER BY (nullif(trim(team_name),'') IS NULL),trim(team_name) ${GERMAN},name ${GERMAN},id LIMIT 200`,[ctx.legalEntityId,period.from,planned,period.employee||null]);
 const absences=await rows<BoardAbsence>(db,`SELECT employee_id,status,starts_on::text,ends_on::text FROM leave_requests
   WHERE legal_entity_id=$1 AND status IN('approved','requested') AND starts_on<$3::date AND ends_on>=$2::date AND employee_id=ANY($4::uuid[])
   ORDER BY starts_on,id LIMIT 500`,[ctx.legalEntityId,period.from,period.to,people.map(person=>person.id)]);
 const open=await rows<BoardWork&{total:number}>(db,`SELECT w.id,COALESCE(nullif(w.name,''),w.title,w.number,'Arbeitspaket') AS name,w.kind,w.status,w.planned_hours::text,w.due_date::text,w.assigned_to,
   w.order_id,o.number order_number,o.title order_title,c.name customer_name,${place('s')} place,${plan('w.order_id','$2')} plan_id,count(*) OVER()::int total
   FROM work_packages w JOIN orders o ON o.id=w.order_id AND o.legal_entity_id=w.legal_entity_id
   LEFT JOIN parties c ON c.id=o.customer_id LEFT JOIN sites s ON s.id=o.site_id
   WHERE w.legal_entity_id=$1 AND w.status IN('open','in_progress') AND ${activeStatusSql('orders','o.status')}
   AND NOT EXISTS(SELECT 1 FROM dispatch_assignments d WHERE d.work_package_id=w.id AND d.status NOT IN('cancelled','deleted'))
   ORDER BY w.due_date NULLS LAST,w.created_at,w.id LIMIT 60`,[ctx.legalEntityId,plans]);
 const contexts=assignments.length?await rows<BoardContext>(db,`SELECT a.id,o.number order_number,o.title order_title,c.name customer_name,COALESCE(nullif(a.location,''),${place('s')}) place,
   e.name equipment_name,w.name work_name,w.kind work_kind,${plan('a.order_id','$3')} plan_id
   FROM dispatch_assignments a LEFT JOIN orders o ON o.id=a.order_id LEFT JOIN parties c ON c.id=o.customer_id LEFT JOIN sites s ON s.id=o.site_id
   LEFT JOIN equipment e ON e.id=a.equipment_id LEFT JOIN work_packages w ON w.id=a.work_package_id
   WHERE a.legal_entity_id=$1 AND a.id=ANY($2::uuid[])`,[ctx.legalEntityId,assignments.map(item=>item.id),plans]):[];
 return {people,absences,work:open.map(({total,...item})=>item),workTotal:open[0]?.total??0,contexts};
}
