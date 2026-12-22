import {describe,expect,it} from 'vitest';
import {comparePlanQuote} from './planning-quote-changes.js';
import type {QuoteLine} from './planning-quote-lines.js';
const floor=(area:string,name='Boden Bad, Nero, Stärke 10 mm'):QuoteLine=>({key:'room:0',description:`${name}\nFläche laut Plan ${area.replace('.',',')} m², zuzüglich 10 % Verschnitt`,quantity:String(Number((Number(area)*1.1).toFixed(3))),unit:'m2',plannedM2:area});
const stone=(id:string,size:string):QuoteLine=>({key:id,description:`Arbeitsplatte „${id}“, Nero, ${size} mm`,quantity:'1',unit:'piece',countsAsPart:true});
const lamp=(count:string):QuoteLine=>({key:'object:lamp',description:'Leuchte\nProdukt noch offen',quantity:count,unit:'piece',countsAsPart:true}),delivery:QuoteLine={key:'service:delivery',service:'delivery',description:'Lieferung',quantity:'1',unit:'piece'};
const saved=(lines:QuoteLine[])=>lines.map((line,i)=>({id:'l'+i,description:line.description,quantity:line.quantity,unit:line.unit}));
describe('quote against the current plan',()=>{
 it('says nothing while the plan still gives the same positions',()=>{const plan=[floor('10.2'),stone('a','600 × 400'),lamp('2'),delivery];expect(comparePlanQuote(saved(plan),plan,plan)).toEqual([]);});
 it('finds a changed area, takes the waste of the position along and keeps its text otherwise',()=>{
  const old=floor('11.4'),[change]=comparePlanQuote(saved([old]),[old],[floor('10.2')]);
  expect(change).toMatchObject({kind:'quantity',lineId:'l0',from:'11.4',to:'10.2',quantity:'11.22'});expect((change as any).description).toBe('Boden Bad, Nero, Stärke 10 mm\nFläche laut Plan 10,2 m², zuzüglich 10 % Verschnitt');
 });
 it('finds an area that was measured by the former rule although the plan did not change',()=>{const now=[floor('12')];expect(comparePlanQuote(saved([floor('13.738')]),now,now)).toMatchObject([{kind:'quantity',from:'13.738',to:'12',quantity:'13.2'}]);});
 it('respects what a person decided: extra waste, own counts, reworded, added and deleted positions',()=>{
  const plan=[floor('10.2'),stone('a','600 × 400'),lamp('2'),delivery],lines=saved(plan);lines[0]!.quantity='14';lines[2]!.quantity='3';lines[1]!.description='Waschtischplatte nach Absprache';lines.push({id:'own',description:'Altbelag entsorgen',quantity:'1',unit:'piece'});lines.splice(3,1);
  expect(comparePlanQuote(lines,plan,plan)).toEqual([]);
 });
 it('names new, dropped, resized and recounted parts once each',()=>{
  const before=[stone('a','600 × 400'),stone('b','900 × 300'),lamp('2'),delivery],after=[stone('a','700 × 400'),lamp('3'),{...lamp('1'),key:'object:mirror',description:'Spiegel'},delivery];
  expect(comparePlanQuote(saved(before),before,after).map(change=>[change.kind,change.label])).toEqual([['design','Arbeitsplatte „a“, Nero, 600 × 400 mm'],['quantity','Leuchte'],['added','Spiegel'],['removed','Arbeitsplatte „b“, Nero, 900 × 300 mm']]);
 });
 it('does not propose a part that is already in the quote',()=>{const mirror={...lamp('1'),key:'object:mirror',description:'Spiegel'};expect(comparePlanQuote(saved([lamp('2'),mirror]),[lamp('2')],[lamp('2'),mirror])).toEqual([]);});
});
