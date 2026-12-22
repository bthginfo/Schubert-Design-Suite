import type {ActorContext} from '@schubert/contracts';
import {one,rows,type DbClient} from '@schubert/db';
import {dec} from '@schubert/domain';
import {assertOrderScope} from './core.js';
import {planQuoteLines} from './planning-quote-context.js';
import type {QuoteLine} from './planning-quote-lines.js';

export type SavedQuoteLine={id:string;description:string;quantity:string;unit:string};
export type PlanQuoteChange=
 |{kind:'quantity';lineId:string;label:string;unit:string;from:string;to:string;/** Quantity of the position after taking the plan over, including its own waste rate. */quantity:string;description:string}
 |{kind:'design';lineId:string;label:string;from:string;to:string;description:string}
 |{kind:'removed';lineId:string;label:string}
 |{kind:'added';label:string;line:QuoteLine};

const plannedText=/(Fläche laut Plan )([\d.,]+)( m², zuzüglich ([\d.,]+) % Verschnitt)/,german=(value:string)=>value.replace(/\./g,'').replace(',','.');
const plain=(value:string)=>dec(value).toFixed(),shown=(value:string)=>plain(value).replace('.',',');
const text=(value:string)=>value.replace(/\s+/g,' ').trim(),first=(value:string)=>value.split('\n')[0]!.trim(),head=(value:string)=>first(value).split(', ')[0]!;
/** Finished area a saved position was made from; its quantity may contain waste. */
function savedArea(line:SavedQuoteLine){const match=plannedText.exec(line.description);return match?plain(german(match[2]!)):plain(line.quantity);}
function withArea(line:SavedQuoteLine,area:string){
 const match=plannedText.exec(line.description);if(!match)return{quantity:plain(area),description:line.description};
 return{quantity:dec(area).times(dec(german(match[4]!)).div(100).plus(1)).toDecimalPlaces(3).toFixed(),description:line.description.replace(plannedText,`$1${shown(area)}$3`)};
}
/**
 * What a quote would say differently if it were made from the plan of today. Every saved position is recognised through
 * the plan state it came from, so positions a person added, reworded or left out on purpose are never reported.
 */
export function comparePlanQuote(saved:readonly SavedQuoteLine[],then:readonly QuoteLine[],now:readonly QuoteLine[]):PlanQuoteChange[]{
 const free=new Set(saved),origin=new Map<string,SavedQuoteLine>(),changes:PlanQuoteChange[]=[];
 // Equal positions are interchangeable; a looser match must be unambiguous.
 for(const [step,same] of [(a:string,b:string)=>text(a)===text(b),(a:string,b:string)=>first(a)===first(b),(a:string,b:string)=>head(a)===head(b)].entries())
  for(const line of then){if(!line.key||origin.has(line.key))continue;const match=[...free].filter(item=>item.unit===line.unit&&same(item.description,line.description));if(match.length===1||match.length&&step===0){origin.set(line.key,match[0]!);free.delete(match[0]!);}}
 const before=new Map(then.map(line=>[line.key,line])),after=new Set(now.map(line=>line.key));let area=false;
 for(const line of now){
  const earlier=before.get(line.key),own=line.key?origin.get(line.key):undefined;
  if(!own){if(!earlier&&!line.service&&![...free].some(item=>text(item.description)===text(line.description)))changes.push({kind:'added',label:first(line.description),line});continue;}
  const label=first(own.description);
  if(line.plannedM2){
   const from=savedArea(own),renamed=!!earlier&&first(earlier.description)!==first(line.description)&&label===first(earlier.description),named=(value:string)=>renamed?value.replace(label,()=>first(line.description)):value;
   if(dec(from).minus(line.plannedM2).abs().lte('0.005')){if(renamed)changes.push({kind:'design',lineId:own.id,label,from:label,to:first(line.description),description:named(own.description)});continue;}
   area=true;const next=withArea(own,line.plannedM2);next.description=named(next.description);changes.push({kind:'quantity',lineId:own.id,label,unit:line.unit,from,to:plain(line.plannedM2),...next});continue;
  }
  // A number somebody typed on purpose stays; only a number the plan itself changed is reported.
  const moved=!!earlier&&!dec(earlier.quantity).eq(line.quantity)||line.service!==undefined&&line.unit==='m2'&&area;
  if(moved&&!dec(own.quantity).eq(line.quantity))changes.push({kind:'quantity',lineId:own.id,label,unit:line.unit,from:plain(own.quantity),to:plain(line.quantity),quantity:plain(line.quantity),description:own.description});
  if(earlier&&text(earlier.description)!==text(line.description)&&text(own.description)===text(earlier.description))changes.push({kind:'design',lineId:own.id,label,from:first(earlier.description),to:first(line.description),description:line.description});
 }
 for(const line of then){const own=line.key?origin.get(line.key):undefined;if(own&&!after.has(line.key)&&!line.service)changes.push({kind:'removed',lineId:own.id,label:first(own.description)});}
 return changes;
}

const source=/^Quelle: Planung .*, Revision (\d{1,9})[^\n]*\n\/studio\/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})\?variant=([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})/m;
/** Compares an open quote with the current state of the plan named in its internal note. Reading only. */
export async function planningQuoteChanges(db:DbClient,ctx:ActorContext,quote:{status:string;notes?:string|null},lines:readonly any[]){
 if(!['draft','under_review','approved','published'].includes(quote.status)||!ctx.permissions.includes('sales')||!ctx.permissions.includes('planning'))return null;
 const match=source.exec(quote.notes??'');if(!match)return null;
 const [,revision,projectId,variantId]=match,plan=await one<{name:string|null;order_id:string|null;then_snapshot:unknown;now_snapshot:unknown;now_number:number}>(db,
  `SELECT p.name,p.order_id,old.snapshot then_snapshot,head.snapshot now_snapshot,head.revision_number now_number FROM design_variants v JOIN planning_projects p ON p.id=v.planning_project_id
   JOIN design_revisions head ON head.id=v.head_revision_id JOIN design_revisions old ON old.variant_id=v.id AND old.revision_number=$4
   WHERE v.id=$1 AND p.id=$2 AND p.legal_entity_id=$3 AND p.status<>'deleted'`,[variantId,projectId,ctx.legalEntityId,Number(revision)]);
 if(!plan||(await rows(db,"SELECT 1 FROM module_settings WHERE module='planning' AND NOT enabled")).length)return null;
 if(plan.order_id)await assertOrderScope(db,ctx,plan.order_id);
 const then=(await planQuoteLines(db,ctx,plan.then_snapshot)).lines,now=Number(revision)===plan.now_number?then:(await planQuoteLines(db,ctx,plan.now_snapshot)).lines;
 const changes=comparePlanQuote(lines.map(line=>({id:line.id,description:String(line.description),quantity:String(line.quantity),unit:line.unit})),then,now);if(!changes.length)return null;
 return{name:plan.name||'Planung',href:`/studio/${projectId}?variant=${variantId}`,quoted:Number(revision),current:plan.now_number,changes};
}
