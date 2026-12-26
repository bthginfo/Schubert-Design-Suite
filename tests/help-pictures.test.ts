import {describe,it,expect} from 'vitest';
import {createHash} from 'node:crypto';
import {readdirSync,readFileSync,statSync} from 'node:fs';
import {guides} from '../apps/web/src/lib/client/help-content.js';
import {recipes} from '../scripts/help-pictures/recipes.mjs';
import type {HelpPictures} from '../apps/web/src/lib/client/help-pictures.svelte.js';

const pictures=JSON.parse(readFileSync('apps/web/src/lib/client/help-pictures.json','utf8')) as HelpPictures;
const mark=(text:string)=>createHash('sha256').update(text).digest('hex').slice(0,8);
const devices=['phone','desktop'] as const;

describe('Pictures of the help area',()=>{
 it('has a picture for the phone and the desktop at every step of every guide',()=>{
  const missing=guides.flatMap(guide=>guide.steps.flatMap((_,index)=>devices.filter(device=>!pictures.guides[guide.id]?.[index]?.[device]?.src).map(device=>`${guide.id} ${index+1} ${device}`)));
  expect(missing).toEqual([]);
  expect(Object.keys(pictures.guides).filter(id=>!guides.some(guide=>guide.id===id))).toEqual([]);
  for(const guide of guides){expect(pictures.guides[guide.id],guide.id).toHaveLength(guide.steps.length);expect((recipes as Record<string,{steps:unknown[]}>)[guide.id]?.steps,guide.id).toHaveLength(guide.steps.length);}
 });
 it('was taken for the words that stand beside it: capture a guide again after rewording a step',()=>{
  expect(guides.flatMap(guide=>guide.steps.flatMap((step,index)=>pictures.guides[guide.id]?.[index]?.of===mark(step)?[]:[`${guide.id} ${index+1}`]))).toEqual([]);
 });
 it('marks a place inside the picture that is large enough to see',()=>{
  for(const [id,steps] of Object.entries(pictures.guides))for(const [index,step] of steps.entries())for(const device of devices.filter(device=>step[device])){
   const [x,y,width,height]=step[device].box,at=`${id} ${index+1} ${device}`;
   expect(Math.min(x,y),at).toBeGreaterThanOrEqual(0);expect(x+width,at).toBeLessThanOrEqual(100.02);expect(y+height,at).toBeLessThanOrEqual(100.02);
   expect(width,at).toBeGreaterThan(1.5);expect(height,at).toBeGreaterThan(1.5);
  }
 });
 it('keeps exactly the files that are shown, each small enough for a phone on the road',()=>{
  const files=readdirSync('apps/web/static/help').sort(),shown=[...new Set(Object.values(pictures.guides).flat().flatMap(step=>devices.flatMap(device=>step[device]?.src??[])))].sort();
  expect(files).toEqual(shown);
  for(const file of files)expect(statSync('apps/web/static/help/'+file).size,file).toBeLessThan(140_000);
 });
});
