import type {Point3} from '@schubert/contracts';
import {D,mm} from './precision.js';

/** The origin is the lower-left inner corner for clear dimensions, or the
 * lower-left wall-axis intersection for axis dimensions. No measurement is
 * attested by this conversion. */
export function rectangularRoomAxisPoints(widthMm:string,depthMm:string,wallThicknessMm:string|null,origin:Point3,basis:'clear'|'axis'):Point3[]{
  const width=new D(widthMm),depth=new D(depthMm);
  if(!width.gt(0)||!depth.gt(0))throw new Error('Raumbreite und Raumtiefe müssen größer als null sein.');
  if(basis==='clear'&&(!wallThicknessMm||!new D(wallThicknessMm).gt(0)))throw new Error('Für lichte Innenmaße eine positive Wandstärke angeben oder ausdrücklich Wandachsmaße wählen.');
  const half=basis==='clear'?new D(wallThicknessMm!).div(2):new D(0);
  const x0=new D(origin.xMm).minus(half),y0=new D(origin.yMm).minus(half);
  const x1=new D(origin.xMm).plus(width).plus(half),y1=new D(origin.yMm).plus(depth).plus(half);
  return [[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(([x,y])=>({xMm:mm(x),yMm:mm(y),zMm:origin.zMm}));
}

export type RoomNotchCorner='bottom_left'|'bottom_right'|'top_right'|'top_left';
/** Wall-axis corners of an L-shaped room: the rectangle without one corner. The notch keeps its size
 * between clear and axis dimensions, because both of its walls move by the same half thickness. */
export function lShapedRoomAxisPoints(widthMm:string,depthMm:string,notch:{widthMm:string;depthMm:string;corner:RoomNotchCorner},wallThicknessMm:string|null,origin:Point3,basis:'clear'|'axis'):Point3[]{
  const points=rectangularRoomAxisPoints(widthMm,depthMm,wallThicknessMm,origin,basis),w=new D(notch.widthMm),d=new D(notch.depthMm);
  if(!w.gt(0)||!d.gt(0))throw new Error('Breite und Tiefe der ausgesparten Ecke müssen größer als null sein.');
  if(w.gte(widthMm)||d.gte(depthMm))throw new Error('Die ausgesparte Ecke muss kleiner als der Raum sein.');
  const at=(['bottom_left','bottom_right','top_right','top_left'] as const).indexOf(notch.corner),corner=points[at]!,left=at===0||at===3,bottom=at<2;
  const x=mm(new D(corner.xMm).plus(left?w:w.negated())),y=mm(new D(corner.yMm).plus(bottom?d:d.negated())),along={...corner,xMm:x},up={...corner,yMm:y},inner={...corner,xMm:x,yMm:y};
  points.splice(at,1,...(at%2===0?[up,inner,along]:[along,inner,up]));return points;
}

import type {DesignSnapshot} from '@schubert/contracts';
import {measureValue} from './model.js';
import {worldPoint} from './transforms.js';

export type RoomClearEdge={wallId:string;from:Point3;to:Point3};
type Flat={x:number;y:number};
const crosses=(a:Flat,b:Flat,c:Flat,d:Flat)=>{const side=(p:Flat,q:Flat,r:Flat)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);return side(a,b,c)*side(a,b,d)<-1e-6&&side(c,d,a)*side(c,d,b)<-1e-6;};

/** Finished inner faces of a closed room with straight walls, one per boundary wall and in its order.
 * Derived model dimensions, never an attested survey. Null whenever a thickness is unknown, the walls
 * do not close or the faces leave no usable interior. */
export function roomClearEdges(snapshot:DesignSnapshot,roomId:string):RoomClearEdge[]|null{
 const room=snapshot.elements.find(e=>e.id===roomId);
 if(room?.kind!=='room'||room.phase==='demolition'||room.boundary.length<3)return null;
 const walls=room.boundary.map(boundary=>{
  const wall=snapshot.elements.find(e=>e.id===boundary.wallId);
  if(wall?.kind!=='wall'||wall.phase==='demolition')return null;
  const a=worldPoint(snapshot,boundary.side==='left'?wall.startNodeId:wall.endNodeId),b=worldPoint(snapshot,boundary.side==='left'?wall.endNodeId:wall.startNodeId);
  const core=measureValue(snapshot,wall.coreThicknessMeasureId),layers=wall.layers.filter(layer=>layer.side===boundary.side).map(layer=>measureValue(snapshot,layer.thicknessMeasureId));
  if(core===null||Number(core)<=0||layers.some(v=>v===null||Number(v)<0))return null;
  const dx=Number(b.xMm)-Number(a.xMm),dy=Number(b.yMm)-Number(a.yMm),length=Math.hypot(dx,dy);
  if(length<.01||Math.abs(Number(b.zMm)-Number(a.zMm))>.01)return null;
  const inset=Number(core)/2+layers.reduce<number>((sum,v)=>sum+Number(v),0),u={x:dx/length,y:dy/length};
  return {wallId:wall.id,a,b,u,length,p:{x:Number(a.xMm)-u.y*inset,y:Number(a.yMm)+u.x*inset}};
 });
 if(walls.some(w=>!w))return null;
 const edges=walls.filter(w=>w!==null),count=edges.length;
 // Interior on the left of every wall: the outline runs counter-clockwise.
 if(edges.reduce((sum,e)=>sum+Number(e.a.xMm)*Number(e.b.yMm)-Number(e.b.xMm)*Number(e.a.yMm),0)<=0)return null;
 const starts:Flat[]=[],ends:Flat[]=[];
 for(let i=0;i<count;i++){
  const edge=edges[i],next=edges[(i+1)%count];
  if(Math.hypot(Number(edge.b.xMm)-Number(next.a.xMm),Number(edge.b.yMm)-Number(next.a.yMm))>.01||Math.abs(Number(edge.a.zMm)-Number(next.a.zMm))>.01)return null;
  const cross=edge.u.x*next.u.y-edge.u.y*next.u.x;
  if(Math.abs(cross)<1e-3){
   // Straight on: walls of different thickness leave a step, doubling back leaves no room.
   if(edge.u.x*next.u.x+edge.u.y*next.u.y<0)return null;
   ends[i]={x:edge.p.x+edge.u.x*edge.length,y:edge.p.y+edge.u.y*edge.length};starts[(i+1)%count]=next.p;continue;
  }
  const t=((next.p.x-edge.p.x)*next.u.y-(next.p.y-edge.p.y)*next.u.x)/cross,corner={x:edge.p.x+t*edge.u.x,y:edge.p.y+t*edge.u.y};
  ends[i]=corner;starts[(i+1)%count]=corner;
 }
 // Opposite finish faces may meet when the room is too narrow; never label a
 // reversed/negative usable span as an interior dimension.
 if(edges.some((edge,i)=>(ends[i].x-starts[i].x)*edge.u.x+(ends[i].y-starts[i].y)*edge.u.y<=0))return null;
 for(let i=0;i<count;i++)for(let j=i+1;j<count;j++)if(crosses(starts[i],ends[i],starts[j],ends[j]))return null;
 const point=(p:Flat,z:string):Point3=>({xMm:mm(p.x),yMm:mm(p.y),zMm:z});
 return edges.map((edge,i)=>({wallId:edge.wallId,from:point(starts[i],edge.a.zMm),to:point(ends[i],edge.a.zMm)}));
}

/** Corners of the usable floor between the finished walls. */
export function roomClearPoints(snapshot:DesignSnapshot,roomId:string):Point3[]|null{
 const edges=roomClearEdges(snapshot,roomId);if(!edges)return null;
 const same=(a:Point3,b:Point3)=>a.xMm===b.xMm&&a.yMm===b.yMm;
 return edges.flatMap((edge,i)=>same(edge.to,edges[(i+1)%edges.length].from)?[edge.from]:[edge.from,edge.to]);
}

/** Only a closed rectangle has one width and one depth: a bounding box of an irregular room
 * is not a usable clear dimension. */
export function rectangularRoomClearPoints(snapshot:DesignSnapshot,roomId:string):Point3[]|null{
 const edges=roomClearEdges(snapshot,roomId);if(edges?.length!==4)return null;
 const room=snapshot.elements.find(e=>e.id===roomId);if(room?.kind!=='room')return null;
 // Judged on the wall axes: points are stored to 0.01 mm, so a turned rectangle deviates by a few millionths.
 const axes=room.boundary.map(boundary=>{const wall=snapshot.elements.find(e=>e.id===boundary.wallId);if(wall?.kind!=='wall')return{x:0,y:0};const a=worldPoint(snapshot,boundary.side==='left'?wall.startNodeId:wall.endNodeId),b=worldPoint(snapshot,boundary.side==='left'?wall.endNodeId:wall.startNodeId),dx=Number(b.xMm)-Number(a.xMm),dy=Number(b.yMm)-Number(a.yMm),length=Math.hypot(dx,dy);return{x:dx/length,y:dy/length};});
 return axes.every((u,i)=>Math.abs(u.x*axes[(i+1)%4].x+u.y*axes[(i+1)%4].y)<=1e-5)?edges.map(edge=>edge.from):null;
}

/** Whether a plan rectangle lies completely on the usable floor; touching the walls is fine. */
export function insideOutline(outline:Flat[],box:Flat[]):boolean{
 const eps=1.5,mid={x:box.reduce((s,p)=>s+p.x,0)/box.length,y:box.reduce((s,p)=>s+p.y,0)/box.length};
 const small=box.map(p=>{const dx=mid.x-p.x,dy=mid.y-p.y,l=Math.hypot(dx,dy)||1,k=Math.min(eps*1.5,l/2)/l;return{x:p.x+dx*k,y:p.y+dy*k};});
 const contains=(q:Flat)=>outline.reduce((inside,a,i)=>{const b=outline[(i+1)%outline.length];return (a.y>q.y)!==(b.y>q.y)&&q.x<(b.x-a.x)*(q.y-a.y)/(b.y-a.y)+a.x?!inside:inside;},false);
 return small.every(contains)&&!small.some((a,i)=>outline.some((c,j)=>crosses(a,small[(i+1)%small.length],c,outline[(j+1)%outline.length])));
}
