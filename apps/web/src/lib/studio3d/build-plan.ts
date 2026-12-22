import * as THREE from 'three';
import {assumedFinish,detectObjectShape,objectShape,resolveStoneLook,surfaceFinishSchema,type Contour,type DesignSnapshot,type SurfaceFinishKey,type TileLayout} from '@schubert/contracts';
import {buildStoneSolid,contourBounds,contourPolygon,insetRing,clipConvex,hasAssetUsage,hostMachining,layTiles,layerSlices,measureValue,miterCut,roomContour,roomFloorContour,slabLayout,stoneDepthSlices,surfaceMatrix,wallCoreMesh,wallLayerMeshes,worldPoint,type SolidMesh,type StoneSolid} from '@schubert/geometry';
import {clipSolid} from '../components/studio/clip-solid.ts';
import {inscriptionPlane} from '../components/studio/lettering-3d.ts';
import {isWallSurface} from '../components/studio/wall-visibility.ts';
import {openingFittings} from '../components/studio/opening-fittings.ts';
import {letteringDecal,letteringSolid,metalMaterial} from './lettering-solid.ts';
import {objectMaterial,objectParts} from './objects.ts';
import type {SlabPhoto,StoneLibrary} from './stone-library.ts';

/** Plan coordinates (z up, millimetres) to the renderer (y up, metres). */
export const PLAN_TO_SCENE=new THREE.Matrix4().set(1,0,0,0,0,0,1,0,0,-1,0,0,0,0,0,1);
export type LetteringState='loading'|'ready'|'unavailable';
export type PlanBuild={root:THREE.Group;ready:Promise<void>};
export type PlanContext={library:StoneLibrary;materials:any[];glyphs:any[];retryLettering:boolean;slabPhoto?:(material:any)=>SlabPhoto|null;onlettering:(id:string,state:LetteringState)=>void;onchange:()=>void;isCurrent:()=>boolean};
type PlanElement=DesignSnapshot['elements'][number];

const triangulate=(outer:[number,number][],holes:[number,number][][])=>THREE.ShapeUtils.triangulateShape(outer.map(p=>new THREE.Vector2(...p)),holes.map(hole=>hole.map(p=>new THREE.Vector2(...p))));
export const planMatrix=(snapshot:DesignSnapshot,id:string)=>{const m=surfaceMatrix(snapshot,id) as number[];return new THREE.Matrix4().set(m[0]!,m[1]!,m[2]!,m[3]!/1000,m[4]!,m[5]!,m[6]!,m[7]!/1000,m[8]!,m[9]!,m[10]!,m[11]!/1000,0,0,0,1);};
/** Repeatable offset: neighbouring pieces of one stone never show the same cutout of the slab. */
function offsetFor(text:string):[number,number]{let hash=2166136261;for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619);return[((hash>>>0)%997)/997*2.3,((hash>>>8)%991)/991*2.1];}
function toGeometry(mesh:SolidMesh,shiftZ=0){
 const geometry=new THREE.BufferGeometry(),positions=new Float32Array(mesh.positions.length);for(let i=0;i<positions.length;i+=3){positions[i]=mesh.positions[i]!/1000;positions[i+1]=mesh.positions[i+1]!/1000;positions[i+2]=(mesh.positions[i+2]!+shiftZ)/1000;}
 geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(mesh.normals,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(mesh.uvs,2));geometry.setIndex(mesh.indices);return geometry;
}
/** Texture coordinates in metres for bodies without their own; every triangle is projected along its main axis. */
export function boxCoordinates(input:THREE.BufferGeometry,offset:[number,number]=[0,0]){
 const geometry=input.index?input.toNonIndexed():input;if(geometry!==input)input.dispose();if(!geometry.getAttribute('normal'))geometry.computeVertexNormals();
 const p=geometry.getAttribute('position'),uv=new Float32Array(p.count*2),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
 for(let i=0;i<p.count;i+=3){a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);c.fromBufferAttribute(p,i+2);const n=b.clone().sub(a).cross(c.clone().sub(a)),x=Math.abs(n.x),y=Math.abs(n.y),z=Math.abs(n.z);
  [a,b,c].forEach((q,k)=>{const at=(i+k)*2;uv[at]=(x>=y&&x>=z?q.y:q.x)+offset[0];uv[at+1]=(z>=x&&z>=y?q.y:q.z)+offset[1];});}
 geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));return geometry;
}
function facesGeometry(mesh:{verticesMm:[string,string,string][];faces:number[][]}){
 const geometry=new THREE.BufferGeometry(),p=mesh.verticesMm.map(v=>v.map(n=>Number(n)/1000)),out:number[]=[];
 for(const face of mesh.faces)for(let i=1;i+1<face.length;i++)out.push(...p[face[0]!]!,...p[face[i]!]!,...p[face[i+1]!]!);
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(out,3));geometry.computeVertexNormals();return boxCoordinates(geometry);
}
/** Slabs of a laying plan, cut at the contour. Every slab shows its own part of the stone. */
function tileGeometry(contour:Contour,layout:TileLayout,topMm:number,seed:string){
 const plan=layTiles(contour,layout);if(plan.limited||!plan.tiles.length)return null;
 const triangles=contourPolygon(contour,1).flatMap(part=>{const flat=[part.outer,...part.holes].flat();return triangulate(part.outer,part.holes).map(t=>{const points=t.map(i=>flat[i]!) as [number,number][],[a,b,c]=points as [[number,number],[number,number],[number,number]];return(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])<0?[a,c,b]:points;});}),boxes=triangles.map(t=>[Math.min(...t.map(p=>p[0])),Math.min(...t.map(p=>p[1])),Math.max(...t.map(p=>p[0])),Math.max(...t.map(p=>p[1]))] as const);
 const positions:number[]=[],normals:number[]=[],uvs:number[]=[],indices:number[]=[],z=topMm/1000;
 for(const tile of plan.tiles){const[o,e]=[tile.corners[0]!,tile.corners[1]!],length=Math.hypot(e[0]-o[0],e[1]-o[1]),ux=(e[0]-o[0])/length,uy=(e[1]-o[1])/length,[du,dv]=offsetFor(seed+tile.index),xs=tile.corners.map(p=>p[0]),ys=tile.corners.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),tilt=(offsetFor('t'+tile.index)[0]-1.15)*.0012;
  triangles.forEach((triangle,k)=>{const box=boxes[k]!;if(box[0]>x1||box[2]<x0||box[1]>y1||box[3]<y0)return;const piece=clipConvex(tile.corners,triangle as [number,number][]);if(piece.length<3)return;
   const base=positions.length/3;for(const[x,y]of piece){const rx=x-o[0],ry=y-o[1];positions.push(x/1000,y/1000,z);normals.push(tilt,-tilt*.6,1);uvs.push((rx*ux+ry*uy)/1000+du*3,(-rx*uy+ry*ux)/1000+dv*3);}
   for(let i=1;i+1<piece.length;i++)indices.push(base,base+i,base+i+1);});}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.setIndex(indices);return geometry;
}

export function buildPlan(snapshot:DesignSnapshot,context:PlanContext):PlanBuild{
 const root=new THREE.Group(),{library}=context,waiting:Promise<unknown>[]=[];let current:PlanElement|null=null;
 /** Stones with a photographed slab show exactly the part they are cut from. */
 const cutPlans=new Map<string,ReturnType<typeof slabLayout>>(),cuts=(id:string)=>{if(!cutPlans.has(id))cutPlans.set(id,context.slabPhoto?slabLayout(snapshot,id):null);return cutPlans.get(id)!;};
 const materialOf=(id?:string|null)=>context.materials.find(m=>m.id===id);
 const storedFinish=(material:any):SurfaceFinishKey|null=>{const key=surfaceFinishSchema.safeParse(material?.properties?.surfaceFinish);return key.success?key.data:null;};
 const stone=(id:string|null|undefined,finish:SurfaceFinishKey|null|undefined,purpose?:string|null)=>{
  const material=materialOf(id),look=resolveStoneLook(material),family=String(material?.properties?.family??'').toLowerCase();
  return library.stone({look:look.look,finish:finish??storedFinish(material)??assumedFinish(family,purpose),photo:context.slabPhoto?.(material)??null});
 };
 function add(geometry:THREE.BufferGeometry,matrix:THREE.Matrix4,material:THREE.Material,options:{ghost?:boolean;owned?:boolean;role?:string}={}){
  if(!geometry.getAttribute('position')?.count){geometry.dispose();return null;}
  geometry.applyMatrix4(matrix).applyMatrix4(PLAN_TO_SCENE);const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=!options.ghost;mesh.receiveShadow=!options.ghost;mesh.userData={elementId:current!.id,wall:isWallSurface(current!),owned:!!options.owned,ghost:!!options.ghost,role:options.role};mesh.name=current!.label;root.add(mesh);return mesh;
 }
 const ghost=(color:number)=>new THREE.MeshPhysicalMaterial({color,roughness:.7,transparent:true,opacity:.26,depthWrite:false,side:THREE.DoubleSide});
 function addSolid(solid:StoneSolid,matrix:THREE.Matrix4,shiftZ:number,face:THREE.Material,side:THREE.Material,back:THREE.Material,rough:THREE.Material){add(toGeometry(solid.face,shiftZ),matrix,face);add(toGeometry(solid.side,shiftZ),matrix,side);add(toGeometry(solid.rough,shiftZ),matrix,rough);add(toGeometry(solid.back,shiftZ),matrix,back);}
 function flat(contour:Contour,matrix:THREE.Matrix4,zMm:number,material:THREE.Material,seed:string,options:{ghost?:boolean;owned?:boolean}={}){const solid=buildStoneSolid({contour,bottomMm:0,topMm:1,heightMm:1,defaultProfile:{profile:'sharp',sizeMm:0},triangulate,uvOffset:offsetFor(seed)});return add(toGeometry(solid.face,zMm-1),matrix,material,options);}
 /** One layer of a floor or a surface; the uppermost one shows its slabs. */
 function addLayer(contour:Contour,matrix:THREE.Matrix4,bottomMm:number,topMm:number,material:THREE.Material,seed:string,layout:TileLayout|null,downwards:boolean){
  const height=topMm-bottomMm;if(!(height>0))return;const solid=buildStoneSolid({contour,bottomMm:0,topMm:height,heightMm:height,defaultProfile:{profile:'sharp',sizeMm:0},triangulate,uvOffset:offsetFor(seed)});
  const tiles=layout&&!downwards?tileGeometry(contour,layout,topMm,seed):null;
  if(tiles){add(tiles,matrix,material);add(toGeometry(solid.face,bottomMm-Math.min(1.2,height*.3)),matrix,library.plain(layout!.jointColor??'#a9a59b',{roughness:.95}));}else add(toGeometry(solid.face,bottomMm),matrix,material);
  add(toGeometry(solid.side,bottomMm),matrix,material);add(toGeometry(solid.back,bottomMm),matrix,material);
 }
 function wallMatrix(wall:Extract<PlanElement,{kind:'wall'}>){
  const thickness=measureValue(snapshot,wall.coreThicknessMeasureId),nodes=[wall.startNodeId,wall.endNodeId];if(thickness===null||!nodes.every(id=>snapshot.elements.some(n=>n.id===id&&n.kind==='node')))return null;
  const [p,q]=nodes.map(id=>worldPoint(snapshot,id)) as [ReturnType<typeof worldPoint>,ReturnType<typeof worldPoint>],dx=Number(q.xMm)-Number(p.xMm),dy=Number(q.yMm)-Number(p.yMm),length=Math.hypot(dx,dy);if(!length)return null;const ux=dx/length,uy=dy/length,t=Number(thickness)/2000;
  return new THREE.Matrix4().set(ux,0,uy,Number(p.xMm)/1000-uy*t,uy,0,-ux,Number(p.yMm)/1000+ux*t,0,1,0,Number(p.zMm)/1000,0,0,0,1);
 }
 const plaster=()=>library.plain('#efeeea',{roughness:.94,relief:'sandblasted',strength:.18});
 for(const e of snapshot.elements){
  if(e.phase==='demolition')continue;current=e;
  if(e.kind==='stone_piece'){
   const {slices}=stoneDepthSlices(snapshot,e),miters=hostMachining(snapshot,e.id).filter(f=>f.machiningType==='miter'&&f.miter),matrix=planMatrix(snapshot,e.id),cut=cuts(e.materialSpecVersionId)?.pieces.find(piece=>piece.elementId===e.id)?.placement,seed:[number,number]=cut?[Number(cut.xMm)/1000,Number(cut.yMm)/1000]:offsetFor(e.id),grain=cut?-Number(cut.rotationDeg):Number(e.grainDirectionDeg??0),thickness=Number(measureValue(snapshot,e.thicknessMeasureId)??0);
   const face=stone(e.materialSpecVersionId,e.surfaceFinish,e.purpose),side=e.sideFinish?stone(e.materialSpecVersionId,e.sideFinish,e.purpose):face,back=stone(e.materialSpecVersionId,e.backFinish??(['memorial','base'].includes(e.purpose)?e.surfaceFinish??undefined:'sawn'),e.purpose),rough=stone(e.materialSpecVersionId,'rock_face',e.purpose);
   if(!slices.length||!(thickness>0)){flat(e.finishedContour,matrix,0,face,e.id);continue;}
   for(const slice of slices){
    const solid=buildStoneSolid({contour:slice.contour,host:e.finishedContour,bottomMm:thickness+Number(slice.bottomMm),topMm:thickness+Number(slice.topMm),heightMm:thickness,profiles:e.edgeProfiles??[],triangulate,grainDeg:grain,uvOffset:seed});
    if(!miters.length){addSolid(solid,matrix,-thickness,face,side,back,rough);continue;}
    let geometry=new THREE.BufferGeometry();const parts=[solid.face,solid.side,solid.rough,solid.back].map(part=>toGeometry(part,-thickness)).filter(g=>g.getAttribute('position').count),positions=parts.flatMap(g=>{const plain=g.toNonIndexed();return Array.from(plain.getAttribute('position').array);});geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));parts.forEach(g=>g.dispose());
    for(const feature of miters){const next=clipSolid(geometry,miterCut(snapshot,e,feature.miter!.edgeIndex,feature.miter!.angleDeg,feature.face).keepPlane);geometry.dispose();geometry=next;}
    add(boxCoordinates(geometry,seed),matrix,face);
   }
  }
  if(e.kind==='wall'){
   const mesh=wallCoreMesh(snapshot,e.id),matrix=wallMatrix(e);if(!mesh||!matrix)continue;add(facesGeometry(mesh),matrix,plaster());
   for(const layer of wallLayerMeshes(snapshot,e.id)){const source=e.layers.find(l=>l.id===layer.layerId);add(facesGeometry(layer.mesh),matrix,materialOf(layer.materialSpecVersionId)?stone(layer.materialSpecVersionId,source?.surfaceFinish,'wall'):plaster());}
  }
  if(e.kind==='opening'){
   const wall=snapshot.elements.find(n=>n.id===e.wallId),matrix=wall?.kind==='wall'?wallMatrix(wall):null;
   if(matrix)for(const part of openingFittings(snapshot,e)){
    const [x,y,z]=part.center.map(v=>v/1000) as [number,number,number],geometry=new THREE.BoxGeometry(...part.size.map(v=>v/1000) as [number,number,number]);geometry.translate(x,y,z);
    if(part.turn)geometry.applyMatrix4(new THREE.Matrix4().makeTranslation(part.turn.x/1000,0,part.turn.z/1000).multiply(new THREE.Matrix4().makeRotationY(part.turn.angle)).multiply(new THREE.Matrix4().makeTranslation(-part.turn.x/1000,0,-part.turn.z/1000)));
    const glass=part.role==='glass';add(geometry,matrix,glass?new THREE.MeshPhysicalMaterial({...objectMaterial('glass','shower_screen'),side:THREE.DoubleSide,depthWrite:false}):library.plain(part.role==='leaf'?'#f4f3ee':'#fbfaf6',{roughness:.4}),{ghost:glass,owned:glass,role:part.role});
   }
  }
  if(e.kind==='room'){
   const contour=roomContour(snapshot,e.id),{layers}=layerSlices(snapshot,e),identity=new THREE.Matrix4();
   // The slab reaches under the walls and into doorways, the pattern starts at the finished wall as in the plan.
   const floor=roomFloorContour(snapshot,e.id),inner=floor&&contourBounds(floor),outer=contour&&contourBounds(contour),laid=e.tileLayout&&inner&&outer?{...e.tileLayout,offsetXMm:String(Number(e.tileLayout.offsetXMm??0)+Number(inner.minX)-Number(outer.minX)),offsetYMm:String(Number(e.tileLayout.offsetYMm??0)+Number(inner.minY)-Number(outer.minY))}:e.tileLayout??null;
   if(contour){
    if(!layers.length){const level=measureValue(snapshot,e.finishedFloorLevelMeasureId);if(level!==null)flat(contour,identity,Number(level),materialOf(e.floorLayers[0]?.materialSpecVersionId)?stone(e.floorLayers[0]!.materialSpecVersionId,e.floorLayers[0]!.surfaceFinish,'floor'):library.plain('#cfccc4',{roughness:.95,relief:'sandblasted',strength:.25}),e.id);}
    const upper=Math.max(...layers.map(l=>Number(l.topMm)));
    for(const layer of layers){const source=e.floorLayers.find(l=>l.id===layer.layerId),own=materialOf(layer.materialSpecVersionId);addLayer(contour,identity,Number(layer.bottomMm),Number(layer.topMm),own?stone(layer.materialSpecVersionId,source?.surfaceFinish,'floor'):library.plain('#cfccc4',{roughness:.95,relief:'sandblasted',strength:.25}),e.id+layer.layerId,Number(layer.topMm)===upper?laid:null,false);}
   }
  }
  if(e.kind==='catalog_object'){
   const shape=e.displayShape??detectObjectShape(e.label).key,known=measureValue(snapshot,e.heightMeasureId??null),usual=objectShape(shape),
    // A catalogue without a height still shows the object; the inspector names the height as open.
    height=known??(usual&&usual.key!=='envelope'?String(usual.sizeMm[2]):null),bounds=contourBounds(e.footprint),matrix=planMatrix(snapshot,e.id),parts=height!==null?objectParts(shape,{w:Number(bounds.width)/1000,d:Number(bounds.height)/1000,h:Number(height)/1000}):null;
   if(parts){const origin=matrix.clone().multiply(new THREE.Matrix4().makeTranslation(Number(bounds.minX)/1000,Number(bounds.minY)/1000,0));
    for(const part of parts){const glass=part.role==='glass';const mesh=add(part.geometry,origin,new THREE.MeshPhysicalMaterial({...objectMaterial(part.role,shape,e.displayColor),side:THREE.DoubleSide,...(glass?{depthWrite:false}:{})}),{owned:true,role:'object'});if(mesh)mesh.userData.part=part.role;if(mesh&&glass)mesh.castShadow=false;}}
   else{const h=height===null?0:Number(height);if(h>0){const solid=buildStoneSolid({contour:e.footprint,bottomMm:0,topMm:h,heightMm:h,defaultProfile:{profile:'sharp',sizeMm:0},triangulate});for(const mesh of[solid.face,solid.side,solid.back])add(toGeometry(mesh),matrix,ghost(0x4c7463),{ghost:true,owned:true,role:'envelope'});}else flat(e.footprint,matrix,0,ghost(0x4c7463),e.id,{ghost:true,owned:true});}
  }
  if(e.kind==='surface'){
   const {layers}=layerSlices(snapshot,e),matrix=planMatrix(snapshot,e.id),plain=()=>library.plain(e.surfaceType==='shower'?'#c3cbc5':'#cfccc4',{roughness:.95,relief:'sandblasted',strength:.25});
   const purpose=e.surfaceType==='wall'?'wall':'floor';
   if(!layers.length){const last=e.layers.at(-1);flat(e.contour,matrix,0,materialOf(last?.materialSpecVersionId)?stone(last!.materialSpecVersionId,last!.surfaceFinish,purpose):plain(),e.id);}
   const upper=Math.max(...layers.map(l=>Number(l.topMm)));
   for(const layer of layers){const source=e.layers.find(l=>l.id===layer.layerId);addLayer(e.contour,matrix,Number(layer.bottomMm),Number(layer.topMm),materialOf(layer.materialSpecVersionId)?stone(layer.materialSpecVersionId,source?.surfaceFinish,purpose):plain(),e.id+layer.layerId,Number(layer.topMm)===upper?e.tileLayout??null:null,false);}
  }
  if(e.kind==='grave_border'){
   const width=Number(measureValue(snapshot,e.widthMeasureId)??0),height=Number(measureValue(snapshot,e.heightMeasureId)??0),matrix=planMatrix(snapshot,e.id),part=contourPolygon(e.contour)[0]!,inner=width>0?insetRing(part.outer,width):null;
   if(inner&&height>0){const shape=new THREE.Shape(part.outer.map(p=>new THREE.Vector2(p[0]/1000,p[1]/1000)));shape.holes.push(new THREE.Path(inner.map(p=>new THREE.Vector2(p[0]/1000,p[1]/1000))));const edge=Math.min(.002,height/8000,width/8000),geometry=new THREE.ExtrudeGeometry(shape,{depth:height/1000-2*edge,bevelEnabled:true,bevelSize:edge,bevelThickness:edge,bevelOffset:-edge,bevelSegments:2});geometry.translate(0,0,edge);add(boxCoordinates(geometry,offsetFor(e.id)),matrix,stone(e.materialSpecVersionId,null,'base'));}
   else flat(e.contour,matrix,0,ghost(0x8b8f7a),e.id,{ghost:true,owned:true});
  }
  if(e.kind==='clearance')flat(e.contour,planMatrix(snapshot,e.id),0,ghost(0xb5ab76),e.id,{ghost:true,owned:true});
  if(e.kind==='inscription'){
   const element=e,base=inscriptionPlane(snapshot,element),host=snapshot.elements.find(item=>item.id===element.surfaceElementId),own=host&&'materialSpecVersionId'in host?materialOf(host.materialSpecVersionId):null;
   if(element.renderingBasis==='shop_image_reference')waiting.push((async()=>{
    try{const solid=await letteringSolid(snapshot,element,context.retryLettering),decal=solid?null:await letteringDecal(snapshot,element,resolveStoneLook(own).color,context.retryLettering);
     if(!context.isCurrent()){solid?.geometry.dispose();solid?.material.dispose();return;}current=element;
     // The lettering plane floats 0.8 mm; applied letters start on the stone itself.
     const mesh=solid?add(solid.geometry,base.clone().multiply(new THREE.Matrix4().makeTranslation(0,0,-.0008)),solid.material,{owned:true,role:'lettering'}):add(decal!.geometry,base.clone().multiply(new THREE.Matrix4().makeTranslation(0,0,-.0005)),decal!.material as THREE.Material,{owned:true,role:'lettering'});
     if(mesh){mesh.userData.lettering=true;if(decal)mesh.castShadow=false;}context.onlettering(element.id,'ready');context.onchange();
    }catch{if(context.isCurrent()){context.onlettering(element.id,'unavailable');console.warn('Entwurfsschrift ist derzeit nicht verfügbar. Die Inschrift bleibt gespeichert.');}}
   })());
   if(element.renderingBasis==='verified_contours'){let rendered=0;const metal=metalMaterial(element.previewColor??'#77746c');
    for(const placement of element.glyphPlacements){const glyph=context.glyphs.find(g=>g.id===placement.glyphAssetVersionId),manifest=snapshot.assetManifest.find(a=>a.assetVersionId===placement.glyphAssetVersionId);if(!glyph||!hasAssetUsage(glyph,'internal_consultation')||!glyph.geometry_verified||!glyph.contour||manifest?.contentHash!==glyph.content_hash||glyph.text!==placement.codepointText)continue;
     const solid=buildStoneSolid({contour:glyph.contour,bottomMm:0,topMm:3,heightMm:3,defaultProfile:{profile:'sharp',sizeMm:0},triangulate}),matrix=base.clone().multiply(new THREE.Matrix4().makeTranslation(Number(placement.uMm)/1000,Number(placement.vMm)/1000,-.0008));for(const part of[solid.face,solid.side])add(toGeometry(part),matrix,metal,{role:'lettering'});rendered++;}
    context.onlettering(element.id,rendered===element.glyphPlacements.length&&rendered>0?'ready':'unavailable');}
   if(element.renderingBasis==='verified_3d')context.onlettering(element.id,'unavailable');
  }
 }
 return{root,ready:Promise.allSettled(waiting).then(()=>library.settled())};
}
export function disposeObject(root:THREE.Object3D,library?:StoneLibrary){root.traverse(object=>{const o=object as THREE.Mesh;o.geometry?.dispose();if(!o.material)return;for(const material of Array.isArray(o.material)?o.material:[o.material]){if(library?.owns(material))continue;for(const value of Object.values(material))if(value instanceof THREE.Texture)value.dispose();material.dispose();}});}
