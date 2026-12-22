import {describe,expect,it} from 'vitest';
import {applyOperations,createDesign} from './model.js';
import {rectangleContour} from './contours.js';
import {mm,targetMeasure} from './precision.js';
import {rectangularRoomAxisPoints} from './room-dimensions.js';
import {rectangularRoomSize,resizeRoomOperations,sharedRoomHeightMeasureId} from './room-resize.js';
import {worldPoint} from './transforms.js';

const base={parentId:'root',phase:'planned' as const,locked:false,sourceEvidenceVersionIds:[]};
function room(rotation=0){
  const s=createDesign('room_plan'),angle=rotation*Math.PI/180;
  for(const [id,value] of [['level','0'],['core','200'],['height','2600'],['offset','500'],['width','900'],['door-height','2100'],['sill','0']])s.measurements[id]=targetMeasure(value);
  rectangularRoomAxisPoints('4200','3200','200',{xMm:'0',yMm:'0',zMm:'0'},'clear').forEach((p,i)=>s.elements.push({...base,id:'n'+i,label:'Knoten '+i,kind:'node',point:{xMm:mm(Number(p.xMm)*Math.cos(angle)-Number(p.yMm)*Math.sin(angle)),yMm:mm(Number(p.xMm)*Math.sin(angle)+Number(p.yMm)*Math.cos(angle)),zMm:'0'}}));
  for(let i=0;i<4;i++)s.elements.push({...base,id:'w'+i,label:'Wand '+i,kind:'wall',startNodeId:'n'+i,endNodeId:'n'+(i+1)%4,coreThicknessMeasureId:'core',heightMeasureId:'height',layers:[],joinStyle:'miter'});
  s.elements.push({...base,id:'room',label:'Bad',kind:'room',boundary:[0,1,2,3].map(i=>({wallId:'w'+i,side:'left' as const})),roomId:'unassigned:room',floorId:'unassigned:floor',floorLayers:[],finishedFloorLevelMeasureId:'level'});
  return s;
}
function withDoor(wallId:string){const s=room();s.elements.push({...base,id:'door',label:'Tür',kind:'opening',openingType:'door',wallId,offsetAlongWallMeasureId:'offset',widthMeasureId:'width',heightMeasureId:'door-height',sillHeightMeasureId:'sill',hingeSide:'left',openingDirection:'inward'});return s;}

describe('resizing a rectangular room by its clear inner dimensions',()=>{
  it.each([0,30,90])('sets width and depth at %s° without touching the other side',rotation=>{
    const s=room(rotation),before=rectangularRoomSize(s,'room')!;
    const [w,d]=[Number(before.widthMm),Number(before.depthMm)];
    const wider=applyOperations(s,resizeRoomOperations(s,'room','width',String(w+350)));
    expect(Number(rectangularRoomSize(wider,'room')!.widthMm)).toBeCloseTo(w+350,1);expect(Number(rectangularRoomSize(wider,'room')!.depthMm)).toBeCloseTo(d,1);
    const deeper=applyOperations(wider,resizeRoomOperations(wider,'room','depth',String(d-400)));
    expect(Number(rectangularRoomSize(deeper,'room')!.depthMm)).toBeCloseTo(d-400,1);expect(Number(rectangularRoomSize(deeper,'room')!.widthMm)).toBeCloseTo(w+350,1);
  });
  it('keeps the left wall in place and returns nothing for an unchanged value',()=>{
    const s=room(),after=applyOperations(s,resizeRoomOperations(s,'room','width','5000'));
    expect(worldPoint(after,'n0')).toEqual(worldPoint(s,'n0'));expect(resizeRoomOperations(s,'room','width','4200')).toEqual([]);
  });
  it('keeps a door at its place in the room although its wall starts at the moving corner',()=>{
    const s=withDoor('w2'),after=applyOperations(s,resizeRoomOperations(s,'room','width','5000'));
    expect(after.measurements.offset.valueMm).toBe('1300');expect(worldPoint(after,'n2').xMm).toBe('5100');
  });
  it('leaves the free zone of a door where the door stays',()=>{
    const s=withDoor('w2');s.measurements['zone-height']=targetMeasure('2000');
    s.elements.push({...base,id:'zone',label:'Freiraum',kind:'clearance',transform:{position:{xMm:'2800',yMm:'2000',zMm:'0'},rotationDeg:{x:'0',y:'0',z:'0'}},contour:rectangleContour('900','900'),heightMeasureId:'zone-height',hostElementId:'door',ruleVersionId:null});
    const after=applyOperations(s,resizeRoomOperations(s,'room','width','5000')),zone=after.elements.find(e=>e.id==='zone');
    expect(zone?.kind==='clearance'&&zone.transform.position.xMm).toBe('2800');expect(after.measurements.offset.valueMm).toBe('1300');
  });
  it('refuses a size that pushes a door over the end of its wall and leaves the plan alone',()=>{
    const s=withDoor('w0'),copy=structuredClone(s);
    expect(()=>resizeRoomOperations(s,'room','width','1000')).toThrow('Wandende');expect(s).toEqual(copy);
    const other=withDoor('w2');other.measurements.offset=targetMeasure('100');expect(()=>resizeRoomOperations(other,'room','width','4000')).toThrow('Versetzen Sie die Öffnung');
  });
  it('moves the free wall when the far corner belongs to another room, and refuses when both do',()=>{
    const s=room();s.elements.push({...base,id:'x',label:'X',kind:'node',point:{xMm:'8000',yMm:'-100',zMm:'0'}},{...base,id:'outside',label:'Außen',kind:'wall',startNodeId:'n1',endNodeId:'x',coreThicknessMeasureId:'core',heightMeasureId:'height',layers:[],joinStyle:'miter'});
    const after=applyOperations(s,resizeRoomOperations(s,'room','width','5000'));
    expect(worldPoint(after,'n1')).toEqual(worldPoint(s,'n1'));expect(rectangularRoomSize(after,'room')!.widthMm).toBe('5000');
    s.elements.push({...base,id:'y',label:'Y',kind:'node',point:{xMm:'-4000',yMm:'-100',zMm:'0'}},{...base,id:'outside2',label:'Außen 2',kind:'wall',startNodeId:'y',endNodeId:'n0',coreThicknessMeasureId:'core',heightMeasureId:'height',layers:[],joinStyle:'miter'});
    expect(()=>resizeRoomOperations(s,'room','width','5000')).toThrow('gemeinsame Wand');
  });
  it('does not move a locked wall and names the shared height only when all walls share it',()=>{
    const s=room();expect(sharedRoomHeightMeasureId(s,'room')).toBe('height');
    s.elements.find(e=>e.id==='w1')!.locked=true;expect(()=>resizeRoomOperations(s,'room','width','5000')).toThrow('gesperrt');
    s.measurements.low=targetMeasure('1200');(s.elements.find(e=>e.id==='w2') as {heightMeasureId:string}).heightMeasureId='low';expect(sharedRoomHeightMeasureId(s,'room')).toBeNull();
  });
});
