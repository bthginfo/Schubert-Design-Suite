import {describe,expect,it} from 'vitest';
import * as THREE from 'three';
import type {DesignSnapshot} from '@schubert/contracts';
import {createDesign,targetMeasure} from '@schubert/geometry';
import {openingFittings} from './opening-fittings.ts';

const base={parentId:'root',phase:'planned' as const,locked:false,sourceEvidenceVersionIds:[]};
function plan(opening:Record<string,unknown>):DesignSnapshot{
  const snapshot=createDesign('room_plan');
  for(const [id,value] of Object.entries({h:'2500',core:'200',offset:'500',width:'900',height:'2000',sill:'0'}))snapshot.measurements[id]=targetMeasure(value);
  for(const [id,x] of [['a','0'],['b','4000']])snapshot.elements.push({...base,id:id!,label:id!,kind:'node',point:{xMm:x!,yMm:'0',zMm:'0'}});
  snapshot.elements.push({...base,id:'wall',label:'Wand',kind:'wall',startNodeId:'a',endNodeId:'b',heightMeasureId:'h',coreThicknessMeasureId:'core',layers:[],joinStyle:'miter'});
  snapshot.elements.push({...base,id:'opening',label:'Öffnung',kind:'opening',wallId:'wall',openingType:'door',offsetAlongWallMeasureId:'offset',widthMeasureId:'width',heightMeasureId:'height',sillHeightMeasureId:'sill',hingeSide:'left',openingDirection:'inward',...opening} as any);
  return snapshot;
}
const parts=(opening:Record<string,unknown>)=>{const snapshot=plan(opening);return openingFittings(snapshot,snapshot.elements.find(e=>e.id==='opening') as any);};
/** Free edge of the leaf after it was swung around its hinge. */
function edge(opening:Record<string,unknown>){
  const leaf=parts(opening).find(part=>part.role==='leaf')!,turn=leaf.turn!,free=turn.x<950?950+405:950-405;
  return new THREE.Vector3(free-turn.x,0,0).applyAxisAngle(new THREE.Vector3(0,1,0),turn.angle).add(new THREE.Vector3(turn.x,0,turn.z));
}

describe('doors and windows in 3D',()=>{
  it('keeps the frame inside the clear opening',()=>{
    for(const part of parts({}).filter(part=>part.role==='frame')){expect(part.center[0]-part.size[0]/2).toBeGreaterThanOrEqual(500);expect(part.center[0]+part.size[0]/2).toBeLessThanOrEqual(1400);expect(part.center[1]+part.size[1]/2).toBeLessThanOrEqual(2000);}
  });
  it('swings to the side and around the hinge the plan shows',()=>{
    // Inward is the left side of the directed wall, which lies at negative z.
    expect(edge({}).z).toBeLessThan(-100);expect(edge({hingeSide:'right'}).z).toBeLessThan(-100);
    expect(edge({openingDirection:'outward'}).z).toBeGreaterThan(300);expect(edge({openingDirection:'outward',hingeSide:'right'}).z).toBeGreaterThan(300);
    expect(parts({}).find(part=>part.role==='leaf')!.turn!.x).toBeLessThan(600);expect(parts({hingeSide:'right'}).find(part=>part.role==='leaf')!.turn!.x).toBeGreaterThan(1300);
  });
  it('shows a sliding door closed, glazes a window and leaves passages and niches open',()=>{
    expect(parts({openingDirection:'sliding'}).find(part=>part.role==='leaf')!.turn).toBeUndefined();
    expect(parts({openingType:'window',hingeSide:null,openingDirection:'none'}).map(part=>part.role).sort()).toEqual(['frame','frame','frame','frame','glass']);
    expect(parts({openingType:'passage'})).toEqual([]);expect(parts({openingType:'recess'})).toEqual([]);expect(parts({phase:'demolition'})).toEqual([]);
  });
});
