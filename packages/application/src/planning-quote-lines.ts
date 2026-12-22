import {objectShape,type DesignSnapshot} from '@schubert/contracts';
import {dec} from '@schubert/domain';
import {workshopList,type WorkshopMaterial} from '@schubert/geometry';

export type QuoteProduct={product_id:string;name:string;manufacturer:string|null;article:string|null;width:string|null;depth:string|null;height:string|null};
export type QuotePrice={id:string;product_id:string;amount:string;basis_quantity:string;min_quantity:string;currency:string;unit:string;tax_rate:string};
export type QuoteLine={description:string;quantity:string;unit:QuoteUnit;product_id?:string;price_version_id?:string;unit_price?:string;tax_rate?:string;/** Planned area without waste. */plannedM2?:string;countsAsPart?:boolean;service?:'delivery'|'assembly';/** The same part of the plan in every revision. */key?:string};
export type QuoteUnit='piece'|'mm'|'m'|'m2'|'m3'|'kg'|'h'|'day'|'package';
export type QuoteServiceRule={enabled:boolean;product_id:string|null;basis:'fixed'|'piece'|'area';quantity:string};
export type QuoteServices={waste_percent:string|null;delivery:QuoteServiceRule;assembly:QuoteServiceRule};

const plainNumber=(value:string)=>dec(value).toFixed().replace('.',',');
const mm=(value:string|null)=>value===null?null:dec(value).toDecimalPlaces(1).toFixed().replace('.',',');
const size=(values:(string|null)[])=>{const known=values.map(mm).filter(value=>value!==null);return known.length>1?known.join(' × ')+' mm':'';};
/** Workshop remarks on open work, reserve and cut plates do not belong into an offer. */
const forCustomer=(notes:string[])=>notes.filter(note=>!/offen|noch festlegen|ganze Platten/.test(note)).map(note=>note.replace(/, (\d+ Stück, )?ohne Zugabe.*$/,'')).join('. ');
/** Equal edges are named once: "Kanten umlaufend: Gefast 3 mm". */
function edges(list:{side:string;profile:string}[]){
 const sides=new Map<string,string[]>();for(const edge of list)sides.set(edge.profile,[...sides.get(edge.profile)??[],edge.side]);
 return [...sides].map(([profile,named])=>`Kanten ${['unten','rechts','oben','links'].every(side=>named.includes(side))?'umlaufend':named.join(', ')}: ${profile}`).join('\n');
}
const sentence=(...parts:(string|null|undefined)[])=>parts.filter(Boolean).join(', ');
/** The stage of a confirmed price list that fits the quantity. Two equal candidates stay an explicit choice of the person. */
export function clearPrice(prices:readonly QuotePrice[],productId:string,quantity:string,unit:string,currency:string){
 const fitting=prices.filter(price=>price.product_id===productId&&price.unit===unit&&price.currency===currency&&dec(price.min_quantity).lte(quantity)&&dec(price.basis_quantity).gt(0)),stage=fitting.reduce<ReturnType<typeof dec>|null>((best,price)=>!best||dec(price.min_quantity).gt(best)?dec(price.min_quantity):best,null),best=stage?fitting.filter(price=>dec(price.min_quantity).eq(stage)):[];
 return best.length===1?best[0]!:null;
}
function bindPrice(line:QuoteLine,prices:readonly QuotePrice[],currency:string){
 const price=line.product_id?clearPrice(prices,line.product_id,line.quantity,line.unit,currency):null;
 if(price){line.price_version_id=price.id;line.unit_price=dec(price.amount).div(price.basis_quantity).toDecimalPlaces(6).toFixed();line.tax_rate=dec(price.tax_rate).toFixed();}
}
/** Delivery and installation as the company has set them up. What cannot be measured in this plan is named instead of guessed. */
export function quoteServiceLines(lines:readonly QuoteLine[],services:QuoteServices,products:Record<string,{name:string;description:string|null;unit:string|null}>,prices:readonly QuotePrice[],currency:string){
 const added:QuoteLine[]=[],skipped:string[]=[];if(!lines.length)return{lines:added,skipped};
 const pieces=lines.reduce((sum,line)=>line.countsAsPart?sum.plus(line.quantity):sum,dec(0)),area=lines.reduce((sum,line)=>line.plannedM2?sum.plus(line.plannedM2):sum,dec(0));
 for(const [service,label] of [['delivery','Lieferung'],['assembly','Montage']] as const){
  const rule=services[service];if(!rule.enabled)continue;
  const product=rule.product_id?products[rule.product_id]:undefined,quantity=rule.basis==='piece'?pieces:rule.basis==='area'?area:dec(rule.quantity);
  if(quantity.lte(0)){skipped.push(rule.basis==='area'?`${label}: kein Belag im Plan`:`${label}: keine Bauteile im Plan`);continue;}
  const line:QuoteLine={description:product?[product.name,product.description?.trim()].filter(Boolean).join('\n'):label,quantity:quantity.toFixed(),unit:rule.basis==='piece'?'piece':rule.basis==='area'?'m2':(product?.unit as QuoteUnit|null)??'piece',service,key:'service:'+service,...(product?{product_id:rule.product_id!}:{})};
  bindPrice(line,prices,currency);added.push(line);
 }
 return{lines:added,skipped};
}
/**
 * Positions of a quote as the plan describes them: every stone, covering, inscription and product with its dimensions.
 * Coverings carry the company's own waste rate only when one is set, and say so; a price appears only when exactly one confirmed price fits.
 */
export function quoteLinesFromPlan(snapshot:DesignSnapshot,materials:Record<string,WorkshopMaterial>,products:Record<string,QuoteProduct>,prices:readonly QuotePrice[],currency:string,wastePercent:string|null=null):QuoteLine[]{
 const lines:QuoteLine[]=[],layers=new Map<string,number>();
 const stones=new Map<string,QuoteLine>();
 for(const row of workshopList(snapshot,materials).rows){
  const covering=row.use==='Belag',border=row.use==='Grabeinfassung',material=row.material??'Material noch offen',what=(label:string)=>label===row.use||covering?label:`${row.use} „${label}“`;
  const facts=covering?[forCustomer(row.notes),wastePercent?`Fläche laut Plan ${plainNumber(row.areaM2)} m², zuzüglich ${plainNumber(wastePercent)} % Verschnitt`:'Fläche laut Plan, ohne Verschnitt']:[row.finishes.join(', '),edges(row.edges),row.machining.length?'Bearbeitung: '+row.machining.join('; '):'',border?forCustomer(row.notes):''];
  const dimensions=covering?(row.thicknessMm?`Stärke ${mm(row.thicknessMm)} mm`:''):size([row.lengthMm,row.widthMm,row.thicknessMm]),text=(label:string)=>[sentence(what(label),material,dimensions),...facts.filter(Boolean)].join('\n'),description=text(row.label);
  if(covering){const layer=layers.get(row.elementId)??0;layers.set(row.elementId,layer+1);if(dec(row.areaM2).gt(0))lines.push({key:`${row.elementId}:${layer}`,description,quantity:wastePercent?dec(row.areaM2).times(dec(wastePercent).div(100).plus(1)).toDecimalPlaces(3).toFixed():row.areaM2,unit:'m2',plannedM2:row.areaM2});continue;}
  // Equal stones, such as the steps of a staircase, become one position; only their running number is left out.
  const plain=text(row.label.replace(/\s\d+$/,'')),known=stones.get(plain);if(known){known.quantity=dec(known.quantity).plus(1).toFixed();known.description=plain;}else{const line:QuoteLine={key:row.elementId,description,quantity:'1',unit:'piece',countsAsPart:true};stones.set(plain,line);lines.push(line);}
 }
 for(const element of snapshot.elements)if(element.kind==='inscription'&&element.phase==='planned'&&element.exactText.trim()){
  const letters=Array.from(element.exactText).filter(char=>!/\s/.test(char)).length;
  lines.push({key:element.id,description:[`Inschrift, ${letters} Zeichen ohne Leerzeichen`,element.exactText.trim()].join('\n'),quantity:'1',unit:'piece'});
 }
 const objects=new Map<string,{line:QuoteLine;count:number}>();
 for(const element of snapshot.elements){
  if(element.kind!=='catalog_object'||element.phase!=='planned')continue;
  const product=element.productVariantVersionId?products[element.productVariantVersionId]:undefined,key=product?element.productVariantVersionId!:element.label+'|'+(element.displayShape??''),known=objects.get(key);if(known){known.count++;continue;}
  const name=product?[...new Set(product.name.split(' · ').map(part=>part.trim()))].join(' · '):element.label;
  const description=product?[product.manufacturer&&!name.toLowerCase().startsWith(product.manufacturer.toLowerCase())?product.manufacturer+' '+name:name,sentence(product.article&&!name.includes(product.article)?'Artikel '+product.article:null,size([product.width,product.depth,product.height]))].filter(Boolean).join('\n'):[element.label,sentence(element.displayShape&&objectShape(element.displayShape)?.label!==element.label?objectShape(element.displayShape)?.label:null,'Produkt noch offen')].join('\n');
  objects.set(key,{count:1,line:{key:'object:'+key,description,quantity:'1',unit:'piece',countsAsPart:true,...(product?{product_id:product.product_id}:{})}});
 }
 for(const {line,count} of objects.values()){
  line.quantity=String(count);bindPrice(line,prices,currency);
  lines.push(line);
 }
 return lines;
}
