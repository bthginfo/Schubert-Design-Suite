import type {DesignSnapshot,OpeningElement} from '@schubert/contracts';
import {measureValue} from '@schubert/geometry';

/**
 * Schematic door leaf, frame and glazing for the 3D view, in millimetres of the wall: x along the axis from A,
 * y upwards, z from the left to the right wall face. They only show what an opening is and which way a door
 * swings; the saved plan, quantities and drawings keep the clear opening alone.
 */
export type FittingBox={role:'frame'|'leaf'|'glass';size:[number,number,number];center:[number,number,number];turn?:{x:number;z:number;angle:number}};
const frame=45,frameDepth=80,leafDepth=40;
/** A door stands ajar, so its hinge side and direction are visible without covering the room. */
export const doorAngle=Math.PI/5;

export function openingFittings(snapshot:DesignSnapshot,opening:OpeningElement):FittingBox[]{
  if(opening.phase==='demolition'||!['door','window'].includes(opening.openingType))return [];
  const wall=snapshot.elements.find(element=>element.id===opening.wallId);if(wall?.kind!=='wall')return [];
  const values=[opening.offsetAlongWallMeasureId,opening.widthMeasureId,opening.sillHeightMeasureId,opening.heightMeasureId,wall.coreThicknessMeasureId].map(id=>measureValue(snapshot,id));
  if(values.some(value=>value===null))return [];
  const [left,width,bottom,height,core]=values.map(Number);if(width<=frame*3||height<=frame*3||core<=0)return [];
  const door=opening.openingType==='door',depth=Math.min(core,frameDepth),middle=left+width/2,swings=door&&!!opening.hingeSide&&['inward','outward'].includes(opening.openingDirection);
  // The frame sits on the face the door opens to, otherwise in the middle of the wall.
  const inward=opening.openingDirection==='inward',face=inward?0:core,z=swings?(inward?depth/2:core-depth/2):core/2;
  const boxes:FittingBox[]=[
    {role:'frame',size:[frame,height,depth],center:[left+frame/2,bottom+height/2,z]},
    {role:'frame',size:[frame,height,depth],center:[left+width-frame/2,bottom+height/2,z]},
    {role:'frame',size:[width-frame*2,frame,depth],center:[middle,bottom+height-frame/2,z]},
  ];
  const clear=width-frame*2;
  if(!door)return [...boxes,{role:'frame',size:[clear,frame,depth],center:[middle,bottom+frame/2,z]},{role:'glass',size:[clear,height-frame*2,12],center:[middle,bottom+height/2,z]}];
  const leaf:FittingBox={role:'leaf',size:[clear,height-frame,leafDepth],center:[middle,bottom+(height-frame)/2,z]};
  if(!swings)return [...boxes,leaf];
  const direction=opening.hingeSide==='right'?-1:1;
  return [...boxes,{...leaf,center:[middle,leaf.center[1],inward?leafDepth/2:core-leafDepth/2],turn:{x:direction>0?left+frame:left+width-frame,z:face,angle:doorAngle*(inward?1:-1)*direction}}];
}
