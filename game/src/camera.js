// Chase camera: spring-damper inertia behind and above the aircraft, with a slight
// roll follow so banked turns feel dynamic without ever losing the plane from frame.
import { CAMERA } from './config.js';

export function createChaseCamera(camera) {
  const currentPos = new THREE.Vector3();
  const currentLook = new THREE.Vector3();
  const velPos = new THREE.Vector3();
  const velLook = new THREE.Vector3();
  const desiredPos = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);
  let initialized = false;

  function snapTo(target) {
    desiredPos.copy(target.position).addScaledVector(target.forward, -CAMERA.distance).addScaledVector(target.up, CAMERA.height);
    desiredLook.copy(target.position).addScaledVector(target.forward, CAMERA.lookAhead);
    currentPos.copy(desiredPos);
    currentLook.copy(desiredLook);
    velPos.set(0, 0, 0);
    velLook.set(0, 0, 0);
    initialized = true;
  }

  function update(target, dt) {
    if (!initialized) snapTo(target);
    desiredPos.copy(target.position).addScaledVector(target.forward, -CAMERA.distance).addScaledVector(target.up, CAMERA.height);
    desiredLook.copy(target.position).addScaledVector(target.forward, CAMERA.lookAhead);

    const k = CAMERA.stiffness;
    const c = CAMERA.damping;
    const step = Math.min(dt, 0.05);

    velPos.addScaledVector(desiredPos.clone().sub(currentPos), k * step);
    velPos.multiplyScalar(Math.max(0, 1 - c * step));
    currentPos.addScaledVector(velPos, step);

    velLook.addScaledVector(desiredLook.clone().sub(currentLook), k * 1.4 * step);
    velLook.multiplyScalar(Math.max(0, 1 - c * step));
    currentLook.addScaledVector(velLook, step);

    camera.position.copy(currentPos);
    const bankRoll = (target.bank ?? 0) * CAMERA.bankFollow;
    const viewDir = currentLook.clone().sub(currentPos).normalize();
    camera.up.copy(worldUp).applyAxisAngle(viewDir, bankRoll);
    camera.lookAt(currentLook);
  }

  return { update, snapTo };
}

export default createChaseCamera;
