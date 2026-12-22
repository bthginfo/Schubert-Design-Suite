import {describe,expect,it} from 'vitest';
import {Box3} from 'three';
import {detectObjectShape,objectShapes} from '@schubert/contracts';
import {objectParts} from './objects.ts';
describe('neutral objects',()=>{
 it('fills the documented outer dimensions exactly',()=>{
  for(const shape of objectShapes){if(shape.key==='envelope'){expect(objectParts('envelope',{w:1,d:1,h:1})).toBeNull();continue;}
   const [w,d,h]=shape.sizeMm.map(v=>v/1000) as [number,number,number],box=new Box3();
   for(const part of objectParts(shape.key,{w,d,h})!){const p=part.geometry.getAttribute('position');expect(Array.from(p.array).every(Number.isFinite),shape.key).toBe(true);part.geometry.computeBoundingBox();box.union(part.geometry.boundingBox!);}
   for(const[value,wanted]of[[box.min.x,0],[box.min.y,0],[box.min.z,0],[box.max.x,w],[box.max.y,d],[box.max.z,h]])expect(value,shape.key).toBeCloseTo(wanted!,5);}
 });
 it('reads the kind of object from its name and leaves unknown things plain',()=>{
  expect(detectObjectShape('Agape Vieques Badewanne').key).toBe('bathtub');expect(detectObjectShape('Wandmischer','Dornbracht').key).toBe('faucet');expect(detectObjectShape('Grablaterne Bronze').key).toBe('lantern');expect(detectObjectShape('Nimbus MODUL Q 36 · Deckenleuchte').key).toBe('ceiling_light');expect(detectObjectShape('Sonderteil 7').key).toBe('envelope');expect(detectObjectShape('Waschtischunterschrank').key).toBe('cabinet');
 });
});
