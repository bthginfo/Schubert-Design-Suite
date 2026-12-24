import * as THREE from 'three';
import type {PhotoDirection} from '@schubert/contracts';
import {balancePerspective,fitPerspectiveBounds} from '#lib/components/studio/camera-fit.ts';
import type {Lens} from './still.ts';

/** What a photo can be taken of. `front` points from a memorial to its viewer. */
export type Subject={kind:'memorial'|'room_plan';box:THREE.Box3;/** Inscription, or washplace of a room. */detail:THREE.Box3|null;front:THREE.Vector3|null;/** Point the current view turns around. */target:THREE.Vector3;ground:number;/** Ceiling above a place in the room; lower than the box under a roof. */ceiling?:(place:THREE.Vector3)=>number;/** Camera standing in the room. */standing:()=>{position:THREE.Vector3;target:THREE.Vector3;fov:number}|null};
export type Shot={camera:THREE.PerspectiveCamera;lens:Lens|null;target:THREE.Vector3};
const UP=new THREE.Vector3(0,1,0),rad=THREE.MathUtils.degToRad,blur={none:0,soft:.0022,strong:.0062};
/** Same viewpoint for another picture format: whatever was visible across stays visible. */
export function photoCamera(source:THREE.PerspectiveCamera,aspect:number){
 const camera=source.clone();camera.userData={};camera.clearViewOffset();const half=Math.tan(rad(source.getEffectiveFOV())/2);if(aspect<source.aspect)camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(half*source.aspect/aspect));camera.aspect=aspect;camera.zoom=1;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);return camera;
}
/** Turns the chosen settings into a camera. The view on screen is never moved. */
export function directShot(source:THREE.PerspectiveCamera,subject:Subject,direction:PhotoDirection,aspect:number):Shot{
 const memorial=subject.kind==='memorial',front=subject.front?.clone().setY(0);let camera=photoCamera(source,aspect),target=subject.target.clone(),indoors=!memorial&&subject.box.containsPoint(source.position);
 const fit=(box:THREE.Box3,away:THREE.Vector3,fov:number,margin:number)=>{camera=new THREE.PerspectiveCamera(fov,aspect,.01,1000);fitPerspectiveBounds(camera,box,away,margin);const found=balancePerspective(camera,box,margin);target=found.target;indoors=false;};
 const from=(turn:number,raise:number)=>front!.clone().normalize().applyAxisAngle(UP,rad(turn)).setY(Math.tan(rad(raise)));
 if(memorial&&front&&front.lengthSq()>.01){
  // Longer lenses keep the edges of a stele upright and calm.
  if(direction.view==='front')fit(subject.box,from(0,7),26,1.3);else if(direction.view==='three_quarter')fit(subject.box,from(34,13),28,1.24);else if(direction.view==='detail')fit(subject.detail??subject.box,from(16,5),24,1.1);
 }else if(!memorial&&direction.view==='inside'){
  const stand=subject.standing();if(stand){camera=new THREE.PerspectiveCamera(stand.fov,aspect,.02,1000);if(aspect<1.2)camera.fov=Math.min(82,stand.fov*1.15);camera.position.copy(stand.position);target=stand.target.clone();camera.lookAt(target);indoors=true;}
 }else if(!memorial&&direction.view==='detail'&&subject.detail){
  // From the free side of the room, never through a wall.
  const middle=subject.detail.getCenter(new THREE.Vector3()),room=subject.box.getCenter(new THREE.Vector3()),half=subject.box.getSize(new THREE.Vector3()).multiplyScalar(.5),away=room.clone().sub(middle).setY(0);if(away.lengthSq()<.01)away.set(0,0,1);
  // The view starts across the wall the washplace stands at, slightly from one side.
  const straight=Math.abs(away.x)/half.x>Math.abs(away.z)/half.z?new THREE.Vector3(Math.sign(away.x),0,0):new THREE.Vector3(0,0,Math.sign(away.z)||1);straight.applyAxisAngle(UP,rad(18*(away.clone().normalize().cross(straight).y>0?-1:1)));
  let reach=Infinity;for(const axis of['x','z'] as const)if(Math.abs(straight[axis])>.001)reach=Math.min(reach,(room[axis]+Math.sign(straight[axis])*(half[axis]-.3)-middle[axis])/straight[axis]);
  const size=subject.detail.getSize(new THREE.Vector3()),needed=Math.max(size.x,size.z,size.y*aspect)*.62/Math.tan(rad(46)/2)/Math.max(1,aspect*.8),distance=Math.max(.6,Math.min(reach,needed+Math.min(size.x,size.z)));
  camera=new THREE.PerspectiveCamera(THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2*Math.atan(Math.max(size.y*.6,Math.max(size.x,size.z)*.6/aspect)/distance)),30,72),aspect,.02,1000);target=middle.clone();camera.position.copy(middle).addScaledVector(straight,distance);camera.position.y=Math.min(subject.box.max.y-.25,Math.max(middle.y+.18,subject.box.min.y+1.35));camera.lookAt(target);indoors=true;
 }
 // Under a sloped ceiling the camera steps towards its subject until it is below the roof.
 const start=camera.position.clone();if(indoors&&subject.ceiling)for(let step=0;step<30&&camera.position.y>subject.ceiling(camera.position)-.1;step++)camera.position.lerp(new THREE.Vector3(target.x,start.y,target.z),.06);
 if(indoors){
  const look=target.clone().sub(camera.position),flat=Math.hypot(look.x,look.z),pitch=Math.atan2(look.y,flat)-rad(direction.raiseDeg*.5);look.applyAxisAngle(UP,-rad(direction.turnDeg));const level=new THREE.Vector3(look.x,0,look.z).normalize().multiplyScalar(Math.cos(pitch)).setY(Math.sin(pitch));
  target=camera.position.clone().addScaledVector(level,look.length());camera.lookAt(target);camera.fov=THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(rad(camera.fov)/2)/direction.closeness)),18,88);
 }else if(direction.turnDeg||direction.raiseDeg||direction.closeness!==1){
  const offset=camera.position.clone().sub(target),turned=new THREE.Spherical().setFromVector3(offset);turned.theta+=rad(direction.turnDeg);turned.phi=THREE.MathUtils.clamp(turned.phi-rad(direction.raiseDeg),.05,Math.PI*.497);turned.radius/=direction.closeness;camera.position.copy(target).add(offset.setFromSpherical(turned));
  if(camera.position.y<subject.ground+.12)camera.position.y=subject.ground+.12;camera.lookAt(target);
 }
 camera.near=Math.max(.005,camera.position.distanceTo(target)/1000);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
 const focus=camera.position.distanceTo(target),radius=focus*blur[direction.focus]*(memorial?1:.6);return{camera,target,lens:radius>0?{radius,focus}:null};
}
