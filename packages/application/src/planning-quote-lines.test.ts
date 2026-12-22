import {describe,expect,it} from 'vitest';
import {createDesign,applyOperations} from '@schubert/geometry';
import {planningDraftOperations} from '../../ai/src/planning-draft.js';
import {clearPrice,quoteLinesFromPlan,type QuotePrice} from './planning-quote-lines.js';
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const price=(over:Partial<QuotePrice>={}):QuotePrice=>({id:id(90),product_id:id(50),amount:'250.50',basis_quantity:'1',min_quantity:'0',currency:'EUR',unit:'piece',tax_rate:'19.0000',...over});
function memorial(){
 const base=createDesign('memorial',{planningProjectId:id(1),variantId:id(2),revisionId:id(3)});
 return applyOperations(base,planningDraftOperations({snapshot:base} as any,{kind:'memorial_slab',label:'Stele',widthMm:'600',heightMm:'900',thicknessMm:'120'} as any) as any);
}
describe('quote positions from a plan',()=>{
 it('describes a stone with its finished size and leaves the price open',()=>{
  const lines=quoteLinesFromPlan(memorial(),{},{},[],'EUR');expect(lines).toHaveLength(1);expect(lines[0]!.description).toContain('600 × 900 × 120 mm');expect(lines[0]!.description).toContain('Material noch offen');expect(lines[0]).toMatchObject({quantity:'1',unit:'piece'});expect(lines[0]!.unit_price).toBeUndefined();
 });
 it('counts equal products once and binds only a single fitting confirmed price',()=>{
  const plan=memorial(),frame=plan.frames[0]!.id,object=(n:number)=>({id:id(n),kind:'catalog_object',label:'Laterne',phase:'planned',productVariantVersionId:id(60),displayShape:'lantern'}) as any;
  const snapshot={...plan,elements:[...plan.elements,object(70),object(71),{...object(72),productVariantVersionId:null,label:'Vase',displayShape:'vase'},{...object(73),phase:'demolition'}]} as any;expect(frame).toBeTruthy();
  const product={product_id:id(50),name:'Strassacker LAT74 · Laterne · LAT74',manufacturer:'Strassacker',article:'40418',width:'100.000',depth:'110',height:'185.5'};
  const lines=quoteLinesFromPlan(snapshot,{},{[id(60)]:product},[price()],'EUR'),lantern=lines.find(line=>line.product_id)!;
  expect(lantern).toMatchObject({quantity:'2',unit_price:'250.5',tax_rate:'19',price_version_id:id(90)});expect(lantern.description).toBe('Strassacker LAT74 · Laterne · LAT74\nArtikel 40418, 100 × 110 × 185,5 mm');
  expect(lines.find(line=>line.description.startsWith('Vase'))).toMatchObject({quantity:'1'});expect(lines.find(line=>line.description.startsWith('Vase'))!.description).toContain('Produkt noch offen');expect(lines).toHaveLength(3);
 });
 it('names equal edges once',()=>{
  const plan=memorial(),snapshot={...plan,elements:plan.elements.map((element:any)=>element.kind==='stone_piece'?{...element,surfaceFinish:'polished',edgeProfiles:[0,1,2,3].map(edgeIndex=>({edgeIndex,profile:'chamfer',sizeMm:'3',bothSides:false}))}:element)} as any;
  expect(quoteLinesFromPlan(snapshot,{},{},[],'EUR')[0]!.description.split('\n')).toEqual(expect.arrayContaining(['Kanten umlaufend: Gefast 3 mm']));
 });
 it('takes the fitting quantity stage and never chooses between two equal prices',()=>{
  const stage=price({id:id(91),min_quantity:'5',amount:'200'});expect(clearPrice([price(),stage],id(50),'5','piece','EUR')?.id).toBe(id(91));expect(clearPrice([price(),stage],id(50),'4','piece','EUR')?.id).toBe(id(90));
  expect(clearPrice([price(),price({id:id(92)})],id(50),'1','piece','EUR')).toBeNull();expect(clearPrice([price({currency:'CHF'})],id(50),'1','piece','EUR')).toBeNull();expect(clearPrice([price({unit:'package'})],id(50),'1','piece','EUR')).toBeNull();
 });
});
