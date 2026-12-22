import {describe,expect,it} from 'vitest';
import {createDesign,applyOperations} from '@schubert/geometry';
import {planningDraftOperations} from '../../ai/src/planning-draft.js';
import {clearPrice,quoteLinesFromPlan,quoteServiceLines,type QuotePrice,type QuoteServices} from './planning-quote-lines.js';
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
 it('keeps stones of another material or size apart and joins only equal ones',()=>{
  const plan=memorial(),stone=plan.elements.find(element=>element.kind==='stone_piece') as any,lines=(list:{label:string;material:string;thickness?:string}[],names:Record<string,string>)=>{
   const measurements:any={...plan.measurements},elements=list.map((item,at)=>{const key='t'+at;measurements[key]={...plan.measurements[stone.thicknessMeasureId]!,valueMm:item.thickness??'120'};return{...stone,id:id(80+at),label:item.label,materialSpecVersionId:item.material,thicknessMeasureId:key};});
   return quoteLinesFromPlan({...plan,measurements,elements} as any,Object.fromEntries(Object.entries(names).map(([key,name])=>[key,{name}])) as any,{},[],'EUR').map(line=>[line.quantity,line.description.split('\n')[0]]);
  },names={[id(61)]:'Granit G 654',[id(62)]:'Granit G 603'};
  expect(lines([{label:'Stele',material:id(61)},{label:'Stele',material:id(62)}],names)).toEqual([['1',expect.stringContaining('Granit G 654')],['1',expect.stringContaining('Granit G 603')]]);
  expect(lines([{label:'Stele',material:id(61),thickness:'20.5'},{label:'Stele',material:id(61),thickness:'30.5'}],names)).toHaveLength(2);
  expect(lines([{label:'Stufe 1',material:id(61)},{label:'Stufe 2',material:id(61)}],names)).toEqual([['2',expect.stringMatching(/Stufe[“,].*Granit G 654/)]]);
 });
 it('names equal edges once',()=>{
  const plan=memorial(),snapshot={...plan,elements:plan.elements.map((element:any)=>element.kind==='stone_piece'?{...element,surfaceFinish:'polished',edgeProfiles:[0,1,2,3].map(edgeIndex=>({edgeIndex,profile:'chamfer',sizeMm:'3',bothSides:false}))}:element)} as any;
  expect(quoteLinesFromPlan(snapshot,{},{},[],'EUR')[0]!.description.split('\n')).toEqual(expect.arrayContaining(['Kanten umlaufend: Gefast 3 mm']));
 });
 const services=(over:Partial<QuoteServices>={}):QuoteServices=>({waste_percent:null,delivery:{enabled:true,product_id:null,basis:'fixed',quantity:'1'},assembly:{enabled:true,product_id:null,basis:'fixed',quantity:'1'},...over});
 it('proposes delivery and installation without a price until a service is chosen',()=>{
  const lines=quoteLinesFromPlan(memorial(),{},{},[],'EUR'),extra=quoteServiceLines(lines,services(),{},[price()],'EUR');
  expect(extra.lines.map(line=>[line.description,line.quantity,line.unit,line.unit_price])).toEqual([['Lieferung','1','piece',undefined],['Montage','1','piece',undefined]]);
  expect(quoteServiceLines([],services(),{},[],'EUR').lines).toEqual([]);expect(quoteServiceLines(lines,services({delivery:{...services().delivery,enabled:false}}),{},[],'EUR').lines.map(line=>line.service)).toEqual(['assembly']);
 });
 it('takes the confirmed price of the chosen service only in its own unit',()=>{
  const lines=quoteLinesFromPlan(memorial(),{},{},[],'EUR'),hour=price({unit:'h',amount:'68'}),chosen=services({assembly:{enabled:true,product_id:id(50),basis:'fixed',quantity:'6.5'}}),service={[id(50)]:{name:'Montagestunde',description:'Zwei Personen',unit:'h'}};
  expect(quoteServiceLines(lines,chosen,service,[hour],'EUR').lines[1]).toMatchObject({description:'Montagestunde\nZwei Personen',quantity:'6.5',unit:'h',unit_price:'68',price_version_id:id(90)});
  const perPiece=quoteServiceLines(lines,{...chosen,assembly:{...chosen.assembly,basis:'piece'}},service,[hour],'EUR').lines[1]!;expect(perPiece).toMatchObject({quantity:'1',unit:'piece'});expect(perPiece.unit_price).toBeUndefined();
 });
 it('names a service that cannot be measured in this plan',()=>{
  const extra=quoteServiceLines(quoteLinesFromPlan(memorial(),{},{},[],'EUR'),services({assembly:{enabled:true,product_id:null,basis:'area',quantity:'1'}}),{},[],'EUR');
  expect(extra.lines.map(line=>line.service)).toEqual(['delivery']);expect(extra.skipped).toEqual(['Montage: kein Belag im Plan']);
 });
 it('adds the own waste rate to coverings and states both numbers',()=>{
  const base=createDesign('room_plan',{planningProjectId:id(1),variantId:id(2),revisionId:id(3)}),surface={id:id(80),kind:'surface',label:'Wandbelag',phase:'planned',contour:{outer:[{kind:'line',from:{xMm:'0',yMm:'0'},to:{xMm:'2000',yMm:'0'}},{kind:'line',from:{xMm:'2000',yMm:'0'},to:{xMm:'2000',yMm:'1000'}},{kind:'line',from:{xMm:'2000',yMm:'1000'},to:{xMm:'0',yMm:'1000'}},{kind:'line',from:{xMm:'0',yMm:'1000'},to:{xMm:'0',yMm:'0'}}],holes:[]},layers:[{id:id(81),materialSpecVersionId:id(82),thicknessMeasureId:id(83),surfaceFinish:'polished'}]};
  const plan={...base,elements:[surface]} as any,without=quoteLinesFromPlan(plan,{},{},[],'EUR')[0]!,withWaste=quoteLinesFromPlan(plan,{},{},[],'EUR','12.5')[0]!;
  expect(without).toMatchObject({quantity:'2',unit:'m2'});expect(without.description).toContain('ohne Verschnitt');
  expect(withWaste).toMatchObject({quantity:'2.25',plannedM2:'2'});expect(withWaste.description).toContain('Fläche laut Plan 2 m², zuzüglich 12,5 % Verschnitt');
  expect(quoteServiceLines([withWaste],services({assembly:{enabled:true,product_id:null,basis:'area',quantity:'1'}}),{},[],'EUR').lines[1]).toMatchObject({quantity:'2',unit:'m2'});
 });
 it('takes the fitting quantity stage and never chooses between two equal prices',()=>{
  const stage=price({id:id(91),min_quantity:'5',amount:'200'});expect(clearPrice([price(),stage],id(50),'5','piece','EUR')?.id).toBe(id(91));expect(clearPrice([price(),stage],id(50),'4','piece','EUR')?.id).toBe(id(90));
  expect(clearPrice([price(),price({id:id(92)})],id(50),'1','piece','EUR')).toBeNull();expect(clearPrice([price({currency:'CHF'})],id(50),'1','piece','EUR')).toBeNull();expect(clearPrice([price({unit:'package'})],id(50),'1','piece','EUR')).toBeNull();
 });
});
