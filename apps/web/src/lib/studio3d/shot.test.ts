import * as THREE from 'three';
import {describe,expect,it} from 'vitest';
import {plainPhoto} from '@schubert/contracts';
import {directShot,type Subject} from './shot.ts';
const source=()=>{const camera=new THREE.PerspectiveCamera(40,1.5,.01,100);camera.position.set(3,2,4);camera.lookAt(0,.5,0);camera.updateMatrixWorld(true);return camera;};
const memorial:Subject={kind:'memorial',box:new THREE.Box3(new THREE.Vector3(-.4,0,-1),new THREE.Vector3(.4,1.1,1)),detail:new THREE.Box3(new THREE.Vector3(-.3,.5,-.9),new THREE.Vector3(.3,1.1,-.8)),front:new THREE.Vector3(0,0,1),target:new THREE.Vector3(0,.5,0),ground:0,standing:()=>null};
const room:Subject={kind:'room_plan',box:new THREE.Box3(new THREE.Vector3(-1.5,0,-1.2),new THREE.Vector3(1.5,2.5,1.2)),detail:new THREE.Box3(new THREE.Vector3(-.5,.7,-1.2),new THREE.Vector3(.5,1.8,-.7)),front:null,target:new THREE.Vector3(0,1,0),ground:0,standing:()=>({position:new THREE.Vector3(1.2,1.5,1),target:new THREE.Vector3(-.5,1,-1),fov:60})};
const visible=(camera:THREE.PerspectiveCamera,box:THREE.Box3)=>[box.min,box.max].every(point=>{const at=point.clone().project(camera);return Math.abs(at.x)<=1.001&&Math.abs(at.y)<=1.001;});
describe('photo viewpoints',()=>{
 it('leaves the current view untouched and shows a memorial completely from the front in every format',()=>{const camera=source(),before=camera.position.clone();for(const aspect of[1.5,16/9,1,.75]){const shot=directShot(camera,memorial,{...plainPhoto(),view:'front'},aspect);expect(visible(shot.camera,memorial.box)).toBe(true);expect(shot.camera.position.z).toBeGreaterThan(1);expect(Math.abs(shot.camera.position.x)).toBeLessThan(.01);}expect(camera.position.equals(before)).toBe(true);});
 it('never places the camera below the ground',()=>{expect(directShot(source(),memorial,{...plainPhoto(),view:'three_quarter',raiseDeg:-30},1.5).camera.position.y).toBeGreaterThan(.1);});
 it('stays inside the room for inside and close views',()=>{for(const view of['inside','detail'] as const)for(const aspect of[1.5,.75])expect(room.box.containsPoint(directShot(source(),room,{...plainPhoto(),view},aspect).camera.position),`${view} ${aspect}`).toBe(true);});
 it('falls back to the current view where a viewpoint does not exist',()=>{expect(directShot(source(),memorial,{...plainPhoto(),view:'inside'},1.5).camera.position.distanceTo(source().position)).toBeLessThan(1e-6);});
 it('blurs only on request',()=>{expect(directShot(source(),memorial,plainPhoto(),1.5).lens?.radius??0).toBe(plainPhoto().focus==='none'?0:directShot(source(),memorial,plainPhoto(),1.5).lens!.radius);expect(directShot(source(),memorial,{...plainPhoto(),focus:'strong'},1.5).lens!.radius).toBeGreaterThan(0);});
});
