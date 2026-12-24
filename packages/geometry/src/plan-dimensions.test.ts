import {describe,expect,it} from 'vitest';
import {createDesign,layoutDimension,lShapedRoomAxisPoints,rectangularRoomAxisPoints,targetMeasure} from './index.js';
import type {DesignElement} from '@schubert/contracts';
import {dimensionFits,distinctDimensions,planDimensions,readableDimensions,stackDimensions,type PlanDimension} from './plan-dimensions.js';

/** Rectangular room, clear 3000 × 2400, walls 200 thick, like the dialog creates it. */
function room(points=rectangularRoomAxisPoints('3000','2400','200',{xMm:'0',yMm:'0',zMm:'0'},'clear')){
  const s=createDesign('room_plan',{planningProjectId:'p',variantId:'v'}),base={parentId:s.frames[0].id,phase:'planned' as const,locked:false,sourceEvidenceVersionIds:[]};
  s.measurements.height=targetMeasure('2500');s.measurements.core=targetMeasure('200');s.measurements.floor=targetMeasure('0');
  points.forEach((point,i)=>s.elements.push({...base,id:'n'+i,label:'Knoten '+i,kind:'node',point} as DesignElement));
  points.forEach((_,i)=>s.elements.push({...base,id:'w'+i,label:'Wand '+(i+1),kind:'wall',startNodeId:'n'+i,endNodeId:'n'+(i+1)%points.length,heightMeasureId:'height',coreThicknessMeasureId:'core',layers:[],joinStyle:'miter'} as DesignElement));
  s.elements.push({...base,id:'room',label:'Bad',kind:'room',boundary:points.map((_,i)=>({wallId:'w'+i,side:'left'})),floorLevelMeasureId:'floor',materialSpecVersionId:null} as unknown as DesignElement);
  return s;
}

describe('plan measures on screen',()=>{
  it('shows only the clear inner room measures by default, outside the walls below and left',()=>{
    const shown=planDimensions(room(),'top');
    expect(shown.map(d=>[d.valueMm,d.note])).toEqual([['3000','innen'],['2400','innen']]);
    const [width,depth]=shown.map(d=>layoutDimension(d,10));
    // Outer wall faces are at -200; both lines lie beyond them and never inside the room.
    expect(width.a.y).toBeLessThan(-200);expect(width.b.y).toBe(width.a.y);expect([width.a.x,width.b.x].sort((a,b)=>a-b)).toEqual([0,3000]);
    // The depth is read on the left, like the heights of a memorial: the right side stays free.
    expect(depth.a.x).toBe(depth.b.x);expect(depth.a.x).toBeLessThan(-200);expect([depth.a.y,depth.b.y].sort((a,b)=>a-b)).toEqual([0,2400]);
  });
  it('lines the edges beside a missing corner up as a chain outside the room',()=>{
    const shown=planDimensions(room(lShapedRoomAxisPoints('4000','3000',{widthMm:'1500',depthMm:'1200',corner:'top_right'},'200',{xMm:'0',yMm:'0',zMm:'0'},'clear')),'top');
    const line=(value:string)=>layoutDimension(shown.find(d=>d.valueMm===value)!,10);
    expect(shown.map(d=>Number(d.valueMm)).sort((a,b)=>a-b)).toEqual([1200,1500,1800,2500,3000,4000]);
    expect(line('1500').a.y).toBeCloseTo(line('2500').a.y,6);expect(line('1500').a.y).toBeGreaterThan(3200);
    const axes=planDimensions(room(lShapedRoomAxisPoints('4000','3000',{widthMm:'1500',depthMm:'1200',corner:'top_right'},'200',{xMm:'0',yMm:'0',zMm:'0'},'clear')),'top',{axes:true}).filter(d=>d.note==='Achse');expect(axes.map(d=>Number(d.valueMm)).sort((x,y)=>x-y)).toEqual([1200,1500,2000,2700,3200,4200]);
    expect(line('1200').a.x).toBeCloseTo(line('1800').a.x,6);expect(line('1200').a.x).toBeGreaterThan(4200);
  });
  it('adds wall-axis measures on the free sides on request, once per direction',()=>{
    const shown=planDimensions(room(),'top',{axes:true}),axis=shown.filter(d=>d.note==='Achse'),clear=shown.filter(d=>d.note==='innen');
    expect(axis.map(d=>d.valueMm).sort()).toEqual(['2600','3200']);expect(clear).toHaveLength(2);
    for(const a of axis)for(const c of clear){const la=layoutDimension(a,10),lc=layoutDimension(c,10);
      const parallel=Math.abs((la.b.x-la.a.x)*(lc.b.y-lc.a.y)-(la.b.y-la.a.y)*(lc.b.x-lc.a.x))<1e-6;
      if(parallel)expect(Math.hypot(la.label.x-lc.label.x,la.label.y-lc.label.y)).toBeGreaterThan(2000);}
  });
  it('keeps the axis measure of a wall that has no clear room measure',()=>{
    const s=room();s.elements=s.elements.filter(e=>e.kind!=='room');
    const shown=planDimensions(s,'top');expect(shown.every(d=>d.note==='Achse')).toBe(true);expect(shown.map(d=>d.valueMm).sort()).toEqual(['2600','3200']);
  });
  it('hides walls on request and never alters the snapshot',()=>{
    const s=room(),before=JSON.stringify(s);expect(planDimensions(s,'top',{axes:true,hidden:new Set(['room'])}).some(d=>d.note==='innen')).toBe(false);expect(JSON.stringify(s)).toBe(before);
  });
  it('draws short measures when their label still fits',()=>{
    expect(dimensionFits(45,false,'150')).toBe(true);expect(dimensionFits(18,false,'150')).toBe(false);
    expect(dimensionFits(60,true,'600')).toBe(true);expect(dimensionFits(40,true,'3.000 innen')).toBe(false);
  });
});

describe('stacking measures on one side of the plan',()=>{
  const d=(lo:number,hi:number,y:number,extra:Partial<PlanDimension>={}):PlanDimension=>({elementId:'e'+lo+hi,label:'',valueMm:String(hi-lo),basis:'target',a:{xMm:String(lo),yMm:String(y)},b:{xMm:String(hi),yMm:String(y)},outward:{x:0,y:-1},offsetMm:30,note:'',...extra});
  const at=(m:PlanDimension)=>layoutDimension(m,10).a.y;
  it('puts the long measure outside the short one and keeps the input order',()=>{
    const [long,short]=stackDimensions([d(0,4000,0),d(0,2400,5)],10,()=>100);
    expect(at(short)).toBe(-25);expect(at(long)).toBe(-125);
  });
  it('leaves separate or distant measures and other sides alone',()=>{
    const input=[d(0,1000,0),d(1500,2500,0),d(0,3000,-600),d(0,3000,3000,{outward:{x:0,y:1}})];
    expect(stackDimensions(input,10,()=>100)).toEqual(input);
  });
  it('shows a measure without room for its text as soon as its wall is selected',()=>{
    const shown=planDimensions(room(lShapedRoomAxisPoints('4000','3000',{widthMm:'1500',depthMm:'1200',corner:'top_right'},'200',{xMm:'0',yMm:'0',zMm:'0'},'clear')),'top'),text=(d:PlanDimension)=>d.valueMm+' innen';
    const read=(...ids:string[])=>readableDimensions(shown,30,text,new Set(ids),660),short=shown.find(d=>d.valueMm==='1500')!;
    expect(read().some(d=>d.valueMm==='1500')).toBe(false);
    const revealed=read(short.wallIds![0]!).find(d=>d.valueMm==='1500')!;
    expect(short.wallIds).toHaveLength(1);expect(revealed.revealed).toBe(true);
    expect(layoutDimension(revealed,10).a.y-layoutDimension(short,10).a.y).toBeCloseTo(660,6);
    // Both long walls of a rectangle stand for its width.
    const rectangle=planDimensions(room(),'top');expect(rectangle[0]!.wallIds).toEqual(['w0','w2']);
    for(const id of ['w0','w2'])expect(readableDimensions(rectangle,100,text,new Set([id]),2200).map(d=>d.valueMm)).toContain('3000');
  });
});

describe('one figure for one stretch',()=>{
  const at=(x:string,y:string)=>({xMm:x,yMm:y,zMm:'0'}),line=(elementId:string,from:string,to:string,y:string,valueMm:string,down=-1)=>({id:elementId+valueMm,elementId,label:elementId,valueMm,note:'',a:at(from,y),b:at(to,y),outward:{x:0,y:down},offsetMm:30}) as unknown as PlanDimension;
  const text=(d:PlanDimension)=>d.valueMm,all=[line('stone','90','810','0','720'),line('front','0','900','0','900'),line('back','0','900','1820','900')];
  it('writes the width of parts behind each other once and keeps different stretches',()=>{
    expect(distinctDimensions(all,text,new Set()).map(d=>d.elementId)).toEqual(['stone','front']);
    const other=[...all,line('beside','1000','1900','0','900'),line('above','0','900','0','900',1)];
    expect(distinctDimensions(other,text,new Set()).map(d=>d.elementId)).toEqual(['stone','front','beside','above']);
  });
  it('keeps the measure of the selected part, so it can be changed there',()=>{
    expect(distinctDimensions(all,text,new Set(['back'])).map(d=>d.elementId)).toEqual(['stone','back']);
  });
});
