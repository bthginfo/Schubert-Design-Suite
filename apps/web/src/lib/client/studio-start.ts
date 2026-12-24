import type {StartValues} from '#lib/components/studio/start-draft.ts';

/** Measures typed on the start page wait here until the new plan is open. They never leave the browser on their own. */
let waiting:{projectId:string;values:StartValues}|null=null;
export function offerStart(projectId:string,values:StartValues|null):void{waiting=values?{projectId,values}:null;}
/** Handed over once: a later visit of the same plan starts without them. */
function takeStart(projectId:string):StartValues|null{const values=waiting?.projectId===projectId?waiting.values:null;if(values)waiting=null;return values;}
/**
 * What a plan opens with right after it was created: the original to draw over, or its first part with everything the
 * start page already knows. Nothing for a plan that is simply opened or already has parts.
 */
export function openStart(asked:Pick<URLSearchParams,'get'>,plan:{projectId:string;empty:boolean}):{as:'source'|'first';values:StartValues|null}|null{
  if(asked.get('source')==='1')return{as:'source',values:null};
  if(asked.get('start')!=='1'||!plan.empty)return null;
  return{as:'first',values:takeStart(plan.projectId)};
}
