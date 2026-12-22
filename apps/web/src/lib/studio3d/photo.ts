import * as THREE from 'three';
import {loadLight,type Stage} from './stage.ts';
import {expandInstances} from './dressing.ts';
import type {StillRenderer} from './still.ts';

/** What the 3D view hands out for pictures and files. The plan itself stays untouched. */
export type SceneHandle={readonly renderer:THREE.WebGLRenderer;readonly scene:THREE.Scene;readonly camera:THREE.PerspectiveCamera;readonly root:THREE.Group;readonly stage:Stage;readonly still:StillRenderer;touch:()=>void;ready:()=>Promise<void>};
export const photoFormats=[
 {key:'wide',label:'Breit 16:9',width:1920,height:1080},{key:'landscape',label:'Quer 3:2',width:1800,height:1200},
 {key:'square',label:'Quadrat',width:1400,height:1400},{key:'portrait',label:'Hoch 3:4',width:1350,height:1800},
] as const;
export type PhotoFormat=typeof photoFormats[number]['key'];
export type PhotoProgress={samples:number;target:number;phase:'preparing'|'light'|'done'|'fallback'};

/** Same viewpoint for another picture format: whatever was visible across stays visible. */
export function photoCamera(source:THREE.PerspectiveCamera,aspect:number){
 const camera=source.clone(),half=Math.tan(THREE.MathUtils.degToRad(source.getEffectiveFOV())/2);if(aspect<source.aspect)camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(half*source.aspect/aspect));camera.aspect=aspect;camera.zoom=1;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);return camera;
}
function radialFade(){const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const ctx=canvas.getContext('2d')!,fill=ctx.createRadialGradient(256,256,0,256,256,256);fill.addColorStop(0,'#fff');fill.addColorStop(.42,'#fff');fill.addColorStop(.98,'#000');ctx.fillStyle=fill;ctx.fillRect(0,0,512,512);return new THREE.CanvasTexture(canvas);}
/** Copy of the visible plan for the light simulation. Geometry and materials are shared, only the arrangement is new. */
export async function photoScene(handle:SceneHandle,camera:THREE.PerspectiveCamera|null=null){
 const scene=new THREE.Scene(),owned:{dispose():void}[]=[];
 for(const child of handle.root.children){if(!child.visible||child.userData.faded)continue;scene.add(child.clone());}
 handle.stage.dressed?.traverse(object=>{const mesh=object as THREE.InstancedMesh;if(mesh.isInstancedMesh){const plain=expandInstances(mesh,camera);if(plain.geometry.index?.count){owned.push(plain.geometry,plain.material as THREE.Material);scene.add(plain);}}else if((object as THREE.Mesh).isMesh&&!(object as {isReflector?:boolean}).isReflector){const copy=object.clone();object.updateWorldMatrix(true,false);copy.matrix.copy(object.matrixWorld);copy.matrix.decompose(copy.position,copy.quaternion,copy.scale);scene.add(copy);}});
 const garden=handle.stage.current==='garden',ground=handle.stage.group.children.find(child=>child.userData.ground) as THREE.Mesh|undefined;
 if(ground){if(garden)scene.add(ground.clone());else{const fade=radialFade(),radius=(ground.geometry as THREE.CircleGeometry).parameters.radius,geometry=new THREE.CircleGeometry(radius*1.6,96),material=new THREE.MeshStandardMaterial({color:'#dfe1de',roughness:.95,alphaMap:fade,transparent:true}),floor=new THREE.Mesh(geometry,material);floor.position.copy(ground.position);floor.rotation.copy(ground.rotation);scene.add(floor);owned.push(fade,geometry,material);}}
 const sun=handle.stage.sun.clone();sun.position.copy(handle.stage.sun.position);sun.target=new THREE.Object3D();sun.target.position.copy(handle.stage.sun.target.position);sun.intensity=handle.stage.sun.intensity;scene.add(sun,sun.target);
 for(const lamp of handle.stage.lampLights){const copy=lamp.clone();copy.target=new THREE.Object3D();copy.position.copy(lamp.position);copy.target.position.copy(lamp.target.position);scene.add(copy,copy.target);}
 scene.environment=await loadLight(handle.stage.current);scene.environmentIntensity=handle.scene.environmentIntensity;scene.environmentRotation.copy(handle.scene.environmentRotation);scene.background=handle.scene.background;scene.backgroundRotation.copy(handle.scene.backgroundRotation);
 scene.updateMatrixWorld(true);return{scene,dispose:()=>owned.forEach(item=>item.dispose())};
}
const toBlob=(canvas:HTMLCanvasElement,type:string)=>new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Das Bild konnte nicht erstellt werden.')),type,.93));
function pictureRenderer(handle:SceneHandle,width:number,height:number,antialias:boolean){
 const renderer=new THREE.WebGLRenderer({antialias,preserveDrawingBuffer:true,powerPreference:'high-performance'});renderer.setPixelRatio(1);renderer.setSize(width,height,false);renderer.toneMapping=handle.renderer.toneMapping;renderer.toneMappingExposure=handle.renderer.toneMappingExposure;return renderer;
}
/** Immediate picture in full resolution, independent of the window size. */
export async function quickPicture(handle:SceneHandle,format:{width:number;height:number},scale=1,type='image/png',exposures=40):Promise<Blob>{
 await handle.ready();const width=Math.round(format.width*scale),height=Math.round(format.height*scale),pixels=handle.still.capture(photoCamera(handle.camera,width/height),width,height,exposures,null);handle.touch();
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const image=new ImageData(width,height);for(let y=0;y<height;y++)image.data.set(pixels.subarray((height-1-y)*width*4,(height-y)*width*4),y*width*4);canvas.getContext('2d')!.putImageData(image,0,0);return toBlob(canvas,type);
}
export type Photo={canvas:HTMLCanvasElement;start:(onprogress:(progress:PhotoProgress)=>void)=>Promise<void>;finish:()=>void;blob:(type?:string)=>Promise<Blob>;dispose:()=>void};
/** Physically based light simulation in the browser: soft shadows, reflections and light bouncing between surfaces. */
export async function createPhoto(handle:SceneHandle,format:{width:number;height:number},options:{samples?:number;scale?:number}={}):Promise<Photo>{
 const target=options.samples??320,width=Math.round(format.width*(options.scale??1)),height=Math.round(format.height*(options.scale??1));
 await handle.ready();const{WebGLPathTracer}=await import('three-gpu-pathtracer');
 const renderer=pictureRenderer(handle,width,height,false),camera=photoCamera(handle.camera,width/height),{scene,dispose:disposeScene}=await photoScene(handle,camera);
 const warn=console.warn;let tracer:InstanceType<typeof WebGLPathTracer>;console.warn=()=>{};try{tracer=new WebGLPathTracer(renderer);}finally{console.warn=warn;}
 tracer.bounces=6;tracer.transmissiveBounces=6;tracer.filterGlossyFactor=.35;tracer.renderDelay=0;tracer.fadeDuration=0;tracer.minSamples=1;tracer.rasterizeScene=false;tracer.dynamicLowRes=false;tracer.tiles.set(3,3);tracer.textureSize.set(1024,1024);
 let stopped=false,disposed=false;
 return{canvas:renderer.domElement,finish:()=>{stopped=true;},blob:(type='image/png')=>toBlob(renderer.domElement,type),
  async start(onprogress){
   onprogress({samples:0,target,phase:'preparing'});await new Promise(resolve=>setTimeout(resolve,30));tracer.setScene(scene,camera);
   await new Promise<void>((resolve,reject)=>{let last=-1;const step=()=>{if(disposed)return resolve();try{tracer.renderSample();const samples=Math.floor(tracer.samples);if(samples!==last){last=samples;onprogress({samples,target,phase:'light'});}if(stopped&&samples>=1||samples>=target){onprogress({samples,target,phase:'done'});return resolve();}if(renderer.getContext().isContextLost())return reject(Error('Die Grafikkarte hat die Berechnung abgebrochen. Ein kleineres Format oder das schnelle Bild verwenden.'));requestAnimationFrame(step);}catch(error){reject(error);}};requestAnimationFrame(step);});
  },
  dispose(){if(disposed)return;disposed=true;stopped=true;tracer.dispose();disposeScene();renderer.dispose();renderer.forceContextLoss();}};
}
