import {describe,expect,it} from 'vitest';
import type {CeilingSlope,DesignOperation,DesignSnapshot} from '@schubert/contracts';
import {applyOperations,areaBelow,buildBathLayout,calculateBOM,ceilingFaces,ceilingGuideLabel,ceilingGuides,ceilingHeightAt,clipByPlane,contourAreaMm2,floorAreaWithHeight,followingCoverings,inverseOperations,layTiles,lShapedRoomAxisPoints,polygonContour,projectDesign,rectangularRoomAxisPoints,resizeRoomOperations,projectDimensions,slopeFace,slopeWalls,surfacesOnFace,surfacesOnSlope,surfaceMatrix,applyMatrix,targetMeasure,validateDesign,wallCoreMesh,wallFace,wallMeshVolumeMm3,wallTopLine} from './index.js';
import {roomFrom} from './room-outline.test.js';

const origin={xMm:'0',yMm:'0',zMm:'0'};
/** Clear 4,00 × 3,00 m, walls 100, height 2,50 m; wall 0 runs along the bottom, 1 right, 2 top, 3 left. */
const plain=()=>roomFrom(rectangularRoomAxisPoints('4000','3000','100',origin,'clear'));
const roomId=(s:DesignSnapshot)=>s.elements.find(e=>e.kind==='room')!.id,wallId=(s:DesignSnapshot,i:number)=>{const room=s.elements.find(e=>e.kind==='room');return room?.kind==='room'?room.boundary[i]!.wallId:'';};
const set=(s:DesignSnapshot,...slopes:[number,string,string][]):DesignOperation=>({type:'set_room_spec',elementId:roomId(s),ceilingSlopes:slopes.map(([wall,kneeHeightMm,pitchDeg]):CeilingSlope=>({wallId:wallId(s,wall),kneeHeightMm,pitchDeg}))});
const attic=(...slopes:[number,string,string][])=>{const s=plain();return applyOperations(s,[set(s,...slopes)]);};
/** Every edge of a closed body is used once in each direction. */
const watertight=(mesh:{faces:number[][]})=>{const seen=new Map<string,number>();for(const f of mesh.faces)f.forEach((a,i)=>{const b=f[(i+1)%f.length]!;seen.set(a+'>'+b,(seen.get(a+'>'+b)??0)+1);});return[...seen].filter(([key,n])=>{const[a,b]=key.split('>');return(seen.get(b+'>'+a)??0)!==n;}).length;};

describe('sloped ceilings',()=>{
  it('rises from the knee wall up to the flat ceiling',()=>{
    const s=attic([0,'1000','45']),at=ceilingHeightAt(s,roomId(s))!;
    expect([at(2000,0),at(2000,500),at(2000,1500),at(2000,3000)].map(Math.round)).toEqual([1000,1500,2500,2500]);
    const [slope,flat]=ceilingFaces(s,roomId(s));
    expect(slope!.areaM2).toBeCloseTo(4*1.5*Math.SQRT2,4);expect(flat!.areaM2).toBeCloseTo(4*1.5,4);
    expect(floorAreaWithHeight(s,roomId(s),2000)).toBeCloseTo(4*2,4);
  });
  it('meets in a ridge when two slopes face each other',()=>{
    const s=attic([0,'800','45'],[2,'800','45']),at=ceilingHeightAt(s,roomId(s))!,faces=ceilingFaces(s,roomId(s));
    expect(Math.round(at(1000,1500))).toBe(2300);expect(faces.map(f=>f.wallId===null)).toEqual([false,false]);
    expect(faces[0]!.areaM2).toBeCloseTo(4*1.5*Math.SQRT2,4);expect(ceilingGuides(s).every(g=>!g.full)).toBe(true);
  });
  it('cuts the walls: knee wall level, gable along the slope, body closed and with the right volume',()=>{
    const s=attic([0,'1000','45']),knee=wallTopLine(s,wallId(s,0))!,gable=wallTopLine(s,wallId(s,1))!;
    expect(knee.at(100)).toBeCloseTo(1000);expect(knee.at(3900)).toBeCloseTo(1000);expect(gable.at(50)).toBeCloseTo(1000);expect(gable.at(1050)).toBeCloseTo(2000);expect(gable.at(2500)).toBeCloseTo(2500);
    for(const i of [0,1,2,3]){const mesh=wallCoreMesh(s,wallId(s,i))!;expect(watertight(mesh),'wall '+i).toBe(0);}
    // Right wall between the inner corners: 1,5 m rising from 1,00 to 2,50 m, then 1,5 m at full height.
    expect(areaBelow(gable,50,3050)).toBeCloseTo(1500*1750+1500*2500,0);
    // The mitred knee wall is 4,20 m outside and 4,00 m inside, 100 thick and 1,00 m high.
    expect(Number(wallMeshVolumeMm3(wallCoreMesh(s,wallId(s,0))!))).toBeCloseTo(4100*100*1000,-2);
    const bom=calculateBOM(s).lines,wall=bom.find(l=>l.elementId===wallId(s,0)&&l.category==='Wand')!;
    expect(Number(wall.netAreaM2)).toBeCloseTo(4.1,3);expect(bom.find(l=>l.category==='Dachschräge')!.quantity).toMatch(/^8\.48/);
    expect(wallTopLine(s,wallId(s,2))!.at(1000)).toBeCloseTo(2500);
  });
  it('keeps doors in a gable and refuses one that would cut the slope',()=>{
    const s=plain(),opening=(offset:string)=>({type:'add_opening',element:{id:'door',parentId:s.frames[0]!.id,label:'Tür',phase:'planned',locked:false,sourceEvidenceVersionIds:[],kind:'opening',wallId:wallId(s,1),openingType:'door',offsetAlongWallMeasureId:'o',widthMeasureId:'w',heightMeasureId:'h',sillHeightMeasureId:'z',hingeSide:'left',openingDirection:'inward'},measurements:{o:targetMeasure(offset),w:targetMeasure('800'),h:targetMeasure('2010'),z:targetMeasure('0')}} as DesignOperation);
    const fine=applyOperations(s,[opening('1500'),set(s,[0,'1000','45'])]),mesh=wallCoreMesh(fine,wallId(s,1))!;expect(watertight(mesh)).toBe(0);
    expect(Number(wallMeshVolumeMm3(mesh))).toBeLessThan(Number(wallMeshVolumeMm3(wallCoreMesh(attic([0,'1000','45']),wallId(s,1))!))-800*2010*100+10);
    const face=wallFace(fine,wallId(s,1),'left')!;expect(contourAreaMm2(face.contours[0]!)).toBeTruthy();expect(Number(contourAreaMm2(face.contours[0]!))/1e6).toBeCloseTo(1.5*1.75+1.5*2.5-.8*2.01,3);
    expect(()=>applyOperations(s,[opening('300'),set(s,[0,'1000','45'])])).toThrow(/Tür.*Dachschräge/);
  });
  it('gives tiles the slanted wall face and the slope itself',()=>{
    const s=attic([0,'1000','45']),face=wallFace(s,wallId(s,1),'left')!,layout={pattern:'grid' as const,lengthMm:'600',widthMm:'300',jointMm:'0',rotationDeg:'0'};
    expect(layTiles(face.contours[0]!,layout).coveredM2).toBeCloseTo(1.5*1.75+1.5*2.5,2);
    const slope=slopeFace(s,roomId(s),wallId(s,0))!;expect(Number(contourAreaMm2(slope.contours[0]!))/1e6).toBeCloseTo(4*1.5*Math.SQRT2,3);
    // The covering lies on the slope: its upper edge ends at full height, 1,50 m into the room.
    const plan=applyOperations(s,[{type:'add_element',element:{id:'cover',parentId:s.frames[0]!.id,label:'Schräge',phase:'planned',locked:false,sourceEvidenceVersionIds:[],kind:'surface',surfaceType:'wall',transform:slope.transform,contour:slope.contours[0]!,layers:[],substrateVersionId:null,ruleVersionId:null,layingDirectionDeg:'0',jointWidthMeasureId:null,movementJointElementIds:[]} as any}]);
    const top=applyMatrix({xMm:'0',yMm:String(1500*Math.SQRT2),zMm:'0'},surfaceMatrix(plan,'cover'));expect([top.xMm,top.yMm,top.zMm].map(v=>Math.round(Number(v)))).toEqual([4000,1500,2500]);
    const inner=applyMatrix({xMm:'0',yMm:'0',zMm:'100'},surfaceMatrix(plan,'cover'));expect(Number(inner.yMm)).toBeGreaterThan(0);expect(Number(inner.zMm)).toBeLessThan(1000);
    expect(validateDesign(plan).warnings.some(w=>w.includes('ragt'))).toBe(false);
  });
  it('names furniture that stands into the slope',()=>{
    const s=attic([0,'1000','45']),box=(y:string)=>applyOperations(s,[{type:'add_element',element:{id:'box',parentId:s.frames[0]!.id,label:'Hochschrank',phase:'planned',locked:false,sourceEvidenceVersionIds:[],kind:'catalog_object',transform:{position:{xMm:'500',yMm:y,zMm:'0'},rotationDeg:{x:'0',y:'0',z:'0'}},footprint:{outer:[['0','0'],['400','0'],['400','350'],['0','350']].map((p,i,all)=>({kind:'line',from:{xMm:p[0]!,yMm:p[1]!},to:{xMm:all[(i+1)%4]![0]!,yMm:all[(i+1)%4]![1]!}})),holes:[]},heightMeasureId:'tall',productVariantVersionId:'unassigned:x',assetVersionId:null,accuracy:'approximate',connectionElementIds:[],clearanceElementIds:[],displayShape:'cabinet'} as any,measurements:{tall:targetMeasure('1900')}}]);
    expect(validateDesign(box('300')).warnings).toContain('„Hochschrank“ ragt 600 mm in die Dachschräge. An dieser Stelle sind 1.300 mm Höhe frei.');
    expect(validateDesign(box('1000')).warnings.some(w=>w.includes('ragt'))).toBe(false);
  });
  it('arranges a bathroom so that nothing hits the slope',()=>{
    const s=attic([0,'1000','45']),layout=buildBathLayout(s,{set:'shower',id:'bath',roomId:roomId(s)}),done=applyOperations(s,layout.operations);
    expect(validateDesign(done).warnings.filter(w=>w.includes('Dachschräge'))).toEqual([]);expect(layout.notes.join()).toContain('1,90 m');
  });
  it('follows the wall when the room is resized, and every step can be undone',()=>{
    const s=plain(),op=set(s,[0,'1000','45'],[2,'1200','40']),after=applyOperations(s,[op]);
    expect(applyOperations(after,inverseOperations(s,[op])!).elements).toEqual(s.elements);
    const bigger=applyOperations(after,resizeRoomOperations(after,roomId(s),'depth','3600')),at=ceilingHeightAt(bigger,roomId(s))!,depths=ceilingFaces(bigger,roomId(s))[1]!.plane!.along.y;
    expect(Math.round(at(1000,depths))).toBe(1200);
    const none=set(s);expect(applyOperations(after,[none]).elements).toEqual(s.elements);expect(applyOperations(applyOperations(after,[none]),inverseOperations(after,[none])!).elements).toEqual(after.elements);
    const copy=applyOperations(after,[{type:'duplicate_element',elementId:roomId(s),newId:'copy',offset:{xMm:'6000',yMm:'0',zMm:'0'}}]),room=copy.elements.find(e=>e.id==='copy');
    expect(room?.kind==='room'&&room.ceilingSlopes!.every(x=>room.boundary.some(b=>b.wallId===x.wallId))).toBe(true);
  });
  it('shows the slope in the elevation and height lines in the floor plan',()=>{
    const s=attic([0,'1000','45']),shape=projectDesign(s,'side').shapes.find(x=>x.elementId===wallId(s,1))!;
    expect(shape.points.map(p=>[Math.round(Number(p.xMm)),Math.round(Number(p.yMm))])).toEqual(expect.arrayContaining([[0,1000],[1500,2500]]));
    const guides=ceilingGuides(s);expect(guides.map(g=>[g.heightMm,g.full,Math.round(g.segments[0]![0][1])])).toEqual([[2000,false,1000],[2500,true,1500]]);
    expect(guides[0]!.segments[0]!.map(p=>Math.round(p[0])).sort((a,b)=>a-b)).toEqual([0,4000]);
  });
  it('covers an L-shaped room and starts only at its outer edges',()=>{
    const s=roomFrom(lShapedRoomAxisPoints('4000','3000',{widthMm:'1500',depthMm:'1200',corner:'top_right'},'100',origin,'clear')),at=(...slopes:[number,string,string][])=>applyOperations(s,[set(s,...slopes)]);
    const eaves=at([0,'1000','45']),faces=ceilingFaces(eaves,roomId(s));expect(faces[0]!.areaM2).toBeCloseTo(4*1.5*Math.SQRT2,3);expect(faces[0]!.areaM2/Math.SQRT2+faces[1]!.areaM2).toBeCloseTo(10.2,3);
    for(const i of [0,1,2,3,4,5])expect(watertight(wallCoreMesh(eaves,wallId(s,i))!)).toBe(0);
    expect(()=>at([2,'1000','45'])).toThrow(/Außenkante/);expect(()=>at([0,'2500','45'])).toThrow(/Kniestock/);
  });
  it('splits a notched outline into its separate parts',()=>{
    const u:[number,number][]=[[0,0],[5,0],[5,4],[4,4],[4,1],[1,1],[1,4],[0,4]],parts=clipByPlane([u],(_x,y)=>y-2);
    expect(parts).toHaveLength(2);expect(parts.map(p=>Math.abs(p.reduce((n,a,i)=>{const b=p[(i+1)%p.length]!;return n+a[0]*b[1]-b[0]*a[1];},0)/2))).toEqual([2,2]);
  });
  it('names the walls a slope can begin at, once per row of walls',()=>{
    const s=plain(),split=applyOperations(s,[{type:'split_wall',elementId:wallId(s,0),newNodeId:'mid',newWallId:'second',distanceMm:'2000'}]),walls=slopeWalls(split,roomId(split));
    expect(slopeWalls(s,roomId(s)).map(w=>w.side)).toEqual(['unten','rechts','oben','links']);expect(new Set(walls.map(w=>w.line)).size).toBe(4);
    const l=roomFrom(lShapedRoomAxisPoints('4000','3000',{widthMm:'1500',depthMm:'1200',corner:'top_right'},'100',origin,'clear'));expect(slopeWalls(l,roomId(l)).map(w=>w.side)).toEqual(['unten','rechts','oben','links']);
  });
  it('keeps one slope across a divided knee wall and undoes the division',()=>{
    const s=attic([0,'1000','45']),op:DesignOperation={type:'split_wall',elementId:wallId(s,0),newNodeId:'mid',newWallId:'second',distanceMm:'2000'},split=applyOperations(s,[op]);
    expect(ceilingFaces(split,roomId(split))[0]!.areaM2).toBeCloseTo(4*1.5*Math.SQRT2,3);expect(wallTopLine(split,'second')!.at(500)).toBeCloseTo(1000);expect(watertight(wallCoreMesh(split,'second')!)).toBe(0);
    expect(applyOperations(split,inverseOperations(s,[op])!).elements).toEqual(s.elements);
  });
  it('finds the covering on its slope and measures the slope as on site',()=>{
    const s=attic([0,'1000','45'],[2,'1200','45']),face=slopeFace(s,roomId(s),wallId(s,0))!,cover={id:'cover',parentId:null,label:'Schräge',phase:'planned',locked:false,sourceEvidenceVersionIds:[],kind:'surface',surfaceType:'ceiling',transform:face.transform,contour:face.contours[0]!,layers:[],substrateVersionId:null,layingDirectionDeg:null,jointWidthMeasureId:null,movementJointElementIds:[]} as any,plan=applyOperations(s,[{type:'add_element',element:cover}]);
    expect(surfacesOnSlope(plan,face).map(e=>e.id)).toEqual(['cover']);expect(surfacesOnSlope(plan,slopeFace(s,roomId(s),wallId(s,2))!)).toEqual([]);
    expect(projectDesign(plan,'top').shapes.find(shape=>shape.elementId==='cover')).toMatchObject({closed:false});
    const names=projectDimensions(attic([0,'1000','45']),'side').filter(d=>d.elementId===roomId(s)).map(d=>[d.label.split(' · ')[1],Number(d.valueMm)]);expect(names).toEqual([['Kniestock',1000],['Volle Höhe ab',1500]]);
    expect(ceilingGuides(attic([0,'1000','45'])).map(ceilingGuideLabel)).toEqual(['Höhe 2,00 m','Volle Höhe 2,50 m']);
  });
  const cover=(id:string,face:{transform:any;contours:any[]},surfaceType:'wall'|'ceiling'):DesignOperation=>({type:'add_element',element:{id,parentId:null,label:id,phase:'planned',locked:false,sourceEvidenceVersionIds:[],kind:'surface',surfaceType,transform:face.transform,contour:face.contours[0],layers:[],substrateVersionId:null,layingDirectionDeg:null,jointWidthMeasureId:null,movementJointElementIds:[]}} as any);
  const areaOf=(s:DesignSnapshot,id:string)=>{const e=s.elements.find(item=>item.id===id);return e?.kind==='surface'?Number(contourAreaMm2(e.contour))/1e6:null;};
  it('lets coverings that fill a slope or wall follow the room, and leaves hand-cut ones alone',()=>{
    const s=attic([0,'1000','45']),gable=wallFace(s,wallId(s,1),'left')!,tiled=applyOperations(s,[cover('slope',slopeFace(s,roomId(s),wallId(s,0))!,'ceiling'),cover('gable',gable,'wall')]),change=(ops:DesignOperation[])=>applyOperations(tiled,[...ops,...followingCoverings(tiled,ops)]);
    const steeper=change([set(tiled,[0,'1000','50'])]);expect(areaOf(steeper,'slope')).toBeCloseTo(ceilingFaces(steeper,roomId(s))[0]!.areaM2,3);expect(areaOf(steeper,'gable')).toBeCloseTo(Number(contourAreaMm2(wallFace(steeper,wallId(s,1),'left')!.contours[0]!))/1e6,3);expect(surfacesOnSlope(steeper,slopeFace(steeper,roomId(s),wallId(s,0))!)).toHaveLength(1);
    const wider=change(resizeRoomOperations(tiled,roomId(s),'width','5000'));expect(areaOf(wider,'slope')).toBeCloseTo(5*1.5*Math.SQRT2,3);expect(surfacesOnFace(wider,wallFace(wider,wallId(s,1),'left')!).map(e=>e.id)).toEqual(['gable']);
    const flat=change([set(tiled)]);expect(areaOf(flat,'slope')).toBeNull();expect(areaOf(flat,'gable')).toBeCloseTo(7.5,3);
    const ops:DesignOperation[]=[set(tiled,[0,'1000','50'])],all=[...ops,...followingCoverings(tiled,ops)];expect(applyOperations(applyOperations(tiled,all),inverseOperations(tiled,all)!).elements).toEqual(tiled.elements);
    const half=applyOperations(tiled,[{type:'set_contour',elementId:'slope',contour:polygonContour([['0','0'],['2000','0'],['2000','1000'],['0','1000']].map(([xMm,yMm])=>({xMm:xMm!,yMm:yMm!})))}]);expect(followingCoverings(half,[set(half,[0,'1000','50'])]).some(op=>'elementId'in op&&op.elementId==='slope')).toBe(false);
  });
  it('treats a covering beside a wall side as its neighbour',()=>{
    const s=applyOperations(plain(),[{type:'split_wall',elementId:wallId(plain(),0),newNodeId:'mid',newWallId:'second',distanceMm:'2000'}]),first=wallId(s,0),tiled=applyOperations(s,[cover('first',wallFace(s,first,'left')!,'wall')]);
    expect(surfacesOnFace(tiled,wallFace(tiled,first,'left')!)).toHaveLength(1);expect(surfacesOnFace(tiled,wallFace(tiled,'second','left')!)).toHaveLength(0);
  });
  it('takes the ceiling from the highest wall, cuts a partition and lets an old door go',()=>{
    const s=plain(),low=structuredClone(s);low.measurements.low=targetMeasure('1000');const wall=low.elements.find(e=>e.id===wallId(low,0));if(wall?.kind==='wall')wall.heightMeasureId='low';
    const knee=applyOperations(low,[set(low,[0,'1000','45'])]);expect(ceilingHeightAt(knee,roomId(knee))!(2000,2500)).toBe(2500);expect(floorAreaWithHeight(knee,roomId(knee),2000)).toBeCloseTo(8,3);expect(()=>applyOperations(low,[set(low,[0,'2500','45'])])).toThrow(/Raumhöhe/);
    const a=attic([0,'1000','45']),host=a.elements.find(e=>e.kind==='wall')!,node=(id:string,y:string)=>({...structuredClone(a.elements.find(e=>e.kind==='node')!),id,point:{xMm:'2000',yMm:y,zMm:'0'}}) as any;
    a.elements.push(node('p0','-50'),node('p1','1500'),{...structuredClone(host),id:'partition',startNodeId:'p0',endNodeId:'p1'} as any);expect(wallTopLine(a,'partition')!.at(550)).toBeCloseTo(1500);expect(watertight(wallCoreMesh(a,'partition')!)).toBe(0);
  });
  it('undoes the copy of a whole room without leftovers and repeats it',()=>{
    const s=attic([0,'1000','45']),op:DesignOperation={type:'duplicate_element',elementId:roomId(s),newId:'copy',offset:{xMm:'5000',yMm:'0',zMm:'0'}},copied=applyOperations(s,[op]),back=applyOperations(copied,inverseOperations(s,[op])!);
    expect(back.elements).toEqual(s.elements);expect(applyOperations(back,[op]).elements).toHaveLength(copied.elements.length);
  });
  it('places a bathroom on the finished floor',()=>{
    const s=roomFrom(rectangularRoomAxisPoints('4000','3000','100',origin,'clear')),room=s.elements.find(e=>e.id===roomId(s));if(room?.kind==='room')s.measurements[room.finishedFloorLevelMeasureId]=targetMeasure('120');
    const plan=applyOperations(s,buildBathLayout(s,{set:'shower',id:'bath',roomId:roomId(s)}).operations);for(const e of plan.elements)if(e.id.startsWith('bath')&&'transform'in e&&!plan.elements.some(p=>p.id===e.parentId))expect(Number(e.transform.position.zMm)).toBeGreaterThanOrEqual(120);
  });
});
