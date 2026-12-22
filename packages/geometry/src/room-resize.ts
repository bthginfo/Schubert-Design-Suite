import type {DesignElement,DesignOperation,DesignSnapshot} from '@schubert/contracts';
import {D,mm} from './precision.js';
import {applyOperations,measureValue} from './model.js';
import {rectangularRoomClearPoints} from './room-dimensions.js';
import {validateDesign} from './validation.js';

type Room=Extract<DesignElement,{kind:'room'}>;
type Wall=Extract<DesignElement,{kind:'wall'}>;
export type RoomSide='width'|'depth';

/** Boundary index of the wall that runs along the requested side of a rectangular room. */
function sideIndex(points:NonNullable<ReturnType<typeof rectangularRoomClearPoints>>,side:RoomSide):0|1{
  const across=Math.abs(Number(points[1].xMm)-Number(points[0].xMm))>=Math.abs(Number(points[1].yMm)-Number(points[0].yMm));
  return (side==='width')===across?0:1;
}
const length=(points:NonNullable<ReturnType<typeof rectangularRoomClearPoints>>,i:number)=>Math.hypot(Number(points[i+1].xMm)-Number(points[i].xMm),Number(points[i+1].yMm)-Number(points[i].yMm));

/** Clear inner width and depth as drawn in the plan; null unless the room is a closed rectangle. */
export function rectangularRoomSize(snapshot:DesignSnapshot,roomId:string):{widthMm:string;depthMm:string}|null{
  const points=rectangularRoomClearPoints(snapshot,roomId);
  return points?{widthMm:mm(length(points,sideIndex(points,'width'))),depthMm:mm(length(points,sideIndex(points,'depth')))}:null;
}

/**
 * Changes one clear inner dimension by moving a single wall. The opposite wall stays
 * where it is, and doors and windows in the adjoining walls keep their place in the
 * room. A corner shared with a wall outside this room is never pulled along silently.
 */
export function resizeRoomOperations(snapshot:DesignSnapshot,roomId:string,side:RoomSide,clearMm:string):DesignOperation[]{
  const room=snapshot.elements.find((e):e is Room=>e.id===roomId&&e.kind==='room'),points=rectangularRoomClearPoints(snapshot,roomId);
  if(!room||!points)throw new Error('Nur rechteckige Räume lassen sich über Breite und Tiefe ändern. Verschieben Sie sonst die einzelnen Wände.');
  const target=new D(clearMm);
  if(!target.gt(0))throw new Error('Das Raummaß muss größer als null sein.');
  const along=sideIndex(points,side),delta=target.minus(mm(length(points,along)));
  if(delta.abs().lt('.01'))return [];
  const walls=room.boundary.map(b=>snapshot.elements.find((e):e is Wall=>e.id===b.wallId&&e.kind==='wall')!),own=new Set(walls.map(w=>w.id));
  const free=(wall:Wall)=>!snapshot.elements.some(e=>e.kind==='wall'&&!own.has(e.id)&&[e.startNodeId,e.endNodeId].some(id=>id===wall.startNodeId||id===wall.endNodeId));
  // Prefer the far wall (right / rear); fall back to the near one when that corner is shared.
  const far=walls[along+1],near=walls[(along+3)%4],moving=free(far)?far:free(near)?near:null;
  if(!moving)throw new Error('An beiden Seiten schließen Wände anderer Räume an. Verschieben Sie die gemeinsame Wand einzeln, damit der Nachbarraum nicht unbemerkt mitwandert.');
  const outward=moving===far?1:-1,span=length(points,along);
  const unit={x:(Number(points[along+1].xMm)-Number(points[along].xMm))/span*outward,y:(Number(points[along+1].yMm)-Number(points[along].yMm))/span*outward};
  const operations:DesignOperation[]=[{type:'move_selection',elementIds:[moving.id],deltaWorld:{xMm:mm(delta.times(unit.x)),yMm:mm(delta.times(unit.y)),zMm:'0'}}];
  // An opening is measured from the start of its wall. When that start moves, keep the opening in place.
  for(const wall of [walls[along],walls[along+2]]){
    if(wall.startNodeId!==moving.startNodeId&&wall.startNodeId!==moving.endNodeId)continue;
    for(const opening of snapshot.elements)if(opening.kind==='opening'&&opening.wallId===wall.id){
      const offset=snapshot.measurements[opening.offsetAlongWallMeasureId];
      if(offset?.semantic!=='design_target'||offset.valueMm===null||opening.locked)continue;
      if(new D(offset.valueMm).plus(delta).lt(0))throw new Error(`„${opening.label}“ passt nicht mehr in die verkürzte Wand. Versetzen Sie die Öffnung zuerst.`);
      // Only the distance changes: what belongs to the opening (clearance, connections) stands still with it.
      operations.push({type:'set_design_target',measureId:opening.offsetAlongWallMeasureId,valueMm:mm(new D(offset.valueMm).plus(delta)),isEstimated:offset.isEstimated,...(offset.origin&&offset.origin!=='manual'?{origin:offset.origin}:{})});
    }
  }
  const known=new Set(validateDesign(snapshot).blocking),after=applyOperations(snapshot,operations),added=validateDesign(after).blocking.find(message=>!known.has(message));
  if(added)throw new Error(added);
  if(!rectangularRoomClearPoints(after,roomId))throw new Error('Mit diesem Maß bleibt kein nutzbarer Innenraum.');
  return operations;
}

/** The wall height all boundary walls share, or null when walls differ. */
export function sharedRoomHeightMeasureId(snapshot:DesignSnapshot,roomId:string):string|null{
  const room=snapshot.elements.find(e=>e.id===roomId);
  if(room?.kind!=='room'||!room.boundary.length)return null;
  const ids=new Set(room.boundary.map(b=>{const wall=snapshot.elements.find(e=>e.id===b.wallId);return wall?.kind==='wall'?wall.heightMeasureId:null;}));
  const [id]=ids;return ids.size===1&&id&&measureValue(snapshot,id)!==null?id:null;
}
