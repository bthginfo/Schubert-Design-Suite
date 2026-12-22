import {describe,expect,it} from 'vitest';
import {proportionalCut} from '@schubert/domain';
import {cutPayload,cutRemainder,emptyPart,formatArea,partArea,slabArea,squareMetres} from '../apps/web/src/lib/client/cutting.ts';

const slab={unit:'m2',quantity:'4.48',width_mm:'2800.000000',height_mm:'1600.000000'};
describe('cutting a slab',()=>{
 it('divides only what is left of a slab, like the command',()=>{
  expect(slabArea(slab)).toBe('4480000');
  expect(slabArea({...slab,quantity:'0.4'})).toBe('400000');
  expect(slabArea({...slab,unit:'piece',quantity:'1'})).toBe('4480000');
  expect(slabArea({unit:'m2',quantity:'2.5'})).toBe('2500000');
  expect(slabArea({unit:'piece',quantity:'1'})).toBeNull();
 });
 it('counts several equal pieces with their total area',()=>{
  const part={...emptyPart('finished'),quantity:'2',width_mm:'600',height_mm:'1000'};
  expect(partArea(part)).toBe('1200000');
  expect(cutPayload([part])[0]).toMatchObject({quantity:'2',unit:'piece',area_mm2:'1200000'});
 });
 it('lets the remainder become scrap so that the command accepts the balance',()=>{
  const part={...emptyPart('finished'),name:'Platte links',width_mm:'2400,5',height_mm:'650'};
  const total=slabArea(slab)!,rest=cutRemainder(total,[part]);
  const scrap={...emptyPart('scrap'),area:squareMetres(rest).replace('.',',')};
  expect(cutRemainder(total,[part,scrap])).toBe('0');
  const parts=cutPayload([part,scrap]);
  expect(parts[1]).toMatchObject({name:'Verschnitt',kind:'scrap'});
  expect(proportionalCut(total,'1344.00',parts.map(row=>({area:row.area_mm2}))).reduce((sum,row)=>sum+Number(row.cost)*100,0)).toBeCloseTo(134400);
 });
 it('shows an overrun as negative remainder and unknown areas as nothing',()=>{
  expect(Number(cutRemainder('1000000',[{...emptyPart('scrap'),area:'1,5'}]))).toBe(-500000);
  expect(partArea(emptyPart('finished'))).toBeNull();
  expect(formatArea('2919675')).toBe('2,9197 m²');
 });
});

it('counts a slab entered with two decimals with its own size and balances half millimetres',()=>{
 expect(slabArea({id:'s',unit:'m2',quantity:'5.14',width_mm:'3205',height_mm:'1605'})).toBe('5144025');
 expect(slabArea({id:'s',unit:'m2',quantity:'2',width_mm:'3205',height_mm:'1605'})).toBe('2000000');
 const slab=slabArea({id:'s',unit:'piece',width_mm:'1000',height_mm:'1000'})!,part={...emptyPart('finished'),width_mm:'100,5',height_mm:'100,5'},rest=cutRemainder(slab,[part]);
 expect(cutRemainder(slab,[part,{...emptyPart('scrap'),area:squareMetres(rest).replace('.',',')}])).toBe('0');
});
