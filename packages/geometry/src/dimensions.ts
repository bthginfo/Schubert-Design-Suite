import type {DesignSnapshot,Point2,Point3} from '@schubert/contracts';
import {contourBounds} from './contours.js';
import {applyMatrix,surfaceMatrix,worldPoint} from './transforms.js';
import {measureValue} from './model.js';
import {projectPoint,projectDesign,type DesignView} from './views.js';
import {mm} from './precision.js';
import {ceilingFaces,flatCeilingHeight,roomFloorLevel} from './ceiling.js';
import {rectangularRoomClearPoints,roomClearEdges} from './room-dimensions.js';

/** `clearMm` is the distance the witness lines first run past neighbouring stones
 * before the usual offset starts (a stele standing inside its Sockel footprint). */
export type ProjectedDimension={elementId:string;label:string;valueMm:string;basis:'target'|'reference';a:Point2;b:Point2;outward:{x:number;y:number};offsetMm:number;clearMm?:number};
type Box={minX:number;minY:number;maxX:number;maxY:number};
/** Projected outline boxes of every visible stone, used only to keep measures off neighbouring stones. */
function stoneBoxes(snapshot:DesignSnapshot,view:DesignView):Map<string,Box>{
  const boxes=new Map<string,Box>(),visible=new Set(snapshot.elements.filter(e=>e.kind==='stone_piece'&&e.phase!=='demolition').map(e=>e.id));
  for(const shape of projectDesign(snapshot,view).shapes){
    if(!visible.has(shape.elementId))continue;
    const box=boxes.get(shape.elementId)??{minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};
    for(const point of shape.points){const x=Number(point.xMm),y=Number(point.yMm);box.minX=Math.min(box.minX,x);box.minY=Math.min(box.minY,y);box.maxX=Math.max(box.maxX,x);box.maxY=Math.max(box.maxY,y);}
    boxes.set(shape.elementId,box);
  }
  return boxes;
}
/**
 * A stone measure must not be drawn across a neighbouring stone: the width of a
 * stele standing on a Sockel moves above the stele, the Sockel width stays below.
 * Where both sides are covered (top view of a stele inside the Sockel footprint)
 * the measure goes beyond the neighbour on the far side. Display only.
 */
function keepOffNeighbours(d:ProjectedDimension,stoneId:string,boxes:Map<string,Box>){
  const own=boxes.get(stoneId),n=d.outward,horizontal=Math.abs(n.x)<1e-6,vertical=Math.abs(n.y)<1e-6;
  if(!own||boxes.size<2||horizontal===vertical)return;
  // Coordinates along the outward normal (c) and along the measured line (t).
  const sign=horizontal?Math.sign(n.y):Math.sign(n.x);
  const along=(box:Box)=>horizontal?{lo:box.minX,hi:box.maxX}:{lo:box.minY,hi:box.maxY};
  const across=(box:Box)=>{const lo=(horizontal?box.minY:box.minX)*sign,hi=(horizontal?box.maxY:box.maxX)*sign;return{lo:Math.min(lo,hi),hi:Math.max(lo,hi)};};
  const span=along(own),self=across(own),others=[...boxes].filter(([id])=>id!==stoneId).map(([,box])=>({t:along(box),c:across(box)})).filter(o=>Math.min(o.t.hi,span.hi)-Math.max(o.t.lo,span.lo)>1);
  if(!others.length)return;
  const all=[...boxes.values()],extent=Math.max(Math.max(...all.map(b=>b.maxX))-Math.min(...all.map(b=>b.minX)),Math.max(...all.map(b=>b.maxY))-Math.min(...all.map(b=>b.minY)));
  const reach=Math.max(Math.abs(d.offsetMm),extent*.12);
  const front=others.filter(o=>o.c.hi>self.hi+.5&&o.c.lo<self.hi+reach),back=others.filter(o=>o.c.lo<self.lo-.5&&o.c.hi>self.lo-reach);
  if(!front.length)return;
  // Measure from the opposite edge of the same stone, pointing the other way.
  const shift=(self.lo-(horizontal?Number(d.a.yMm):Number(d.a.xMm))*sign)*sign,move=(p:Point2):Point2=>horizontal?{xMm:p.xMm,yMm:mm(Number(p.yMm)+shift)}:{xMm:mm(Number(p.xMm)+shift),yMm:p.yMm};
  d.a=move(d.a);d.b=move(d.b);d.outward={x:n.x?-n.x:0,y:n.y?-n.y:0};
  if(back.length)d.clearMm=Math.max(0,self.lo-Math.min(...back.map(o=>o.c.lo)));
}
/** Only show true-length projections; a foreshortened segment must not imply a false scale. */
export function projectDimensions(snapshot:DesignSnapshot,view:DesignView):ProjectedDimension[]{
  const result:ProjectedDimension[]=[],drawn=new Set<string>();
  let boxes:Map<string,Box>|null=null;
  function add(elementId:string,label:string,valueMm:string,basis:ProjectedDimension['basis'],a:Point3,b:Point3,outward:Point3|null,offsetMm=30,stoneId?:string){
    const p=projectPoint(a,view),q=projectPoint(b,view),dx=Number(q.xMm)-Number(p.xMm),dy=Number(q.yMm)-Number(p.yMm),length=Math.hypot(dx,dy);
    const actual=Math.hypot(Number(b.xMm)-Number(a.xMm),Number(b.yMm)-Number(a.yMm),Number(b.zMm)-Number(a.zMm));
    if(length<.01||Math.abs(length-actual)>.02)return;
    const o=outward?projectPoint(outward,view):null,ox=o?Number(o.xMm)-Number(p.xMm):dy,oy=o?Number(o.yMm)-Number(p.yMm):-dx,normal=Math.hypot(ox,oy);
    const dimension:ProjectedDimension={elementId,label,valueMm,basis,a:p,b:q,outward:normal>.0001?{x:ox/normal,y:oy/normal}:{x:dy/length,y:-dx/length},offsetMm};
    if(stoneId)keepOffNeighbours(dimension,stoneId,boxes??=stoneBoxes(snapshot,view));
    result.push(dimension);
  }
  for(const e of snapshot.elements){
    if(e.phase==='demolition')continue;
    if(e.kind==='room'&&view==='top'){
      // A rectangle has one width and one depth; every other outline is only known by all its sides.
      const points=rectangularRoomClearPoints(snapshot,e.id),sides=points?[0,1].map(i=>({from:points[i],to:points[i+1]})):roomClearEdges(snapshot,e.id)??[];
      for(const{from:a,to:b}of sides){
        const dx=Number(b.xMm)-Number(a.xMm),dy=Number(b.yMm)-Number(a.yMm),length=Math.hypot(dx,dy);
        add(e.id,`${e.label} · Lichtes Innenmaß`,mm(length),'reference',a,b,{xMm:mm(Number(a.xMm)-dy/length),yMm:mm(Number(a.yMm)+dx/length),zMm:a.zMm},150);
      }
    }
    // Seen along the knee wall a slope has two measures on site: the knee wall and where the full height begins.
    if(e.kind==='room'&&view!=='top'&&e.ceilingSlopes?.length){
      const faces=ceilingFaces(snapshot,e.id),flat=flatCeilingHeight(snapshot,e),level=faces.some(face=>!face.plane),floor=roomFloorLevel(snapshot,e),base=Number(roomClearEdges(snapshot,e.id)?.[0]?.from.zMm??0);
      for(const{plane}of faces){
        if(!plane||flat===null||Math.abs(view==='front'?plane.along.ux:plane.along.uy)>1e-6)continue;
        const at=(away:number,z:number):Point3=>({xMm:mm(plane.along.x+plane.nx*away),yMm:mm(plane.along.y+plane.ny*away),zMm:mm(base+z)});
        if(plane.base-floor>.5)add(e.id,`${e.label} · Kniestock`,mm(plane.base-floor),'reference',at(0,floor),at(0,plane.base),at(1,floor),90);
        if(level)add(e.id,`${e.label} · Volle Höhe ab`,mm((flat-plane.base)/plane.rise),'reference',at(0,flat),at((flat-plane.base)/plane.rise,flat),at(0,flat+1),60);
      }
    }
    if(e.kind==='wall'&&view==='top'){
      const a=worldPoint(snapshot,e.startNodeId),b=worldPoint(snapshot,e.endNodeId);
      const value=mm(Math.hypot(Number(b.xMm)-Number(a.xMm),Number(b.yMm)-Number(a.yMm),Number(b.zMm)-Number(a.zMm)));
      add(e.id,e.label+' · Wandachse',value,'reference',a,b,null,Number(measureValue(snapshot,e.coreThicknessMeasureId)??0)/2+40);
    }
    // One measure may drive several equal parts; it is drawn once, at the first of them.
    if(e.kind!=='dimension'||e.refs.length!==1&&(e.refs.some(ref=>ref.feature!==e.refs[0].feature)||drawn.has(e.measureId)))continue;
    if(e.refs.length>1)drawn.add(e.measureId);
    const ref=e.refs[0],stone=snapshot.elements.find(v=>v.id===ref.elementId),value=measureValue(snapshot,e.measureId);
    if(stone?.kind!=='stone_piece'||stone.phase==='demolition'||value===null||!['width','height'].includes(ref.feature))continue;
    const raw=contourBounds(stone.finishedContour),b={minX:Number(raw.minX),minY:Number(raw.minY),maxX:Number(raw.maxX),maxY:Number(raw.maxY)},m=surfaceMatrix(snapshot,stone.id);
    const point=(x:number,y:number)=>applyMatrix({xMm:mm(x),yMm:mm(y),zMm:'0'},m),a=point(b.minX,b.minY),end=ref.feature==='width'?point(b.maxX,b.minY):point(b.minX,b.maxY);
    let outward=ref.feature==='width'?point(b.minX,b.minY-1):point(b.minX-1,b.minY);
    const pa=projectPoint(a,view),po=projectPoint(outward,view);
    // In an edge-on view, place the label outside the extrusion, never inside the stone.
    if(Math.hypot(Number(pa.xMm)-Number(po.xMm),Number(pa.yMm)-Number(po.yMm))<.001)outward=applyMatrix({xMm:mm(b.minX),yMm:mm(b.minY),zMm:'1'},m);
    add(e.id,e.label,value,e.mode==='driving'?'target':'reference',a,end,outward,Number(e.offsetMm),stone.id);
  }
  return result;
}

/** Shared screen/PDF annotation layout; coordinate axes stay right-handed, y up. */
export function layoutDimension(d:ProjectedDimension,minimumOffsetMm:number){
  const offset=(Math.max(Math.abs(d.offsetMm),minimumOffsetMm)+(d.clearMm??0))*(d.offsetMm<0?-1:1),dx=d.outward.x*offset,dy=d.outward.y*offset;
  return {a:{x:Number(d.a.xMm)+dx,y:Number(d.a.yMm)+dy},b:{x:Number(d.b.xMm)+dx,y:Number(d.b.yMm)+dy},label:{x:(Number(d.a.xMm)+Number(d.b.xMm))/2+dx,y:(Number(d.a.yMm)+Number(d.b.yMm))/2+dy}};
}

/** Vertical dimension text faces away from its line, so inward clear labels and
 * outward axis labels cannot grow towards one another. Used on screen and PDF. */
export function dimensionTextAnchor(d:ProjectedDimension):'start'|'middle'|'end'{
 return Math.abs(Number(d.b.yMm)-Number(d.a.yMm))>Math.abs(Number(d.b.xMm)-Number(d.a.xMm))?(d.outward.x<0?'end':'start'):'middle';
}

/**
 * A rectangular room repeats every wall-axis measure on the opposite side. For a
 * calm drawing only the lower (bottom) and left measure of each repeated pair is
 * kept; unique walls and all other measures stay. Display only, no data change.
 */
export function withoutRepeatedWallAxes(dimensions:ProjectedDimension[]):ProjectedDimension[]{
 const axis=dimensions.filter(d=>d.label.endsWith(' · Wandachse')),hidden=new Set<ProjectedDimension>();
 const geometry=(d:ProjectedDimension)=>{const ax=Number(d.a.xMm),ay=Number(d.a.yMm),bx=Number(d.b.xMm),by=Number(d.b.yMm);return{horizontal:Math.abs(ay-by)<.01,vertical:Math.abs(ax-bx)<.01,lo:Math.min(ax,bx),hi:Math.max(ax,bx),loY:Math.min(ay,by),hiY:Math.max(ay,by),x:(ax+bx)/2,y:(ay+by)/2};};
 for(const d of axis){
  const g=geometry(d);if(!g.horizontal&&!g.vertical)continue;
  const twin=axis.some(o=>{if(o===d||hidden.has(o)||Math.abs(Number(o.valueMm)-Number(d.valueMm))>.01)return false;const h=geometry(o);
   return g.horizontal?h.horizontal&&Math.abs(h.lo-g.lo)<.5&&Math.abs(h.hi-g.hi)<.5&&h.y<g.y-.5:h.vertical&&Math.abs(h.loY-g.loY)<.5&&Math.abs(h.hiY-g.hiY)<.5&&h.x<g.x-.5;});
  if(twin)hidden.add(d);
 }
 return dimensions.filter(d=>!hidden.has(d));
}
