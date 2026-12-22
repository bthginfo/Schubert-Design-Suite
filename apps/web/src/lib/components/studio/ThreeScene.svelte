<script lang="ts">
  import { onMount,untrack } from 'svelte';
  import { T,useThrelte } from '@threlte/core';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
  import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
  import type { Contour,DesignSnapshot,Point3 } from '@schubert/contracts';
  import { sampleRing,measureValue,worldMatrix,surfaceMatrix,worldPoint,toRenderer,roomContour,hasAssetUsage,wallCoreMesh,wallLayerMeshes,layerSlices,contourParts,withThroughCutouts,stoneDepthSlices,hostMachining,miterCut } from '@schubert/geometry';
  import{stoneAppearance}from'./stone-appearance.ts';
  import{inscriptionPlane,inscriptionViewDirection}from'./lettering-3d.ts';
  import{letteringLayout,loadPlanningFont}from'./lettering-layout.ts';
  import'./planning-fonts.css';
  import{clipSolid}from'./clip-solid.ts';
  import {fitPerspectiveBounds} from './camera-fit.ts';
  import {isWallSurface} from './wall-visibility.ts';
  import {openingFittings} from './opening-fittings.ts';
  import type{CameraCommand}from'./camera-navigation.ts';
  let {snapshot,showWalls=true,resetKey=0,materials=[],assets=[],glyphs=[],cameraCommand=null,onzoomchange=()=>{},onselect=()=>{},onletteringstate=()=>{},letteringRetryKey=0,captureKey=0,selectedIds=[],oncapture=()=>{}}:{selectedIds?:string[];snapshot:DesignSnapshot;showWalls?:boolean;resetKey?:number;materials?:any[];assets?:any[];glyphs?:any[];cameraCommand?:CameraCommand|null;onzoomchange?:(zoom:number)=>void;onselect?:(id:string)=>void;onletteringstate?:(states:Record<string,'loading'|'ready'|'unavailable'>)=>void;letteringRetryKey?:number;captureKey?:number;oncapture?:(image:Blob|null)=>void}=$props();
  const context=useThrelte(),{size}=context;let mounted=$state(false),controls:OrbitControls|undefined;
  const root=new THREE.Group(),camera=new THREE.PerspectiveCamera(38,1,.01,10000);
  let fitted=false,lastReset=-1,generation=0;const downloads=new Set<AbortController>();
  let fittedDistance=1,lastCommand:CameraCommand|null=null;
  let letteringStates:Record<string,'loading'|'ready'|'unavailable'>={};
  function letteringState(id:string,state:'loading'|'ready'|'unavailable'){letteringStates={...letteringStates,[id]:state};onletteringstate(letteringStates);}
  function cameraChanged(){if(controls)onzoomchange(fittedDistance/Math.max(.00001,camera.position.distanceTo(controls.target)));applyCutaway();context.invalidate();}
  /**
   * Looking into a room: walls between the viewer and the room turn translucent, so the floor and
   * the far walls stay visible from every side without switching walls off.
   */
  const sceneCenter=new THREE.Vector3();
  function applyCutaway(){
    if(!controls||snapshot.kind==='memorial')return;
    const view=camera.position.clone().sub(controls.target),steep=Math.abs(view.y)/Math.max(.00001,view.length())>.94;view.y=0;
    const flat=view.lengthSq()<1e-8||steep;if(!flat)view.normalize();
    for(const child of root.children){
      const center=child.userData.center as THREE.Vector3|undefined;if(!child.userData.wall||!center)continue;
      const outward=center.clone().sub(sceneCenter);outward.y=0;const faded=!flat&&outward.lengthSq()>1e-6&&outward.normalize().dot(view)>.3;
      if(child.userData.faded===faded)continue;child.userData.faded=faded;
      const object=child as THREE.Mesh|THREE.LineSegments,material=object.material as THREE.Material;
      const base=child.userData.baseOpacity??1,clear=object instanceof THREE.Mesh&&base<1;material.transparent=faded||base<1;material.opacity=faded?Math.min(base,object instanceof THREE.Mesh?.1:.18):base;material.depthWrite=!faded&&!clear;material.needsUpdate=true;
      if(object instanceof THREE.Mesh)object.castShadow=!faded&&!clear;
    }
  }
  function navigate(command:CameraCommand){
    if(!controls)return;
    const offset=camera.position.clone().sub(controls.target),distance=Math.max(.00001,offset.length());
    if(command.action==='inscription'){offset.copy(inscriptionViewDirection(snapshot)).setLength(distance);camera.position.copy(controls.target).add(offset);}
    else if(command.action.startsWith('pan_')){const step=distance*.08,right=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion),up=new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion),translation=command.action==='pan_left'?right.multiplyScalar(-step):command.action==='pan_right'?right.multiplyScalar(step):up.multiplyScalar(command.action==='pan_up'?step:-step);camera.position.add(translation);controls.target.add(translation);}
    else if(command.action==='zoom_in'||command.action==='zoom_out'){offset.setLength(THREE.MathUtils.clamp(distance*(command.action==='zoom_in'?.8:1.25),fittedDistance*.05,fittedDistance*20));camera.position.copy(controls.target).add(offset);}
    else if(command.action==='front'||command.action==='side'||command.action==='top'){offset.copy(command.action==='front'?new THREE.Vector3(0,0,1):command.action==='side'?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,.0001)).setLength(distance);camera.position.copy(controls.target).add(offset);}
    else{const spherical=new THREE.Spherical().setFromVector3(offset),step=Math.PI/12;spherical.theta+=command.action==='left'?step:command.action==='right'?-step:0;spherical.phi=THREE.MathUtils.clamp(spherical.phi+(command.action==='up'?-step:command.action==='down'?step:0),.015,Math.PI-.015);camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(spherical));}
    controls.update();if(['front','side','top','inscription'].includes(command.action))fitCamera();else cameraChanged();
  }
  const C=new THREE.Matrix4().set(1,0,0,0,0,0,1,0,0,-1,0,0,0,0,0,1);
  function sharedTexture(texture:THREE.Texture){for(const entry of structures.values())if(!(entry instanceof Promise)&&(entry.map===texture||entry.bump===texture))return true;return false;}
  function disposeObject(child:THREE.Object3D){child.traverse(object=>{const o=object as THREE.Mesh;if(o.geometry)o.geometry.dispose();if(o.material){for(const material of Array.isArray(o.material)?o.material:[o.material]){for(const value of Object.values(material))if(value instanceof THREE.Texture&&!sharedTexture(value))value.dispose();material.dispose();}}});}
  function dispose(){generation++;for(const controller of downloads)controller.abort();downloads.clear();for(const child of [...root.children]){disposeObject(child);root.remove(child);}}
  function sourceAxis(value:string){const n=value.startsWith('-')?-1:1;return value.endsWith('X')?new THREE.Vector3(n,0,0):value.endsWith('Y')?new THREE.Vector3(0,n,0):new THREE.Vector3(0,0,n);}
  async function loadOriginal(element:Extract<DesignSnapshot['elements'][number],{kind:'catalog_object'}>,placeholder:THREE.Object3D[],sequence:number){
    const asset=assets.find(a=>a.id===element.assetVersionId);if(!asset||!hasAssetUsage(asset,'internal_consultation')||!asset.geometry_verified||asset.accuracy!=='verified_original'||asset.validation_report?.format!=='glb2'||asset.source_handedness!=='right_handed')return;
    const controller=new AbortController();downloads.add(controller);
    try{const response=await fetch(`/api/v1/documents/${asset.document_id}/download?version=${asset.document_version_id}`,{signal:controller.signal});if(!response.ok)throw new Error('Private Originaldatei ist nicht verfügbar.');const bytes=await response.arrayBuffer();const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(b=>b.toString(16).padStart(2,'0')).join('');if(digest!==asset.content_hash)throw new Error('Originaldatei hat einen abweichenden Inhalt.');
      const gltf=await new GLTFLoader().parseAsync(bytes,'');if(sequence!==generation){disposeObject(gltf.scene);return;}
      const up=sourceAxis(asset.source_up_axis),forward=sourceAxis(asset.source_forward_axis),right=new THREE.Vector3().crossVectors(forward,up),factor=asset.source_unit==='mm'?.001:1;
      const basis=new THREE.Matrix4().set(right.x*factor,right.y*factor,right.z*factor,0,forward.x*factor,forward.y*factor,forward.z*factor,0,up.x*factor,up.y*factor,up.z*factor,0,0,0,0,1),group=new THREE.Group();group.matrixAutoUpdate=false;group.matrix.copy(C).multiply(matrixFor(element.id)).multiply(basis);group.userData.elementId=element.id;gltf.scene.traverse(object=>{if(object instanceof THREE.Mesh){object.castShadow=true;object.receiveShadow=true;}});group.add(gltf.scene);root.add(group);for(const item of placeholder){root.remove(item);disposeObject(item);}updateStage();fitCamera();context.invalidate();
    }catch(error){if(!controller.signal.aborted)console.warn('Das geprüfte Originalmodell konnte nicht geladen werden; die gekennzeichnete Hülle bleibt sichtbar.');}finally{downloads.delete(controller);}
  }
  function shapeFor(contour:Contour){return contourParts(contour).map(part=>{const shape=new THREE.Shape(sampleRing(part.outer).map(p=>new THREE.Vector2(Number(p.xMm)/1000,Number(p.yMm)/1000)));for(const hole of part.holes)shape.holes.push(new THREE.Path(sampleRing(hole).map(p=>new THREE.Vector2(Number(p.xMm)/1000,Number(p.yMm)/1000))));return shape;});}
  /** Local x along the wall, y vertical, z from the left to the right wall face. */
  function wallMatrix(wall:Extract<DesignSnapshot['elements'][number],{kind:'wall'}>){
    const thickness=measureValue(snapshot,wall.coreThicknessMeasureId),nodes=[wall.startNodeId,wall.endNodeId];if(thickness===null||!nodes.every(id=>snapshot.elements.some(n=>n.id===id&&n.kind==='node')))return null;
    const [p,q]=nodes.map(id=>worldPoint(snapshot,id)),dx=Number(q.xMm)-Number(p.xMm),dy=Number(q.yMm)-Number(p.yMm),length=Math.hypot(dx,dy);if(!length)return null;
    const ux=dx/length,uy=dy/length,t=Number(thickness)/2000;
    return new THREE.Matrix4().set(ux,0,uy,Number(p.xMm)/1000-uy*t,uy,0,-ux,Number(p.yMm)/1000+ux*t,0,1,0,Number(p.zMm)/1000,0,0,0,1);
  }
  function matrixFor(id:string){const m=surfaceMatrix(snapshot,id);return new THREE.Matrix4().set(m[0],m[1],m[2],m[3]/1000,m[4],m[5],m[6],m[7]/1000,m[8],m[9],m[10],m[11]/1000,0,0,0,1);}
  /**
   * The photographed stone only contributes its structure. It is reduced to brightness around its
   * own mean, so the rendered stone keeps exactly the colour the plan views show for the material.
   * Prepared once per photograph and reused: editing a measure must not decode images again.
   */
  const STRUCTURE_LEVEL=.8;
  type Structure={map:THREE.Texture;bump:THREE.Texture};
  const structures=new Map<string,Structure|Promise<Structure|null>>();
  function structureTexture(image:HTMLImageElement,perMetre:number):Structure|null{
    const side=Math.min(1024,image.naturalWidth||image.width||1024),canvas=document.createElement('canvas');canvas.width=canvas.height=side;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return null;
    ctx.drawImage(image,0,0,side,side);const pixels=ctx.getImageData(0,0,side,side),data=pixels.data;let sum=0;
    for(let i=0;i<data.length;i+=4)sum+=data[i]*.2126+data[i+1]*.7152+data[i+2]*.0722;
    const mean=Math.max(1,sum/(data.length/4));
    for(let i=0;i<data.length;i+=4){const light=(data[i]*.2126+data[i+1]*.7152+data[i+2]*.0722)/mean,value=Math.max(0,Math.min(255,255*STRUCTURE_LEVEL*(1+.8*(light-1))));data[i]=data[i+1]=data[i+2]=value;}
    ctx.putImageData(pixels,0,0);
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
    const bump=new THREE.CanvasTexture(canvas);
    for(const texture of [map,bump]){texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(perMetre,perMetre);texture.anisotropy=Math.min(8,context.renderer.capabilities.getMaxAnisotropy());}
    return{map,bump};
  }
  function structureFor(path:string){
    let entry=structures.get(path);
    if(!entry){
      entry=new THREE.ImageLoader().loadAsync(path).then(image=>structureTexture(image,/Granite/.test(path)?4.4:1.6)).catch(()=>null).then(ready=>{if(ready&&mounted)structures.set(path,ready);else{structures.delete(path);ready?.map.dispose();ready?.bump.dispose();}return ready;});
      structures.set(path,entry);
    }
    return entry;
  }
  function applyStructure(material:THREE.MeshPhysicalMaterial,structure:Structure,color:string,roughness:number){
    material.map=structure.map;material.color.set(color).multiplyScalar(1/STRUCTURE_LEVEL);
    material.color.r=Math.min(1,material.color.r);material.color.g=Math.min(1,material.color.g);material.color.b=Math.min(1,material.color.b);
    // Honed and split faces show a trace of relief; a polished face is plane.
    if(roughness>=.5){material.bumpMap=structure.bump;material.bumpScale=1.4;}
    material.needsUpdate=true;
  }
  function addGeometry(geometry:THREE.BufferGeometry,matrix:THREE.Matrix4,color:number,wire=false,materialId?:string,options:{edges?:boolean}={}){
    geometry.applyMatrix4(matrix).applyMatrix4(C);geometry.computeVertexNormals();
    const source=materials.find(m=>m.id===materialId);let material:THREE.MeshStandardMaterial;
    if(source){
      const appearance=stoneAppearance(source),polished=appearance.roughness<.5;
      // Polished stone reflects the studio softly; honed and split surfaces stay matt.
      const stone=new THREE.MeshPhysicalMaterial({color:appearance.color,roughness:polished?.22:appearance.roughness,metalness:0,clearcoat:polished?.35:0,clearcoatRoughness:.12,envMapIntensity:polished?.8:.45,side:THREE.DoubleSide});
      material=stone;
      if(appearance.path){
        const structure=structureFor(appearance.path);
        if(structure instanceof Promise){const sequence=generation;void structure.then(ready=>{if(!ready||sequence!==generation||!mounted)return;applyStructure(stone,ready,appearance.color,appearance.roughness);context.invalidate();});}
        else applyStructure(stone,structure,appearance.color,appearance.roughness);
      }
    }else material=new THREE.MeshStandardMaterial({color,roughness:wire?.7:.85,metalness:0,envMapIntensity:.45,side:THREE.DoubleSide,transparent:wire,opacity:wire ? .3 : 1,depthWrite:!wire});
    const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=!wire;mesh.receiveShadow=!wire;root.add(mesh);
    if(options.edges!==false){const edge=new THREE.LineSegments(new THREE.EdgesGeometry(geometry,20),new THREE.LineBasicMaterial({color:wire?0x617d70:0x3c443f,transparent:true,opacity:wire?.9:source?.28:.42}));root.add(edge);}
  }
  /** A fine chamfer catches the light like a worked stone edge; the outer dimensions stay exact. */
  function stoneSolid(contour:Contour,bottomMm:number,topMm:number,chamfer:boolean){
    const depth=(topMm-bottomMm)/1000,bevel=chamfer?Math.min(.002,depth/8):0;
    if(bevel<=0){const plain=new THREE.ExtrudeGeometry(shapeFor(contour),{depth,bevelEnabled:false,curveSegments:32});plain.translate(0,0,bottomMm/1000);return plain;}
    const solid=new THREE.ExtrudeGeometry(shapeFor(contour),{depth:depth-2*bevel,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelOffset:-bevel,bevelSegments:2,curveSegments:32});solid.translate(0,0,bottomMm/1000+bevel);return solid;
  }
  async function addLettering(element:Extract<DesignSnapshot['elements'][number],{kind:'inscription'}>,sequence:number){
    try{await loadPlanningFont(element.previewFontKey,letteringRetryKey>0);if(sequence!==generation||!mounted)return;
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)throw Error('Zeichenfläche für die Schrift ist nicht verfügbar.');
      const font=letteringLayout(snapshot,element).font,layout=letteringLayout(snapshot,element,(text,size)=>{ctx.font=`400 ${size}px "${font.family}"`;return ctx.measureText(text).width;}),padding=Math.max(3,layout.fontSize*.06),width=layout.width+padding*2,height=layout.height+padding*2,density=Math.min(3,4096/width,4096/height);
      canvas.width=Math.max(1,Math.ceil(width*density));canvas.height=Math.max(1,Math.ceil(height*density));ctx.scale(density,density);ctx.font=`400 ${layout.fontSize}px "${font.family}"`;ctx.textBaseline='alphabetic';ctx.textAlign=layout.anchor==='middle'?'center':layout.anchor as CanvasTextAlign;ctx.fillStyle=layout.color;
      ctx.translate(padding-layout.left,padding+layout.top);ctx.scale(layout.scale,1);
      // Raised letters: a soft shadow on the stone and a thin lit edge, so they read as applied metal and not as print.
      const relief=Math.max(.5,layout.fontSize*.022);
      ctx.save();ctx.shadowColor='rgba(12,14,13,.55)';ctx.shadowBlur=relief*2.4*density;ctx.shadowOffsetX=relief*1.1*density;ctx.shadowOffsetY=relief*1.4*density;for(const row of layout.rows)ctx.fillText(row.text,0,-row.baseline);ctx.restore();
      const edge=new THREE.Color(layout.color);ctx.fillStyle='#'+edge.clone().lerp(new THREE.Color('#0d0f0e'),.45).getHexString();for(const row of layout.rows)ctx.fillText(row.text,relief*.45,-row.baseline+relief*.45);
      ctx.fillStyle='#'+edge.clone().lerp(new THREE.Color('#ffffff'),.5).getHexString();for(const row of layout.rows)ctx.fillText(row.text,-relief*.3,-row.baseline-relief*.3);
      ctx.fillStyle=layout.color;for(const row of layout.rows)ctx.fillText(row.text,0,-row.baseline);
      const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
      const geometry=new THREE.PlaneGeometry(width/1000,height/1000),matrix=inscriptionPlane(snapshot,element).multiply(new THREE.Matrix4().makeTranslation((layout.left+layout.width/2)/1000,(layout.top-layout.bottom)/2000,0));
      geometry.applyMatrix4(matrix).applyMatrix4(C);const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({map:texture,transparent:true,side:THREE.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,toneMapped:false,alphaTest:.01}));mesh.userData.lettering=true;mesh.userData.elementId=element.id;root.add(mesh);letteringState(element.id,'ready');context.invalidate();
    }catch{if(sequence===generation){letteringState(element.id,'unavailable');console.warn('Entwurfsschrift ist derzeit nicht verfügbar. Die Inschrift bleibt gespeichert.');}}
  }
  function rebuild(){dispose();letteringStates=Object.fromEntries(snapshot.elements.filter(e=>e.kind==='inscription'&&e.phase!=='demolition').map(e=>[e.id,'loading']));onletteringstate(letteringStates);
    for(const e of snapshot.elements.filter(e=>e.phase!=='demolition')){
      const firstChild=root.children.length;
      if(e.kind==='stone_piece'){
        const {slices}=stoneDepthSlices(snapshot,e),miters=hostMachining(snapshot,e.id).filter(f=>f.machiningType==='miter');
        if(!slices.length)addGeometry(new THREE.ShapeGeometry(shapeFor(e.finishedContour)),matrixFor(e.id),0xc9c4b8,false,e.materialSpecVersionId);
        // Only an unmachined, single-slice stone gets the chamfer; machined depths and mitres keep exact faces.
        const chamfer=slices.length===1&&!miters.length;
        for(const slice of slices){let geometry:THREE.BufferGeometry=stoneSolid(slice.contour,Number(slice.bottomMm),Number(slice.topMm),chamfer);for(const feature of miters)if(feature.miter){const next=clipSolid(geometry,miterCut(snapshot,e,feature.miter.edgeIndex,feature.miter.angleDeg,feature.face).keepPlane);geometry.dispose();geometry=next;}addGeometry(geometry,matrixFor(e.id),e.purpose==='memorial'?0xb7b4aa:0xc9c4b8,false,e.materialSpecVersionId,{edges:!chamfer});}
      }
      if(e.kind==='wall'){
        const a=snapshot.elements.find(n=>n.id===e.startNodeId),b=snapshot.elements.find(n=>n.id===e.endNodeId),height=measureValue(snapshot,e.heightMeasureId),thickness=measureValue(snapshot,e.coreThicknessMeasureId);
        if(a?.kind!=='node'||b?.kind!=='node'||height===null||thickness===null)continue;
        const mesh=wallCoreMesh(snapshot,e.id);if(!mesh)continue;const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(mesh.verticesMm.flatMap(p=>p.map(v=>Number(v)/1000)),3));geometry.setIndex(mesh.faces.flatMap(f=>Array.from({length:f.length-2},(_,i)=>[f[0],f[i+1],f[i+2]]).flat()));geometry.computeVertexNormals();
        const matrix=wallMatrix(e);if(!matrix)continue;
        addGeometry(geometry,matrix,0xe1e2dc);
        for(const layer of wallLayerMeshes(snapshot,e.id)){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(layer.mesh.verticesMm.flatMap(p=>p.map(v=>Number(v)/1000)),3));g.setIndex(layer.mesh.faces.flatMap(f=>Array.from({length:f.length-2},(_,i)=>[f[0],f[i+1],f[i+2]]).flat()));addGeometry(g,matrix,0xd3d3cc);}
      }
      if(e.kind==='opening'){
        const wall=snapshot.elements.find(n=>n.id===e.wallId),matrix=wall?.kind==='wall'?wallMatrix(wall):null;
        if(matrix)for(const part of openingFittings(snapshot,e)){
          const [x,y,z]=part.center.map(v=>v/1000),geometry=new THREE.BoxGeometry(...part.size.map(v=>v/1000) as [number,number,number]);geometry.translate(x,y,z);
          if(part.turn)geometry.applyMatrix4(new THREE.Matrix4().makeTranslation(part.turn.x/1000,0,part.turn.z/1000).multiply(new THREE.Matrix4().makeRotationY(part.turn.angle)).multiply(new THREE.Matrix4().makeTranslation(-part.turn.x/1000,0,-part.turn.z/1000)));
          addGeometry(geometry,matrix,part.role==='glass'?0xb9d3d6:part.role==='leaf'?0xf4f3ee:0xfbfaf6,part.role==='glass');
        }
      }
      if(e.kind==='room'){const contour=roomContour(snapshot,e.id),slices=layerSlices(snapshot,e);if(contour){if(!slices.layers.length){const geometry=new THREE.ShapeGeometry(shapeFor(contour));const level=measureValue(snapshot,e.finishedFloorLevelMeasureId);if(level!==null)addGeometry(geometry,new THREE.Matrix4().makeTranslation(0,0,Number(level)/1000),0xd8d5cc,false,e.floorLayers[0]?.materialSpecVersionId);else geometry.dispose();}for(const layer of slices.layers){const geometry=new THREE.ExtrudeGeometry(shapeFor(contour),{depth:(Number(layer.topMm)-Number(layer.bottomMm))/1000,bevelEnabled:false});addGeometry(geometry,new THREE.Matrix4().makeTranslation(0,0,Number(layer.bottomMm)/1000),0xd8d5cc,false,layer.materialSpecVersionId);}}}
      if(e.kind==='catalog_object'){const h=measureValue(snapshot,e.heightMeasureId??null),index=root.children.length;addGeometry(h!==null?new THREE.ExtrudeGeometry(shapeFor(e.footprint),{depth:Number(h)/1000,bevelEnabled:false}):new THREE.ShapeGeometry(shapeFor(e.footprint)),matrixFor(e.id),0x315c4c,true);if(e.assetVersionId)void loadOriginal(e,root.children.slice(index),generation);}
      if(e.kind==='surface'){const slices=layerSlices(snapshot,e),color=e.surfaceType==='shower'?0xaebfb3:0xd2cbbd;if(!slices.layers.length)addGeometry(new THREE.ShapeGeometry(shapeFor(e.contour)),matrixFor(e.id),color,false,e.layers.at(-1)?.materialSpecVersionId);for(const layer of slices.layers){const geometry=new THREE.ExtrudeGeometry(shapeFor(e.contour),{depth:(Number(layer.topMm)-Number(layer.bottomMm))/1000,bevelEnabled:false});geometry.translate(0,0,Number(layer.bottomMm)/1000);addGeometry(geometry,matrixFor(e.id),color,false,layer.materialSpecVersionId);}}
      if(e.kind==='inscription'&&e.renderingBasis==='shop_image_reference')void addLettering(e,generation);
      if(e.kind==='inscription'&&e.renderingBasis==='verified_contours'){
        const base=inscriptionPlane(snapshot,e);let rendered=0;
        for(const placement of e.glyphPlacements){const glyph=glyphs.find(g=>g.id===placement.glyphAssetVersionId),manifest=snapshot.assetManifest.find(a=>a.assetVersionId===placement.glyphAssetVersionId);if(!glyph||!hasAssetUsage(glyph,'internal_consultation')||!glyph.geometry_verified||!glyph.contour||manifest?.contentHash!==glyph.content_hash||glyph.text!==placement.codepointText)continue;
          const local=base.clone().multiply(new THREE.Matrix4().makeTranslation(Number(placement.uMm)/1000,Number(placement.vMm)/1000,0));addGeometry(new THREE.ShapeGeometry(shapeFor(glyph.contour)),local,0x77746c);rendered++;
        }
        letteringState(e.id,rendered===e.glyphPlacements.length&&rendered>0?'ready':'unavailable');
      }
      if(e.kind==='inscription'&&e.renderingBasis==='verified_3d')letteringState(e.id,'unavailable');
      if(e.kind==='clearance')addGeometry(new THREE.ShapeGeometry(shapeFor(e.contour)),matrixFor(e.id),0xb5ab76,true);
      for(const child of root.children.slice(firstChild)){child.userData.wall=isWallSurface(e);child.userData.elementId=e.id;}
    }
    const bounds=new THREE.Box3().setFromObject(root);if(!bounds.isEmpty())bounds.getCenter(sceneCenter);
    for(const child of root.children){const object=child as THREE.Mesh;if(!child.userData.wall||!object.geometry)continue;object.geometry.computeBoundingBox();child.userData.center=object.geometry.boundingBox!.getCenter(new THREE.Vector3());child.userData.faded=false;const material=object.material as THREE.Material;child.userData.baseOpacity=material.opacity;}
    untrack(applyWallVisibility);untrack(applySelection);
    updateStage();
    if(!fitted){fitCamera(true);fitted=true;}else untrack(applyCutaway);
    context.invalidate();
  }
  function applyWallVisibility(){for(const child of root.children)child.visible=!child.userData.wall||showWalls;context.invalidate();}
  /** The selected parts carry the same green outline as in the plan, visible through other bodies. */
  const highlight=new THREE.Group();
  function applySelection(){
    for(const child of [...highlight.children]){disposeObject(child);highlight.remove(child);}
    const chosen=new Set(selectedIds);
    if(chosen.size)root.traverse(object=>{
      if(!(object instanceof THREE.Mesh))return;let owner:THREE.Object3D|null=object;while(owner&&typeof owner.userData.elementId!=='string')owner=owner.parent;
      if(!owner||!chosen.has(owner.userData.elementId))return;
      const outline=new THREE.LineSegments(new THREE.EdgesGeometry(object.geometry,24),new THREE.LineBasicMaterial({color:0x1f7a55,transparent:true,opacity:.95,depthTest:false}));
      object.updateWorldMatrix(true,false);outline.matrixAutoUpdate=false;outline.matrix.copy(object.matrixWorld);outline.renderOrder=5;highlight.add(outline);
    });
    context.invalidate();
  }
  $effect(()=>{selectedIds;if(mounted)untrack(applySelection);});
  $effect(()=>{showWalls;if(mounted)applyWallVisibility();});
  function fitCamera(resetDirection=false){
    const box=new THREE.Box3().setFromObject(root);if(box.isEmpty()||!controls)return;
    const direction=resetDirection?(snapshot.kind==='memorial'?inscriptionViewDirection(snapshot):new THREE.Vector3(.62,1.05,.9)):camera.position.clone().sub(controls.target);
    camera.aspect=Math.max(1,size.current.width)/Math.max(1,size.current.height);
    fittedDistance=fitPerspectiveBounds(camera,box,direction);controls.target.copy(box.getCenter(new THREE.Vector3()));
    controls.minDistance=fittedDistance*.05;controls.maxDistance=fittedDistance*20;controls.update();cameraChanged();
  }
  $effect(()=>{const {width,height}=$size;if(mounted&&width>0&&height>0&&fitted)fitCamera();});
  const raycaster=new THREE.Raycaster();let pickStart:{x:number;y:number;id:number}|null=null;
  function pickDown(event:PointerEvent){pickStart=event.isPrimary&&event.button===0?{x:event.clientX,y:event.clientY,id:event.pointerId}:null;}
  function pickMove(event:PointerEvent){if(pickStart&&Math.hypot(event.clientX-pickStart.x,event.clientY-pickStart.y)>5)pickStart=null;}
  function pickCancel(){pickStart=null;}
  function pickUp(event:PointerEvent){const start=pickStart;pickStart=null;if(!start||start.id!==event.pointerId||!controls)return;const rect=context.renderer.domElement.getBoundingClientRect();raycaster.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1),camera);/* A translucent wall in front must not swallow the part behind it. */const hits=raycaster.intersectObjects(root.children.filter(child=>child.visible),true),isFaded=(object:THREE.Object3D|null):boolean=>!!object&&object!==root&&(!!object.userData.faded||isFaded(object.parent)),solid=hits.filter(hit=>!isFaded(hit.object));for(const hit of solid.some(item=>item.object instanceof THREE.Mesh)?solid:hits){if(!(hit.object instanceof THREE.Mesh))continue;let object:THREE.Object3D|null=hit.object;while(object&&object!==root){if(typeof object.userData.elementId==='string'){onselect(object.userData.elementId);return;}object=object.parent;}}}
  // Presentation stage: soft studio light with shadows, a quiet backdrop and a floor under memorials.
  const stage=new THREE.Group();let sun:THREE.DirectionalLight|undefined;
  function gradientTexture(stops:[number,string][],radial:boolean){
    const canvas=document.createElement('canvas');canvas.width=radial?512:4;canvas.height=512;const ctx=canvas.getContext('2d')!;
    const gradient=radial?ctx.createRadialGradient(256,256,0,256,256,256):ctx.createLinearGradient(0,0,0,512);for(const [offset,color] of stops)gradient.addColorStop(offset,color);
    ctx.fillStyle=gradient;ctx.fillRect(0,0,canvas.width,canvas.height);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
  }
  function updateStage(){
    for(const child of [...stage.children]){disposeObject(child);stage.remove(child);}
    const box=new THREE.Box3().setFromObject(root);if(box.isEmpty()||!sun)return;
    const center=box.getCenter(new THREE.Vector3()),radius=Math.max(.2,box.getSize(new THREE.Vector3()).length()/2),room=snapshot.kind!=='memorial';
    // Rooms are lit steeply from above so walls do not darken the floor they enclose.
    sun.position.copy(center).add(new THREE.Vector3(room?.35:.6,room?2.2:1.3,room?.45:.95).multiplyScalar(radius*2.6));sun.target.position.copy(center);sun.target.updateMatrixWorld();
    const frustum=sun.shadow.camera;frustum.left=frustum.bottom=-radius*1.8;frustum.right=frustum.top=radius*1.8;frustum.near=radius*.1;frustum.far=radius*9;frustum.updateProjectionMatrix();
    sun.shadow.normalBias=radius*.003;
    const y=box.min.y-(room?.004:.0006);
    const floor=new THREE.Mesh(new THREE.CircleGeometry(radius*4.2,72),new THREE.MeshBasicMaterial({map:gradientTexture([[0,'rgba(208,212,208,.95)'],[.4,'rgba(216,219,216,.6)'],[1,'rgba(228,231,228,0)']],true),transparent:true,depthWrite:false,toneMapped:false}));
    floor.rotation.x=-Math.PI/2;floor.position.set(center.x,y,center.z);floor.renderOrder=-2;
    const shadow=new THREE.Mesh(new THREE.PlaneGeometry(radius*9,radius*9),new THREE.ShadowMaterial({opacity:.3,depthWrite:false}));
    shadow.rotation.x=-Math.PI/2;shadow.position.set(center.x,y+.0003,center.z);shadow.receiveShadow=true;shadow.renderOrder=-1;
    stage.add(floor,shadow);
  }
  onMount(()=>{
    const canvas=context.renderer.domElement,renderer=context.renderer,scene=context.scene;
    canvas.addEventListener('pointerdown',pickDown);canvas.addEventListener('pointermove',pickMove);canvas.addEventListener('pointerup',pickUp);canvas.addEventListener('pointercancel',pickCancel);
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
    // Neutral tone mapping keeps the material colour recognisable; filmic curves grey it out.
    renderer.toneMapping=THREE.NeutralToneMapping;renderer.toneMappingExposure=1;
    const backdrop=gradientTexture([[0,'#f4f6f5'],[.55,'#eceeec'],[1,'#dfe2df']],false);scene.background=backdrop;
    const pmrem=new THREE.PMREMGenerator(renderer),studio=new RoomEnvironment(),environment=pmrem.fromScene(studio,.035).texture;scene.environment=environment;scene.environmentIntensity=.4;
    const room=snapshot.kind!=='memorial',ambient=new THREE.HemisphereLight(0xffffff,room?0xd9d9d4:0xb7b9b2,room?1.5:.6),fill=new THREE.DirectionalLight(0xe6eeff,room?.5:.35);fill.position.set(-4,3,-2);
    sun=new THREE.DirectionalLight(0xfffaf1,room?1.5:2.2);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0003;sun.shadow.radius=5;
    scene.add(root,highlight,stage,ambient,fill,sun,sun.target);
    controls=new OrbitControls(camera,canvas);controls.enableDamping=false;controls.maxPolarAngle=Math.PI*.497;controls.addEventListener('change',cameraChanged);mounted=true;
    return()=>{canvas.removeEventListener('pointerdown',pickDown);canvas.removeEventListener('pointermove',pickMove);canvas.removeEventListener('pointerup',pickUp);canvas.removeEventListener('pointercancel',pickCancel);mounted=false;dispose();for(const child of [...stage.children]){disposeObject(child);stage.remove(child);}controls?.dispose();for(const child of [...highlight.children])disposeObject(child);for(const entry of structures.values())if(!(entry instanceof Promise)){entry.map.dispose();entry.bump.dispose();}structures.clear();scene.remove(root,highlight,stage,ambient,fill,sun!,sun!.target);scene.background=null;scene.environment=null;backdrop.dispose();environment.dispose();pmrem.dispose();sun?.shadow.map?.dispose();sun=undefined;};
  });
  $effect(()=>{snapshot;assets;glyphs;materials;letteringRetryKey;if(mounted)rebuild();});
  $effect(()=>{const reset=resetKey;if(mounted&&reset!==lastReset){fitCamera(true);lastReset=reset;}});
  $effect(()=>{if(mounted&&cameraCommand&&cameraCommand!==lastCommand){lastCommand=cameraCommand;navigate(cameraCommand);}});
  // A still of exactly what is on screen: rendered and read in the same task, before the buffer is cleared.
  let lastCapture=0;
  $effect(()=>{const key=captureKey;if(!mounted||!key||key===lastCapture)return;lastCapture=key;context.renderer.render(context.scene,camera);context.renderer.domElement.toBlob(image=>oncapture(image),'image/png');});
</script>
<T is={camera} makeDefault/>
