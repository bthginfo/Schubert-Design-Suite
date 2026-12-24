import * as THREE from 'three';
import type {DesignSnapshot} from '@schubert/contracts';
import {inscriptionViewDirection} from '#lib/components/studio/lettering-3d.ts';
import {balancePerspective,fitPerspectiveBounds} from '#lib/components/studio/camera-fit.ts';
import {buildPlan,disposeObject} from './build-plan.ts';
import {cutAway,markWalls,restoreWall} from './cutaway.ts';
import {Stage,plainMood,type Mood,type Surrounding} from './stage.ts';
import {StillRenderer} from './still.ts';
import {StoneLibrary} from './stone-library.ts';

/** Where the picture is taken from: turned to the side, raised, and with which lens. */
export type StillView={turnDeg:number;raiseDeg:number;fov:number;margin:number};
export type StillOrder={
 snapshot:DesignSnapshot;materials:any[];glyphs?:any[];width:number;height:number;exposures?:number;
 view?:Partial<StillView>;surrounding?:Surrounding;mood?:Mood;
 /** Common frame for a row of pictures in the same scale. */
 frame?:THREE.Box3;
 /** Prepared pictures may take as long as they need; on a page a slow device keeps the drawn picture instead. */
 patient?:boolean;
 signal?:AbortSignal;
};
export const memorialView:StillView={turnDeg:34,raiseDeg:13,fov:28,margin:1.24},roomView:StillView={turnDeg:34.6,raiseDeg:44,fov:28,margin:1.1};
const UP=new THREE.Vector3(0,1,0),rad=THREE.MathUtils.degToRad;

/** Horizontal direction the front of a plan looks to; rooms are seen from the lower right corner of their plan. */
export function planFront(snapshot:DesignSnapshot){
 const front=snapshot.kind==='memorial'?inscriptionViewDirection(snapshot).setY(0):new THREE.Vector3(0,0,1);return front.lengthSq()>.01?front.normalize():new THREE.Vector3(0,0,1);
}
export function stillCamera(box:THREE.Box3,front:THREE.Vector3,view:StillView,aspect:number){
 const camera=new THREE.PerspectiveCamera(view.fov,aspect,.01,1000),direction=front.clone().applyAxisAngle(UP,rad(view.turnDeg)).setY(Math.tan(rad(view.raiseDeg)));
 fitPerspectiveBounds(camera,box,direction,view.margin);const{target}=balancePerspective(camera,box,view.margin);return{camera,target};
}

/**
 * One hidden drawing surface for all still pictures of a page. A browser only offers a few of them,
 * so pictures are taken one after the other, and the surface is given back when nothing is waiting.
 */
class HiddenStudio{
 readonly renderer:THREE.WebGLRenderer;readonly scene=new THREE.Scene();readonly library:StoneLibrary;readonly stage:Stage;readonly still:StillRenderer;/** Surroundings whose light is loaded. */lit:Surrounding|null=null;
 constructor(){
  this.renderer=new THREE.WebGLRenderer({canvas:document.createElement('canvas'),alpha:true,antialias:false,powerPreference:'default'});this.renderer.setPixelRatio(1);this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFShadowMap;
  this.library=new StoneLibrary({anisotropy:Math.min(8,this.renderer.capabilities.getMaxAnisotropy()),side:1024,onchange:()=>{}});this.stage=new Stage(this.renderer,this.scene,()=>this.library,()=>{});this.still=new StillRenderer(this.renderer,this.scene,()=>this.stage);
 }
 dispose(){this.stage.dispose();this.still.dispose();this.library.dispose();this.renderer.dispose();this.renderer.forceContextLoss();}
}
let studio:HiddenStudio|null=null,release:ReturnType<typeof setTimeout>|undefined,queue:Promise<unknown>=Promise.resolve();
const frameOf=()=>new Promise<void>(resolve=>{if(document.hidden)setTimeout(resolve,60);else requestAnimationFrame(()=>resolve());});

/** Everything around one plan, ready to be photographed. */
export async function withPlanStage<T>(order:StillOrder,take:(parts:{studio:HiddenStudio;root:THREE.Group;box:THREE.Box3;camera:THREE.PerspectiveCamera;target:THREE.Vector3})=>Promise<T>):Promise<T>{
 clearTimeout(release);const own=studio??=new HiddenStudio(),{snapshot}=order,memorial=snapshot.kind==='memorial';let current=true;
 const plan=buildPlan(snapshot,{library:own.library,materials:order.materials,glyphs:order.glyphs??[],retryLettering:false,isCurrent:()=>current,onlettering:()=>{},onchange:()=>{}}),{root}=plan;own.scene.add(root);
 try{
  await plan.ready;const box=new THREE.Box3().setFromObject(root),front=planFront(snapshot),view={...(memorial?memorialView:roomView),...order.view},room=!memorial&&snapshot.elements.some(element=>element.kind==='room'&&element.phase!=='demolition');
  const wanted=order.surrounding??'studio';if(own.lit!==wanted){own.lit=wanted;own.stage.set(wanted);}
  own.stage.dress(null,false);own.stage.place(box,memorial?front:null,room);own.stage.setMood(order.mood??plainMood);
  const{camera,target}=stillCamera(order.frame??box,front,view,order.width/order.height);markWalls(root,snapshot,box);if(room)cutAway(root,{eye:camera.position,target,planBox:box});
  await own.stage.settled;await own.library.settled();return await take({studio:own,root,box,camera,target});
 }finally{current=false;for(const child of root.children)restoreWall(child);own.scene.remove(root);disposeObject(root,own.library);release=setTimeout(()=>{own.dispose();if(studio===own)studio=null;},12000);}
}
/** One picture of a plan as a file, or null where the device is too slow or has no 3D graphics. */
export function planStill(order:StillOrder):Promise<Blob|null>{
 const work=queue.then(async()=>{
  if(order.signal?.aborted)return null;
  try{return await withPlanStage(order,async({studio:own,camera})=>{
   const total=order.exposures??28;own.still.reset();let slow=0;
   for(let taken=0;taken<total;){
    if(order.signal?.aborted||own.renderer.getContext().isContextLost())return null;await frameOf();const since=performance.now();while(own.still.busy)await frameOf();
    taken=own.still.step(camera,order.width,order.height,total,null);
    // Measured on the device itself: software graphics would keep the computer busy for many seconds.
    if(!order.patient&&taken>1&&performance.now()-since>260&&++slow>2)return null;
   }
   const canvas=document.createElement('canvas');canvas.width=order.width;canvas.height=order.height;canvas.getContext('2d')!.putImageData(own.still.read(),0,0);
   return await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',.9));
  });}catch{return null;}
 });queue=work.catch(()=>null);return work;
}
