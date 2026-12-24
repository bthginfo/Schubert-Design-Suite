import * as THREE from 'three';
import {detectObjectShape,type DesignSnapshot} from '@schubert/contracts';

/** Things that hang on a wall. When it turns see-through, their backs must not block the view. */
const hanging=['mirror','mirror_round','wall_light','radiator','radiator_panel','towel_rail'];

/** Notes for every wall, and for whatever hangs on it, where it stands seen from the middle of the plan. */
export function markWalls(root:THREE.Group,snapshot:DesignSnapshot,planBox:THREE.Box3){
 if(planBox.isEmpty())return;const middle=planBox.getCenter(new THREE.Vector3()),half=planBox.getSize(new THREE.Vector3()).multiplyScalar(.5);
 for(const child of root.children){const object=child as THREE.Mesh;if(!child.userData.wall||!object.geometry)continue;object.geometry.computeBoundingBox();child.userData.center=object.geometry.boundingBox!.getCenter(new THREE.Vector3());child.userData.faded=false;}
 for(const element of snapshot.elements){
  if(!(element.kind==='surface'&&element.surfaceType==='wall')&&(element.kind!=='catalog_object'||!hanging.includes(element.displayShape??detectObjectShape(element.label).key)))continue;
  const parts=root.children.filter(child=>child.userData.elementId===element.id&&(child as THREE.Mesh).material&&!Array.isArray((child as THREE.Mesh).material));if(!parts.length)continue;
  const box=new THREE.Box3();for(const part of parts)box.expandByObject(part);const extent=box.getSize(new THREE.Vector3()),offset=box.getCenter(new THREE.Vector3()).sub(middle),axis=extent.x<extent.z?'x':'z',other=axis==='x'?'z':'x';
  if(half[axis]-Math.abs(offset[axis])>.45)continue;offset[other]=0;offset.y=0;for(const part of parts){part.userData.center=middle.clone().add(offset);part.userData.faded=false;}
 }
}

/**
 * Looking into a room: walls between the viewer and the room turn translucent, so the floor and
 * the far walls stay visible from every side without switching walls off.
 */
export function cutAway(root:THREE.Group,view:{eye:THREE.Vector3;target:THREE.Vector3;planBox:THREE.Box3;/** Ceiling above a place; lower than the box under a roof. */ceilingAt?:(place:THREE.Vector3)=>number}){
 const{eye,planBox}=view,middle=planBox.getCenter(new THREE.Vector3()),indoors=planBox.containsPoint(eye)&&eye.y<(view.ceilingAt?.(eye)??Infinity),look=eye.clone().sub(view.target),steep=Math.abs(look.y)/Math.max(.00001,look.length())>.94;look.y=0;
 const flat=look.lengthSq()<1e-8||steep||indoors;if(!flat)look.normalize();
 for(const child of root.children){
  const center=child.userData.center as THREE.Vector3|undefined;if(!center)continue;
  const outward=center.clone().sub(middle);outward.y=0;const faded=!flat&&outward.lengthSq()>1e-6&&outward.normalize().dot(look)>.3;
  if(child.userData.faded===faded)continue;child.userData.faded=faded;
  // Stone materials are shared by many bodies, so a faded wall gets its own see-through copy.
  const object=child as THREE.Mesh,solid=(child.userData.solid??object.material) as THREE.Material;
  if(faded){child.userData.solid=solid;const pale=solid.clone();pale.transparent=true;pale.opacity=Math.min(solid.opacity,.035);pale.depthWrite=false;child.userData.pale=pale;object.material=pale;object.castShadow=false;}
  else{(child.userData.pale as THREE.Material|undefined)?.dispose();child.userData.pale=undefined;object.material=solid;object.castShadow=!child.userData.ghost;}
 }
}
/** Gives a body its own material back, before it is disposed. */
export function restoreWall(child:THREE.Object3D){if(!child.userData.pale)return;(child.userData.pale as THREE.Material).dispose();(child as THREE.Mesh).material=child.userData.solid;child.userData.pale=undefined;child.userData.faded=false;}
