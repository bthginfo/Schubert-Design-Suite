import {calculateLines} from '@schubert/domain';
import type {SalesLine} from '@schubert/contracts';
import {lineNumberProblem,payloadNumber} from './number-input';
import type {Row} from './types';

const units=new Set(['piece','mm','m','m2','m3','kg','h','day','package']);
const lineTypes=new Set(['item','heading','text','subtotal']);
/** The entered position with the same parser and fallbacks as the saved payload. */
export function salesLine(line:Row):SalesLine{
  const item=(line.line_type??'item')==='item';
  const number=(value:unknown,kind:'money'|'decimal'|'percent',fallback:string)=>item?payloadNumber(value,kind,fallback):'0';
  return {
    description:String(line.description??''),
    quantity:number(line.quantity,'decimal','0'),
    unit:units.has(line.unit)?line.unit:'piece',
    unit_price:number(line.unit_price,'money','0'),
    tax_rate:number(line.tax_rate,'percent','0'),
    discount_percent:number(line.discount_percent,'percent','0'),
    line_type:lineTypes.has(line.line_type)?line.line_type:'item',
    optional:!!line.optional,
    selected:!!line.selected,
    // An empty select value means "no special tax case", exactly as the payload omits it.
    tax_category:line.tax_category||null,
    tax_exemption_reason:line.tax_exemption_reason||null,
  };
}
/** Net amount of one position for display, or null while an entry is missing or invalid. A deselected option still shows its price. */
export function lineNet(line:Row):string|null{
  if((line.line_type??'item')!=='item'||!String(line.unit_price??'').trim()||(['quantity','unit_price','discount_percent'] as const).some(key=>lineNumberProblem(line,key)))return null;
  try{return calculateLines([{...salesLine(line),tax_rate:'0',optional:false,selected:true}]).net_total;}catch{return null;}
}
