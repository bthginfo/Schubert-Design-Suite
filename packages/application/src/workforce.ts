import {paidLeaveSlots} from './paid-leave.js';
import {berlinDay} from './business-day.js';
import {manualTime,proposeCorrection,effectiveSessions,dayTotals} from './time-review.js';
import {z} from 'zod';
import {one,rows} from '@schubert/db';
import {DomainError,assertVersion,assertPermission,dec,durationSeconds,laborCost,requireRule} from '@schubert/domain';
import {register,getRecord,nextNumber,hash,assertOrderScope,type Runtime} from './core.js';
import {assertLegalScope} from './catalog.js';
import {affectedAssignments} from './leave-decision.js';
async function ownEmployee(r:Runtime,requested?:string){const employeeId=requested??r.ctx.employeeId;requireRule(employeeId,'EMPLOYEE_REQUIRED','Benutzer zuerst einem Beschäftigten zuordnen.');if(employeeId!==r.ctx.employeeId)assertPermission(r.ctx.permissions,'hr');return getRecord(r.db,'employees',employeeId,true);}
register('workforce.employee.create','hr',async r=>{
 const optional=(value:unknown)=>value===''||value===null?undefined:value;
 const p=z.object({name:z.string().trim().min(2),email:z.preprocess(optional,z.email().optional()),user_id:z.preprocess(optional,z.string().optional()),team_name:z.preprocess(optional,z.string().optional()),employment_start:z.preprocess(optional,z.iso.date().optional()),employment_end:z.preprocess(optional,z.iso.date().optional()),weekly_hours:z.preprocess(optional,z.string().optional()),work_pattern:z.preprocess(optional,z.string().optional()),holiday_region:z.preprocess(optional,z.string().min(1).optional()),annual_leave:z.preprocess(optional,z.string().optional())}).parse(r.payload);
 const hasSchedule=!!(p.weekly_hours||p.work_pattern||p.holiday_region||p.annual_leave);
 let pattern:number[]|null=null;
 if(hasSchedule){
  requireRule(p.employment_start&&p.weekly_hours&&p.work_pattern&&p.holiday_region,'EMPLOYEE_SCHEDULE','Für ein bestätigtes Arbeitsmodell Beschäftigungsbeginn, Wochenstunden, sieben Tagesstunden und Feiertagsregion vollständig angeben. Für ein vorläufiges Profil diese Angaben leer lassen.');
  try{pattern=JSON.parse(p.work_pattern);}catch{requireRule(false,'WORK_PATTERN','Die Tagesstunden bitte als sieben Zahlen für Montag bis Sonntag angeben.');}
  requireRule(Array.isArray(pattern)&&pattern.length===7&&pattern.every(x=>typeof x==='number'&&x>=0&&x<=24),'WORK_PATTERN','Sieben bestätigte Tagesstunden für Montag bis Sonntag angeben.');
  requireRule(dec(pattern.reduce((sum,v)=>sum+v,0)).eq(p.weekly_hours),'WORK_PATTERN_SUM','Wochenstunden stimmen nicht mit den sieben Tagesstunden überein.');
 }
 requireRule(!p.employment_end||p.employment_start&&p.employment_end>=p.employment_start,'EMPLOYMENT_INTERVAL','Beschäftigungsende muss am oder nach dem Beginn liegen.');
 if(p.user_id){
  const membership=await one(r.db,'SELECT user_id FROM memberships WHERE user_id=$1 AND legal_entity_id=$2 AND active FOR UPDATE',[p.user_id,r.ctx.legalEntityId]),existing=await one(r.db,'SELECT id FROM employees WHERE user_id=$1 AND legal_entity_id=$2 AND active',[p.user_id,r.ctx.legalEntityId]);
  requireRule(membership&&!existing,'EMPLOYEE_USER_SCOPE','Einen aktiven, noch nicht verknüpften Zugang dieser Einheit auswählen.');
 }
 const employee=await r.insert('employees',{...p,number:await nextNumber(r.db,r.ctx,'employees','MA'),status:'active'});
 if(hasSchedule&&pattern){
  await r.insert('employment_periods',{employee_id:employee.id,starts_on:p.employment_start,ends_on:p.employment_end??null,weekly_hours:p.weekly_hours,holiday_region:p.holiday_region,status:'active'});
  const keys=['mon','tue','wed','thu','fri','sat','sun'];
  await r.insert('work_schedules',{employee_id:employee.id,valid_from:p.employment_start,...Object.fromEntries(keys.map((key,i)=>[key,pattern![i]])),status:'approved'});
  if(p.annual_leave!==undefined)await r.insert('leave_entitlements',{employee_id:employee.id,year:new Date(p.employment_start!).getUTCFullYear(),days:p.annual_leave,kind:'confirmed_annual',status:'approved'});
 }
 if(p.user_id)await r.db.query('UPDATE memberships SET employee_id=$1,version=version+1 WHERE user_id=$2 AND legal_entity_id=$3',[employee.id,p.user_id,r.ctx.legalEntityId]);
 return employee;
});
const dispatchPayload=z.object({
 title:z.string().trim().min(1).max(20000),employee_id:z.uuid(),order_id:z.uuid(),
 work_package_id:z.uuid().nullable().optional(),
 starts_at:z.union([z.string().min(1),z.date()]).pipe(z.coerce.date()),
 ends_at:z.union([z.string().min(1),z.date()]).pipe(z.coerce.date()),
 equipment_id:z.uuid().nullable().optional(),location:z.string().nullable().optional(),
 required_skill:z.string().nullable().optional(),notes:z.string().nullable().optional()
});
async function validateDispatch(r:Runtime,p:z.infer<typeof dispatchPayload>,exceptId?:string){
 const employee=await getRecord(r.db,'employees',p.employee_id,true),start=p.starts_at,end=p.ends_at;
 assertLegalScope(r,employee);
 requireRule(employee.active&&employee.status!=='inactive','DISPATCH_EMPLOYEE','Die ausgewählte Person ist nicht aktiv.');
 requireRule(end>start,'DISPATCH_INTERVAL','Einsatzende muss nach Beginn liegen.');
 if(p.equipment_id)assertLegalScope(r,await getRecord(r.db,'equipment',p.equipment_id,true));
 assertLegalScope(r,await getRecord(r.db,'orders',p.order_id));
 await assertOrderScope(r.db,r.ctx,p.order_id);
 if(p.work_package_id){
  const work=await getRecord(r.db,'work_packages',p.work_package_id);
  requireRule(work.order_id===p.order_id,'DISPATCH_PACKAGE','Das Arbeitspaket gehört zu einem anderen Auftrag.');
 }
 const conflict=await one<any>(r.db,`SELECT title,employee_id,starts_at,ends_at FROM dispatch_assignments
   WHERE status NOT IN('cancelled','deleted') AND id IS DISTINCT FROM $5::uuid
   AND (employee_id=$1 OR ($2::uuid IS NOT NULL AND equipment_id=$2))
   AND tstzrange(starts_at,ends_at,'[)') && tstzrange($3::timestamptz,$4::timestamptz,'[)') LIMIT 1`,[employee.id,p.equipment_id??null,start,end,exceptId??null]);
 const date=new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Berlin'});
 requireRule(!conflict,'DISPATCH_CONFLICT',conflict?`Überschneidung mit „${conflict.title||'Einsatz'}“. ${date.format(new Date(conflict.starts_at))} bis ${date.format(new Date(conflict.ends_at))}. ${conflict.employee_id===employee.id?employee.name:'Das ausgewählte Betriebsmittel'} ist bereits eingeplant.`:'Einsatz überschneidet sich.',409);
 const absence=await one(r.db,`SELECT id FROM leave_requests WHERE employee_id=$1 AND status='approved'
   AND starts_on<=((($3::timestamptz-interval '1 microsecond') AT TIME ZONE 'Europe/Berlin')::date)
   AND ends_on>=(($2::timestamptz AT TIME ZONE 'Europe/Berlin')::date) LIMIT 1`,[employee.id,start,end]);
 requireRule(!absence,'DISPATCH_ABSENCE','Mitarbeiter ist in diesem Zeitraum nicht verfügbar.',409);
 if(p.required_skill){
  const skill=await one(r.db,"SELECT 1 FROM employee_skills WHERE employee_id=$1 AND skill=$2 AND (valid_until IS NULL OR valid_until>=($3::timestamptz AT TIME ZONE 'Europe/Berlin')::date)",[employee.id,p.required_skill,start]);
  requireRule(skill,'DISPATCH_SKILL','Erforderliche gültige Qualifikation fehlt.');
 }
}
register('workforce.dispatch.create','dispatch',async r=>{
 const payload=dispatchPayload.parse(r.payload);
 await validateDispatch(r,payload);
 return r.insert('dispatch_assignments',{...payload,status:'draft'});
});
register('workforce.dispatch.update','dispatch',async r=>{
 const record=await getRecord(r.db,'dispatch_assignments',r.command.id,true);
 assertLegalScope(r,record);assertVersion(record.version,r.command.expectedVersion);
 requireRule(record.status==='draft','DISPATCH_STATE','Nur Einsatzentwürfe können bearbeitet werden.',409);
 const payload=dispatchPayload.parse({...record,...r.payload});
 await validateDispatch(r,payload,record.id);
 return r.update('dispatch_assignments',record.id,payload,record.version);
});
register('workforce.dispatch.confirmed','dispatch',async r=>{
 const record=await getRecord(r.db,'dispatch_assignments',r.command.id,true);
 assertLegalScope(r,record);assertVersion(record.version,r.command.expectedVersion);
 requireRule(record.status==='draft','INVALID_TRANSITION','Nur ein Einsatzentwurf kann bestätigt werden.',409);
 // Leave, qualification and other plans may have changed since the draft was written.
 await validateDispatch(r,dispatchPayload.parse(record),record.id);
 return r.update('dispatch_assignments',record.id,{status:'confirmed'},record.version);
});
const leaveFields=z.object({kind:z.enum(['vacation','unavailable','other']),starts_on:z.iso.date(),ends_on:z.iso.date(),days:z.string(),notes:z.string().nullable().optional()});
async function validateLeave(r:Runtime,employeeId:string,p:{starts_on:string;ends_on:string;days:string},exceptId?:string){
 requireRule(p.ends_on>=p.starts_on,'LEAVE_INTERVAL','Zeitraum prüfen.');requireRule(dec(p.days).gt(0),'LEAVE_DAYS','Bestätigte Arbeitstage angeben.');
 const overlap=await one<any>(r.db,"SELECT to_char(starts_on,'DD.MM.YYYY') starts_on,to_char(ends_on,'DD.MM.YYYY') ends_on,status FROM leave_requests WHERE employee_id=$1 AND status IN('requested','approved') AND starts_on<=$3::date AND ends_on>=$2::date AND id IS DISTINCT FROM $4::uuid LIMIT 1",[employeeId,p.starts_on,p.ends_on,exceptId??null]);
 requireRule(!overlap,'LEAVE_OVERLAP',overlap?`Für diesen Zeitraum gibt es bereits einen ${overlap.status==='approved'?'genehmigten':'offenen'} Antrag (${overlap.starts_on} bis ${overlap.ends_on}). Bitte den bestehenden Antrag nutzen oder zuerst zurückziehen lassen.`:'Zeitraum überschneidet sich.',409);
}
register('workforce.leave.create','time',async r=>{
 const p=leaveFields.extend({employee_id:z.uuid().nullable().optional(),kind:leaveFields.shape.kind.default('vacation')}).parse(r.payload),employee=await ownEmployee(r,p.employee_id??undefined);
 await validateLeave(r,employee.id,p);return r.insert('leave_requests',{...p,employee_id:employee.id,status:'requested'});
});
register('workforce.leave.update','time',async r=>{
 const request=await getRecord(r.db,'leave_requests',r.command.id,true);assertVersion(request.version,r.command.expectedVersion);
 requireRule(request.status==='requested','LEAVE_STATE','Ein entschiedener Antrag bleibt unverändert. Bei Bedarf stornieren lassen und einen neuen Antrag stellen.',409);
 const employee=await ownEmployee(r,request.employee_id);
 requireRule(!r.payload.employee_id||r.payload.employee_id===request.employee_id,'LEAVE_EMPLOYEE','Ein Antrag bleibt bei der Person, für die er gestellt wurde.');
 const day=(value:unknown)=>value instanceof Date?value.toISOString().slice(0,10):String(value).slice(0,10);
 const p=leaveFields.parse({kind:request.kind??'vacation',notes:request.notes,...r.payload,starts_on:day(r.payload.starts_on??request.starts_on),ends_on:day(r.payload.ends_on??request.ends_on),days:String(r.payload.days??request.days)});
 await validateLeave(r,employee.id,p,request.id);return r.update('leave_requests',request.id,p,request.version);
});
register('workforce.leave.approve','time.approve',async r=>{
 const request=await getRecord(r.db,'leave_requests',r.command.id,true);assertVersion(request.version,r.command.expectedVersion);requireRule(request.status==='requested','LEAVE_STATE','Antrag ist bereits entschieden.');requireRule(request.employee_id!==r.ctx.employeeId,'SELF_APPROVAL','Eigene Anträge benötigen einen anderen Genehmiger.');await getRecord(r.db,'employees',request.employee_id,true);
 const overlap=await one(r.db,"SELECT id FROM leave_requests WHERE employee_id=$1 AND status='approved' AND starts_on<=$3::date AND ends_on>=$2::date AND id<>$4",[request.employee_id,request.starts_on,request.ends_on,request.id]);requireRule(!overlap,'LEAVE_OVERLAP','Für diesen Zeitraum liegt bereits eine bestätigte Abwesenheit vor.');
 const affected=await affectedAssignments(r.db,request);
 if(affected.length&&r.payload.confirm_affected_assignments!==true){
  const date=new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Berlin'}),shown=affected.slice(0,5).map(a=>`„${a.title||'Einsatz'}“${a.number?' ('+a.number+')':''} am ${date.format(new Date(a.starts_at))}`).join('; ');
  throw new DomainError('LEAVE_ASSIGNMENTS',`In diesem Zeitraum ist die Person bereits eingeplant: ${shown}${affected.length>5?` und ${affected.length-5} weitere`:''}. Einsätze umplanen oder ausdrücklich bestätigen, dass sie danach umgeplant werden.`,409,{confirm_affected_assignments:'Betroffene Einsätze zur Kenntnis nehmen und bestätigen.'});
 }
 if(request.kind==='vacation'){
  const year=new Date(request.starts_on).getUTCFullYear();requireRule(year===new Date(request.ends_on).getUTCFullYear(),'LEAVE_YEAR','Jahreswechsel in getrennte Anträge aufteilen.');
  const data=await one<any>(r.db,`SELECT
   COALESCE((SELECT jsonb_agg(x) FROM(SELECT * FROM employment_periods WHERE employee_id=$1 AND status IN('active','approved') ORDER BY starts_on DESC)x),'[]'::jsonb) employment,
   COALESCE((SELECT jsonb_agg(x) FROM(SELECT * FROM work_schedules WHERE employee_id=$1 AND status='approved' ORDER BY valid_from DESC)x),'[]'::jsonb) schedules,
   COALESCE((SELECT jsonb_agg(x) FROM(SELECT region,year,holidays FROM work_calendars WHERE year=$2 AND status='approved')x),'[]'::jsonb) calendars,
   (SELECT CASE WHEN count(*)>0 THEN sum(days) ELSE NULL END FROM leave_entitlements WHERE employee_id=$1 AND year=$2 AND status='approved') entitlement,
   (SELECT COALESCE(sum(days),0) FROM leave_ledger WHERE employee_id=$1 AND year=$2) ledger`,[request.employee_id,year]);
  if(data.entitlement===null){
   const draft=await one<any>(r.db,"SELECT count(*)::int drafts FROM leave_entitlements WHERE employee_id=$1 AND year=$2 AND status<>'approved'",[request.employee_id,year]);
   requireRule(false,'LEAVE_BALANCE',draft?.drafts>0?`Der Urlaubsanspruch ${year} ist noch nicht freigegeben. Unter Team & Dispo → Urlaubsansprüche den Anspruch freigeben und dann erneut genehmigen.`:`Für ${year} ist kein Urlaubsanspruch hinterlegt. Unter Team & Dispo → Urlaubsansprüche den Jahresanspruch anlegen und freigeben, dann erneut genehmigen.`);
  }
  const remaining=dec(data.entitlement).add(data.ledger);
  requireRule(remaining.gte(request.days),'LEAVE_BALANCE',`Resturlaub ${year}: ${remaining.toString().replace('.',',')} Tage, beantragt: ${String(request.days).replace('.',',')} Tage. Den Antrag kürzen oder ablehnen.`);const slots=paidLeaveSlots(request,data);
  await r.insert('leave_ledger',{employee_id:request.employee_id,request_id:request.id,year,days:dec(request.days).neg().toString(),kind:'vacation_taken',reason:'Genehmigter Antrag nach bestätigtem Arbeitsmodell und Feiertagskalender',status:'confirmed'});
  for(const slot of slots)await r.insert('time_account_ledger',{employee_id:request.employee_id,submission_id:null,leave_request_id:request.id,effective_on:slot.on,seconds:slot.seconds,kind:'paid_leave',source_version:request.version,status:'confirmed'});
 }
 return r.update('leave_requests',request.id,{status:'approved'},request.version);
});
register('workforce.leave.cancel','time.approve',async r=>{
 const request=await getRecord(r.db,'leave_requests',r.command.id,true);assertVersion(request.version,r.command.expectedVersion);requireRule(request.status==='approved','LEAVE_STATE','Nur einen genehmigten Antrag nachvollziehbar aufheben.');requireRule(request.employee_id!==r.ctx.employeeId,'SELF_APPROVAL','Eigene Abwesenheit bestätigt eine zweite Person.');requireRule(String(r.payload.reason??'').trim().length>=10,'REASON_REQUIRED','Grund und Abstimmung der Aufhebung dokumentieren.');await getRecord(r.db,'employees',request.employee_id,true);
 const entries=await rows<any>(r.db,"SELECT * FROM time_account_ledger WHERE leave_request_id=$1 AND kind='paid_leave' ORDER BY effective_on",[request.id]);for(const entry of entries)await r.insert('time_account_ledger',{employee_id:request.employee_id,submission_id:null,leave_request_id:request.id,effective_on:entry.effective_on,seconds:-entry.seconds,kind:'paid_leave_reversal',source_version:request.version,status:'confirmed'});
 if(request.kind==='vacation')await r.insert('leave_ledger',{employee_id:request.employee_id,request_id:request.id,year:new Date(request.starts_on).getUTCFullYear(),days:request.days,kind:'vacation_reversal',reason:r.payload.reason,status:'confirmed'});return r.update('leave_requests',request.id,{status:'cancelled',notes:r.payload.reason},request.version);
});
/** An own request that nobody has decided yet can be taken back by the person who asked. */
register('workforce.leave.withdraw','time',async r=>{const request=await getRecord(r.db,'leave_requests',r.command.id,true);assertVersion(request.version,r.command.expectedVersion);requireRule(!!r.ctx.employeeId&&request.employee_id===r.ctx.employeeId,'NOT_FOUND','Eigenen Antrag auswählen.',404);requireRule(request.status==='requested','LEAVE_STATE','Dieser Antrag ist bereits entschieden. Eine genehmigte Abwesenheit storniert die Personalverantwortung.',409);return r.update('leave_requests',request.id,{status:'cancelled'},request.version);});
register('workforce.leave.reject','time.approve',async r=>{const request=await getRecord(r.db,'leave_requests',r.command.id,true);assertVersion(request.version,r.command.expectedVersion);requireRule(request.status==='requested','LEAVE_STATE','Antrag ist bereits entschieden.');requireRule(r.payload.reason,'REASON_REQUIRED','Begründung angeben.');return r.update('leave_requests',request.id,{status:'rejected',notes:String(r.payload.reason)},request.version);});
const rawTime=z.object({command_id:z.string().min(8),device_id:z.string().min(1),client_sequence:z.number().int().nonnegative(),time_session_id:z.uuid(),depends_on_command_id:z.string().nullable().optional(),occurred_at:z.string(),local_recorded_at:z.string().optional(),timezone:z.string().default('Europe/Berlin'),order_id:z.uuid().nullable().optional(),activity:z.string().max(100).optional()});
async function timeCommand(r:Runtime,kind:string){const p=rawTime.parse(r.payload);const resolved=await one<any>(r.db,"SELECT correction_id FROM time_conflicts WHERE actor_id=$1 AND command_id=$2 AND status='resolved'",[r.ctx.actorId,p.command_id]);requireRule(!resolved,'TIME_SOURCE_RESOLVED','Diese Originalaktion ist durch eine genehmigte Korrektur abgeschlossen. Lokale Daten synchronisieren.',409);const employee=await ownEmployee(r);await r.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['time:'+employee.id]);let expected=r.command.expectedVersion;
if(p.depends_on_command_id){const previous=await one<any>(r.db,"SELECT result FROM command_receipts WHERE actor_scope=$1 AND result->>'command_id'=$2 AND command_name LIKE 'workforce.time.%' LIMIT 1",[r.ctx.actorId,p.depends_on_command_id]);
 // A new session only needs its predecessor settled. A decided correction settles it as well as a confirmed receipt.
 const settled=!previous&&kind==='start'&&await one(r.db,"SELECT 1 FROM time_conflicts WHERE actor_id=$1 AND command_id=$2 AND status='resolved'",[r.ctx.actorId,p.depends_on_command_id]);
 requireRule(previous||settled,'DEPENDENCY_WAITING','Die vorhergehende lokale Aktion muss zuerst synchronisiert werden.',409);if(previous)expected=previous.result.version;}
const at=new Date(p.occurred_at);requireRule(!Number.isNaN(at.getTime()),'TIME_POINT','Erfassungszeitpunkt ist ungültig.');requireRule(at.getTime()<=Date.now()+10*60_000,'CLOCK_REVIEW','Geräteuhr liegt in der Zukunft. Rohaufzeichnung bleibt zur Klärung erhalten.',409);
// Only a new choice of order is checked. Time that already runs can always be paused and finished, also after the appointment was cancelled.
const chosenOrder=async(current?:string|null)=>{if(p.order_id&&(['start','switch'].includes(kind)||p.order_id!==current)){await getRecord(r.db,'orders',p.order_id);await assertOrderScope(r.db,r.ctx,p.order_id);}};let session:any;

if(kind==='start'){await chosenOrder();const active=await one(r.db,'SELECT id FROM time_sessions WHERE employee_id=$1 AND active FOR UPDATE',[employee.id]);requireRule(!active,'ACTIVE_TIMER_CONFLICT','Ein anderes Gerät hat bereits eine aktive Erfassung. Beide Aufzeichnungen bleiben zur Klärung erhalten.',409);session=await r.insert('time_sessions',{id:p.time_session_id,employee_id:employee.id,started_at:at,active:true,device_id:p.device_id,timezone:p.timezone,current_order_id:p.order_id??null,current_activity:p.activity??'general',status:'working'});const segment=await r.insert('time_segments',{time_session_id:session.id,employee_id:employee.id,kind:'work',started_at:at,status:'open'});await r.insert('time_allocations',{time_segment_id:segment.id,time_session_id:session.id,employee_id:employee.id,order_id:p.order_id??null,cost_center:p.order_id?null:'unallocated',activity:p.activity??'general',started_at:at,status:'open'});
}else{session=await getRecord(r.db,'time_sessions',p.time_session_id,true);requireRule(session.employee_id===employee.id,'NOT_FOUND','Eigene Zeiterfassung auswählen.',404);requireRule(session.active,'TIME_SESSION_CLOSED','Diese Erfassung ist bereits beendet.',409);await chosenOrder(session.current_order_id);assertVersion(session.version,expected);const segment=await one<any>(r.db,'SELECT * FROM time_segments WHERE time_session_id=$1 AND ended_at IS NULL FOR UPDATE',[session.id]);requireRule(segment,'TIME_SEGMENT_MISSING','Aktives Intervall muss geprüft werden.',409);requireRule(at>=new Date(segment.started_at),'TIME_ORDER','Zeitpunkt liegt vor dem aktuellen Intervall. Geräteuhr und lokale Reihenfolge prüfen.',409);
const allocations=await rows<any>(r.db,'SELECT * FROM time_allocations WHERE time_session_id=$1 AND ended_at IS NULL FOR UPDATE',[session.id]);for(const allocation of allocations){requireRule(at>=new Date(allocation.started_at),'TIME_ORDER','Zuordnungszeit liegt in der Zukunft.');await r.update('time_allocations',allocation.id,{ended_at:at,status:'closed'},allocation.version);}
if(kind==='switch'){requireRule(segment.kind==='work','TIME_PAUSED','Zuerst die Pause beenden.');await r.insert('time_allocations',{time_segment_id:segment.id,time_session_id:session.id,employee_id:employee.id,order_id:p.order_id??null,cost_center:p.order_id?null:'unallocated',activity:p.activity??session.current_activity,started_at:at,status:'open'});session=await r.update('time_sessions',session.id,{current_order_id:p.order_id??null,current_activity:p.activity??session.current_activity},session.version);
}else{requireRule(kind!=='pause'||segment.kind==='work','TIME_STATE','Es läuft bereits eine Pause.',409);requireRule(kind!=='resume'||segment.kind==='break','TIME_STATE','Es läuft bereits eine Arbeitsphase.',409);await r.update('time_segments',segment.id,{ended_at:at,status:'closed'},segment.version);if(kind==='finish')session=await r.update('time_sessions',session.id,{ended_at:at,active:false,status:'finished'},session.version);else{const nextKind=kind==='pause'?'break':'work';const next=await r.insert('time_segments',{time_session_id:session.id,employee_id:employee.id,kind:nextKind,started_at:at,status:'open'});if(nextKind==='work')await r.insert('time_allocations',{time_segment_id:next.id,time_session_id:session.id,employee_id:employee.id,order_id:p.order_id??session.current_order_id,cost_center:p.order_id||session.current_order_id?null:'unallocated',activity:p.activity??session.current_activity,started_at:at,status:'open'});session=await r.update('time_sessions',session.id,{status:nextKind==='break'?'paused':'working'},session.version);}}}
return {...session,command_id:p.command_id,received_at:new Date().toISOString()};}
for(const kind of ['start','pause','resume','switch','finish'])register('workforce.time.'+kind,'time',r=>timeCommand(r,kind));
register('workforce.time.manual','time',manualTime);
register('workforce.time.submit','time',async r=>{
 const employee=await ownEmployee(r),date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(r.payload.date??r.payload.starts_on??berlinDay());
 const sessions=await rows<any>(r.db,"SELECT * FROM time_sessions WHERE employee_id=$1 AND (started_at AT TIME ZONE 'Europe/Berlin')::date=$2 AND status='finished' ORDER BY started_at FOR UPDATE",[employee.id,date]);
 requireRule(sessions.length,'TIME_EMPTY','Keine abgeschlossenen Zeiten zum Einreichen vorhanden.');const snapshot=await effectiveSessions(r.db,sessions.map(x=>x.id));
 for(const session of snapshot)for(const segment of session.segments)requireRule(segment.ended_at,'TIME_OPEN','Offene Aufzeichnung zuerst abschließen.');
 // The limits apply to the whole working day, including parts that were already submitted or approved.
 const whole=await rows<any>(r.db,"SELECT id FROM time_sessions WHERE employee_id=$1 AND (started_at AT TIME ZONE 'Europe/Berlin')::date=$2 AND NOT active",[employee.id,date]);
 const {workSeconds,breakSeconds}=dayTotals((await effectiveSessions(r.db,whole.map(x=>x.id))).flatMap(session=>session.segments));
 const warnings:string[]=[];if(workSeconds>10*3600)warnings.push('Überlange tatsächliche Arbeitszeit prüfen; Daten bleiben vollständig erhalten.');if(workSeconds>6*3600&&breakSeconds<(workSeconds>9*3600?2700:1800))warnings.push('Tatsächliche Pausen unter Prüfschwelle.');
 const submission=await r.insert('time_submissions',{employee_id:employee.id,starts_on:date,ends_on:date,session_ids:sessions.map(x=>x.id),revision_snapshot:snapshot,warnings,status:'submitted'});
 await r.db.query("UPDATE time_sessions SET status='submitted',version=version+1,updated_at=now() WHERE id=ANY($1::uuid[])",[sessions.map(x=>x.id)]);return submission;
});
register('workforce.time.approve','time.approve',async r=>{
 const submission=await getRecord(r.db,'time_submissions',r.command.id,true);assertVersion(submission.version,r.command.expectedVersion);
 requireRule(submission.status==='submitted','TIME_SUBMISSION_STATE','Zeiten sind nicht zur Prüfung eingereicht.');requireRule(submission.employee_id!==r.ctx.employeeId,'SELF_APPROVAL','Eigene Zeiten benötigen einen anderen Prüfer.');
 if(submission.warnings?.length)requireRule(String(r.payload.reason??'').trim().length>=5,'TIME_WARNING_REVIEW','Auffälligkeiten prüfen und betriebliche Entscheidung dokumentieren.');
 const snapshot=submission.revision_snapshot??await effectiveSessions(r.db,submission.session_ids);
 const current=await effectiveSessions(r.db,submission.session_ids);requireRule(current.every(x=>x.status==='submitted'),'TIME_REVIEW_STALE','Eine Sitzung ist inzwischen nicht mehr eingereicht.',409);
 const rates=await rows<any>(r.db,"SELECT * FROM employee_cost_rate_versions WHERE employee_id=$1 AND status='approved' ORDER BY valid_from DESC",[submission.employee_id]);let total=0,index=0;
 for(const session of snapshot)for(const a of session.allocations){
  requireRule(a.ended_at,'TIME_OPEN','Ein Intervall ist noch offen.');const seconds=durationSeconds(a.started_at,a.ended_at);total+=seconds;
  const date=berlinDay(a.started_at),rate=rates.find(x=>new Date(x.valid_from).toISOString().slice(0,10)<=date&&(!x.valid_until||new Date(x.valid_until).toISOString().slice(0,10)>=date));
  await r.insert('labor_cost_ledger',{employee_id:submission.employee_id,submission_id:submission.id,allocation_id:a.id??null,time_session_id:session.id,order_id:a.order_id??null,seconds,rate_version_id:rate?.id??null,amount:rate?laborCost(seconds,rate.rate):null,source_version:submission.version,kind:'approval:'+index++,status:'confirmed'});
  if(!rate)await r.insert('data_quality_issues',{entity_type:'time_submission',entity_id:submission.id,code:'MISSING_COST_RATE',severity:'warning',description:'Interner Kostensatz fehlt. Auftragsmarge unvollständig.',status:'open'});
 }
 await r.insert('time_account_ledger',{employee_id:submission.employee_id,submission_id:submission.id,effective_on:submission.starts_on,seconds:total,kind:'work',source_version:submission.version,status:'confirmed'});
 await r.db.query("UPDATE time_sessions SET status='approved',version=version+1,updated_at=now() WHERE id=ANY($1::uuid[])",[submission.session_ids]);return r.update('time_submissions',submission.id,{status:'approved',approved_by:r.ctx.actorId,approved_at:new Date(),reason:r.payload.reason??null},submission.version);
});
register('workforce.time.propose_correction','time',proposeCorrection);
