import type {StartValues} from '#lib/components/studio/start-draft.ts';

/** Measures typed on the start page wait here until the new plan is open. They never leave the browser on their own. */
let waiting:{projectId:string;values:StartValues}|null=null;
export function offerStart(projectId:string,values:StartValues|null):void{waiting=values?{projectId,values}:null;}
/** Handed over once: a later visit of the same plan starts without them. */
export function takeStart(projectId:string):StartValues|null{const values=waiting?.projectId===projectId?waiting.values:null;if(values)waiting=null;return values;}
