import {describe,expect,it} from 'vitest';
import {placeCard,type Box} from './card-place.js';
const card={width:200,height:200},host={width:1000,height:700};
const hits=(at:{left:number;top:number},box:Box)=>at.left<box.right&&at.left+card.width>box.left&&at.top<box.bottom&&at.top+card.height>box.top;
describe('place of the selection card',()=>{
 it('stands to the right of the part when nothing is in the way',()=>expect(placeCard({left:300,top:200,right:500,bottom:400},card,host,[])).toEqual({left:514,top:200}));
 it('moves beyond a measure that is drawn on the right',()=>{const measure={left:510,top:280,right:550,bottom:300},at=placeCard({left:300,top:200,right:500,bottom:400},card,host,[measure]);expect(hits(at,measure)).toBe(false);});
 it('uses another side when the right edge is near and measures are there',()=>{
  const part={left:500,top:200,right:880,bottom:400},measures=[{left:890,top:280,right:940,bottom:300},{left:660,top:410,right:710,bottom:430}],at=placeCard(part,card,host,measures);
  expect(measures.some(box=>hits(at,box))).toBe(false);
 });
 it('lets a low bar stand over the part, or below it when the upper edge is near',()=>{
  const bar={width:300,height:52},part={left:300,top:200,right:500,bottom:400};
  expect(placeCard(part,bar,host,[],14,6,'above')).toEqual({left:250,top:134});
  expect(placeCard({...part,top:20},bar,host,[],14,6,'above')).toEqual({left:250,top:414});
 });
 it('covers the part rather than a measure when the part fills the view',()=>{
  const measures=[{left:10,top:340,right:50,bottom:360},{left:480,top:10,right:520,bottom:30}],at=placeCard({left:60,top:40,right:990,bottom:690},card,host,measures);
  expect(measures.some(box=>hits(at,box))).toBe(false);expect(at.left).toBeGreaterThanOrEqual(6);expect(at.left+card.width).toBeLessThanOrEqual(994);
 });
});
