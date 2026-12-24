import * as THREE from 'three';
import {StillRenderer,type Lens} from './still.ts';
import {plainMood,type Mood,type Stage} from './stage.ts';
import type {FlatPose} from './flight.ts';
import type {PhotoDirection} from '@schubert/contracts';
import {directShot,type Shot,type Subject} from './shot.ts';

/** What the 3D view hands out for pictures and files. The plan itself stays untouched. */
export type SceneHandle={readonly renderer:THREE.WebGLRenderer;readonly scene:THREE.Scene;readonly camera:THREE.PerspectiveCamera;readonly root:THREE.Group;readonly stage:Stage;readonly lens:Lens|null;readonly subject:Subject;ready:()=>Promise<void>;pause:(paused:boolean)=>void;/** Opens the walls between this viewpoint and the room; null returns to the 3D view. */openTo:(shot:Shot|null)=>void;/** Plants and decoration for the picture only; null returns to the choice of the 3D view. */decorate:(shown:boolean|null)=>void;/** Light of the 3D view, to which it returns after a photo. */readonly mood?:Mood;/** Flies to where the flat plan is drawn. */leaveTo?:(pose:FlatPose)=>Promise<void>};
export const photoFormats=[
 {key:'landscape',label:'Quer 3:2',width:2400,height:1600},{key:'wide',label:'Breit 16:9',width:2560,height:1440},
 {key:'square',label:'Quadrat',width:2000,height:2000},{key:'portrait',label:'Hoch 3:4',width:1800,height:2400},
];

const toBlob=(canvas:HTMLCanvasElement,type:string)=>new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Das Bild konnte nicht erstellt werden.')),type,.94));
export type Photo={blob:(type:string)=>Promise<Blob>;finish:()=>void;dispose:()=>void;done:Promise<void>};
/**
 * Takes the current view in print size. The picture appears after a few exposures and gets finer
 * until all are taken; it can be stopped at any time.
 */
export async function takePhoto(handle:SceneHandle,format:{width:number;height:number},canvas:HTMLCanvasElement,options:{direction:PhotoDirection;exposures:number;onprogress:(taken:number)=>void}):Promise<Photo>{
 handle.decorate(options.direction.decoration?null:false);await handle.ready();const scale=Math.min(1,handle.renderer.capabilities.maxTextureSize/Math.max(format.width,format.height),handle.stage.small?.7:1),width=Math.round(format.width*scale),height=Math.round(format.height*scale),shot=directShot(handle.camera,handle.subject,options.direction,width/height),{camera,lens}=shot;handle.openTo(shot);handle.stage.setMood(options.direction);
 canvas.width=width;canvas.height=height;const context=canvas.getContext('2d')!,still=new StillRenderer(handle.renderer,handle.scene,()=>handle.stage);let stopped=false,disposed=false,resolveDone:()=>void,rejectDone:(cause:unknown)=>void;const done=new Promise<void>((resolve,reject)=>{resolveDone=resolve;rejectDone=reject;});
 handle.pause(true);let next=2;
 const show=()=>context.putImageData(still.read(),0,0),step=()=>{
  if(disposed)return;try{
   if(still.busy){requestAnimationFrame(step);return;}const taken=still.step(camera,width,height,options.exposures,lens);
   if(handle.renderer.getContext().isContextLost())throw Error('Die Grafik dieses Geräts hat die Aufnahme abgebrochen. Bitte ein kleineres Format wählen.');
   const last=taken>=options.exposures||stopped&&taken>=2;if(last||taken>=next){show();next=Math.ceil(taken*1.6);}options.onprogress(last?options.exposures:taken);
   if(last)resolveDone();else requestAnimationFrame(step);
  }catch(cause){rejectDone(cause);}
 };requestAnimationFrame(step);
 return{done,finish(){stopped=true;},blob:type=>toBlob(canvas,type),dispose(){if(disposed)return;disposed=true;still.dispose();handle.stage.setMood(handle.mood??plainMood);handle.decorate(null);handle.openTo(null);handle.pause(false);resolveDone();}};
}
