import type {DesignSnapshot} from '@schubert/contracts';
import {dimensionTextAnchor,layoutDimension,projectDimensions,withoutRepeatedWallAxes,type ProjectedDimension} from './dimensions.js';
import {measureValue} from './model.js';
import {mm} from './precision.js';
import type {DesignView} from './views.js';

/** A measure as the plan shows it; `note` is the plain word printed after the value. */
export type PlanDimension=ProjectedDimension&{note:''|'innen'|'Achse';/** The walls an inner measure describes; both sides of a rectangle. */wallIds?:string[]};

const isClear=(d:ProjectedDimension)=>d.label.endsWith(' · Lichtes Innenmaß');
const isAxis=(d:ProjectedDimension)=>d.label.endsWith(' · Wandachse');

/**
 * Layout of the plan measures on screen and in the PDF. Display only, the model is never changed.
 *
 * A rectangular room shows its clear inner width and depth as the primary
 * measures, drawn outside the walls (below and left) so they never cross a door
 * swing or furniture. Wall-axis measures of such a room are an optional display
 * setting; they then appear on the opposite sides. Walls without a clear room
 * measure keep their axis measure, because it is their only length. Rooms of any
 * other shape show every inner edge; edges beside a missing corner join the measure
 * chain outside the room, so their lines never cross in the corner.
 */
export function planDimensions(snapshot:DesignSnapshot,view:DesignView,options:{axes?:boolean;hidden?:ReadonlySet<string>}={}):PlanDimension[]{
  const all=projectDimensions(snapshot,view);
  const clear=all.filter(isClear),axis=all.filter(isAxis);
  const covered=new Set<string>(),under=new Set<ProjectedDimension>(),chained=new Map<ProjectedDimension,number>(),moved=new Map<ProjectedDimension,ProjectedDimension&{wallIds:string[]}>();
  for(const original of clear){
    const room=snapshot.elements.find(e=>e.id===original.elementId);
    if(room?.kind==='room')for(const boundary of room.boundary)covered.add(boundary.wallId);
    // Measure along the bottom and the left inner edge, where plans are read first: the
    // opposite edge of the rectangle has the same length.
    const own=clear.filter(other=>other.elementId===original.elementId),across=own.length===2?own.find(other=>other!==original):undefined;
    let d=original;
    if(across){
      const vx=Number(across.b.xMm)-Number(across.a.xMm),vy=Number(across.b.yMm)-Number(across.a.yMm),inward=vx*original.outward.x+vy*original.outward.y>0?1:-1;
      const shift=(p:{xMm:string;yMm:string})=>({xMm:mm(Number(p.xMm)+vx*inward),yMm:mm(Number(p.yMm)+vy*inward)});
      const opposite={...original,a:shift(original.a),b:shift(original.b),outward:{x:-original.outward.x||0,y:-original.outward.y||0}};
      const weight=(c:ProjectedDimension)=>Number(c.a.xMm)+Number(c.b.xMm)+Number(c.a.yMm)+Number(c.b.yMm);
      if(weight(opposite)<weight(original)-.01)d=opposite;
    }
    // The wall this inner edge belongs to: the nearest parallel axis on the outer side.
    const out={x:-d.outward.x||0,y:-d.outward.y||0},ax=Number(d.a.xMm),ay=Number(d.a.yMm),ux=Number(d.b.xMm)-ax,uy=Number(d.b.yMm)-ay,length=Math.hypot(ux,uy);
    let wall:ProjectedDimension|null=null,distance=Infinity;
    for(const candidate of axis){
      const vx=Number(candidate.b.xMm)-Number(candidate.a.xMm),vy=Number(candidate.b.yMm)-Number(candidate.a.yMm);
      if(Math.abs(ux*vy-uy*vx)>length*Math.hypot(vx,vy)*1e-6)continue;
      const along=((Number(candidate.a.xMm)+Number(candidate.b.xMm))/2-ax)*ux/length+((Number(candidate.a.yMm)+Number(candidate.b.yMm))/2-ay)*uy/length;
      const offset=(Number(candidate.a.xMm)-ax)*out.x+(Number(candidate.a.yMm)-ay)*out.y;
      if(offset>.01&&offset<distance&&along>0&&along<length){wall=candidate;distance=offset;}
    }
    if(!wall)continue;
    // How far the room still reaches on this side, unless another part of it lies in between.
    let beyond=0,blocked=false;
    for(const edge of own){
      const points=[edge.a,edge.b].map(p=>{const x=Number(p.xMm)-ax,y=Number(p.yMm)-ay;return{along:(x*ux+y*uy)/length,out:x*out.x+y*out.y};});
      const reach=Math.max(...points.map(p=>p.out));beyond=Math.max(beyond,reach);
      if(reach>1&&Math.max(...points.map(p=>p.along))>1&&Math.min(...points.map(p=>p.along))<length-1)blocked=true;
    }
    const element=snapshot.elements.find(e=>e.id===wall!.elementId),core=element?.kind==='wall'?Number(measureValue(snapshot,element.coreThicknessMeasureId)??0):0;
    // The opposite wall of a rectangle carries the axis measure; elsewhere it joins the chain outside the inner one.
    if(across)under.add(wall);else chained.set(wall,core/2+(blocked?0:beyond));
    const boundary=new Set(room?.kind==='room'?room.boundary.map(b=>b.wallId):[]);
    const wallIds=across?axis.filter(c=>boundary.has(c.elementId)&&Math.abs(c.outward.x*ux+c.outward.y*uy)<length*1e-6).map(c=>c.elementId):[wall.elementId];
    // From the inner corners past the wall body; the usual label gap follows outside the wall.
    moved.set(original,{...d,wallIds,outward:out,offsetMm:40,clearMm:distance+core/2+(blocked?0:beyond)});
  }
  const kept=new Set(withoutRepeatedWallAxes(all.filter(d=>!isAxis(d)||!covered.has(d.elementId))));
  return all.filter(d=>!options.hidden?.has(d.elementId)).flatMap((d):PlanDimension[]=>{
    if(isClear(d))return [{...(moved.get(d)??d),note:'innen'}];
    if(!isAxis(d))return [{...d,note:''}];
    if(!covered.has(d.elementId))return kept.has(d)?[{...d,note:'Achse'}]:[];
    // Optional axis measures use the sides the inner measures leave free.
    return options.axes&&!under.has(d)?[{...d,...(chained.has(d)?{offsetMm:Math.abs(d.offsetMm),clearMm:(d.clearMm??0)+chained.get(d)!}:{}),note:'Achse'}]:[];
  });
}

/**
 * Parallel measures on the same side of the plan are stacked, short ones inside and
 * long ones outside, so no label lies on its neighbour. `spacing` returns the free
 * distance a measure needs beyond itself. Display only.
 */
export function stackDimensions(dimensions:PlanDimension[],minimumOffsetMm:number,spacing:(d:PlanDimension)=>number):PlanDimension[]{
  type Placed={side:string;at:number;lo:number;hi:number;space:number};
  const placed:Placed[]=[],result=new Map<PlanDimension,PlanDimension>();
  const length=(d:PlanDimension)=>Math.hypot(Number(d.b.xMm)-Number(d.a.xMm),Number(d.b.yMm)-Number(d.a.yMm));
  for(const d of [...dimensions].sort((a,b)=>length(a)-length(b))){
    const sign=d.offsetMm<0?-1:1,x=d.outward.x*sign,y=d.outward.y*sign;
    const vertical=Math.abs(y)<1e-6,horizontal=Math.abs(x)<1e-6;
    if(vertical===horizontal){result.set(d,d);continue;}
    const line=layoutDimension(d,minimumOffsetMm),direction=vertical?Math.sign(x):Math.sign(y),side=(vertical?'x':'y')+direction;
    const lo=vertical?Math.min(line.a.y,line.b.y):Math.min(line.a.x,line.b.x),hi=vertical?Math.max(line.a.y,line.b.y):Math.max(line.a.x,line.b.x);
    const start=(vertical?line.a.x:line.a.y)*direction;
    let at=start;
    for(const other of placed.filter(p=>p.side===side&&Math.min(p.hi,hi)-Math.max(p.lo,lo)>1).sort((a,b)=>a.at-b.at))
      if(at<other.at+other.space&&at>other.at-spacing(d))at=other.at+other.space;
    placed.push({side,at,lo,hi,space:spacing(d)});
    result.set(d,at===start?d:{...d,clearMm:(d.clearMm??0)+at-start});
  }
  return dimensions.map(d=>result.get(d)!);
}

/** On-screen label width estimate in CSS pixels for a 12px medium label. */
export function dimensionLabelWidth(text:string):number{return text.length*6.9+6;}
/** A measure is drawn when its line is long enough to be read without covering its neighbours. */
export function dimensionFits(lengthPx:number,horizontal:boolean,text:string):boolean{
  return horizontal?lengthPx>=Math.max(30,dimensionLabelWidth(text)+6):lengthPx>=24;
}

/**
 * Parts that lie behind each other carry the same measure over the same stretch. On the plan it stands once,
 * for the selected part if one of them is selected.
 */
export function distinctDimensions(dimensions:PlanDimension[],text:(d:PlanDimension)=>string,selected:ReadonlySet<string>):PlanDimension[]{
  const kept=new Map<string,PlanDimension>(),chosen=(d:PlanDimension)=>selected.has(d.elementId)||!!d.wallIds?.some(id=>selected.has(id));
  for(const d of dimensions){
    const sign=d.offsetMm<0?-1:1,x=d.outward.x*sign,y=d.outward.y*sign,along=Math.abs(y)>.99?[d.a.xMm,d.b.xMm]:Math.abs(x)>.99?[d.a.yMm,d.b.yMm]:[d.a.xMm,d.a.yMm,d.b.xMm,d.b.yMm];
    const key=[text(d),Math.round(x*100),Math.round(y*100),...(along.length===2?along.map(value=>Math.round(Number(value)*10)).sort((a,b)=>a-b):along.map(value=>Math.round(Number(value)*10)))].join('|'),before=kept.get(key);
    if(!before||chosen(d)&&!chosen(before))kept.set(key,d);
  }
  return [...kept.values()];
}

/**
 * The measures a plan has room for. A measure that is too short for its text stays hidden until its
 * wall or part is selected; it then gets its own line `liftMm` further out, clear of its neighbours.
 */
export function readableDimensions(dimensions:PlanDimension[],mmPerPixel:number,text:(d:PlanDimension)=>string,selected:ReadonlySet<string>,liftMm:number):Array<PlanDimension&{revealed?:true}>{
  return dimensions.flatMap(d=>{
    const length=Math.hypot(Number(d.b.xMm)-Number(d.a.xMm),Number(d.b.yMm)-Number(d.a.yMm))/mmPerPixel;
    if(dimensionFits(length,dimensionTextAnchor(d)==='middle',text(d)))return [d];
    return (selected.has(d.elementId)||d.wallIds?.some(id=>selected.has(id)))&&length>=4?[{...d,clearMm:(d.clearMm??0)+liftMm,revealed:true as const}]:[];
  });
}
