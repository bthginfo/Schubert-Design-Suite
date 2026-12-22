import {SIZE_TOLERANCE_MM,normalizeProductText,objectShape,matchesNormalizedProduct,type ProductQuery} from '@schubert/contracts';
import {publicProducts,type PublicProduct} from './catalog-public-data.js';

/** Built-in references, prepared once: with almost two thousand entries nothing is normalized per keystroke. */
const seriesOf=(item:PublicProduct)=>item.name.split(' · ')[0]!.split(/ mit | \d+(?:,\d+)? × /)[0]!;
type Entry={item:PublicProduct;series:string;title:string;words:Set<string>;text:string;sizesMm:(number|null)[]};
const entries:readonly Entry[]=publicProducts.map(item=>{const title=normalizeProductText([item.manufacturer,item.name,item.article].join(' '));return{item,series:seriesOf(item),title,words:new Set(title.split(' ')),text:normalizeProductText([item.manufacturer,item.name,item.article,item.notes,item.installation??'',objectShape(item.shape)?.label??''].join(' ')),sizesMm:[Number(item.width),Number(item.depth),item.height===null?null:Number(item.height)]};});
/** Brand and series names correct typing errors before anything is searched. */
export const publicNames:readonly string[]=[...new Set(entries.flatMap(entry=>[entry.item.manufacturer,entry.series]))];
const everyWord=[...new Set(entries.flatMap(entry=>entry.text.split(' ')))];
/** A word that stands in any built-in reference is spelled as intended. */
export const occursInPublicProducts=(word:string)=>everyWord.some(item=>item.includes(word));

/** Kinds as people say them; several neutral forms share one word. */
const kindWord=(shape?:string)=>shape==='cabinet'?'Möbel':shape==='envelope'||!shape?null:objectShape(shape)?.label.split(/,| mit /)[0]??null;
export type Refinement={kind:'maker'|'type'|'series';label:string;count:number;add:string};
/** Counts regardless of capitals; the spelling that is not all capitals is the one to read. */
const counted=(values:(string|null)[])=>{const count=new Map<string,{label:string;count:number}>();for(const value of values)if(value){const key=value.toLowerCase(),known=count.get(key);if(!known)count.set(key,{label:value,count:1});else{known.count++;if(known.label===known.label.toUpperCase())known.label=value;}}return[...count.values()].map(item=>[item.label,item.count] as [string,number]);};
/** Words in the name count more than a related form or a note; sizes count by how close they are. */
function rank(entry:Entry,query:ProductQuery){
 let score=0;
 for(const term of query.terms){
  // A bare number is read as centimetres first, as millimetres only when nothing else fits.
  const size=Math.min(...term.sizesMm.flatMap((wanted,reading)=>entry.sizesMm.map((value,axis)=>value===null||Math.abs(value-wanted)>SIZE_TOLERANCE_MM?99:Math.abs(value-wanted)/10+axis*.2+reading*6)),99);
  // Asking for a basin means the basin, not the tap or cabinet whose name mentions one.
  const kind=!term.shapes.length||entry.item.shape&&term.shapes.includes(entry.item.shape)?0:4;
  const word=kind+(term.text.some(item=>entry.words.has(item))?0:term.text.some(item=>entry.title.includes(item))?.6:!kind&&term.shapes.length?.6:term.text.some(item=>entry.text.includes(item))?4:99);
  score+=Math.min(size,word);
 }
 return score;
}
/** Everything that fits, best first. Equal hits take turns by series, so the first page shows the whole range. */
export function findPublicProducts(query:ProductQuery,accepts:(item:PublicProduct)=>boolean=()=>true){
 const found=entries.filter(entry=>accepts(entry.item)&&matchesNormalizedProduct(query,{text:entry.text,shape:entry.item.shape,sizesMm:entry.sizesMm})),turns=new Map<string,number>();
 const ranked=found.map((entry,index)=>{const score=Math.round(rank(entry,query)),key=score+'|'+entry.item.manufacturer+'|'+entry.series.toLowerCase(),turn=turns.get(key)??0;turns.set(key,turn+1);return{entry,index,score,turn};}).sort((a,b)=>a.score-b.score||a.turn-b.turn||a.index-b.index);
 const makers=counted(found.map(entry=>entry.item.manufacturer)).sort((a,b)=>a[0].localeCompare(b[0],'de')),refine:Refinement[]=[];
 if(makers.length>1)refine.push(...makers.map(([label,count])=>({kind:'maker' as const,label,count,add:label})));
 const types=counted(found.map(entry=>kindWord(entry.item.shape)));if(types.length>1)refine.push(...types.sort((a,b)=>b[1]-a[1]).map(([label,count])=>({kind:'type' as const,label,count,add:label})));
 if(makers.length===1){const series=counted(found.map(entry=>entry.series));if(series.length>1)refine.push(...series.sort((a,b)=>a[0].localeCompare(b[0],'de')).map(([label,count])=>({kind:'series' as const,label,count,add:label})));}
 return{items:ranked.map(row=>row.entry.item),refine};
}
