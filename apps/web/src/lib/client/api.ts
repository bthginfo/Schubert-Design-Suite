import {holidayRegion} from '@schubert/domain';
import type { Row } from './types';
import {fieldName,fieldNames,isStatusKey,statusNames,valueName,valueNames} from '@schubert/contracts';
import {authErrorMessage} from './auth-errors';
import {feedbackRequestAction,recordFeedbackStep} from './feedback-context';
import {noteSaved} from './freshness';

export class RequestError extends Error {
  code: string; fields: Record<string,string>; correlationId?: string;
  constructor(message:string, details:Row = {}) { super(message); this.name='RequestError'; this.code=details.code || 'REQUEST_FAILED'; this.fields=details.fields || {}; this.correlationId=details.correlationId; }
}
/** `keepalive` lets the browser finish the request when the page closes or goes into the background meanwhile. */
export async function request(path:string, body?:unknown, method='POST', signal?:AbortSignal, keepalive=false): Promise<any> {
  const trace=feedbackRequestAction(path,body);
  if(trace)recordFeedbackStep(trace.kind,trace.action,'started');
  try {
  let response:Response;
  const headers=new Headers(body instanceof FormData ? undefined : {'Content-Type':'application/json'});
  if(path.startsWith('/api/v1/portal/') && typeof location!=='undefined'){
    const currentAccess=/^\/portal\/([\da-f-]{36})\./i.exec(location.pathname)?.[1];
    if(currentAccess)headers.set('X-Schubert-Portal-Access',currentAccess);
  }
  try { response=await fetch(path,{method,signal,...(keepalive?{keepalive}:{}),credentials:'same-origin',headers,body:body===undefined?undefined:body instanceof FormData?body:JSON.stringify(body)}); }
  catch (cause) { if(signal?.aborted)throw new DOMException('Anfrage beendet','AbortError');throw new RequestError('Der Server ist nicht erreichbar. Ihre Eingaben bleiben erhalten. Bitte prüfen Sie die Verbindung.'); }
  const result=await response.json().catch(()=>null);
  if (!response.ok || result?.ok===false || result?.error) {
    const error=result?.error || {};
    if(path.startsWith('/api/auth/'))throw new RequestError(authErrorMessage(response.status,result?.code,response.headers.get('x-retry-after')),{code:result?.code});
    throw new RequestError(typeof error==='string'?error:error.message || result?.message || `Die Anfrage konnte nicht abgeschlossen werden (${response.status}).`,typeof error==='object'?error:{});
  }
  if(trace)recordFeedbackStep(trace.kind,trace.action,'succeeded');
  if(method!=='GET')noteSaved();
  return result?.result ?? result;
  }catch(error){if(trace)recordFeedbackStep(trace.kind,trace.action,'failed',error instanceof RequestError?error:{code:'REQUEST_FAILED'});throw error;}
}
export type ProgressEvent={stage:string;label:string};
/**
 * POST that accepts newline-delimited progress events. A plain JSON answer (older server, test stub) is handled like request().
 */
export async function progressRequest(path:string,body:unknown,onProgress:(event:ProgressEvent)=>void,signal?:AbortSignal):Promise<any>{
  const trace=feedbackRequestAction(path,body);
  if(trace)recordFeedbackStep(trace.kind,trace.action,'started');
  try{
  let response:Response;
  try{response=await fetch(path,{method:'POST',signal,credentials:'same-origin',headers:{'Content-Type':'application/json',Accept:'application/x-ndjson, application/json'},body:JSON.stringify(body)});}
  catch{if(signal?.aborted)throw new DOMException('Anfrage beendet','AbortError');throw new RequestError('Der Server ist nicht erreichbar. Ihre Eingaben bleiben erhalten. Bitte prüfen Sie die Verbindung.');}
  const fail=(result:any,status:number)=>{const error=result?.error||{};return new RequestError(typeof error==='string'?error:error.message||result?.message||`Die Anfrage konnte nicht abgeschlossen werden (${status}).`,typeof error==='object'?error:{});};
  if(!response.headers.get('content-type')?.includes('application/x-ndjson')||!response.body){
    const result=await response.json().catch(()=>null);
    if(!response.ok||result?.ok===false||result?.error)throw fail(result,response.status);
    if(trace)recordFeedbackStep(trace.kind,trace.action,'succeeded');
    return result?.result??result;
  }
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();let buffer='';
  const handle=(line:string)=>{if(!line.trim())return undefined;const event=JSON.parse(line);if(event.type==='progress'){onProgress({stage:event.stage,label:event.label});return undefined;}if(event.type==='error')throw fail(event,event.status??500);if(event.type==='result')return {value:event.result};return undefined;};
  try{
    while(true){
      const {done,value}=await reader.read();
      if(value)buffer+=value;
      const lines=buffer.split('\n');buffer=done?'':lines.pop()??'';
      for(const line of done?[...lines,buffer]:lines){const outcome=handle(line);if(outcome){if(trace)recordFeedbackStep(trace.kind,trace.action,'succeeded');return outcome.value;}}
      if(done)break;
    }
  }catch(error){if(signal?.aborted)throw new DOMException('Anfrage beendet','AbortError');if(error instanceof RequestError)throw error;throw new RequestError('Die Verbindung wurde während der KI-Anfrage unterbrochen. Ihre Eingaben bleiben erhalten.');}
  throw new RequestError('Die Verbindung wurde während der KI-Anfrage unterbrochen. Ihre Eingaben bleiben erhalten.');
  }catch(error){if(trace)recordFeedbackStep(trace.kind,trace.action,'failed',error instanceof RequestError?error:{code:'REQUEST_FAILED'});throw error;}
}
const pendingKeys=new Map<string,string>();
function stable(value:any):string{if(value===null||typeof value!=='object')return JSON.stringify(value)??'null';if(Array.isArray(value))return '['+value.map(stable).join(',')+']';return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+stable(value[key])).join(',')+'}';}
export async function command(name:string,id:string|undefined,payload:Row={},expectedVersion?:number,key?:string,keepalive=false) {
  const fingerprint=stable({name,id,expectedVersion,payload});
  const idempotencyKey=key||pendingKeys.get(fingerprint)||crypto.randomUUID();
  pendingKeys.set(fingerprint,idempotencyKey);
  const result=await request('/api/v1/commands',{name,id,expectedVersion,idempotencyKey,payload},'POST',undefined,keepalive);
  pendingKeys.delete(fingerprint);
  return result;
}
export const labels=fieldNames;
export const statuses=statusNames;
export const label=fieldName;
export const valueLabels=valueNames;
/** Office wording for a stored media type; the exact type stays in the record. */
export function fileKind(value:string){const known:Record<string,string>={'application/pdf':'PDF','text/csv':'CSV-Tabelle','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'Excel-Tabelle','application/xml':'XML','text/xml':'XML','application/zip':'ZIP-Ordner','application/x-zip-compressed':'ZIP-Ordner','text/plain':'Text','image/svg+xml':'Zeichnung (SVG)','application/dxf':'Zeichnung (DXF)','image/vnd.dxf':'Zeichnung (DXF)','model/gltf-binary':'3D-Modell','model/gltf+json':'3D-Modell'};return known[value]??(value.startsWith('image/')?'Bild':value.startsWith('audio/')?'Aufnahme':value);}
/** Tax-advisor and e-invoice details: the form keeps them in a closed section, the record names them only once filled. */
export const advancedInvoiceKeys=['currency','corrects_invoice_id','planned_transmission_date','recipient_regime','tax_category','tax_exemption_reason','rule_version_id','recipient_profile_version_id','settlement_rule_version_id'];
export function display(value:any,key='',data?:{lookups?:Record<string,{id:string;name:string}[]>}):string{
  if(value===null||value===undefined||value==='')return '—';
  if(typeof value==='boolean')return value?'Ja':'Nein';
  if(value instanceof Date)return Number.isFinite(value.getTime())?new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',...(/_at$/.test(key)?{timeStyle:'short' as const}:{}),timeZone:'Europe/Berlin'}).format(value):'—';
  if((/_id$/.test(key)||key==='assigned_to')&&typeof value==='string'&&data?.lookups){const match=Object.values(data.lookups).flat().find(v=>v.id===value);if(match)return match.name;if(/^[0-9a-f-]{36}$/i.test(value))return 'Bezeichnung nicht verfügbar';}
  if(typeof value==='object')return Array.isArray(value)?`${value.length} Einträge`:Object.entries(value).filter(([,v])=>typeof v!=='object').map(([k,v])=>`${label(k)}: ${v}`).join(' · ');
  if(key==='mime_type')return fileKind(String(value));
  if(key==='holiday_region'||key==='region')return holidayRegion(value);
  if(isStatusKey(key))return statuses[value]||value;
  if(/amount|total_net|total_gross|(?:net|gross|tax)_total|price|budget_net|cost_total|balance|value_eur|value_net/.test(key)&&Number.isFinite(Number(value)))return new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'}).format(Number(value));
  if(/(?:_at|_date|_on|_of)$|^date$/.test(key)&&!Number.isNaN(Date.parse(value)))return new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',...(/_at$/.test(key)?{timeStyle:'short' as const}:{}),timeZone:'Europe/Berlin'}).format(new Date(value));
  if(/quantity|_hours|_mm|_percent$|^days$/.test(key)&&Number.isFinite(Number(value)))return new Intl.NumberFormat('de-DE',{maximumFractionDigits:6}).format(Number(value));
  return valueName(key,value);
}
export function recordName(row:Row={},data?:{lookups?:Record<string,{id:string;name:string}[]>;module?:{singular?:string;fields?:{key:string}[]}|null}) {
 // Areas that ask for a name but not for a title show the same name as their list.
 if(row.name&&!row.action_name&&data?.module?.fields?.some(field=>field.key==='name')&&!data.module.fields.some(field=>field.key==='title'))return row.name;
 const title=row.action_name||row.title||row.name||row.display_name||row.original_name||row.document_number||row.counterparty||row.invoice_number||row.quote_number||row.order_number||row.number||row.customer_number||row.supplier_number||row.document_name;
 if(title)return title;
 if(row.employee_id&&data?.lookups)return [display(row.employee_id,'employee_id',data),row.kind?display(row.kind):''].filter(Boolean).join(' · ');
 return row.job_type?display(row.job_type,'job_type'):data?.module?.singular||row.id||'Eintrag';
}
/** Tones mean: danger = stopped or refused, warning = someone has to act, info = running, success = settled, neutral = not started or closed without result. */
export function statusTone(value:string){
  if(['failed','blocked','conflict','rejected','overdue','disputed','invalid'].includes(value))return 'danger';
  if(['pending','under_review','needs_review','quarantine','waiting','partially_paid','partially_received','unpaid','retry','outcome_unknown','cost_review','needs_clarification','requested','received_unchecked','qualifying','needed','partially_ordered','rework_open','changed_after_release','rest_unbilled'].includes(value))return 'warning';
  if(['in_progress','running','processing','scanning','sending','working','counting','queued','published','sent','issued','planned','scheduled','planning','quoted','new','in_planning','ordered','order_prepared','work_done'].includes(value))return 'info';
  return ['approved','approved_for_accounting','accepted','confirmed','completed','closed','paid','billed_paid','clean','ready','available','active','validated','export_ready','exported','finished','reviewed','received','done','won','settled','supplier_confirmed','allocated','secured'].includes(value)?'success':'neutral';
}
export function displayTimestamp(value:any){if(!value)return '—';const date=new Date(value);return Number.isFinite(date.getTime())?new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeStyle:'medium',timeZone:'Europe/Berlin'}).format(date):'—';}
export function permitted(data:AppDataLike,permission:string){return !!data.context?.permissions?.some(p=>p==='*'||p===permission||p===permission.split('.')[0]+'.*');}
type AppDataLike={context?:{permissions?:string[]}|null};
