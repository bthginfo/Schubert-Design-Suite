import type {DesignElement,DesignSnapshot} from '@schubert/contracts';
import {measureValue} from './model.js';
import {roomClearEdges,roomClearPoints} from './room-dimensions.js';
import {worldPoint} from './transforms.js';

/**
 * Sloped ceilings of a room. Every slope starts at the finished inner face of one boundary wall at its knee
 * height above the finished floor and rises into the room. The ceiling is the lowest of all slopes and the
 * wall height. Walls keep their own height measure; their real upper edge always follows from here.
 */
type Room=Extract<DesignElement,{kind:'room'}>;
type XY=[number,number];
/** Height above the wall base: `base + rise * distance` from the inner face of the knee wall. */
export type CeilingPlane={wallId:string;base:number;rise:number;pitchDeg:number;nx:number;ny:number;offset:number;along:{x:number;y:number;ux:number;uy:number;length:number}};
export type CeilingLine={at:(s:number)=>number;breaks:number[]};
export const hasCeilingSlopes=(room:DesignElement|undefined):room is Room=>room?.kind==='room'&&room.phase!=='demolition'&&!!room.ceilingSlopes?.length;
const roomOf=(snapshot:DesignSnapshot,id:string)=>{const room=snapshot.elements.find(e=>e.id===id);return room?.kind==='room'?room:null;};
export const roomFloorLevel=(snapshot:DesignSnapshot,room:Room)=>Number(measureValue(snapshot,room.finishedFloorLevelMeasureId)??0);

/** Slope planes, or an empty list while the room is flat or its inner faces are not known yet. */
export function ceilingPlanes(snapshot:DesignSnapshot,roomId:string):CeilingPlane[]{
  const room=roomOf(snapshot,roomId);if(!room||!hasCeilingSlopes(room))return[];
  const edges=roomClearEdges(snapshot,roomId);if(!edges)return[];
  const floor=roomFloorLevel(snapshot,room);
  return room.ceilingSlopes!.flatMap(slope=>{
    const edge=edges.find(item=>item.wallId===slope.wallId);if(!edge)return[];
    const x=Number(edge.from.xMm),y=Number(edge.from.yMm),dx=Number(edge.to.xMm)-x,dy=Number(edge.to.yMm)-y,length=Math.hypot(dx,dy),ux=dx/length,uy=dy/length;
    return[{wallId:slope.wallId,base:floor+Number(slope.kneeHeightMm),rise:Math.tan(Number(slope.pitchDeg)*Math.PI/180),pitchDeg:Number(slope.pitchDeg),nx:-uy,ny:ux,offset:-uy*x+ux*y,along:{x,y,ux,uy,length}}];
  });
}
const planeAt=(plane:CeilingPlane,x:number,y:number)=>plane.base+plane.rise*Math.max(0,plane.nx*x+plane.ny*y-plane.offset);
/** The level of the flat ceiling: the highest wall around the room. A lower one is a parapet or a real knee wall. */
export function flatCeilingHeight(snapshot:DesignSnapshot,room:Room):number|null{
  const heights=room.boundary.map(b=>snapshot.elements.find(e=>e.id===b.wallId)).map(w=>w?.kind==='wall'?Number(measureValue(snapshot,w.heightMeasureId)??0):0).filter(h=>h>0);
  return heights.length?Math.max(...heights):null;
}
/** Clear height above the wall base at one plan point; null without known wall heights. */
export function ceilingHeightAt(snapshot:DesignSnapshot,roomId:string):((x:number,y:number)=>number)|null{
  const room=roomOf(snapshot,roomId),flat=room&&flatCeilingHeight(snapshot,room);if(!room||flat==null)return null;
  const planes=ceilingPlanes(snapshot,roomId);return(x,y)=>Math.min(flat,...planes.map(plane=>planeAt(plane,x,y)));
}
/** Free height above one plan point inside the room, or null outside of it and under a flat ceiling. */
export function slopeClearance(snapshot:DesignSnapshot,roomId:string):{baseZ:number;floor:number;at:(x:number,y:number)=>number|null}|null{
  const room=roomOf(snapshot,roomId),planes=ceilingPlanes(snapshot,roomId),height=planes.length?ceilingHeightAt(snapshot,roomId):null,edges=height&&roomClearEdges(snapshot,roomId);if(!room||!height||!edges)return null;
  const outline=edges.flatMap(e=>[e.from,e.to]).map(p=>[Number(p.xMm),Number(p.yMm)] as XY);
  const inside=(x:number,y:number)=>outline.reduce((hit,a,i)=>{const b=outline[(i+1)%outline.length]!;return(a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]?!hit:hit;},false)||outline.some((a,i)=>{const b=outline[(i+1)%outline.length]!,l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.01)return false;const t=((x-a[0])*(b[0]-a[0])+(y-a[1])*(b[1]-a[1]))/l;return t>-2&&t<l+2&&Math.abs((x-a[0])*(b[1]-a[1])-(y-a[1])*(b[0]-a[0]))/l<2;});
  return{baseZ:Number(edges[0]!.from.zMm),floor:roomFloorLevel(snapshot,room),at:(x,y)=>inside(x,y)?height(x,y):null};
}
/** The ceiling along a straight line, with every place where its fall changes. */
export function ceilingAlong(planes:CeilingPlane[],height:number,x:number,y:number,ux:number,uy:number):CeilingLine{
  // Every piece is linear along the line: constant heights and rising planes. Where any two meet, a kink may lie.
  const lines=[[height,0],...planes.flatMap(plane=>[[plane.base,0],[plane.base+plane.rise*(plane.nx*x+plane.ny*y-plane.offset),plane.rise*(plane.nx*ux+plane.ny*uy)]])] as XY[],breaks:number[]=[];
  for(let i=0;i<lines.length;i++)for(let k=i+1;k<lines.length;k++){const d=lines[i]![1]-lines[k]![1];if(Math.abs(d)>1e-9)breaks.push((lines[k]![0]-lines[i]![0])/d);}
  return{at:s=>Math.min(height,...planes.map(plane=>planeAt(plane,x+ux*s,y+uy*s))),breaks:breaks.sort((a,b)=>a-b)};
}
/** Corner points of a ceiling line between two positions, without points on a straight run. */
export function ceilingPolyline(line:CeilingLine,from:number,to:number):XY[]{
  const all=[from,...line.breaks.filter(s=>s>from+.01&&s<to-.01),to].map(s=>[s,line.at(s)] as XY),points=all.filter((p,i)=>i===0||p[0]-all[i-1]![0]>.005);
  return points.filter((p,i)=>{const a=points[i-1],b=points[i+1];return!a||!b||Math.abs(a[1]+(b[1]-a[1])*(p[0]-a[0])/(b[0]-a[0])-p[1])>.005;});
}
/**
 * Upper edge of a wall along its axis, measured from the start node. Null for an ordinary wall with a level top.
 * A wall between two rooms reaches up to the higher of both ceilings; a partition inside a room follows its slope.
 */
export function wallTopLine(snapshot:DesignSnapshot,wallId:string):CeilingLine|null{
  if(!snapshot.elements.some(hasCeilingSlopes))return null;
  const wall=snapshot.elements.find(e=>e.id===wallId);if(wall?.kind!=='wall')return null;
  const height=Number(measureValue(snapshot,wall.heightMeasureId)??0),core=Number(measureValue(snapshot,wall.coreThicknessMeasureId)??0);if(!(height>0))return null;
  const lines:CeilingLine[]=[];
  for(const room of snapshot.elements){
    if(room.kind!=='room'||room.phase==='demolition')continue;const part=room.boundary.find(b=>b.wallId===wallId);if(!part)continue;
    const planes=ceilingPlanes(snapshot,room.id);if(!planes.length)return null;
    const a=worldPoint(snapshot,wall.startNodeId),b=worldPoint(snapshot,wall.endNodeId),dx=Number(b.xMm)-Number(a.xMm),dy=Number(b.yMm)-Number(a.yMm),length=Math.hypot(dx,dy);if(!length)return null;
    const ux=dx/length,uy=dy/length,k=part.side==='left'?core/2:-core/2;
    lines.push(ceilingAlong(planes,height,Number(a.xMm)-uy*k,Number(a.yMm)+ux*k,ux,uy));
  }
  if(!lines.length){
    const a=worldPoint(snapshot,wall.startNodeId),b=worldPoint(snapshot,wall.endNodeId),x=Number(a.xMm),y=Number(a.yMm),dx=Number(b.xMm)-x,dy=Number(b.yMm)-y,length=Math.hypot(dx,dy);if(!length)return null;
    const host=snapshot.elements.find(room=>hasCeilingSlopes(room)&&slopeClearance(snapshot,room.id)?.at(x+dx/2,y+dy/2)!=null);if(host)lines.push(ceilingAlong(ceilingPlanes(snapshot,host.id),height,x,y,dx/length,dy/length));
  }
  if(!lines.length)return null;if(lines.length===1)return lines[0]!;
  const breaks=lines.flatMap(line=>line.breaks).sort((a,b)=>a-b),at=(s:number)=>Math.max(...lines.map(line=>line.at(s)));
  // Where one room's ceiling takes over from the other's.
  const fixed=[...new Set(breaks)];for(let i=0;i+1<fixed.length;i++){const p=fixed[i]!,q=fixed[i+1]!,f=lines[0]!.at(p)-lines[1]!.at(p),g=lines[0]!.at(q)-lines[1]!.at(q);if(f*g<0)breaks.push(p+(q-p)*f/(f-g));}
  return{at,breaks:breaks.sort((a,b)=>a-b)};
}
/** Area under a wall's upper edge between two axis positions (mm²). */
export function areaBelow(line:CeilingLine,from:number,to:number):number{
  const points=ceilingPolyline(line,from,to);let sum=0;for(let i=0;i+1<points.length;i++)sum+=(points[i+1]![0]-points[i]![0])*(points[i]![1]+points[i+1]![1])/2;return sum;
}

/** The part of simple polygons where `value` is not negative; `value` must be linear over the plan. */
export function clipByPlane(polygons:XY[][],value:(x:number,y:number)=>number):XY[][]{
  return polygons.flatMap(polygon=>{
    const side=polygon.map(([x,y])=>value(x,y)>=-1e-6);if(side.every(Boolean))return[polygon];if(!side.some(Boolean))return[];
    // Pieces of the outline inside; each runs from an entry to an exit point on the cutting line.
    const chains:XY[][]=[],n=polygon.length,first=side.findIndex((inside,i)=>inside&&!side[(i+n-1)%n]);
    const cut=(a:XY,b:XY):XY=>{const va=value(...a),vb=value(...b),t=va/(va-vb);return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];};
    for(let k=0;k<n;k++){const i=(first+k)%n,p=polygon[i]!,before=(i+n-1)%n,after=(i+1)%n;if(!side[i])continue;if(!side[before])chains.push([cut(polygon[before]!,p)]);chains.at(-1)!.push(p);if(!side[after])chains.at(-1)!.push(cut(p,polygon[after]!));}
    // Along the cutting line entries and exits alternate; neighbours close the outline.
    const ends=chains.flatMap((chain,index)=>[{index,p:chain[0]!,entry:true},{index,p:chain.at(-1)!,entry:false}]),far=ends.reduce((best,e)=>Math.hypot(e.p[0]-ends[0]!.p[0],e.p[1]-ends[0]!.p[1])>Math.hypot(best.p[0]-ends[0]!.p[0],best.p[1]-ends[0]!.p[1])?e:best),dx=far.p[0]-ends[0]!.p[0],dy=far.p[1]-ends[0]!.p[1];
    ends.sort((a,b)=>(a.p[0]-b.p[0])*dx+(a.p[1]-b.p[1])*dy);
    const next=new Map<number,number>();for(let i=0;i+1<ends.length;i+=2){const a=ends[i]!,b=ends[i+1]!,exit=a.entry?b:a,entry=a.entry?a:b;next.set(exit.index,entry.index);}
    const open=new Set(chains.keys()),result:XY[][]=[];
    while(open.size){const start=[...open][0]!,ring:XY[]=[];let at:number|undefined=start;while(at!==undefined&&open.has(at)){open.delete(at);ring.push(...chains[at]!);at=next.get(at);}
      const clean=ring.filter((p,i)=>{const q=ring[(i+ring.length-1)%ring.length]!;return Math.hypot(p[0]-q[0],p[1]-q[1])>.005;});if(clean.length>2&&Math.abs(planArea(clean))>1)result.push(clean);}
    return result;
  });
}
const planArea=(p:XY[])=>p.reduce((sum,a,i)=>{const b=p[(i+1)%p.length]!;return sum+a[0]*b[1]-b[0]*a[1];},0)/2;
/** A visible part of the ceiling as plan outlines. `wallId` names the knee wall of a slope, null is the flat part. */
export type CeilingFace={wallId:string|null;plane:CeilingPlane|null;polygons:XY[][];areaM2:number};
export function ceilingFaces(snapshot:DesignSnapshot,roomId:string):CeilingFace[]{
  const room=roomOf(snapshot,roomId),flat=room&&flatCeilingHeight(snapshot,room),clear=room&&roomClearPoints(snapshot,roomId);if(!room||flat==null||!clear)return[];
  const planes=ceilingPlanes(snapshot,roomId),outline=clear.map(p=>[Number(p.xMm),Number(p.yMm)] as XY),raw=(plane:CeilingPlane,x:number,y:number)=>plane.base+plane.rise*(plane.nx*x+plane.ny*y-plane.offset);
  const face=(plane:CeilingPlane|null):CeilingFace=>{
    let polygons:XY[][]=[outline];if(plane)polygons=clipByPlane(polygons,(x,y)=>flat-raw(plane,x,y));
    for(const other of planes)if(other!==plane)polygons=clipByPlane(polygons,(x,y)=>raw(other,x,y)-(plane?raw(plane,x,y):flat));
    return{wallId:plane?.wallId??null,plane,polygons,areaM2:polygons.reduce((sum,p)=>sum+Math.abs(planArea(p)),0)/1e6*(plane?Math.hypot(1,plane.rise):1)};
  };
  return[...planes.map(face),face(null)].filter(item=>item.polygons.length);
}
/** Floor area with at least this clear height above the finished floor (m²). */
export function floorAreaWithHeight(snapshot:DesignSnapshot,roomId:string,clearMm:number):number|null{
  const room=roomOf(snapshot,roomId),flat=room&&flatCeilingHeight(snapshot,room),clear=room&&roomClearPoints(snapshot,roomId);if(!room||flat==null||!clear)return null;
  const level=roomFloorLevel(snapshot,room)+clearMm;if(flat<level-.01)return 0;
  let polygons:XY[][]=[clear.map(p=>[Number(p.xMm),Number(p.yMm)] as XY)];for(const plane of ceilingPlanes(snapshot,roomId))polygons=clipByPlane(polygons,(x,y)=>plane.base+plane.rise*(plane.nx*x+plane.ny*y-plane.offset)-level);
  return polygons.reduce((sum,p)=>sum+Math.abs(planArea(p)),0)/1e6;
}
/** Walls where a slope can begin: the whole room lies on their inner side. `side` tells where the wall is in the plan;
 * walls with the same `line` stand in one row and carry one slope together. */
export function slopeWalls(snapshot:DesignSnapshot,roomId:string):{wallId:string;side:'unten'|'rechts'|'oben'|'links'|null;lengthMm:number;line:string}[]{
  const edges=roomClearEdges(snapshot,roomId);if(!edges)return[];const points=edges.flatMap(e=>[e.from,e.to]).map(p=>[Number(p.xMm),Number(p.yMm)] as XY);
  return edges.flatMap(({wallId,from,to})=>{const x=Number(from.xMm),y=Number(from.yMm),dx=Number(to.xMm)-x,dy=Number(to.yMm)-y,length=Math.hypot(dx,dy);if(length<1)return[];const nx=-dy/length,ny=dx/length;
    if(points.some(p=>(p[0]-x)*nx+(p[1]-y)*ny<-1))return[];
    return[{wallId,lengthMm:length,line:[nx*1000,ny*1000,x*nx+y*ny].map(v=>Math.round(v)||0).join(':'),side:ny>.9?'unten':ny<-.9?'oben':nx>.9?'links':nx<-.9?'rechts':null}];});
}
/** Lines a floor plan shows under a slope: where the full height begins, and standing height below it. */
export type CeilingGuide={roomId:string;wallId:string;heightMm:number;full:boolean;segments:[XY,XY][]};
export const STANDING_HEIGHT_MM=2000;
export function ceilingGuides(snapshot:DesignSnapshot):CeilingGuide[]{
  return snapshot.elements.filter(hasCeilingSlopes).flatMap(room=>{
    const flat=flatCeilingHeight(snapshot,room);if(flat===null)return[];const floor=roomFloorLevel(snapshot,room);
    return ceilingFaces(snapshot,room.id).flatMap(({plane,polygons})=>{
      if(!plane)return[];
      const lineAt=(height:number,full:boolean):CeilingGuide[]=>{
        const distance=(height-plane.base)/plane.rise;if(distance<=1)return[];
        const segments=polygons.flatMap(polygon=>{
          // The cut of the slope at this height, as the pieces lying in its visible part.
          const cuts:number[]=[];polygon.forEach((a,i)=>{const b=polygon[(i+1)%polygon.length]!,da=plane.nx*a[0]+plane.ny*a[1]-plane.offset-distance,db=plane.nx*b[0]+plane.ny*b[1]-plane.offset-distance,s=(p:XY)=>(p[0]-plane.along.x)*plane.along.ux+(p[1]-plane.along.y)*plane.along.uy;
            if(Math.abs(da)<.02&&Math.abs(db)<.02)cuts.push(s(a),s(b));else if((da<-.02&&db>.02)||(da>.02&&db<-.02))cuts.push(s(a)+(s(b)-s(a))*da/(da-db));});
          cuts.sort((x,y)=>x-y);const at=(s:number):XY=>[plane.along.x+plane.along.ux*s+plane.nx*distance,plane.along.y+plane.along.uy*s+plane.ny*distance],out:[XY,XY][]=[];
          for(let i=0;i+1<cuts.length;i+=2)if(cuts[i+1]!-cuts[i]!>1)out.push([at(cuts[i]!),at(cuts[i+1]!)]);return out;
        });
        return segments.length?[{roomId:room.id,wallId:plane.wallId,heightMm:Math.round(height-floor),full,segments}]:[];
      };
      const standing=floor+STANDING_HEIGHT_MM;return[...(standing<flat-50&&plane.base<standing?lineAt(standing,false):[]),...lineAt(flat,true)];
    });
  });
}
