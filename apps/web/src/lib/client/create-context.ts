import {calendarDate,moduleBySlug} from '@schubert/contracts';
import type {Field,Row} from './types';

type Lookups=Record<string,{id:string;name:string}[]>;

/** Proposals only: the editor still requires an explicit save and server validation. */
export function createContext(fields:Field[],lookups:Lookups,params:URLSearchParams,initialValues:Row={}):Row{
 const result:Row={};
 for(const field of fields){
  const proposed=initialValues[field.key]??params.get(field.key)??(field.key==='order_id'?params.get('order'):null);
  if(typeof proposed!=='string'||!proposed)continue;
  if(field.type==='reference'){
   const match=(lookups[field.reference??'']??[]).find(item=>item.id.toLowerCase()===proposed.toLowerCase());
   if(match)result[field.key]=match.id;
  }else if(field.type==='date'&&calendarDate(proposed))result[field.key]=proposed;
  // A missing annual entitlement is opened from the leave request that needs it.
  else if(field.type==='number'&&field.key==='year'&&/^20\d{2}$/.test(proposed))result[field.key]=proposed;
  else if(field.type==='select'&&field.key==='kind'&&proposed==='annual'&&field.options?.some(option=>option.value==='annual'))result[field.key]=proposed;
  // A new stock item for a goods receipt starts empty and in the ordered unit; the receipt then adds the quantity.
  else if(field.type==='select'&&field.key==='unit'&&field.options?.some(option=>option.value===proposed))result[field.key]=proposed;
  else if(field.type==='number'&&field.key==='quantity'&&proposed==='0')result[field.key]=proposed;
  // Editable text comes from explicit in-app start values, never URL text.
  else if(Object.hasOwn(initialValues,field.key)&&['title','notes'].includes(field.key)&&['text','textarea'].includes(field.type)&&proposed.length<=20000)result[field.key]=proposed;
  // A payment that starts at an open document proposes its direction, amount and reference; all of them stay editable.
  else if(Object.hasOwn(initialValues,field.key)&&field.type==='select'&&field.key==='direction'&&field.options?.some(option=>option.value===proposed))result[field.key]=proposed;
  else if(Object.hasOwn(initialValues,field.key)&&field.type==='money'&&field.key==='amount'&&/^\d{1,12}\.\d{2}$/.test(proposed))result[field.key]=proposed.replace('.',',');
  else if(Object.hasOwn(initialValues,field.key)&&field.type==='text'&&['currency','reference'].includes(field.key)&&proposed.length<=140)result[field.key]=proposed;
  // Calendar suggestions are local editable form values, never timestamps from URL input.
  else if(field.type==='datetime-local'&&Object.hasOwn(initialValues,field.key)&&['starts_at','ends_at'].includes(field.key)&&/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(proposed)&&calendarDate(proposed.slice(0,10)))result[field.key]=proposed;
 }
 return result;
}

/** Way from a leave request to the entitlement it lacks; a waiting draft is opened from the list instead. */
export function entitlementHref(employeeId:string,year:number,draft:boolean):string{return '/leave-entitlements?'+new URLSearchParams(draft?{employee_id:employeeId}:{create:'1',employee_id:employeeId,year:String(year),kind:'annual'});}

/** Way from an open document to its payment. */
export function paymentHref(kind:'receivable'|'payable',id:string):string{return '/payments?'+new URLSearchParams({create:'1',[kind+'_id']:id});}

export function dispatchCreateContext(day:string,employeeId?:string):Row{
 if(!calendarDate(day))return {};
 return {starts_at:day+'T08:00',ends_at:day+'T09:00',...(employeeId?{employee_id:employeeId}:{})};
}

/** Carries only relations the target knows: a list refuses a filter it cannot apply instead of showing everything. */
export function createHref(slug:string,context:Record<string,unknown>):string{
 const params=new URLSearchParams({create:'1'}),known=moduleBySlug(slug)?.fields;
 for(const key of ['customer_id','order_id','supplier_id','site_id','grave_plot_id','purchase_order_id',...(slug==='quotes'?['inquiry_id']:[])]){
  if(key!=='inquiry_id'&&known&&!known.some(field=>field.key===key))continue;
  const value=context[key];if(typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))params.set(key,value);
 }
 return '/'+slug+'?'+params;
}
