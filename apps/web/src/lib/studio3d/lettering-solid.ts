import * as THREE from 'three';
import type {DesignSnapshot,InscriptionElement} from '@schubert/contracts';
import {letteringLayout,loadPlanningFont} from '../components/studio/lettering-layout.ts';
import {planningFont} from '../components/studio/planning-fonts.ts';

/** Lettering as real bodies (applied metal) or as a carved V-groove. Positions come from the shared 2D layout. */
type PlanningGlyph={advanceWidth:number;path:{commands:{command:string;args:number[]}[]}};
type FontFile={unitsPerEm:number;layout:(text:string)=>{glyphs:PlanningGlyph[];positions:{xAdvance:number;xOffset:number;yOffset:number}[];advanceWidth:number}};
const files=new Map<string,Promise<FontFile>>();
const GLYPH_LIMIT=700;
export function loadFontFile(key?:string,retry=false):Promise<FontFile>{
 const font=planningFont(key);let entry=files.get(font.key);
 if(!entry||retry){entry=(async()=>{const[{default:fontkit},response]=await Promise.all([import('@pdf-lib/fontkit') as Promise<any>,fetch(font.path)]);if(!response.ok)throw Error('Entwurfsschrift konnte nicht geladen werden.');
   const base=(fontkit.create??fontkit.default.create)(new Uint8Array(await response.arrayBuffer()));return base.variationAxes?.wght?base.getVariation({wght:400}):base;})();files.set(font.key,entry);entry.catch(()=>files.delete(font.key));}
 return entry;
}
export const letteringFinishOf=(element:InscriptionElement)=>element.previewFinish??(element.supplyForm==='engraved'?'paint':'metal');
export function glyphShapes(glyph:PlanningGlyph,scale:number):THREE.Shape[]{
 const path=new THREE.ShapePath();
 for(const{command,args:a}of glyph.path.commands)switch(command){case'moveTo':path.moveTo(a[0]!*scale,a[1]!*scale);break;case'lineTo':path.lineTo(a[0]!*scale,a[1]!*scale);break;case'quadraticCurveTo':path.quadraticCurveTo(a[0]!*scale,a[1]!*scale,a[2]!*scale,a[3]!*scale);break;case'bezierCurveTo':path.bezierCurveTo(a[0]!*scale,a[1]!*scale,a[2]!*scale,a[3]!*scale,a[4]!*scale,a[5]!*scale);break;}
 return path.subPaths.length?path.toShapes():[];
}
const luminance=(color:THREE.Color)=>color.r*.2126+color.g*.7152+color.b*.0722;
export function metalMaterial(color:string){
 const tone=new THREE.Color(color),dark=luminance(tone)<.02;
 // Dark patina and lacquer are hardly metallic to the eye; bronze, brass, steel and gold are.
 return new THREE.MeshPhysicalMaterial({color:tone,roughness:dark?.42:.36,metalness:dark?.3:.6,side:THREE.DoubleSide});
}
export type LetteringBody={geometry:THREE.BufferGeometry;material:THREE.MeshPhysicalMaterial};
/** Geometry in metres on the lettering plane: x to the right, y up, z out of the stone. */
export async function letteringSolid(snapshot:DesignSnapshot,element:InscriptionElement,retry:boolean):Promise<LetteringBody|null>{
 if(!element.exactText.trim())return null;if(letteringFinishOf(element)!=='metal'||element.exactText.length>GLYPH_LIMIT)return null;
 const file=await loadFontFile(element.previewFontKey,retry),width=(text:string,size:number)=>file.layout(text).advanceWidth*size/file.unitsPerEm,layout=letteringLayout(snapshot,element,width),scale=layout.fontSize/file.unitsPerEm;
 const capHeight=layout.fontSize*layout.font.capRatio,depth=Math.max(1.2,Math.min(9,capHeight*.11)),bevel=Math.min(.7,capHeight*.012),shapes:THREE.Shape[]=[];
 for(const row of layout.rows){const run=file.layout(row.text),start=layout.anchor==='middle'?-run.advanceWidth*scale/2:layout.anchor==='end'?-run.advanceWidth*scale:0;let x=start;
  run.glyphs.forEach((glyph,i)=>{const position=run.positions[i]!;for(const shape of glyphShapes(glyph,scale)){const move=(points:THREE.Vector2[])=>points.map(p=>new THREE.Vector2((p.x+x+position.xOffset*scale)*layout.scale,p.y+position.yOffset*scale+row.baseline));const divisions=Math.max(3,Math.min(8,Math.round(capHeight/8))),{shape:outline,holes}=shape.extractPoints(divisions),solid=new THREE.Shape(move(outline));solid.holes=holes.map(hole=>new THREE.Path(move(hole)));shapes.push(solid);}x+=position.xAdvance*scale;});}
 if(!shapes.length)return null;
 const geometry=new THREE.ExtrudeGeometry(shapes,{depth:Math.max(.2,depth-bevel),bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelOffset:-bevel,bevelSegments:2,curveSegments:4});geometry.scale(.001,.001,.001);
 return{geometry,material:metalMaterial(layout.color)};
}
/** Squared distance transform (Felzenszwalb and Huttenlocher), one line. */
function transformLine(f:Float32Array,n:number,out:Float32Array,v:Int32Array,z:Float32Array){
 let k=0;v[0]=0;z[0]=-Infinity;z[1]=Infinity;
 for(let q=1;q<n;q++){let s:number;do{const p=v[k]!;s=((f[q]!+q*q)-(f[p]!+p*p))/(2*q-2*p);}while(s<=z[k]!&&--k>=0);k++;v[k]=q;z[k]=s;z[k+1]=Infinity;}
 k=0;for(let q=0;q<n;q++){while(z[k+1]!<q)k++;const p=v[k]!;out[q]=(q-p)*(q-p)+f[p]!;}
}
function insideDistance(alpha:Uint8ClampedArray,w:number,h:number){
 const grid=new Float32Array(w*h),size=Math.max(w,h),f=new Float32Array(size),out=new Float32Array(size),v=new Int32Array(size),z=new Float32Array(size+1);
 for(let i=0;i<w*h;i++)grid[i]=alpha[i*4+3]!>127?1e9:0;
 for(let x=0;x<w;x++){for(let y=0;y<h;y++)f[y]=grid[y*w+x]!;transformLine(f,h,out,v,z);for(let y=0;y<h;y++)grid[y*w+x]=out[y]!;}
 for(let y=0;y<h;y++){transformLine(grid.subarray(y*w,(y+1)*w) as Float32Array,w,out,v,z);for(let x=0;x<w;x++)grid[y*w+x]=Math.sqrt(out[x]!);}
 return grid;
}
/** A flat decal whose normals follow the slopes of a V-cut, so light and shadow read as carved. */
export async function letteringDecal(snapshot:DesignSnapshot,element:InscriptionElement,stoneColor:string,retry:boolean):Promise<THREE.Mesh>{
 await loadPlanningFont(element.previewFontKey,retry);
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Zeichenfläche für die Schrift ist nicht verfügbar.');
 const font=letteringLayout(snapshot,element).font,layout=letteringLayout(snapshot,element,(text,size)=>{ctx.font=`400 ${size}px "${font.family}"`;return ctx.measureText(text).width;}),padding=Math.max(3,layout.fontSize*.06),width=layout.width+padding*2,height=layout.height+padding*2,density=Math.min(4,2400/width,2400/height);
 const w=canvas.width=Math.max(1,Math.ceil(width*density)),h=canvas.height=Math.max(1,Math.ceil(height*density));ctx.scale(density,density);ctx.font=`400 ${layout.fontSize}px "${font.family}"`;ctx.textBaseline='alphabetic';ctx.textAlign=layout.anchor==='middle'?'center':layout.anchor as CanvasTextAlign;ctx.fillStyle='#ffffff';
 ctx.translate(padding-layout.left,padding+layout.top);ctx.scale(layout.scale,1);for(const row of layout.rows)ctx.fillText(row.text,0,-row.baseline);
 const finish=letteringFinishOf(element),engraved=element.supplyForm==='engraved'||finish!=='metal',tone=new THREE.Color(finish==='gold_leaf'&&!element.previewColor?'#c9a34e':layout.color);
 if(finish==='natural')tone.set(stoneColor).multiplyScalar(.62);const srgb=tone.clone().convertLinearToSRGB(),image=ctx.getImageData(0,0,w,h),data=image.data;
 const normals=new ImageData(w,h),n=normals.data,distance=engraved?insideDistance(data,w,h):null,slope=.95;
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
  let nx=0,ny=0;if(distance&&data[i*4+3]!>0){const l=distance[i-(x>0?1:0)]!,r=distance[i+(x<w-1?1:0)]!,u=distance[i-(y>0?w:0)]!,d=distance[i+(y<h-1?w:0)]!;nx=(r-l)/2*slope;ny=-(d-u)/2*slope;}
  const length=Math.hypot(nx,ny,1);n[i*4]=(nx/length*.5+.5)*255;n[i*4+1]=(ny/length*.5+.5)*255;n[i*4+2]=(1/length*.5+.5)*255;n[i*4+3]=255;
  data[i*4]=srgb.r*255;data[i*4+1]=srgb.g*255;data[i*4+2]=srgb.b*255;
 }
 ctx.putImageData(image,0,0);const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
 const relief=document.createElement('canvas');relief.width=w;relief.height=h;relief.getContext('2d')!.putImageData(normals,0,0);const normalMap=new THREE.CanvasTexture(relief);normalMap.anisotropy=8;
 const material=new THREE.MeshPhysicalMaterial({map,normalMap,transparent:true,alphaTest:.02,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,roughness:finish==='gold_leaf'?.28:finish==='metal'?.35:.62,metalness:finish==='gold_leaf'||finish==='metal'?.9:0});
 const geometry=new THREE.PlaneGeometry(width/1000,height/1000);geometry.translate((layout.left+layout.width/2)/1000,(layout.top-layout.bottom)/2000,0);
 return new THREE.Mesh(geometry,material);
}
