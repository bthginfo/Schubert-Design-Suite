import * as THREE from 'three';

/** Fit every bounding-box corner, including its depth, to the actual camera aspect. */
export function fitPerspectiveBounds(camera:THREE.PerspectiveCamera, box:THREE.Box3, direction:THREE.Vector3, margin=1.16):number {
  if(box.isEmpty())return 1;
  const center=box.getCenter(new THREE.Vector3());
  const backward=direction.lengthSq()>0?direction.clone().normalize():new THREE.Vector3(.8,.7,1).normalize();
  camera.position.copy(center).add(backward);camera.lookAt(center);camera.updateMatrixWorld(true);
  const inverse=camera.quaternion.clone().invert();
  const halfY=Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV())/2),halfX=halfY*Math.max(.01,camera.aspect);
  let distance=.1;
  for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
    const p=new THREE.Vector3(x,y,z).sub(center).applyQuaternion(inverse);
    distance=Math.max(distance,p.z+Math.max(Math.abs(p.x)/halfX,Math.abs(p.y)/halfY)*margin);
  }
  camera.position.copy(center).addScaledVector(backward,distance);
  camera.near=Math.max(.0001,distance/1000);camera.far=Math.max(100,distance+box.getSize(new THREE.Vector3()).length()*10);
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  return distance;
}

/**
 * Near parts appear larger, so a box fitted around its middle sits low in the picture with much empty space above.
 * Pans and approaches until the visible outline is centred. Returns the point to turn around and the distance to it.
 */
export function balancePerspective(camera:THREE.PerspectiveCamera,box:THREE.Box3,margin=1.14):{target:THREE.Vector3;distance:number}{
  const target=box.getCenter(new THREE.Vector3()),right=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion),up=new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion),backward=new THREE.Vector3(0,0,1).applyQuaternion(camera.quaternion),inverse=camera.quaternion.clone().invert();
  const halfY=Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV())/2),halfX=halfY*Math.max(.01,camera.aspect);let distance=camera.position.distanceTo(target);if(box.isEmpty())return{target,distance};
  for(let round=0;round<12;round++){
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,nearest=Infinity;
    for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){const p=new THREE.Vector3(x,y,z).sub(camera.position).applyQuaternion(inverse),depth=Math.max(.0001,-p.z);nearest=Math.min(nearest,depth);minX=Math.min(minX,p.x/depth);maxX=Math.max(maxX,p.x/depth);minY=Math.min(minY,p.y/depth);maxY=Math.max(maxY,p.y/depth);}
    const pan=right.clone().multiplyScalar((minX+maxX)/2*distance).addScaledVector(up,(minY+maxY)/2*distance),fill=Math.max((maxX-minX)/2/halfX,(maxY-minY)/2/halfY)*margin;
    const next=distance*THREE.MathUtils.clamp(fill,.75,1.3);target.add(pan);distance=Math.max(next,distance-nearest*.6);camera.position.copy(target).addScaledVector(backward,distance);
  }
  camera.near=Math.max(.0001,distance/1000);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);return{target,distance};
}
