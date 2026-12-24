<script lang="ts">
  import { onMount,untrack } from 'svelte';
  import { T,useTask,useThrelte } from '@threlte/core';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import {Reflector} from 'three/addons/objects/Reflector.js';
  import {modelLoader} from '#lib/studio3d/model-loader.ts';
  import {detectObjectShape,type DesignSnapshot,type PhotoDirection} from '@schubert/contracts';
  import {slopeClearance, hasAssetUsage } from '@schubert/geometry';
  import {buildPlan,disposeObject as disposeWith,planMatrix,PLAN_TO_SCENE} from '#lib/studio3d/build-plan.ts';
  import {StoneLibrary,type SlabPhoto} from '#lib/studio3d/stone-library.ts';
  import type {SceneHandle} from '#lib/studio3d/photo.ts';
  import {StillRenderer} from '#lib/studio3d/still.ts';
  import {Stage,defaultSurrounding,type Surrounding} from '#lib/studio3d/stage.ts';
  import {cutAway,markWalls,restoreWall} from '#lib/studio3d/cutaway.ts';
  import{inscriptionViewDirection}from'./lettering-3d.ts';
  import'./planning-fonts.css';
  import type {Subject} from '#lib/studio3d/shot.ts';
  import {balancePerspective,fitPerspectiveBounds} from './camera-fit.ts';
  import {FLIGHT_MS,applyPose,between,eased,flatCamera,poseOf,shiftPicture,type FlatPose,type Pose,type SceneInsets} from '#lib/studio3d/flight.ts';
  import {plainMood} from '#lib/studio3d/stage.ts';
  import type{CameraCommand}from'./camera-navigation.ts';
  let {snapshot,showWalls=true,resetKey=0,materials=[],assets=[],glyphs=[],cameraCommand=null,onzoomchange=()=>{},onselect=()=>{},onletteringstate=()=>{},letteringRetryKey=0,selectedIds=[],surrounding=undefined,light='day',furnish=true,slabPhoto=undefined,insets=null,entry=null,onentered=()=>{},onscene=()=>{},tour=false,swaying=false}:{/** Presenting: the camera travels from one view to the next. */tour?:boolean;/** The view sways slowly to both sides until somebody touches it. */swaying?:boolean;/** Time of day for the light of the scene. */light?:PhotoDirection['light'];/** Covered strips of the picture. */insets?:SceneInsets|null;/** Where the plan was drawn before; the scene opens from there. */entry?:FlatPose|null;/** The first picture stands, so the drawing may go. */onentered?:()=>void;surrounding?:Surrounding;furnish?:boolean;slabPhoto?:(material:any)=>SlabPhoto|null;onscene?:(handle:SceneHandle|null)=>void;selectedIds?:string[];snapshot:DesignSnapshot;showWalls?:boolean;resetKey?:number;materials?:any[];assets?:any[];glyphs?:any[];cameraCommand?:CameraCommand|null;onzoomchange?:(zoom:number)=>void;onselect?:(id:string)=>void;onletteringstate?:(states:Record<string,'loading'|'ready'|'unavailable'>)=>void;letteringRetryKey?:number;}=$props();
  const context=useThrelte(),{size}=context;let mounted=$state(false),controls:OrbitControls|undefined;
  let root=new THREE.Group();const camera=new THREE.PerspectiveCamera(38,1,.01,10000);
  /** Something visible changed: show it at once, then let the resting picture refine itself. */
  let still:StillRenderer|undefined,moved=true,lastFrame=0,slowFrames=0;
  function touch(){moved=true;context.invalidate();}
  let paused=false;
  /**
   * While textures, light and lettering still arrive one by one, every arrival asks for a new frame. Slow
   * computers would spend the whole start on them, so they are gathered; turning the view is always drawn at once.
   */
  let arriving=true,urgent=false,nextArrival=0,arrivalTimer:ReturnType<typeof setTimeout>|undefined;
  const ready=async()=>{await stage?.settled;await stage?.dressingReady;await planReady;await library?.settled();};
  async function gatherArrivals(){await Promise.race([ready().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,12000))]);clearTimeout(arrivalTimer);arriving=false;if(mounted)touch();}
  const lens=()=>stage?.current==='garden'&&snapshot.kind==='memorial'&&controls?{radius:camera.position.distanceTo(controls.target)*.0022,focus:camera.position.distanceTo(controls.target)}:null;
  context.autoRender.set(false);
  useTask(()=>{
    if(!still||!mounted||paused)return;const canvas=context.renderer.domElement;if(!canvas.width||!canvas.height)return;
    if(arriving&&!urgent){const wait=nextArrival-performance.now();if(nextArrival<0){nextArrival=performance.now()+1500;clearTimeout(arrivalTimer);arrivalTimer=setTimeout(touch,1500);return;}if(wait>0)return;nextArrival=-1;}urgent=false;
    const moving=moved,now=performance.now();moved=false;if(moving&&lastFrame&&now-lastFrame<900)slowFrames=THREE.MathUtils.clamp(slowFrames+(now-lastFrame>75?1:-.25),0,8);lastFrame=moving?now:0;stage?.lighten(moving&&slowFrames>=4);
    if(still.draw(camera,canvas.width,canvas.height,{moving,total:stage?.small?40:72,budgetMs:3600,lens:lens()}))context.invalidate();
  },{stage:context.renderStage,autoInvalidate:false});
  let fitted=false,lastReset=-1,generation=0;const downloads=new Set<AbortController>();
  let fittedDistance=1,lastCommand:CameraCommand|null=null;
  let letteringStates:Record<string,'loading'|'ready'|'unavailable'>={};
  function letteringState(id:string,state:'loading'|'ready'|'unavailable'){letteringStates={...letteringStates,[id]:state};onletteringstate(letteringStates);}
  /** One movement between plan and room. While it runs nobody can turn the view. */
  let flight=0,flying=false;
  function fly(from:Pose,to:Pose,milliseconds=FLIGHT_MS):Promise<void>{
    const own=++flight,began=performance.now();flying=true;if(controls)controls.enabled=false;
    return new Promise(resolve=>{let last=began,slow=0;const step=(now:number)=>{
      if(own!==flight||!mounted||!controls){if(own===flight)flying=false;resolve();return;}
      // A computer that cannot follow lands at once instead of stuttering.
      slow=now-last>140?slow+1:slow;last=now;const t=slow>1?1:Math.min(1,Math.max(0,now-began)/milliseconds);
      applyPose(camera,between(from,to,eased(t)));shift();urgent=true;touch();
      if(t<1)requestAnimationFrame(step);else{flying=false;controls.target.copy(to.target);controls.enabled=true;resolve();}
    };requestAnimationFrame(step);});
  }
  const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Opens the room from the drawing that was there a moment ago. */
  async function enterFrom(pose:FlatPose){
    const home=poseOf(camera,controls!.target),start=flatCamera(pose,planBox.isEmpty()?new THREE.Box3().setFromObject(root):planBox);
    const prompt=!calm()&&await Promise.race([ready().then(()=>true,()=>false),new Promise<boolean>(resolve=>setTimeout(()=>resolve(false),420))]);if(!mounted)return;
    if(!prompt){onentered();return;}
    applyPose(camera,start);shift();urgent=true;touch();
    // The drawing leaves once the same view stands behind it.
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));if(!mounted)return;onentered();await fly(start,home);if(mounted)cameraChanged();
  }
  /** Back to the drawing: the room closes to the place where the plan appears. */
  async function leaveTo(pose:FlatPose){if(!mounted||!controls||calm())return;for(const child of root.children)restoreWall(child);await fly(poseOf(camera,controls.target),flatCamera(pose,planBox),420);}
  const shift=()=>shiftPicture(camera,Math.max(1,size.current.width),Math.max(1,size.current.height),insets??{left:0,right:0,bottom:0});
  function cameraChanged(){if(controls)onzoomchange(fittedDistance/Math.max(.00001,camera.position.distanceTo(controls.target)));applyCutaway();urgent=true;touch();}
  const planBox=new THREE.Box3();
  /** Ceiling above a place under a slope, in scene metres. Everywhere else the box of the plan is the limit. */
  const slopedCeilings=$derived(snapshot.elements.flatMap(e=>e.kind==='room'&&e.ceilingSlopes?.length?[slopeClearance(snapshot,e.id)]:[]).filter(room=>room!==null));
  function ceilingAt(place:THREE.Vector3){for(const room of slopedCeilings){const height=room.at(place.x*1000,-place.z*1000);if(height!==null)return(room.baseZ+height)/1000;}return Infinity;}
  function applyCutaway(eye=camera.position,target=controls?.target){
    if(!target||snapshot.kind==='memorial')return;cutAway(root,{eye,target,planBox,ceilingAt});
  }
  /** Standing in the room at eye height, looking across its longest free line. */
  function standingPlace(){
    if(planBox.isEmpty())return null;const size=planBox.getSize(new THREE.Vector3()),center=planBox.getCenter(new THREE.Vector3()),eye=planBox.min.y+Math.min(1.55,size.y*.72);
    const solids=root.children.filter(child=>child.visible&&!child.userData.ghost),ray=new THREE.Raycaster(),middle=new THREE.Vector3(center.x,eye,center.z);let best:{position:THREE.Vector3;score:number}|null=null;
    for(const sx of[-1,1])for(const sz of[-1,1]){const position=new THREE.Vector3(center.x+sx*(size.x/2-.42),eye,center.z+sz*(size.z/2-.42));
      // Under a slope the viewer steps forward until the head is free.
      for(let step=0;step<40&&ceilingAt(position)<eye+.18;step++)position.lerp(middle,.06);
      const toward=new THREE.Vector3(center.x,eye-.35,center.z).sub(position),distance=toward.length();ray.set(position,toward.normalize());ray.far=distance*2;
      const blocked=ray.intersectObjects(solids,true)[0]?.distance??distance*2;let seen=0;for(const child of solids){if(child.userData.wall||!child.userData.elementId)continue;const middle=new THREE.Box3().setFromObject(child).getCenter(new THREE.Vector3()).sub(position).normalize();if(middle.dot(toward)>.62)seen++;}
      const score=Math.min(blocked,distance*1.4)*3+seen;if(!best||score>best.score)best={position,score};}
    return{position:best!.position,target:new THREE.Vector3(center.x,eye-.32,center.z),fov:66};
  }
  function standInside(){
    const place=standingPlace();if(!controls||!place)return;camera.position.copy(place.position);controls.minDistance=.05;controls.target.copy(place.target);camera.fov=place.fov;camera.near=.02;camera.updateProjectionMatrix();controls.update();cameraChanged();
  }
  /** What the photo settings refer to: the whole plan, and the part worth a close look. */
  function photoSubject():Subject{
    const boxOf=(ids:Set<string>)=>{const box=new THREE.Box3();for(const child of root.children)if(ids.has(child.userData.elementId))box.expandByObject(child);return box.isEmpty()?null:box;},live=snapshot.elements.filter(e=>e.phase!=='demolition');let detail:THREE.Box3|null;
    if(snapshot.kind==='memorial'){const letters=live.filter(e=>e.kind==='inscription');detail=boxOf(new Set(letters.map(e=>e.id)));const stone=boxOf(new Set(letters.map(e=>e.kind==='inscription'?e.surfaceElementId:'')));
      // From just below the lettering to the top of the stone, in its full width.
      if(detail&&stone){const low=Math.max(stone.min.y,detail.min.y-(stone.max.y-stone.min.y)*.08);detail.union(stone).min.y=low;}}
    else{const tops=live.filter(e=>e.kind==='stone_piece'&&e.purpose==='countertop').map(e=>e.id),fallback=live.filter(e=>e.kind==='catalog_object').map(e=>e.id).slice(0,1);detail=boxOf(new Set(tops.length?tops:fallback));
      // The mirror and tap above and the cabinet below belong to the washplace.
      if(detail){const near=detail.clone().expandByVector(new THREE.Vector3(.15,1.3,.15));for(const element of live){if(element.kind!=='catalog_object')continue;const box=boxOf(new Set([element.id]));if(box&&near.containsPoint(box.getCenter(new THREE.Vector3())))detail.union(box);}}}
    const front=snapshot.kind==='memorial'?inscriptionViewDirection(snapshot):null,box=new THREE.Box3().setFromObject(root);return{kind:snapshot.kind==='memorial'?'memorial':'room_plan',box:snapshot.kind==='memorial'?box:planBox.clone(),detail,front,ceiling:ceilingAt,target:controls?.target.clone()??box.getCenter(new THREE.Vector3()),ground:Math.max(box.min.y,snapshot.kind==='memorial'?0:-Infinity),standing:standingPlace};
  }
  function navigate(command:CameraCommand){
    if(!controls)return;if(command.action==='inside'){standInside();return;}if(command.action==='overview'){fitCamera(true);return;}
    // Close to the part worth it: the lettering up to the top of the stone, a little from the side so its depth shows.
    if(command.action==='detail'){
      const {detail,front}=photoSubject();if(!detail)return;const extent=detail.getSize(new THREE.Vector3()),middle=detail.getCenter(new THREE.Vector3()),lens=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),direction=(front??new THREE.Vector3(0,0,1)).clone().applyAxisAngle(new THREE.Vector3(0,1,0),.34);direction.y+=.1;
      const distance=Math.max(extent.y,Math.hypot(extent.x,extent.z)/Math.max(.2,camera.aspect))*.6/lens;controls.target.copy(middle);camera.position.copy(middle).addScaledVector(direction.normalize(),distance);controls.update();cameraChanged();return;
    }
    const offset=camera.position.clone().sub(controls.target),distance=Math.max(.00001,offset.length());
    if(command.action==='inscription'){offset.copy(inscriptionViewDirection(snapshot)).setLength(distance);camera.position.copy(controls.target).add(offset);}
    else if(command.action.startsWith('pan_')){const step=distance*.08,right=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion),up=new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion),translation=command.action==='pan_left'?right.multiplyScalar(-step):command.action==='pan_right'?right.multiplyScalar(step):up.multiplyScalar(command.action==='pan_up'?step:-step);camera.position.add(translation);controls.target.add(translation);}
    else if(command.action==='zoom_in'||command.action==='zoom_out'){offset.setLength(THREE.MathUtils.clamp(distance*(command.action==='zoom_in'?.8:1.25),fittedDistance*.05,fittedDistance*20));camera.position.copy(controls.target).add(offset);}
    else if(command.action==='front'||command.action==='side'||command.action==='top'){offset.copy(command.action==='front'?new THREE.Vector3(0,0,1):command.action==='side'?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,.0001)).setLength(distance);camera.position.copy(controls.target).add(offset);}
    else{const spherical=new THREE.Spherical().setFromVector3(offset),step=Math.PI/12;spherical.theta+=command.action==='left'?step:command.action==='right'?-step:0;spherical.phi=THREE.MathUtils.clamp(spherical.phi+(command.action==='up'?-step:command.action==='down'?step:0),.015,Math.PI-.015);camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(spherical));}
    controls.update();if(['front','side','top','inscription'].includes(command.action))fitCamera();else cameraChanged();
  }
  const disposeObject=(child:THREE.Object3D)=>disposeWith(child,library);
  function dispose(){generation++;for(const controller of downloads)controller.abort();downloads.clear();for(const child of root.children)restoreWall(child);disposeObject(root);root.removeFromParent();root=new THREE.Group();}
  function sourceAxis(value:string){const n=value.startsWith('-')?-1:1;return value.endsWith('X')?new THREE.Vector3(n,0,0):value.endsWith('Y')?new THREE.Vector3(0,n,0):new THREE.Vector3(0,0,n);}
  async function loadOriginal(element:Extract<DesignSnapshot['elements'][number],{kind:'catalog_object'}>,placeholder:THREE.Object3D[],sequence:number){
    const asset=assets.find(a=>a.id===element.assetVersionId);if(!asset||!hasAssetUsage(asset,'internal_consultation')||!asset.geometry_verified||asset.accuracy!=='verified_original'||asset.validation_report?.format!=='glb2'||asset.source_handedness!=='right_handed')return;
    const controller=new AbortController();downloads.add(controller);
    try{const response=await fetch(`/api/v1/documents/${asset.document_id}/download?version=${asset.document_version_id}`,{signal:controller.signal});if(!response.ok)throw new Error('Private Originaldatei ist nicht verfügbar.');const bytes=await response.arrayBuffer();const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(b=>b.toString(16).padStart(2,'0')).join('');if(digest!==asset.content_hash)throw new Error('Originaldatei hat einen abweichenden Inhalt.');
      const gltf=await modelLoader().parseAsync(bytes,'');if(sequence!==generation){disposeObject(gltf.scene);return;}
      const up=sourceAxis(asset.source_up_axis),forward=sourceAxis(asset.source_forward_axis),right=new THREE.Vector3().crossVectors(forward,up),factor=asset.source_unit==='mm'?.001:1;
      const basis=new THREE.Matrix4().set(right.x*factor,right.y*factor,right.z*factor,0,forward.x*factor,forward.y*factor,forward.z*factor,0,up.x*factor,up.y*factor,up.z*factor,0,0,0,0,1),group=new THREE.Group();group.matrixAutoUpdate=false;group.matrix.copy(PLAN_TO_SCENE).multiply(planMatrix(snapshot,element.id)).multiply(basis);group.userData.elementId=element.id;gltf.scene.traverse(object=>{if(object instanceof THREE.Mesh){object.castShadow=true;object.receiveShadow=true;}});group.add(gltf.scene);root.add(group);for(const item of placeholder){root.remove(item);disposeObject(item);}updateStage();fitCamera();touch();
    }catch(error){if(!controller.signal.aborted)console.warn('Das geprüfte Originalmodell konnte nicht geladen werden; die gekennzeichnete Hülle bleibt sichtbar.');}finally{downloads.delete(controller);}
  }
  let library:StoneLibrary|undefined,stage:Stage|undefined,planReady:Promise<void>=Promise.resolve();
  function rebuild(){
    dispose();const sequence=generation;letteringStates=Object.fromEntries(snapshot.elements.filter(e=>e.kind==='inscription'&&e.phase!=='demolition').map(e=>[e.id,'loading']));onletteringstate(letteringStates);
    const plan=buildPlan(snapshot,{library:library!,materials,glyphs,retryLettering:letteringRetryKey>0,slabPhoto,isCurrent:()=>mounted&&sequence===generation,onlettering:(id,state)=>{if(sequence===generation)letteringState(id,state);},onchange:()=>touch()});
    root=plan.root;context.scene.add(root);const own=root;planReady=plan.ready.then(()=>{if(sequence===generation&&own===root)untrack(applySelection);});
    for(const e of snapshot.elements)if(e.kind==='catalog_object'&&e.assetVersionId&&e.phase!=='demolition')void loadOriginal(e,root.children.filter(child=>child.userData.elementId===e.id),sequence);
    const bounds=new THREE.Box3().setFromObject(root);planBox.copy(bounds);placeMirrors();
    markWalls(root,snapshot,planBox);
    untrack(applyWallVisibility);untrack(applySelection);
    updateStage();
    if(!fitted){fitCamera(true);fitted=true;urgent=false;void gatherArrivals();const from=untrack(()=>entry);if(from&&!planBox.isEmpty())void enterFrom(from);else onentered();}else untrack(applyCutaway);
    touch();
  }
  /** Mirrors show the planned room itself. */
  const mirrors=new THREE.Group();
  const mirrorSurface={name:'schubert-mirror',uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null}},vertexShader:'uniform mat4 textureMatrix;varying vec4 v;void main(){v=textureMatrix*vec4(position,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform sampler2D tDiffuse;varying vec4 v;void main(){gl_FragColor=vec4(texture2DProj(tDiffuse,v).rgb*vec3(.91,.93,.925),1.);}'};
  function placeMirrors(){
    for(const child of[...mirrors.children] as Reflector[]){child.geometry.dispose();child.dispose();mirrors.remove(child);}
    for(const child of root.children){const mesh=child as THREE.Mesh;if(child.userData.part!=='mirror'||!mesh.geometry)continue;
      const normal=new THREE.Vector3(0,-1,0).transformDirection(PLAN_TO_SCENE.clone().multiply(planMatrix(snapshot,child.userData.elementId))),turn=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),normal),back=turn.clone().invert(),flat=mesh.geometry.clone().applyQuaternion(back);flat.computeBoundingBox();const box=flat.boundingBox!,extent=box.getSize(new THREE.Vector3());flat.dispose();
      const owner=snapshot.elements.find(item=>item.id===child.userData.elementId),round=owner?.kind==='catalog_object'&&(owner.displayShape??detectObjectShape(owner.label).key)==='mirror_round';
      const mirror=new Reflector(round?new THREE.CircleGeometry(.5,72).scale(extent.x,extent.y,1):new THREE.PlaneGeometry(extent.x,extent.y),{textureWidth:1024,textureHeight:Math.round(1024*Math.min(2,extent.y/Math.max(.01,extent.x))),clipBias:0,shader:mirrorSurface});
      mirror.quaternion.copy(turn);mirror.position.copy(box.getCenter(new THREE.Vector3()).setZ(box.max.z+.0012)).applyQuaternion(turn);
      // The frame itself must not block the reflected view.
      const reflect=mirror.onBeforeRender;mirror.onBeforeRender=(...parts)=>{const own=root.children.filter(item=>item.userData.elementId===child.userData.elementId&&item.visible);for(const item of own)item.visible=false;reflect.apply(mirror,parts);for(const item of own)item.visible=true;};
      mirrors.add(mirror);}
  }
  function applyWallVisibility(){for(const child of root.children)child.visible=!child.userData.wall||showWalls;touch();}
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
    touch();
  }
  $effect(()=>{selectedIds;if(mounted)untrack(applySelection);});
  $effect(()=>{showWalls;if(mounted)applyWallVisibility();});
  /** A memorial shows its front and one side, seen from a little above: that is how a body reads as stone. */
  function threeQuarter(){
    const front=inscriptionViewDirection(snapshot),flat=front.clone().setY(0);if(insets===null||flat.lengthSq()<.01||Math.abs(front.y)>.9)return front;
    return flat.normalize().applyAxisAngle(new THREE.Vector3(0,1,0),THREE.MathUtils.degToRad(30)).setY(Math.tan(THREE.MathUtils.degToRad(12)));
  }
  function fitCamera(resetDirection=false){
    if(camera.fov!==38&&!resetDirection&&planBox.containsPoint(camera.position)){camera.aspect=Math.max(1,size.current.width)/Math.max(1,size.current.height);camera.updateProjectionMatrix();shift();cameraChanged();return;}camera.fov=38;
    const box=new THREE.Box3().setFromObject(root);if(box.isEmpty()||!controls)return;
    const direction=resetDirection?(snapshot.kind==='memorial'?threeQuarter():new THREE.Vector3(.62,1.05,.9)):camera.position.clone().sub(controls.target);
    // The plan fills the part of the picture that neither tools nor an open sheet cover.
    const width=Math.max(1,size.current.width),height=Math.max(1,size.current.height),wide=Math.max(120,width-(insets?.left??0)-(insets?.right??0)),high=Math.max(120,height-(insets?.bottom??0)-(insets?.top??0)),lens=2*Math.atan(Math.tan(THREE.MathUtils.degToRad(19))*high/height);
    camera.clearViewOffset();camera.fov=THREE.MathUtils.radToDeg(lens);camera.aspect=wide/high;
    fitPerspectiveBounds(camera,box,direction);const fit=balancePerspective(camera,box,snapshot.kind==='memorial'?undefined:1.05);fittedDistance=fit.distance;controls.target.copy(fit.target);
    camera.fov=38;camera.aspect=width/height;camera.updateProjectionMatrix();shift();
    controls.minDistance=fittedDistance*.05;controls.maxDistance=fittedDistance*20;controls.update();cameraChanged();
  }
  $effect(()=>{const {width,height}=$size;if(mounted&&width>0&&height>0&&fitted&&!flying)fitCamera();});
  // A sheet that opens or closes moves the middle of the picture; the view itself stays as it was turned.
  let settled='';
  $effect(()=>{const next=JSON.stringify(insets);if(!mounted||!fitted||next===settled)return;const first=!settled;settled=next;if(!first)untrack(()=>{shift();urgent=true;touch();});});
  const raycaster=new THREE.Raycaster();let pickStart:{x:number;y:number;id:number}|null=null;
  function pickDown(event:PointerEvent){pickStart=event.isPrimary&&event.button===0?{x:event.clientX,y:event.clientY,id:event.pointerId}:null;}
  function pickMove(event:PointerEvent){if(pickStart&&Math.hypot(event.clientX-pickStart.x,event.clientY-pickStart.y)>5)pickStart=null;}
  function pickCancel(){pickStart=null;}
  function pickUp(event:PointerEvent){const start=pickStart;pickStart=null;if(!start||start.id!==event.pointerId||!controls)return;const rect=context.renderer.domElement.getBoundingClientRect();raycaster.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1),camera);/* A translucent wall in front must not swallow the part behind it. */const hits=raycaster.intersectObjects(root.children.filter(child=>child.visible),true),isFaded=(object:THREE.Object3D|null):boolean=>!!object&&object!==root&&(!!object.userData.faded||isFaded(object.parent)),solid=hits.filter(hit=>!isFaded(hit.object));for(const hit of solid.some(item=>item.object instanceof THREE.Mesh)?solid:hits){if(!(hit.object instanceof THREE.Mesh))continue;let object:THREE.Object3D|null=hit.object;while(object&&object!==root){if(typeof object.userData.elementId==='string'){onselect(object.userData.elementId);return;}object=object.parent;}}}
  let decorated:boolean|null=null;
  function dress(shown:boolean){decorated=shown;stage?.dress({snapshot,root},shown);}
  function updateStage(){
    if(!stage)return;const box=new THREE.Box3().setFromObject(root);
    const front=snapshot.kind==='memorial'?inscriptionViewDirection(snapshot):null;if(front)front.y=0;
    stage.place(box,front&&front.lengthSq()>.01?front.normalize():null,snapshot.kind!=='memorial'&&snapshot.elements.some(e=>e.kind==='room'&&e.phase!=='demolition'));dress(untrack(()=>furnish));
  }
  $effect(()=>{const wanted=furnish;if(mounted&&stage)untrack(()=>{dress(wanted);touch();});});
  $effect(()=>{const mood=light;if(mounted&&stage)untrack(()=>{stage!.setMood({...plainMood,light:mood});touch();});});
  const chosenSurrounding=$derived(surrounding??defaultSurrounding(snapshot.kind));
  $effect(()=>{const key=chosenSurrounding;if(mounted&&stage&&stage.current!==key){stage.set(key);touch();}});
  onMount(()=>{
    const canvas=context.renderer.domElement,renderer=context.renderer,scene=context.scene;
    canvas.addEventListener('pointerdown',pickDown);canvas.addEventListener('pointermove',pickMove);canvas.addEventListener('pointerup',pickUp);canvas.addEventListener('pointercancel',pickCancel);
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
    // Neutral tone mapping keeps the material colour recognisable; filmic curves grey it out.
    const invalidate=()=>touch(),small=matchMedia('(max-width: 760px)').matches;
    library=new StoneLibrary({anisotropy:Math.min(8,renderer.capabilities.getMaxAnisotropy()),side:small?1024:1536,onchange:invalidate});
    stage=new Stage(renderer,scene,()=>library!,invalidate);stage.set(untrack(()=>chosenSurrounding));
    still=new StillRenderer(renderer,scene,()=>stage);
    scene.add(highlight,mirrors);
    controls=new OrbitControls(camera,canvas);controls.enableDamping=false;controls.maxPolarAngle=Math.PI*.497;controls.addEventListener('change',cameraChanged);mounted=true;
    onscene({renderer,scene,camera,get lens(){return lens();},get subject(){return photoSubject();},openTo(shot){if(shot)applyCutaway(shot.camera.position,shot.target);else applyCutaway();},decorate(shown){const wanted=shown??furnish;if(wanted!==decorated)dress(wanted);},pause(value){paused=value;if(!value)touch();},leaveTo,get mood(){return{...plainMood,light};},get root(){return root;},stage,ready});
    return()=>{clearTimeout(arrivalTimer);canvas.removeEventListener('pointerdown',pickDown);canvas.removeEventListener('pointermove',pickMove);canvas.removeEventListener('pointerup',pickUp);canvas.removeEventListener('pointercancel',pickCancel);mounted=false;onscene(null);dispose();controls?.dispose();for(const child of [...highlight.children])disposeObject(child);scene.remove(highlight,mirrors);for(const child of mirrors.children as Reflector[]){child.geometry.dispose();child.dispose();}stage?.dispose();stage=undefined;still?.dispose();still=undefined;library?.dispose();library=undefined;};
  });
  $effect(()=>{snapshot;assets;glyphs;materials;letteringRetryKey;if(mounted)rebuild();});
  $effect(()=>{const reset=resetKey;if(mounted&&reset!==lastReset){fitCamera(true);lastReset=reset;}});
  $effect(()=>{if(!mounted||!cameraCommand||cameraCommand===lastCommand)return;const first=!lastCommand;lastCommand=cameraCommand;
    if(!tour||first||!controls||calm()){navigate(cameraCommand);return;}
    const from=poseOf(camera,controls.target);navigate(cameraCommand);const to=poseOf(camera,controls.target);applyPose(camera,from);void fly(from,to,1100).then(()=>{if(mounted)cameraChanged();});
  });
  $effect(()=>{
    if(!swaying||!mounted||calm())return;const up=new THREE.Vector3(0,1,0);let frame=0,last=0,phase=0;
    const step=(now:number)=>{frame=requestAnimationFrame(step);const seconds=last?Math.min(.05,(now-last)/1000):0;last=now;if(!controls||flying||!seconds)return;const before=Math.sin(phase);phase+=seconds*.2;camera.position.sub(controls.target).applyAxisAngle(up,(Math.sin(phase)-before)*.5).add(controls.target);controls.update();};
    frame=requestAnimationFrame(step);return()=>cancelAnimationFrame(frame);
  });
</script>
<T is={camera} makeDefault/>
