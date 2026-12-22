import * as THREE from 'three';
import {PLAN_TO_SCENE} from './build-plan.ts';

/** 3D files of exactly what the view shows. Objects without a released model stay neutral shapes. */
export type ModelFormat='glb'|'usdz'|'obj'|'stl';
export const modelFormats:{key:ModelFormat;label:string;hint:string}[]=[
 {key:'glb',label:'GLB',hint:'Mit Materialien, für Präsentation, Web und Android-AR'},
 {key:'usdz',label:'USDZ',hint:'Für iPhone und iPad, dort direkt im Raum ansehen'},
 {key:'obj',label:'OBJ',hint:'Geometrie in Millimetern für andere 3D-Programme'},
 {key:'stl',label:'STL',hint:'Geometrie in Millimetern für CAM, Modell- und 3D-Druck'},
];
const reals=(root:THREE.Object3D)=>root.children.filter(child=>child.visible&&!child.userData.ghost);
const plainName=(name:string)=>name.normalize('NFKD').replace(/[^\w -]/g,'').trim()||'Bauteil';
/** Presentation files: metres, y up, one node per component, shared stone textures. */
function presentation(root:THREE.Object3D){
 const scene=new THREE.Scene(),owned:THREE.Material[]=[],materials=new Map<THREE.Material,THREE.Material>();scene.name='Schubert Planung';
 for(const child of reals(root)){const copy=child.clone();const mesh=copy as THREE.Mesh;
  if(mesh.isMesh){const source=(child.userData.solid??mesh.material) as THREE.MeshPhysicalMaterial;let material=materials.get(source);
   // Viewers on phones know the metal and roughness model only; the additional physical terms are dropped on purpose.
   if(!material){const next=new THREE.MeshStandardMaterial({color:source.color,map:source.map,normalMap:source.normalMap,normalScale:source.normalScale,roughness:source.roughness,metalness:source.metalness,transparent:source.transparent,opacity:source.opacity,alphaTest:source.alphaTest,side:source.transparent?THREE.DoubleSide:THREE.FrontSide,name:source.name});material=next;materials.set(source,next);owned.push(next);}mesh.material=material;
   if(!mesh.geometry.getAttribute('uv')&&!(material as THREE.MeshStandardMaterial).map){mesh.geometry=mesh.geometry.clone();mesh.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(mesh.geometry.getAttribute('position').count*2),2));}}
  copy.name=plainName(child.name);copy.userData={};scene.add(copy);}
 return{scene,dispose:()=>owned.forEach(m=>m.dispose())};
}
/** Working files: millimetres, z up, as in the plan. */
function workshop(root:THREE.Object3D){
 const group=new THREE.Group(),back=PLAN_TO_SCENE.clone().invert().premultiply(new THREE.Matrix4().makeScale(1000,1000,1000)),owned:THREE.BufferGeometry[]=[];
 for(const child of reals(root)){child.updateWorldMatrix(true,true);child.traverse(object=>{const mesh=object as THREE.Mesh;if(!mesh.isMesh||child.userData.role==='lettering'&&(mesh.material as THREE.Material).alphaTest>0)return;const geometry=new THREE.BufferGeometry();for(const name of['position','normal'])if(mesh.geometry.getAttribute(name))geometry.setAttribute(name,mesh.geometry.getAttribute(name).clone());if(mesh.geometry.index)geometry.setIndex(mesh.geometry.index.clone());geometry.applyMatrix4(mesh.matrixWorld).applyMatrix4(back);owned.push(geometry);const copy=new THREE.Mesh(geometry);copy.name=plainName(child.name).replaceAll(' ','_');group.add(copy);});}
 return{group,dispose:()=>owned.forEach(g=>g.dispose())};
}
export async function exportModel(root:THREE.Object3D,format:ModelFormat):Promise<Blob>{
 if(!reals(root).length)throw Error('Die Planung enthält noch keine Körper zum Ausgeben.');
 if(format==='glb'||format==='usdz'){const{scene,dispose}=presentation(root);try{
   if(format==='glb'){const{GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js');const data=await new GLTFExporter().parseAsync(scene,{binary:true,maxTextureSize:1024});return new Blob([data as ArrayBuffer],{type:'model/gltf-binary'});}
   const{USDZExporter}=await import('three/addons/exporters/USDZExporter.js');const data=await new USDZExporter().parseAsync(scene,{maxTextureSize:1024,quickLookCompatible:true} as any);return new Blob([data as BlobPart],{type:'model/vnd.usdz+zip'});
  }finally{dispose();}}
 const{group,dispose}=workshop(root);try{
  if(format==='stl'){const{STLExporter}=await import('three/addons/exporters/STLExporter.js');return new Blob([new STLExporter().parse(group,{binary:true}) as unknown as BlobPart],{type:'model/stl'});}
  const{OBJExporter}=await import('three/addons/exporters/OBJExporter.js');return new Blob(['# Einheit: Millimeter, Z zeigt nach oben. Entwurf, keine Fertigungsfreigabe.\n'+new OBJExporter().parse(group)],{type:'model/obj'});
 }finally{dispose();}
}
export function saveFile(blob:Blob,name:string){const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
