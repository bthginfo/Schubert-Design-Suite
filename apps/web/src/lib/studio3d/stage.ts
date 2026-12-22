import * as THREE from 'three';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import library from './library.json' with {type:'json'};
import type {StoneLibrary} from './stone-library.ts';
import {dressMemorial,dressRoom,type Dressing} from './dressing.ts';
import type {DesignSnapshot} from '@schubert/contracts';
import {OPEN_SKY} from './still.ts';
import {disposeObject} from './build-plan.ts';

export type Surrounding='studio'|'garden'|'interior';
export const surroundings:{key:Surrounding;label:string;hint:string}[]=[
 {key:'studio',label:'Studio',hint:'Neutraler Hintergrund, gut zum Vergleichen von Steinen'},
 {key:'garden',label:'Friedhof und Garten',hint:'Tageslicht mit Rasen'},
 {key:'interior',label:'Innenraum',hint:'Weiches Licht eines hellen Raums'},
];
export const defaultSurrounding=(kind:string):Surrounding=>kind==='memorial'?'garden':'interior';
const settings:Record<Surrounding,{environment:number;sun:number;color:number;shadow:number;exposure:number;sky:number;skyColor:number;groundColor:number;bounce:number;softness:number;offset:[number,number,number]}>={
 studio:{environment:.62,sun:1.9,color:0xfff8ee,shadow:.34,exposure:1,sky:.75,skyColor:0xffffff,groundColor:0x8f8d88,bounce:1,softness:.16,offset:[.62,1.25,.95]},
 garden:{environment:.8,sun:4.6,color:0xfff0d8,shadow:.5,exposure:1.16,sky:.5,skyColor:0xe3ecf7,groundColor:0x4c5236,bounce:1,softness:.022,offset:[.7,1.05,.9]},
 interior:{environment:.66,sun:.8,color:0xfffaf3,shadow:.26,exposure:1.13,sky:1.08,skyColor:0xfffdf8,groundColor:0xf0ece4,bounce:1.75,softness:.14,offset:[.35,2.2,.45]},
};
/** Polished dark stone mirrors whatever is behind the viewer. A strongly green garden would tint it, so reflections are calmed. */
function neutralise(data:Float32Array){for(let i=0;i+3<data.length;i+=4){const grey=data[i]!*.2126+data[i+1]!*.7152+data[i+2]!*.0722;for(let c=0;c<3;c++)data[i+c]=data[i+c]!*.35+grey*.65+.14;}}
const LAMP_LIGHT=10;
const cache=new Map<Surrounding,Promise<THREE.DataTexture>>();
/** Daylight pictures contain the bare sun. It is limited here because the sun is its own light in the scene. */
export function loadLight(key:Surrounding):Promise<THREE.DataTexture>{
 let entry=cache.get(key);if(entry)return entry;
 const light=library.lights.find(item=>item.id===key)!;
 entry=new HDRLoader().setDataType(THREE.FloatType).loadAsync(light.path).then(texture=>{const data=texture.image.data as Float32Array;const peak=key==='interior'?2.6:18;for(let i=0;i<data.length;i++)if(data[i]!>peak)data[i]=peak;if(key==='garden')neutralise(data);texture.mapping=THREE.EquirectangularReflectionMapping;texture.needsUpdate=true;return texture;});
 cache.set(key,entry);entry.catch(()=>cache.delete(key));return entry;
}
/** Softly blurred surroundings, as with a lens focused on the stone. */
let gardenPicture:Promise<THREE.Texture>|null=null;
function loadBackdrop(){gardenPicture??=new THREE.TextureLoader().loadAsync(library.lights.find(item=>item.id==='garden')!.backdrop!.path).then(texture=>{texture.colorSpace=THREE.SRGBColorSpace;texture.mapping=THREE.EquirectangularReflectionMapping;return texture;}).catch(error=>{gardenPicture=null;throw error;});return gardenPicture;}
function gradient(stops:[number,string][],radial:boolean){
 const canvas=document.createElement('canvas');canvas.width=radial?512:4;canvas.height=512;const ctx=canvas.getContext('2d')!,fill=radial?ctx.createRadialGradient(256,256,0,256,256,256):ctx.createLinearGradient(0,0,0,512);for(const[offset,color]of stops)fill.addColorStop(offset,color);
 ctx.fillStyle=fill;ctx.fillRect(0,0,canvas.width,canvas.height);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}
/** Soft darkening around a cut-open room. Real shadows of see-through walls would lie as stripes beside it. */
function contactShade(width:number,depth:number,edge:number){
 const n=160,data=new Uint8Array(n*n*4),w=width+edge*2,d=depth+edge*2;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const px=Math.max(0,Math.abs((x+.5)/n-.5)*w-width/2),py=Math.max(0,Math.abs((y+.5)/n-.5)*d-depth/2),t=Math.max(0,1-Math.hypot(px,py)/edge);data.set([43,45,42,Math.round(105*t*t*t)],(y*n+x)*4);}
 const texture=new THREE.DataTexture(data,n,n);texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;texture.colorSpace=THREE.SRGBColorSpace;return new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false}));
}
/** Light, backdrop and ground around the plan. The plan itself is never changed by it. */
export class Stage{
 readonly group=new THREE.Group();readonly sun=new THREE.DirectionalLight();private readonly fill=new THREE.HemisphereLight(0xffffff,0xc9c6bd,1);private readonly sky=new THREE.DirectionalLight();private readonly sunHome=new THREE.Vector3();private skyPower=1;private readonly lamps=new THREE.Group();private readonly lamp=new THREE.SpotLight(0xffecd2,0,0,.98,1,2);private lampPlaces:THREE.Vector3[]=[];private reach=1;
 private readonly pmrem:THREE.PMREMGenerator;private readonly fallback:THREE.Texture;private readonly backdrop=gradient([[0,'#f3f5f4'],[.55,'#e9ebe9'],[1,'#d9dcd9']],false);private environment:THREE.Texture|null=null;private picture:THREE.Texture|null=null;private sequence=0;private box=new THREE.Box3();private facing=0;private memorial=false;private room=false;
 private dressing:Dressing|null=null;private plan:{snapshot:DesignSnapshot;root:THREE.Group}|null=null;private groundLevel=0;private furnish=true;readonly small=matchMedia('(max-width: 760px)').matches;
 /** Planting and surroundings around the plan. They are never part of it. */
 dress(plan:{snapshot:DesignSnapshot;root:THREE.Group}|null,furnish:boolean){this.plan=plan;this.furnish=furnish;this.redress();}
 get dressed(){return this.dressing?.group??null;}
 get dressingReady(){return this.dressing?.ready??Promise.resolve();}
 private hang(places:THREE.Vector3[]){this.lampPlaces=places;for(const child of[...this.lamps.children])this.lamps.remove(child);const power=LAMP_LIGHT/Math.max(1,places.length)**.5;for(const place of places){const lamp=new THREE.SpotLight(0xffecd2,power,0,.98,1,2);lamp.position.copy(place);lamp.target.position.copy(place).y-=1;this.lamps.add(lamp,lamp.target);}this.lamp.intensity=power*places.length;}
 private redress(){this.dressing?.dispose();if(this.dressing)this.scene.remove(this.dressing.group);this.dressing=null;this.hang([]);if(!this.furnish||!this.plan||this.box.isEmpty()||this.current==='studio')return;
  const context={...this.plan,library:this.stones(),box:this.box,facing:this.facing,ground:this.groundLevel,small:this.small};this.dressing=this.memorial&&this.current==='garden'?dressMemorial(context):this.current==='interior'&&!this.memorial?dressRoom(context):null;if(this.dressing){this.hang(this.dressing.lamps);this.scene.add(this.dressing.group);void this.dressing.ready.then(()=>this.onchange());}}
 current:Surrounding='studio';settled:Promise<void>=Promise.resolve();
 constructor(private readonly renderer:THREE.WebGLRenderer,private readonly scene:THREE.Scene,private readonly stones:()=>StoneLibrary,private readonly onchange:()=>void){
  this.pmrem=new THREE.PMREMGenerator(renderer);this.fallback=this.pmrem.fromScene(new RoomEnvironment(),.035).texture;
  this.sun.castShadow=true;this.sun.shadow.mapSize.set(2048,2048);this.sun.shadow.bias=-.0004;this.sun.shadow.radius=6;scene.environment=this.fallback;scene.background=this.backdrop;this.sky.castShadow=true;this.sky.shadow.mapSize.set(1024,1024);this.sky.shadow.bias=-.0006;this.sky.shadow.radius=2;this.sky.visible=false;this.lamp.castShadow=true;this.lamp.visible=false;this.lamp.shadow.mapSize.set(1024,1024);this.lamp.shadow.bias=-.0015;this.lamp.shadow.normalBias=.006;this.lamp.shadow.radius=3;scene.add(this.lamps,this.lamp,this.lamp.target,this.group,this.sun,this.sun.target,this.fill,this.sky,this.sky.target);
 }
 /** `facing` is the horizontal direction the front of a memorial looks to; light comes from its left. */
 place(box:THREE.Box3,front:THREE.Vector3|null,room=false){this.room=room;this.box.copy(box);this.memorial=!!front;this.facing=front?Math.atan2(front.x,front.z):0;this.arrange();}
 set(key:Surrounding){
  this.current=key;const sequence=++this.sequence;this.arrange();this.redress();
  this.settled=Promise.all([loadLight(key),key==='garden'?loadBackdrop().catch(()=>null):null]).then(([texture,picture])=>{if(sequence!==this.sequence)return;const next=this.pmrem.fromEquirectangular(texture).texture;this.environment?.dispose();this.environment=next;this.picture=picture;this.scene.environment=next;this.arrange();}).catch(()=>{/* The built-in studio light stays. */}).finally(()=>this.onchange());
 }
 /** One of `total` exposures: the sun moves within its disc, the sky light comes from one direction after the other. */
 sample(index:number,total:number){
  const s=settings[this.current],center=this.sun.target.position,golden=index*2.399963,offset=this.sunHome.clone().sub(center),length=offset.length(),side=new THREE.Vector3(0,1,0).cross(offset).normalize(),up=offset.clone().normalize().cross(side),spread=Math.sqrt((index+.5)/total)*s.softness*length;
  this.sun.position.copy(this.sunHome).addScaledVector(side,Math.cos(golden)*spread).addScaledVector(up,Math.sin(golden)*spread);
  // Evenly over the dome; a reversed order of bits keeps every partial average balanced.
  let bits=index,height=0,half=.5;while(bits>0){if(bits&1)height+=half;bits>>=1;half/=2;}height=.04+.96*height;const ring=Math.sqrt(1-height*height),angle=index*1.618034*Math.PI*2;
  this.sky.visible=true;this.sky.color.set(s.skyColor);this.sky.intensity=this.skyPower*2;this.sky.position.copy(center).add(new THREE.Vector3(Math.cos(angle)*ring,height,Math.sin(angle)*ring).multiplyScalar(this.reach*4.4));this.fill.color.setRGB(0,0,0);
  // One lamp after the other casts its shadow; together they give the light of all lamps.
  if(this.lampPlaces.length){const place=this.lampPlaces[index%this.lampPlaces.length]!,turn=index*2.399963,r=.035*Math.sqrt((index*.618034)%1);this.lamps.visible=false;this.lamp.visible=true;this.lamp.position.set(place.x+Math.cos(turn)*r,place.y,place.z+Math.sin(turn)*r);this.lamp.target.position.copy(this.lamp.position).y-=1;this.lamp.target.updateMatrixWorld();}
 }
 /** Slow devices leave out the single blades of grass while the view is moving. */
 lighten(on:boolean){for(const child of this.dressing?.group.children??[])if(child.userData.heavy)child.visible=!on;}
 rest(){if(!this.sky.visible)return;this.sky.visible=false;this.lamp.visible=false;this.lamps.visible=true;this.sun.position.copy(this.sunHome);this.fill.color.set(settings[this.current].skyColor);}
 private arrange(){
  const s=settings[this.current],light=library.lights.find(item=>item.id===this.current)!,box=this.box;
  this.renderer.toneMapping=THREE.NeutralToneMapping;this.renderer.toneMappingExposure=s.exposure;this.sun.color.set(s.color);this.sun.intensity=s.sun;this.scene.environmentIntensity=s.environment/Math.max(.4,light.meanLuminance);this.skyPower=s.environment*Math.PI*(1-OPEN_SKY)*s.sky;this.fill.color.set(s.skyColor);this.fill.groundColor.set(s.groundColor).multiplyScalar(s.bounce);this.fill.intensity=this.skyPower;
  const direction=new THREE.Vector3(...s.offset).applyAxisAngle(new THREE.Vector3(0,1,0),this.facing).normalize(),turn=Math.atan2(light.sun[0]!,light.sun[2]!)-Math.atan2(direction.x,direction.z);
  this.scene.environmentRotation.set(0,-turn,0);this.scene.backgroundRotation.set(0,-turn,0);
  const garden=this.current==='garden';
  this.scene.background=garden&&this.picture?this.picture:this.backdrop;
  for(const child of[...this.group.children]){disposeObject(child,this.stones());this.group.remove(child);}
  if(box.isEmpty())return;const center=box.getCenter(new THREE.Vector3()),radius=Math.max(.2,box.getSize(new THREE.Vector3()).length()/2);
  // The hedge around a grave needs its shadows as well, otherwise its far end looks flat.
  const reach=garden&&this.memorial&&this.furnish?Math.max(radius*1.9,5):radius*1.9;this.reach=Math.max(radius,reach/1.9);
  this.sun.position.copy(center).addScaledVector(direction,this.reach*4.4);this.sunHome.copy(this.sun.position);this.sun.target.position.copy(center);this.sun.target.updateMatrixWorld();this.sky.target.position.copy(center);this.sky.target.updateMatrixWorld();
  const frustum=this.sun.shadow.camera;frustum.left=frustum.bottom=-reach;frustum.right=frustum.top=reach;frustum.near=radius*.1;frustum.far=this.reach*10;frustum.updateProjectionMatrix();this.sun.shadow.normalBias=Math.min(.02,radius*.0025);const wide=this.sky.shadow.camera;wide.left=wide.bottom=-reach;wide.right=wide.top=reach;wide.near=radius*.1;wide.far=this.reach*10;wide.updateProjectionMatrix();this.sky.shadow.normalBias=Math.min(.03,radius*.005);
  // Foundations of a grave lie below the ground; everything else stands on its lowest point.
  const y=(this.memorial&&box.min.y<0&&box.max.y>0?0:box.min.y)-.0008,size=Math.max(2.5,radius*(garden?7:4.2));this.groundLevel=y;
  if(garden){
   const lawn=library.grounds.find(g=>g.id==='lawn')!,repeat=1000/lawn.tileMm*2*size,material=new THREE.MeshStandardMaterial({map:this.stones().texture(lawn.files.color.path,repeat,true),normalMap:this.stones().texture(lawn.files.normal.path,repeat,false),alphaMap:gradient([[0,'#fff'],[.45,'#fff'],[.98,'#000']],true),transparent:true,roughness:1,color:0x8fa878,envMapIntensity:.7});
   material.userData.sharedMaps=true;const ground=new THREE.Mesh(new THREE.CircleGeometry(size,96),material);ground.rotation.x=-Math.PI/2;ground.position.set(center.x,y,center.z);ground.receiveShadow=true;ground.renderOrder=-2;ground.userData.ground=true;this.group.add(ground);
  }else{
   const floor=new THREE.Mesh(new THREE.CircleGeometry(size,72),new THREE.MeshBasicMaterial({map:gradient([[0,'rgba(206,209,205,.95)'],[.4,'rgba(214,217,213,.6)'],[1,'rgba(226,229,226,0)']],true),transparent:true,depthWrite:false,toneMapped:false}));floor.rotation.x=-Math.PI/2;floor.position.set(center.x,y-.002,center.z);floor.renderOrder=-2;floor.userData.ground=true;
   const span=box.getSize(new THREE.Vector3()),shadow=this.room?contactShade(span.x,span.z,Math.min(span.x,span.z)*.3):new THREE.Mesh(new THREE.PlaneGeometry(radius*9,radius*9),new THREE.ShadowMaterial({opacity:s.shadow,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.set(center.x,y,center.z);shadow.receiveShadow=!this.room;shadow.renderOrder=-1;shadow.userData.ground=true;this.group.add(floor,shadow);
  }
 }
 dispose(){this.sequence++;for(const child of[...this.group.children])disposeObject(child,this.stones());this.dressing?.dispose();this.lamp.shadow.map?.dispose();this.scene.remove(this.lamps,this.lamp,this.lamp.target,this.group,this.sun,this.sun.target,this.fill,this.sky,this.sky.target);this.scene.background=null;this.scene.environment=null;this.backdrop.dispose();this.environment?.dispose();this.fallback.dispose();this.pmrem.dispose();this.sun.shadow.map?.dispose();this.sky.shadow.map?.dispose();}
}
