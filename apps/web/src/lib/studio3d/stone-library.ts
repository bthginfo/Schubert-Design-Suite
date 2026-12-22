import * as THREE from 'three';
import {parseRamp,rampAverage,rampColor,surfaceFinish,type StoneLook,type SurfaceFinishKey} from '@schubert/contracts';
import library from './library.json' with {type:'json'};

/** Assets of the planning library: file, true size, source and licence of every map. */
export const stoneLibrary=library;
const structureOf=(id:string)=>library.structures.find(item=>item.id===id)??library.structures[0]!;
const reliefOf=(id:string)=>library.reliefs.find(item=>item.id===id)??null;

/** Colours after working the surface: rough faces scatter light and look paler than polished ones. */
export function finishedRamp(ramp:string,finish:SurfaceFinishKey){
 const amount=surfaceFinish(finish)?.lighten??0,stops=parseRamp(ramp);if(!amount)return stops;
 const mean=[0,1,2].map(k=>stops.reduce((sum,stop)=>sum+stop[1][k]!,0)/stops.length);
 return stops.map(([at,rgb])=>[at,rgb.map((value,k)=>{const softer=value+(mean[k]!-value)*amount*.8;return softer+(232-softer)*amount;})] as [number,[number,number,number]]);
}
const asHex=(rgb:number[])=>'#'+rgb.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('');
export type SlabPhoto={url:string;widthMm:number;heightMm:number};
export type StoneMaterialInput={look:StoneLook;finish:SurfaceFinishKey;photo?:SlabPhoto|null};

/**
 * Shared stone materials of one scene. Texture coordinates of all bodies are in
 * metres, so every structure keeps its natural size on small and large pieces.
 */
export class StoneLibrary{
 private readonly images=new Map<string,Promise<HTMLImageElement>>();
 private readonly materials=new Map<string,THREE.MeshPhysicalMaterial>();
 private readonly reliefs=new Map<string,THREE.Texture>();
 private readonly pending=new Set<Promise<unknown>>();
 private disposed=false;
 constructor(private readonly options:{anisotropy:number;side:number;onchange:()=>void}){}
 /** Resolves when all maps requested so far are ready. */
 async settled(){while(this.pending.size)await Promise.allSettled([...this.pending]);}
 private track(work:Promise<unknown>){const entry=work.catch(()=>{}).finally(()=>this.pending.delete(entry));this.pending.add(entry);}
 private image(path:string){let entry=this.images.get(path);if(!entry){entry=new THREE.ImageLoader().loadAsync(path);this.images.set(path,entry);entry.catch(()=>this.images.delete(path));}return entry;}
 private wrap(texture:THREE.Texture,perMetreX:number,perMetreY=perMetreX){texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(perMetreX,perMetreY);texture.anisotropy=this.options.anisotropy;texture.userData.mimeType='image/jpeg';return texture;}
 private relief(id:string):THREE.Texture|null{
  const found=reliefOf(id);if(!found)return null;let texture=this.reliefs.get(id);
  if(!texture){const created=texture=this.wrap(new THREE.Texture(),1000/found.tileMm);this.reliefs.set(id,created);
   this.track(this.image(found.path).then(image=>{if(this.disposed)return;created.image=image;created.needsUpdate=true;this.options.onchange();}));}
  return texture;
 }
 plain(color:string,options:{roughness?:number;metalness?:number;relief?:string;strength?:number}={}){
  const key=['plain',color,JSON.stringify(options)].join('|');let material=this.materials.get(key);
  if(!material){material=new THREE.MeshPhysicalMaterial({color,roughness:options.roughness??.85,metalness:options.metalness??0,side:THREE.DoubleSide});
   if(options.relief){material.normalMap=this.relief(options.relief);material.normalScale.setScalar(options.strength??.5);}this.materials.set(key,material);}
  return material;
 }
 stone(input:StoneMaterialInput):THREE.MeshPhysicalMaterial{
  const {look,finish,photo}=input,key=['stone',look.structure,look.scale,look.ramp,finish,photo?.url??''].join('|');let material=this.materials.get(key);if(material)return material;
  const surface=surfaceFinish(finish)!,stops=finishedRamp(look.ramp,finish),average=[0,1,2].map(k=>{let sum=0;for(let i=0;i<32;i++)sum+=rampColor(stops,(i+.5)/32)[k]!;return sum/32;});
  const created=material=new THREE.MeshPhysicalMaterial({color:asHex(average),roughness:surface.roughness,metalness:0,ior:surface.roughness<.2&&(average[0]!+average[1]!+average[2]!)<210?1.82:1.54,side:THREE.DoubleSide});
  if(surface.relief){created.normalMap=this.relief(surface.relief);const strength=['polished','satin','honed','sawn'].includes(finish)?.35:1;created.normalScale.set(strength,strength);}
  if(look.shimmer&&surface.group==='fine'){created.sheen=.35;created.sheenRoughness=.35;created.sheenColor=new THREE.Color(look.shimmer);}
  this.materials.set(key,created);
  const structure=structureOf(look.structure);
  this.track(photo?this.image(photo.url).then(image=>{
    if(this.disposed)return;const map=this.wrap(new THREE.Texture(image),1000/photo.widthMm,1000/photo.heightMm);map.wrapS=map.wrapT=THREE.MirroredRepeatWrapping;map.colorSpace=THREE.SRGBColorSpace;map.needsUpdate=true;this.apply(created,map);
   }):this.image(structure.path).then(image=>{
    if(this.disposed)return;const side=Math.min(this.options.side,image.naturalWidth||image.width),canvas=document.createElement('canvas');canvas.width=canvas.height=side;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return;ctx.drawImage(image,0,0,side,side);
    const pixels=ctx.getImageData(0,0,side,side),data=pixels.data,table=new Uint8ClampedArray(768);for(let i=0;i<256;i++)table.set(rampColor(stops,i/255),i*3);
    for(let i=0;i<data.length;i+=4){const at=data[i]!*3;data[i]=table[at]!;data[i+1]=table[at+1]!;data[i+2]=table[at+2]!;}
    ctx.putImageData(pixels,0,0);const map=this.wrap(new THREE.CanvasTexture(canvas),1000/(structure.tileMm*look.scale));map.colorSpace=THREE.SRGBColorSpace;this.apply(created,map);
   }));
  return created;
 }
 private apply(material:THREE.MeshPhysicalMaterial,map:THREE.Texture){material.map=map;material.color.set('#ffffff');material.needsUpdate=true;this.options.onchange();}
 texture(path:string,repeat:number,color:boolean){const texture=this.wrap(new THREE.Texture(),repeat);if(color)texture.colorSpace=THREE.SRGBColorSpace;this.track(this.image(path).then(image=>{if(this.disposed)return;texture.image=image;texture.needsUpdate=true;this.options.onchange();}));return texture;}
 owns(material:THREE.Material){for(const own of this.materials.values())if(own===material)return true;return false;}
 dispose(){this.disposed=true;for(const material of this.materials.values()){material.map?.dispose();material.dispose();}for(const texture of this.reliefs.values())texture.dispose();this.materials.clear();this.reliefs.clear();this.images.clear();}
}
export const lookColor=(look:StoneLook)=>rampAverage(look.ramp);
