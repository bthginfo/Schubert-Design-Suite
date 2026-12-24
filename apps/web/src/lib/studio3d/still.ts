import * as THREE from 'three';
import {offsetPicture} from './flight.ts';
import type {Stage} from './stage.ts';

// A smaller part of the surroundings' light arrives without shadow; the rest is sampled from the sky with real shadows.
export const OPEN_SKY=.34;
const chunk=THREE.ShaderChunk as Record<string,string>,open='return PI * envMapColor.rgb * envMapIntensity;';
if(chunk.envmap_physical_pars_fragment?.includes(open))chunk.envmap_physical_pars_fragment=chunk.envmap_physical_pars_fragment.replace(open,`return PI * envMapColor.rgb * envMapIntensity * ${OPEN_SKY};`);

const fullScreen='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export const DEVELOP=`
 vec3 develop(vec3 color,float exposure){color=max(color,0.)*exposure;float s=.76,d=.15,x=min(color.r,min(color.g,color.b)),o=x<.08?x-6.25*x*x:.04;color-=o;float p=max(color.r,max(color.g,color.b));if(p>=s){float k=1.-s,n=1.-k*k/(p+k-s);color*=n/p;color=mix(color,vec3(n),1.-1./(d*(p-n)+1.));}
 color=clamp(color,0.,1.);return mix(pow(color,vec3(.41666))*1.055-.055,color*12.92,vec3(lessThanEqual(color,vec3(.0031308))));}`;
class Screen{
 private readonly camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);private readonly scene=new THREE.Scene();private readonly quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));
 constructor(){this.quad.frustumCulled=false;this.scene.add(this.quad);}
 draw(renderer:THREE.WebGLRenderer,material:THREE.ShaderMaterial,target:THREE.WebGLRenderTarget|null){this.quad.material=material as never;renderer.setRenderTarget(target);renderer.render(this.scene,this.camera);}
 dispose(){this.quad.geometry.dispose();}
}
const halton=(index:number,base:number)=>{let f=1,r=0,i=index;while(i>0){f/=base;r+=f*(i%base);i=Math.floor(i/base);}return r;};
/** Small lens for a photographic impression; the focus lies on the plan. */
export type Lens={radius:number;focus:number};
/**
 * Moving shows a fast picture. As soon as the view rests, many slightly different exposures are averaged:
 * smooth edges, a soft sun and sky light that really is blocked in joints, corners and under leaves.
 */
export class StillRenderer{
 private readonly screen=new Screen();private frame:THREE.WebGLRenderTarget;private quick:THREE.WebGLRenderTarget;private sums:[THREE.WebGLRenderTarget,THREE.WebGLRenderTarget];private count=0;private began=0;
 private readonly blend=new THREE.ShaderMaterial({uniforms:{a:{value:null},b:{value:null},w:{value:1}},vertexShader:fullScreen,fragmentShader:'varying vec2 v;uniform sampler2D a;uniform sampler2D b;uniform float w;void main(){vec4 n=min(texture2D(b,v),vec4(5.));gl_FragColor=w>=1.?n:mix(texture2D(a,v),n,w);}',depthTest:false,depthWrite:false,toneMapped:false});
 private readonly show=new THREE.ShaderMaterial({uniforms:{a:{value:null},exposure:{value:1},grade:{value:new THREE.Vector3(1,1,1)}},vertexShader:fullScreen,fragmentShader:`varying vec2 v;uniform sampler2D a;uniform float exposure;uniform vec3 grade;${DEVELOP}void main(){gl_FragColor=vec4(develop(texture2D(a,v).rgb*grade,exposure),1.);}`,depthTest:false,depthWrite:false,toneMapped:false});
 constructor(private readonly renderer:THREE.WebGLRenderer,private readonly scene:THREE.Scene,private readonly stage:()=>Stage|undefined){
  const type=renderer.extensions.has('EXT_color_buffer_float')?THREE.FloatType:THREE.HalfFloatType,plain={depthBuffer:false,type,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter} as const;
  this.quick=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4});this.frame=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType});this.sums=[new THREE.WebGLRenderTarget(1,1,plain),new THREE.WebGLRenderTarget(1,1,plain)];
 }
 private fence:WebGLSync|null=null;
 /** Work is only handed out once the graphics chip has finished the last exposure, so slow devices never fall behind. */
 get busy(){const gl=this.renderer.getContext() as WebGL2RenderingContext;if(!this.fence)return false;const state=gl.clientWaitSync(this.fence,0,0);if(state===gl.TIMEOUT_EXPIRED)return true;gl.deleteSync(this.fence);this.fence=null;return false;}
 private mark(){const gl=this.renderer.getContext() as WebGL2RenderingContext;if(this.fence)gl.deleteSync(this.fence);this.fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();}
 get samples(){return this.count;}
 reset(){this.count=0;}
 private resize(width:number,height:number){for(const target of[this.quick,this.frame,...this.sums])if(target.width!==width||target.height!==height){target.setSize(width,height);this.reset();}}
 private present(texture:THREE.Texture,target:THREE.WebGLRenderTarget|null){this.show.uniforms.a!.value=texture;this.show.uniforms.exposure!.value=this.renderer.toneMappingExposure;(this.show.uniforms.grade!.value as THREE.Vector3).fromArray(this.stage()?.grade??[1,1,1]);this.screen.draw(this.renderer,this.show,target);}
 private expose(camera:THREE.PerspectiveCamera,index:number,total:number,lens:Lens|null){
  const{width,height}=this.frame,home=camera.position.clone(),rotation=camera.quaternion.clone();offsetPicture(camera,width,height,halton(index+1,2)-.5,halton(index+1,3)-.5);
  if(lens&&lens.radius>0){const r=lens.radius*Math.sqrt(halton(index+1,5)),a=halton(index+1,7)*Math.PI*2,right=new THREE.Vector3(1,0,0).applyQuaternion(rotation),up=new THREE.Vector3(0,1,0).applyQuaternion(rotation),target=home.clone().addScaledVector(new THREE.Vector3(0,0,-1).applyQuaternion(rotation),lens.focus);camera.position.addScaledVector(right,Math.cos(a)*r).addScaledVector(up,Math.sin(a)*r);camera.up.copy(up);camera.lookAt(target);camera.up.set(0,1,0);}
  camera.updateMatrixWorld(true);this.stage()?.sample(index,total);
  this.renderer.setRenderTarget(this.frame);this.renderer.render(this.scene,camera);
  camera.position.copy(home);camera.quaternion.copy(rotation);offsetPicture(camera,width,height);camera.updateMatrixWorld(true);
  this.blend.uniforms.a!.value=this.sums[0].texture;this.blend.uniforms.b!.value=this.frame.texture;this.blend.uniforms.w!.value=1/(index+1);this.screen.draw(this.renderer,this.blend,this.sums[1]);this.sums.reverse();
 }
 /** Returns true while the picture still improves and another call is worthwhile. */
 draw(camera:THREE.PerspectiveCamera,width:number,height:number,options:{moving:boolean;total:number;budgetMs:number;lens:Lens|null}):boolean{
  this.resize(width,height);const before=this.renderer.getRenderTarget();
  if(options.moving||!options.total){this.reset();this.stage()?.rest();this.renderer.setRenderTarget(this.quick);this.renderer.render(this.scene,camera);this.present(this.quick.texture,null);this.renderer.setRenderTarget(before);this.mark();return options.total>0;}
  if(this.busy)return true;
  if(this.count>=options.total||this.count>=8&&performance.now()-this.began>options.budgetMs){this.present(this.sums[0].texture,null);this.renderer.setRenderTarget(before);return false;}
  if(!this.count)this.began=performance.now();this.expose(camera,this.count,options.total,options.lens);this.count++;this.stage()?.rest();
  // The first exposures are too rough to show; the quick picture stays until the average has settled.
  if(this.count>=Math.min(8,options.total))this.present(this.sums[0].texture,null);else this.present(this.quick.texture,null);
  this.renderer.setRenderTarget(before);this.mark();return this.count<options.total;
 }
 /** Exposures for a picture in any size, one at a time so that progress can be shown. */
 step(camera:THREE.PerspectiveCamera,width:number,height:number,total:number,lens:Lens|null){const before=this.renderer.getRenderTarget();this.resize(width,height);this.expose(camera,this.count,total,lens);this.count++;this.stage()?.rest();this.renderer.setRenderTarget(before);this.mark();return this.count;}
 read():ImageData{
  const{width,height}=this.frame,before=this.renderer.getRenderTarget(),flat=new THREE.WebGLRenderTarget(width,height,{depthBuffer:false}),pixels=new Uint8Array(width*height*4),image=new ImageData(width,height),row=width*4;this.present(this.sums[0].texture,flat);this.renderer.readRenderTargetPixels(flat,0,0,width,height,pixels);flat.dispose();this.renderer.setRenderTarget(before);
  for(let y=0;y<height;y++)image.data.set(pixels.subarray((height-1-y)*row,(height-y)*row),y*row);return image;
 }
 dispose(){for(const target of[this.quick,this.frame,...this.sums])target.dispose();this.blend.dispose();this.show.dispose();this.screen.dispose();}
}
