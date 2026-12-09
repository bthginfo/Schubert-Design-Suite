import type {DesignSnapshot} from '@schubert/contracts';
import {measureValue,mm,projectDimensions,withoutRepeatedWallAxes,type DesignView,type ProjectedDimension} from '@schubert/geometry';

/** A measure as the plan shows it; `note` is the plain word printed after the value. */
export type PlanDimension=ProjectedDimension&{note:''|'innen'|'Achse'};

const isClear=(d:ProjectedDimension)=>d.label.endsWith(' · Lichtes Innenmaß');
const isAxis=(d:ProjectedDimension)=>d.label.endsWith(' · Wandachse');

/**
 * Screen layout of the plan measures. Display only, the model is never changed.
 *
 * A rectangular room shows its clear inner width and depth as the primary
 * measures, drawn outside the walls (below and left) so they never cross a door
 * swing or furniture. Wall-axis measures of such a room are an optional display
 * setting; they then appear on the opposite sides. Walls without a clear room
 * measure keep their axis measure, because it is their only length.
 */
export function planDimensions(snapshot:DesignSnapshot,view:DesignView,options:{axes?:boolean;hidden?:ReadonlySet<string>}={}):PlanDimension[]{
  const all=projectDimensions(snapshot,view);
  const clear=all.filter(isClear),axis=all.filter(isAxis);
  const covered=new Set<string>(),under=new Set<ProjectedDimension>(),moved=new Map<ProjectedDimension,ProjectedDimension>();
  for(const original of clear){
    const room=snapshot.elements.find(e=>e.id===original.elementId);
    if(room?.kind==='room')for(const boundary of room.boundary)covered.add(boundary.wallId);
    // Measure along the bottom and the left inner edge, where plans are read first: the
    // opposite edge of the rectangle has the same length.
    const across=clear.find(other=>other!==original&&other.elementId===original.elementId);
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
    const element=snapshot.elements.find(e=>e.id===wall!.elementId),core=element?.kind==='wall'?Number(measureValue(snapshot,element.coreThicknessMeasureId)??0):0;
    under.add(wall);
    // From the inner corners past the wall body; the usual label gap follows outside the wall.
    moved.set(original,{...d,outward:out,offsetMm:40,clearMm:distance+core/2});
  }
  const kept=new Set(withoutRepeatedWallAxes(all.filter(d=>!isAxis(d)||!covered.has(d.elementId))));
  return all.filter(d=>!options.hidden?.has(d.elementId)).flatMap((d):PlanDimension[]=>{
    if(isClear(d))return [{...(moved.get(d)??d),note:'innen'}];
    if(!isAxis(d))return [{...d,note:''}];
    if(!covered.has(d.elementId))return kept.has(d)?[{...d,note:'Achse'}]:[];
    // Optional axis measures use the sides the inner measures leave free.
    return options.axes&&!under.has(d)?[{...d,note:'Achse'}]:[];
  });
}

/** On-screen label width estimate in CSS pixels for a 12px medium label. */
export function dimensionLabelWidth(text:string):number{return text.length*6.9+6;}
/** A measure is drawn when its line is long enough to be read without covering its neighbours. */
export function dimensionFits(lengthPx:number,horizontal:boolean,text:string):boolean{
  return horizontal?lengthPx>=Math.max(30,dimensionLabelWidth(text)+6):lengthPx>=24;
}
