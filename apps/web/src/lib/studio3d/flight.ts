import * as THREE from 'three';
/**
 * The way from the flat plan into the room and back. A very long lens draws like the plan does, so the picture starts
 * exactly where the drawing was; then the lens opens while the camera moves to its place.
 */
/** What the plan shows: direction, middle of the picture in plan millimetres, and its visible height. */
export type FlatPose = { view: 'front' | 'side' | 'top'; u: number; v: number; heightMm: number };
/** Strips of the picture that sheets and tools cover, in pixels. */
export type SceneInsets = { left: number; right: number; bottom: number; top?: number };
export type Pose = { target: THREE.Vector3; theta: number; phi: number; fov: number; /** Visible height at the target. */ height: number };
export const FLIGHT_MS = 640;
const LENS = 4, rad = THREE.MathUtils.degToRad;

export function flatCamera(pose: FlatPose, box: THREE.Box3): Pose {
  // The nearest face of the plan decides the scale, as in the drawing.
  const u = pose.u / 1000, v = pose.v / 1000, height = pose.heightMm / 1000;
  if (pose.view === 'top') return { target: new THREE.Vector3(u, box.min.y, -v), theta: 0, phi: .0005, fov: LENS, height };
  if (pose.view === 'side') return { target: new THREE.Vector3(box.max.x, v, -u), theta: Math.PI / 2, phi: Math.PI / 2, fov: LENS, height };
  return { target: new THREE.Vector3(u, v, box.max.z), theta: 0, phi: Math.PI / 2, fov: LENS, height };
}
export function poseOf(camera: THREE.PerspectiveCamera, target: THREE.Vector3): Pose {
  const away = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target));
  return { target: target.clone(), theta: away.theta, phi: away.phi, fov: camera.fov, height: 2 * away.radius * Math.tan(rad(camera.fov) / 2) };
}
export function applyPose(camera: THREE.PerspectiveCamera, pose: Pose) {
  const distance = pose.height / 2 / Math.tan(rad(pose.fov) / 2);
  camera.fov = pose.fov; camera.position.copy(pose.target).add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(distance, THREE.MathUtils.clamp(pose.phi, .0005, Math.PI - .0005), pose.theta)));
  camera.near = Math.max(.001, distance / 1000); camera.far = Math.max(camera.far, distance * 12); camera.lookAt(pose.target); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
}
/** Fast away, long settling: the same curve as all movement of the suite. */
export const eased = (t: number) => 1 - (1 - t) ** 3;
export function between(from: Pose, to: Pose, t: number): Pose {
  const turn = ((to.theta - from.theta + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI, mix = (a: number, b: number) => a + (b - a) * t;
  return { target: from.target.clone().lerp(to.target, t), theta: from.theta + turn * t, phi: mix(from.phi, to.phi), fov: mix(from.fov, to.fov), height: from.height * (to.height / from.height) ** t };
}
/** Moves the middle of the picture into the part that is not covered. */
export function shiftPicture(camera: THREE.PerspectiveCamera, width: number, height: number, insets: SceneInsets) {
  camera.userData.shift = { x: (insets.right - insets.left) / 2 / Math.max(1, width), y: (insets.bottom - (insets.top ?? 0)) / 2 / Math.max(1, height) };
  offsetPicture(camera, width, height);
}
export function offsetPicture(camera: THREE.PerspectiveCamera, width: number, height: number, jitterX = 0, jitterY = 0) {
  const shift = camera.userData.shift as { x: number; y: number } | undefined;
  if (shift && (shift.x || shift.y) || jitterX || jitterY) camera.setViewOffset(width, height, (shift?.x ?? 0) * width + jitterX, (shift?.y ?? 0) * height + jitterY, width, height); else camera.clearViewOffset();
}
