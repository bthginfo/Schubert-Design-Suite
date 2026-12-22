import * as THREE from 'three';
import {modelLoader} from './model-loader.ts';
import {ceilingFaces,ceilingHeightAt,contourPolygon,insetRing,measureValue,roomClearPoints,roomContour} from '@schubert/geometry';
import {detectObjectShape,type DesignSnapshot} from '@schubert/contracts';
import library from './library.json' with {type:'json'};
import {planMatrix,PLAN_TO_SCENE} from './build-plan.ts';
import type {StoneLibrary} from './stone-library.ts';

/**
 * Surroundings that make a plan look like a place: lawn, soil, planting, a gravel path and a hedge.
 * Nothing here belongs to the plan. It is left out of files, lists and measurements.
 */
type Point=[number,number];
type Variant={geometry:THREE.BufferGeometry;material:THREE.Material;height:number}[];
const plants=new Map<string,Promise<Variant[]>>();
/** Repeatable, so the same plan always gets the same planting. */
export function sequence(seed:number){let value=seed>>>0;return()=>{value=value+0x6d2b79f5>>>0;let t=value;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
function loadPlants(id:string):Promise<Variant[]>{
 let entry=plants.get(id);if(entry)return entry;
 entry=modelLoader().loadAsync(library.plants.find(p=>p.id===id)!.path).then(({scene})=>{
  scene.updateMatrixWorld(true);const variants:Variant[]=[];const potted=id==='potted';
  for(const node of scene.children.flatMap(child=>child.children.length&&!(child as THREE.Mesh).isMesh&&!potted?child.children:[child])){
   const parts:Variant=[],box=new THREE.Box3();
   node.traverse(object=>{const mesh=object as THREE.Mesh;if(!mesh.isMesh)return;const source=mesh.geometry,geometry=new THREE.BufferGeometry();
    // Compressed attributes are unpacked, because the light simulation needs plain numbers.
    for(const name of['position','normal','uv']){const a=source.getAttribute(name);if(!a)continue;const plain=new Float32Array(a.count*a.itemSize);for(let i=0;i<a.count;i++)for(let c=0;c<a.itemSize;c++)plain[i*a.itemSize+c]=a.getComponent(i,c);geometry.setAttribute(name,new THREE.BufferAttribute(plain,a.itemSize));}
    if(source.index)geometry.setIndex(source.index.clone());geometry.applyMatrix4(mesh.matrixWorld);geometry.computeBoundingBox();box.union(geometry.boundingBox!);
    const material=mesh.material as THREE.MeshStandardMaterial;if(!potted||material.transparent||material.alphaTest){material.transparent=false;material.alphaTest=.45;material.depthWrite=true;material.side=THREE.DoubleSide;}material.roughness=Math.max(material.roughness,.55);material.metalness=0;material.metalnessMap=null;material.vertexColors=false;parts.push({geometry,material,height:0});});
   if(!parts.length)continue;const center=box.getCenter(new THREE.Vector3());for(const part of parts){part.geometry.translate(-center.x,potted?-box.min.y:-Math.max(box.min.y,0),-center.z);part.height=box.max.y-Math.max(box.min.y,0);}variants.push(parts);
  }
  if(potted&&variants.length>1)return[variants.flat()];return variants;
 });
 plants.set(id,entry);entry.catch(()=>plants.delete(id));return entry;
}
const inside=(polygon:Point[],x:number,z:number)=>{let hit=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const a=polygon[i]!,b=polygon[j]!;if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;};
export type Obstacle={minX:number;maxX:number;minZ:number;maxZ:number};
const blocked=(obstacles:Obstacle[],x:number,z:number,gap:number)=>obstacles.some(o=>x>o.minX-gap&&x<o.maxX+gap&&z>o.minZ-gap&&z<o.maxZ+gap);
function tuft(){
 const random=sequence(11),position:number[]=[],normal:number[]=[],color:number[]=[],index:number[]=[];
 for(let blade=0;blade<11;blade++){
  const angle=random()*Math.PI*2,offset=Math.sqrt(random())*.03,x=Math.cos(angle)*offset,z=Math.sin(angle)*offset,turn=random()*Math.PI*2,width=.0009+random()*.0007,height=.55+random()*.45,lean=.2+random()*.75,dx=Math.cos(turn),dz=Math.sin(turn),base=position.length/3;
  for(const[t,w]of[[0,1],[.5,.85],[1,0]] as const){const bend=lean*t*t*.034,y=height*t*.03,shade=.2+.8*t;for(const side of w?[-1,1]:[0]){position.push(x-dz*width*w*side+dx*bend,y,z+dx*width*w*side+dz*bend);normal.push(dx*.25,.95,dz*.25);color.push(shade,shade,shade*.9);}}
  index.push(base,base+1,base+2,base+1,base+3,base+2,base+2,base+3,base+4);
 }
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(color,3));geometry.setIndex(index);return geometry;
}
function leaf(){
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,-.0085,.013,.003,0,.0145,0,.0085,.013,.003,0,.032,-.003],3));g.setIndex([0,2,1,0,3,2,1,2,4,2,3,4]);g.computeVertexNormals();return g;
}
function instanced(geometry:THREE.BufferGeometry,material:THREE.Material,placements:{matrix:THREE.Matrix4;color?:THREE.Color}[],shadow:boolean){
 const mesh=new THREE.InstancedMesh(geometry,material,placements.length);placements.forEach((p,i)=>{mesh.setMatrixAt(i,p.matrix);if(p.color)mesh.setColorAt(i,p.color);});mesh.castShadow=shadow;mesh.receiveShadow=true;mesh.computeBoundingSphere();return mesh;
}
const place=(x:number,y:number,z:number,turn:number,scale:number,tilt=0,stretch=1)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt,turn,0,'YXZ')),new THREE.Vector3(scale,scale*stretch,scale));
function flatShape(points:Point[]){const shape=new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,-z))),geometry=new THREE.ShapeGeometry(shape);geometry.rotateX(-Math.PI/2);const p=geometry.getAttribute('position'),uv=new Float32Array(p.count*2);for(let i=0;i<p.count;i++){uv[i*2]=p.getX(i);uv[i*2+1]=-p.getZ(i);}geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));return geometry;}
export type DressingContext={snapshot:DesignSnapshot;root:THREE.Group;library:StoneLibrary;box:THREE.Box3;facing:number;ground:number;small:boolean};
export type Dressing={group:THREE.Group;lamps:THREE.Vector3[];/** Planned wall lights: a soft glow around the shade beside the lamps overhead. */glows?:THREE.Vector3[];ready:Promise<void>;dispose:()=>void};

/** Beds: the area inside every grave border, in scene metres. */
function beds(snapshot:DesignSnapshot){
 const list:{inner:Point[];outer:Point[];top:number;height:number}[]=[];
 for(const e of snapshot.elements){if(e.kind!=='grave_border'||e.phase==='demolition')continue;const part=contourPolygon(e.contour)[0],width=Number(measureValue(snapshot,e.widthMeasureId)??0),height=Number(measureValue(snapshot,e.heightMeasureId)??0),ring=part&&width>0?insetRing(part.outer as Point[],width):null;if(!part||!ring)continue;
  const matrix=PLAN_TO_SCENE.clone().multiply(planMatrix(snapshot,e.id)),map=(points:Point[])=>points.map(([x,y])=>{const v=new THREE.Vector3(x/1000,y/1000,0).applyMatrix4(matrix);return[v.x,v.z] as Point;}),level=new THREE.Vector3(0,0,height/1000).applyMatrix4(matrix).y;
  list.push({inner:map(ring),outer:map(part.outer as Point[]),top:level,height:height/1000});}
 return list;
}
function footprints(root:THREE.Group,snapshot:DesignSnapshot):Obstacle[]{const borders=new Set(snapshot.elements.filter(e=>e.kind==='grave_border').map(e=>e.id));const box=new THREE.Box3();return root.children.filter(child=>child.visible&&!child.userData.ghost&&child.userData.role!=='lettering'&&!borders.has(child.userData.elementId)).map(child=>{box.setFromObject(child);return{minX:box.min.x,maxX:box.max.x,minZ:box.min.z,maxZ:box.max.z};});}
export function dressMemorial(context:DressingContext):Dressing{
 const{snapshot,root,box,facing,ground,small}=context,group=new THREE.Group(),random=sequence(20261222),owned:{dispose():void}[]=[],center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()),plots=beds(snapshot),obstacles=footprints(root,snapshot);
 let live=true;const own=<T extends {dispose():void}>(item:T)=>{owned.push(item);return item;},add=(object:THREE.Object3D)=>{object.userData.dressing=true;group.add(object);return object;};
 // Everything around the plan is laid out looking at the front of the memorial.
 const front=new THREE.Vector2(Math.sin(facing),Math.cos(facing)),right=new THREE.Vector2(front.y,-front.x),half=(axis:THREE.Vector2)=>(Math.abs(axis.x)*size.x+Math.abs(axis.y)*size.z)/2,toScene=(u:number,v:number):Point=>[center.x+right.x*u+front.x*v,center.z+right.y*u+front.y*v];
 const depth=half(front),width=half(right),pathStart=depth+.45,pathEnd=pathStart+1.5,back=-(depth+.95),reach=Math.max(3.6,width+2.9);
 const texture=(id:string,repeat:number)=>{const entry=library.grounds.find(g=>g.id===id)!,scale=1000/entry.tileMm*repeat;return{map:context.library.texture(entry.files.color.path,scale,true),normalMap:context.library.texture(entry.files.normal.path,scale,false)};};
 const material=(options:THREE.MeshStandardMaterialParameters)=>{const m=own(new THREE.MeshStandardMaterial(options));m.userData.sharedMaps=true;return m;};
 // Gravel path in front, as between rows of graves.
 const gravel=new THREE.Mesh(own(flatShape([toScene(-9,pathStart),toScene(9,pathStart),toScene(9,pathEnd),toScene(-9,pathEnd)])),material({...texture('gravel',2.3),roughness:1,color:0xe9e4da}));gravel.position.y=ground+.004;gravel.receiveShadow=true;add(gravel);
 // Lawn made of real blades; the picture below only closes the gaps.
 const lawn:{matrix:THREE.Matrix4;color:THREE.Color}[]=[],count=small?22000:84000,shade=new THREE.Color();
 for(let i=0;i<count;i++){
  const close=random()<.4,u=close?(random()*2-1)*Math.min(reach,width+1.1):(random()*2-1)*(reach+.4),v=close?back+(pathStart-back)*random():back-.2+(pathEnd+1.7-back)*random();if(v>pathStart-.015+random()*.02&&v<pathEnd+.015-random()*.02)continue;const[x,z]=toScene(u,v);
  if(plots.some(p=>inside(p.outer,x,z))||blocked(obstacles,x,z,.004))continue;const dry=random();
  lawn.push({matrix:place(x,ground,z,random()*Math.PI*2,.8+random()*.55,0,.75+random()*.6),color:shade.clone().setHSL(.25+random()*.035-(dry>.95?.06:0),dry>.95?.4:.56+random()*.16,.11+random()*.08)});
 }
 const blades=instanced(own(tuft()),material({vertexColors:true,side:THREE.DoubleSide,roughness:.85}),lawn,false);blades.userData.heavy=true;add(blades);
 // Clipped hedge behind and beside the grave.
 const leaves:{matrix:THREE.Matrix4;color:THREE.Color}[]=[],hedgeHeight=1.32,hedgeDepth=.62,core=material({color:0x16240f,roughness:1}),quaternion=new THREE.Quaternion(),up=new THREE.Vector3(0,1,0),scale=new THREE.Vector3();
 const hedge=(from:Point,to:Point,density:number)=>{const a=new THREE.Vector2(...from),b=new THREE.Vector2(...to),along=b.clone().sub(a),length=along.length();along.normalize();const out=new THREE.Vector2(-along.y,along.x),middle=a.clone().add(b).multiplyScalar(.5);if(out.dot(new THREE.Vector2(center.x,center.z).sub(middle))<0)out.negate();
  const body=new THREE.Mesh(own(new THREE.BoxGeometry(length,hedgeHeight-.03,hedgeDepth-.13)),core);body.position.set(middle.x-out.x*hedgeDepth/2,ground+hedgeHeight/2-.015,middle.y-out.y*hedgeDepth/2);body.rotation.y=-Math.atan2(along.y,along.x);body.castShadow=body.receiveShadow=true;add(body);
  const total=Math.round(length*density*1.1);for(let i=0;i<total;i++){const deep=random()<.36,top=!deep&&random()<.4,s=random()*length,h=top?hedgeHeight-.055+random()*.06:random()*(hedgeHeight+.03),d=top?random()*hedgeDepth:0,bump=deep?-.028:(Math.sin(s*3.1)+Math.sin(s*7.7+h*5))*.012+random()*.055-.015,direction=(top?new THREE.Vector3(0,1,0):new THREE.Vector3(out.x,.25,out.y)).add(new THREE.Vector3(random()-.5,random()-.35,random()-.5).multiplyScalar(1.5)).normalize();
   quaternion.setFromUnitVectors(up,direction);quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(up,random()*6.28));const g=deep?1.5:.7+random()*.65;scale.set(g,g,g);
   leaves.push({matrix:new THREE.Matrix4().compose(new THREE.Vector3(a.x+along.x*s-out.x*(d-(top?0:bump)),ground+h+(top?bump:0),a.y+along.y*s-out.y*(d-(top?0:bump))),quaternion,scale),color:new THREE.Color().setHSL(.245+random()*.055,.45+random()*.18,deep?.045:.075+random()*random()*.17+(top?.035:0))});}};
 const density=small?2800:7600;hedge(toScene(-reach,back),toScene(reach,back),density);hedge(toScene(-reach,back),toScene(-reach,pathStart-.3),density*.55);hedge(toScene(reach,back),toScene(reach,pathStart-.3),density*.55);
 add(instanced(own(leaf()),material({side:THREE.DoubleSide,roughness:.42}),leaves,true));
 // Grave soil and planting. Lamps and vases standing on the ground stay visible: the soil never rises above their base.
 const products=new Set(snapshot.elements.filter(e=>e.kind==='catalog_object'&&e.phase!=='demolition').map(e=>e.id)),bases=new Map<string,THREE.Box3>();for(const child of root.children){const id=child.userData.elementId as string;if(products.has(id))bases.set(id,(bases.get(id)??new THREE.Box3()).union(new THREE.Box3().setFromObject(child)));}
 const levelOf=(plot:{inner:Point[];top:number;height:number})=>Math.max(ground+.01,Math.min(plot.top-Math.min(.05,plot.height*.4),...[...bases.values()].filter(b=>inside(plot.inner,(b.min.x+b.max.x)/2,(b.min.z+b.max.z)/2)&&b.min.y<plot.top).map(b=>b.min.y+.003)));
 for(const plot of plots){
  const level=levelOf(plot),soil=new THREE.Mesh(own(flatShape(plot.inner)),material({...texture('soil',1),roughness:1,color:0x7d756c}));soil.position.y=level;soil.receiveShadow=true;add(soil);
 }
 const plant=async()=>{
  if(!plots.length)return;const[cover,flowers,ferns,blooms]=await Promise.all(['groundcover','gazania','fern','periwinkle'].map(loadPlants));if(!live)return;
  const put=(variants:Variant[],spots:{x:number;y:number;z:number;scale:number;color?:THREE.Color}[],pick:(i:number)=>number)=>{const groups=new Map<number,{matrix:THREE.Matrix4;color?:THREE.Color}[]>();spots.forEach((s,i)=>{const key=pick(i)%variants.length,list=groups.get(key)??[];list.push({matrix:place(s.x,s.y,s.z,random()*6.28,s.scale,(random()-.5)*.24),color:s.color});groups.set(key,list);});for(const[key,list]of groups)for(const part of variants[key]!)add(instanced(part.geometry,part.material,list,true));};
  for(const plot of plots){
   const level=levelOf(plot),xs=plot.inner.map(p=>p[0]),zs=plot.inner.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs),area=(maxX-minX)*(maxZ-minZ);
   const free=(x:number,z:number,gap:number)=>inside(plot.inner,x,z)&&[[gap,0],[-gap,0],[0,gap],[0,-gap]].every(([a,b])=>inside(plot.inner,x+a!,z+b!))&&!blocked(obstacles,x,z,gap);
   const along=(x:number,z:number)=>(x-center.x)*front.x+(z-center.z)*front.y,frontEdge=Math.max(...plot.inner.map(p=>along(...p))),backEdge=Math.min(...plot.inner.map(p=>along(...p))),length=frontEdge-backEdge;
   const spread=(amount:number,gap:number,own:number,test:(part:number)=>boolean,size:()=>number,tint?:()=>THREE.Color)=>{const spots:{x:number;y:number;z:number;scale:number;color?:THREE.Color}[]=[];for(let t=0;t<amount*14&&spots.length<amount;t++){const x=minX+random()*(maxX-minX),z=minZ+random()*(maxZ-minZ);if(!free(x,z,gap)||!test((along(x,z)-backEdge)/length)||spots.some(s=>(s.x-x)**2+(s.z-z)**2<own*own))continue;spots.push({x,y:level-.004,z,scale:size(),color:tint?.()});}return spots;};
   const tint=()=>new THREE.Color().setHSL(.27,.1,.72+random()*.26);
   put(cover!,spread(Math.min(small?900:2000,Math.round(area*1500)),.022,.014,part=>part<.7,()=>.6+random()*.5,tint),i=>i);
   put(flowers!,spread(Math.round(area*26),.075,.105,part=>part>=.7,()=>.62+random()*.22),i=>4+i%4);
   put(cover!,spread(Math.round(area*110),.03,.03,part=>part>=.68,()=>.45+random()*.3,tint),i=>i);
   put(ferns!,spread(Math.max(1,Math.round(area*1.6)),.13,.42,part=>part<.34,()=>.36+random()*.14),i=>i);
   put(blooms!,spread(Math.round(area*16),.06,.13,part=>part<.68,()=>.3+random()*.16),i=>i);
  }
 };
 const ready=plant().catch(()=>{/* Without plants the bed stays plain soil. */});
 return{group,lamps:[],ready,dispose(){live=false;for(const child of group.children)(child as THREE.InstancedMesh).dispose?.();for(const item of owned)item.dispose();group.clear();}};
}
/** A potted plant in the freest corner of a room; nothing that could be mistaken for a planned product. */
export function dressRoom(context:DressingContext):Dressing{
 const{snapshot,root,ground}=context,group=new THREE.Group();let live=true;
 const nodes=snapshot.elements.filter(e=>e.kind==='node').map(n=>[Number((n as any).point.xMm)/1000,-Number((n as any).point.yMm)/1000] as Point);
 // White ceiling for the view from inside. Light passes it from above, so the room stays as bright as with lamps.
 const owned:{dispose():void}[]=[],lamps:THREE.Vector3[]=[];
 // Planned ceiling lights give the light; only a room without any gets neutral recessed lamps.
 for(const e of snapshot.elements){if(e.kind!=='catalog_object'||e.phase==='demolition'||(e.displayShape??detectObjectShape(e.label).key)!=='ceiling_light')continue;const b=new THREE.Box3();for(const child of root.children)if(child.userData.elementId===e.id)b.expandByObject(child);if(b.isEmpty()||lamps.length>8)continue;const at=b.getCenter(new THREE.Vector3());lamps.push(at.setY(b.min.y-.004));}
 const planned=lamps.length>0,glows:THREE.Vector3[]=[],middle=nodes.reduce((sum,n)=>[sum[0]+n[0]/nodes.length,sum[1]+n[1]/nodes.length] as Point,[0,0] as Point);
 for(const e of snapshot.elements){if(e.kind!=='catalog_object'||e.phase==='demolition'||glows.length>5||(e.displayShape??detectObjectShape(e.label).key)!=='wall_light')continue;const b=new THREE.Box3();for(const child of root.children)if(child.userData.elementId===e.id)b.expandByObject(child);if(b.isEmpty())continue;const at=b.getCenter(new THREE.Vector3()),into=new THREE.Vector3(middle[0]-at.x,0,middle[1]-at.z).normalize();glows.push(at.addScaledVector(into,.12));}
 for(const e of snapshot.elements){if(e.kind!=='room'||e.phase==='demolition')continue;const contour=roomContour(snapshot,e.id);if(!contour)continue;const heights=e.boundary.map(b=>snapshot.elements.find(w=>w.id===b.wallId)).map(w=>w?.kind==='wall'?Number(measureValue(snapshot,w.heightMeasureId)??0):0),height=Math.min(...heights.filter(h=>h>0));if(!Number.isFinite(height))continue;
  const slopes=ceilingFaces(snapshot,e.id),sloped=slopes.some(face=>face.plane),heightAt=sloped?ceilingHeightAt(snapshot,e.id):null;
  // Under a roof every slope is its own face, so the light breaks at the edges as it does in the room.
  if(heightAt)for(const face of slopes)for(const polygon of face.polygons){const shape=flatShape(polygon.map(([x,y])=>[x/1000,-y/1000])),at=shape.getAttribute('position');for(let i=0;i<at.count;i++)at.setY(i,heightAt(at.getX(i)*1000,-at.getZ(i)*1000)/1000-.002);shape.computeVertexNormals();const look=new THREE.MeshStandardMaterial({color:0xf6f4ef,roughness:.95,side:THREE.BackSide}),mesh=new THREE.Mesh(shape,look);mesh.userData.ceiling=true;owned.push(shape,look);group.add(mesh);}
  const outline=contourPolygon(contour)[0];if(!outline)continue;if(!heightAt){const geometry=flatShape((outline.outer as Point[]).map(([x,y])=>[x/1000,-y/1000])),material=new THREE.MeshStandardMaterial({color:0xf6f4ef,roughness:.95,side:THREE.BackSide}),ceiling=new THREE.Mesh(geometry,material);ceiling.position.y=height/1000-.002;ceiling.userData.ceiling=true;owned.push(geometry,material);group.add(ceiling);}
  if(planned)continue;
  // Recessed lamps in an even grid, half a metre away from the walls.
  const ring=(outline.outer as Point[]).map(([x,y])=>[x/1000,-y/1000] as Point),xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]),x0=Math.min(...xs)+.62,x1=Math.max(...xs)-.62,z0=Math.min(...zs)+.62,z1=Math.max(...zs)-.62,nx=Math.max(1,Math.min(3,Math.round((x1-x0)/1.25)+1)),nz=Math.max(1,Math.min(3,Math.round((z1-z0)/1.25)+1));
  const disc=new THREE.CircleGeometry(.038,28),trim=new THREE.RingGeometry(.038,.05,28),glow=new THREE.MeshStandardMaterial({color:0x000000,emissive:0xfff1dc,emissiveIntensity:7}),metal=new THREE.MeshStandardMaterial({color:0xe8e8e6,roughness:.4});owned.push(disc,trim,glow,metal);
  for(let i=0;i<nx;i++)for(let k=0;k<nz&&lamps.length<9;k++){const x=nx>1?x0+(x1-x0)*i/(nx-1):(x0+x1)/2,z=nz>1?z0+(z1-z0)*k/(nz-1):(z0+z1)/2;if(!inside(ring,x,z)||heightAt&&heightAt(x*1000,-z*1000)<height-1)continue;lamps.push(new THREE.Vector3(x,height/1000-.012,z));for(const[geometry,look]of[[disc,glow],[trim,metal]] as const){const mesh=new THREE.Mesh(geometry,look);mesh.rotation.x=Math.PI/2;mesh.position.set(x,height/1000-.004,z);mesh.userData.ceiling=true;group.add(mesh);}}}
 const ready=(async()=>{
  if(nodes.length<3)return;const box=new THREE.Box3(),taken=root.children.filter(child=>!child.userData.wall&&child.userData.elementId).map(child=>box.setFromObject(child).clone()).filter(b=>b.max.y-b.min.y>.05),cx=nodes.reduce((s,n)=>s+n[0],0)/nodes.length,cz=nodes.reduce((s,n)=>s+n[1],0)/nodes.length;
  // Only corners that point into a room: where an L-shaped room steps back, the pot would stand in the wall.
  const spots=snapshot.elements.flatMap(e=>{const points=e.kind==='room'?roomClearPoints(snapshot,e.id):null;return points?.flatMap((p,i)=>{const at=(q:typeof p)=>[Number(q.xMm)/1000,Number(q.yMm)/1000] as Point,[x,y]=at(p),leg=(q:Point):Point=>{const l=Math.hypot(q[0]-x,q[1]-y)||1;return[(q[0]-x)/l,(q[1]-y)/l];},a=leg(at(points.at(i-1)!)),b=leg(at(points[(i+1)%points.length]!));return b[0]*a[1]-b[1]*a[0]>.5?[[x+(a[0]+b[0])*.36,-(y+(a[1]+b[1])*.36)] as Point]:[];})??[];});
  let best:{x:number;z:number;gap:number}|null=null;for(const[x,z]of spots.length?spots:nodes.map(([x0,z0])=>[x0+Math.sign(cx-x0)*.42,z0+Math.sign(cz-z0)*.42] as Point)){const gap=Math.min(9,...taken.map(b=>Math.hypot(Math.max(b.min.x-x,0,x-b.max.x),Math.max(b.min.z-z,0,z-b.max.z))));if(!best||gap>best.gap)best={x,z,gap};}
  if(!best||best.gap<.34)return;const variants=await loadPlants('potted');if(!live)return;const plant=new THREE.Group();for(const part of variants[0]!){const mesh=new THREE.Mesh(part.geometry,part.material);mesh.castShadow=mesh.receiveShadow=true;plant.add(mesh);}plant.position.set(best.x,Math.max(ground,0)+floorTop(root,best.x,best.z),best.z);plant.scale.setScalar(1.15);plant.rotation.y=1.1;plant.userData.dressing=true;group.add(plant);
 })().catch(()=>{/* Optional decoration only. */});
 return{group,lamps,glows,ready,dispose(){live=false;for(const item of owned)item.dispose();group.clear();}};
}
function floorTop(root:THREE.Group,x:number,z:number){const hit=new THREE.Raycaster(new THREE.Vector3(x,1.2,z),new THREE.Vector3(0,-1,0)).intersectObjects(root.children.filter(c=>!c.userData.wall),true)[0];return hit?Math.max(0,hit.point.y):0;}
