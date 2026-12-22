import {z} from 'zod';
import {one} from '@schubert/db';
import {assertPermission,requireRule} from '@schubert/domain';
import {planningCustomerId} from './customer-scope.js';
import {auditEvent,getRecord,type Runtime} from './core.js';

const id=z.uuid();
export const planningCustomer=async(r:Pick<Runtime,'db'>,projectId:string)=>(await one<{customer_id:string|null}>(r.db,`SELECT ${planningCustomerId('p')} customer_id FROM planning_projects p WHERE p.id=$1`,[projectId]))?.customer_id??null;
/** The inquiry follows the work done for it, so nobody maintains the same progress twice. It never moves backwards. */
export async function advanceInquiry(r:Runtime,inquiryId:string|null|undefined,status:'planning'|'quoted'|'won'){
 if(!inquiryId)return;const before={planning:['new','qualifying'],quoted:['new','qualifying','planning','paused'],won:['new','qualifying','planning','quoted','paused','lost']}[status];
 const inquiry=await getRecord(r.db,'inquiries',inquiryId,true);if(!before.includes(inquiry.status))return;
 const payload={source:r.command.name},updated=await r.update('inquiries',inquiry.id,{status},inquiry.version);
 await auditEvent({...r,payload,command:{...r.command,name:'crm.inquiry.'+status,payload}},'inquiries',inquiry.id,Number(updated.version),updated);
}
/** Origin of a new quote. It only counts while the customer is the same; choosing another customer in the form drops it. */
export async function quoteOrigin(r:Runtime,customerId:unknown){
 const inquiryId=id.nullish().parse(r.payload.inquiry_id),projectId=id.nullish().parse(r.payload.planning_project_id),origin:{inquiry_id?:string;planning_project_id?:string}={};
 if(projectId){assertPermission(r.ctx.permissions,'planning');const project=await getRecord(r.db,'planning_projects',projectId),customer=await planningCustomer(r,project.id);
  if(!customer||customer===customerId){origin.planning_project_id=project.id;if(project.inquiry_id)origin.inquiry_id=project.inquiry_id;}}
 if(inquiryId){requireRule(r.ctx.permissions.some(permission=>['crm','crm.read'].includes(permission)),'FORBIDDEN','Anfragen sind für diese Rolle nicht freigegeben.',403);const inquiry=await getRecord(r.db,'inquiries',inquiryId);if(inquiry.customer_id===customerId)origin.inquiry_id=inquiry.id;}
 if(origin.inquiry_id&&(await getRecord(r.db,'inquiries',origin.inquiry_id)).customer_id!==customerId)delete origin.inquiry_id;
 return origin;
}
