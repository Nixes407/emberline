// Staged deterministic hero scenes for ?shot=cover|scoop|drop|touchdown. Each builds the
// full world, poses the aircraft and camera, paints twice, then flags window.__shotReady.
import { PALETTE, CAMERA, WORLD, FLIGHT, UNITS } from './config.js';
import { buildTerrain, worldHeightAt, riverXAt } from './terrain.js';
import { buildSky } from './sky.js';
import { buildWater } from './water.js';
import { buildFire } from './fire.js';
import { buildPlane } from './plane.js';
import { createChaseCamera } from './camera.js';
import { createHud } from './hud.js';
import { createEffects } from './smoke.js';
import { createTargetRing } from './missions.js';

function addLighting(scene) {
  const sun = new THREE.DirectionalLight(0xfff1c2, 1.4);
  sun.position.set(40, 60, -140);
  scene.add(sun);
  const sky = new THREE.HemisphereLight(PALETTE.skyZenith, PALETTE.ridgeLow, 0.75);
  scene.add(sky);
  scene.add(new THREE.AmbientLight(0xffffff, 0.18));

  // Dedicated plane light: aimed from the camera side toward the aircraft so its top
  // surfaces always catch warm light and read as the brightest object in frame, even
  // when the hero angle puts the sun behind it.
  const planeLight = new THREE.DirectionalLight(0xffe6b0, 1.8);
  planeLight.position.set(-30, 40, 20);
  scene.add(planeLight);
  scene.add(planeLight.target);
  return { planeLight };
}

function buildWorld(seed) {
  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(1);
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, window.innerWidth / window.innerHeight, CAMERA.near, CAMERA.far);

  const { planeLight } = addLighting(scene);
  const sky = buildSky(scene, seed);
  const terrain = buildTerrain(scene, seed);
  const water = buildWater(scene);
  const fire = buildFire(scene, seed);
  fire.update(2.0);
  const plane = buildPlane();
  scene.add(plane.group);
  const effects = createEffects(scene);

  return { renderer, scene, camera, sky, terrain, water, fire, plane, effects, planeLight };
}

// Point the dedicated plane light from the camera's side toward the aircraft so its
// top surfaces always catch warm light, whichever way the hero shot is posed.
function aimPlaneLight(planeLight, planePos, camera) {
  const side = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  planeLight.position.copy(planePos).addScaledVector(side, -35).add(new THREE.Vector3(0, 40, 20));
  planeLight.target.position.copy(planePos);
  planeLight.target.updateMatrixWorld();
}

function faceHeading(group, headingRad, bankRad = 0, pitchRad = 0) {
  group.rotation.set(0, 0, 0);
  group.rotation.order = 'YXZ';
  group.rotation.y = headingRad;
  group.rotation.x = pitchRad;
  group.rotation.z = -bankRad;
}

function directionFrom(headingRad, pitchRad = 0) {
  const v = new THREE.Vector3(0, 0, -1);
  const e = new THREE.Euler(pitchRad, headingRad, 0, 'YXZ');
  v.applyEuler(e);
  return v;
}

function rightFrom(headingRad, pitchRad = 0) {
  const v = new THREE.Vector3(1, 0, 0);
  const e = new THREE.Euler(pitchRad, headingRad, 0, 'YXZ');
  v.applyEuler(e);
  return v;
}

function fakeTarget(position, forward, up, bank) {
  return { position, forward, up, bank };
}

function paintTwiceThenReady(renderer, scene, camera) {
  renderer.render(scene, camera);
  requestAnimationFrame(() => {
    renderer.render(scene, camera);
    requestAnimationFrame(() => {
      window.__shotReady = true;
    });
  });
}

function setHud(hud, overrides) {
  hud.update({
    airspeedKt: 95,
    altitudeFt: 900,
    headingDeg: 310,
    throttle: 0.75,
    fuelFraction: 0.72,
    hullFraction: 1,
    pitchDeg: 2,
    bankDeg: 0,
    missionText: 'SCOOP & DROP — DROP ON THE FIRE',
    ...overrides,
  });
}

function buildRunwayMarkings(strip) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#6b5438';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(244,241,232,0.9)';
  ctx.fillRect(canvas.width / 2 - 4, 10, 8, 40);
  ctx.fillRect(canvas.width / 2 - 4, canvas.height - 50, 8, 40);
  for (let y = 70; y < canvas.height - 70; y += 48) {
    ctx.fillRect(canvas.width / 2 - 3, y, 6, 26);
  }
  ctx.fillStyle = 'rgba(244,241,232,0.75)';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(14 + i * 16, 14, 8, 30);
    ctx.fillRect(14 + i * 16, canvas.height - 44, 8, 30);
  }
  const texture = new THREE.CanvasTexture(canvas);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(strip.width, strip.length),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(strip.x, worldHeightAt(strip.x, strip.z) + 0.2, strip.z);
  return mesh;
}

function buildWindsock(position) {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 14, 6), new THREE.MeshStandardMaterial({ color: 0xdddddd }));
  pole.position.y = 7;
  group.add(pole);
  const sockGeo = new THREE.ConeGeometry(1.4, 5.5, 10, 1, true);
  const sockMat = new THREE.MeshStandardMaterial({ color: PALETTE.fireOuter, side: THREE.DoubleSide, flatShading: true });
  const sock = new THREE.Mesh(sockGeo, sockMat);
  sock.rotation.z = Math.PI / 2;
  sock.position.set(2.8, 13, 0);
  group.add(sock);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.4, 6, 6), new THREE.MeshStandardMaterial({ color: 0xdddddd }));
  ball.position.y = 14;
  group.add(ball);
  group.position.copy(position);
  return group;
}

function runCoverShot(seed) {
  const { renderer, scene, camera, plane, planeLight } = buildWorld(seed);
  // Heading kept level (no yaw) so the camera's view axis stays exactly parallel to -Z —
  // any yaw here, combined with the lateral hero-camera offset, skews the look direction
  // enough to shove the ridge/fire sideways out of frame. The aircraft still banks visibly,
  // but only a few degrees, per the "wings level or very slight bank" brief.
  const heading = 0;
  const bank = 0.12;
  const pitch = -0.03;
  const forward = directionFrom(heading, pitch);
  // The aircraft sits left of the ridge's x=0 centreline, close enough to the tall elevated
  // fire cluster that it lands in the left third of frame once the camera offset below is
  // applied, while the aircraft itself (much closer to camera, so far more affected by the
  // lateral offset) lands centred, lower-middle third.
  const aircraftX = -60;
  const ridgeHeight = worldHeightAt(aircraftX, WORLD.ridgeZ);
  const pos = new THREE.Vector3(aircraftX, ridgeHeight + 50, -340);
  plane.group.position.copy(pos);
  faceHeading(plane.group, heading, bank, pitch);
  plane.setBank(bank);
  plane.setPropSpeed(55);

  // A hand-posed hero angle looking down the burning ridge line: camera behind and
  // slightly above the aircraft, pitched down enough that the (close, so largest on
  // screen) aircraft sits low in frame while the (far, so least affected) fire and ring
  // stay well ahead and higher up.
  const worldUp = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3(1, 0, 0);
  camera.position.copy(pos).addScaledVector(forward, -30).addScaledVector(right, -2).addScaledVector(worldUp, 12);
  camera.up.copy(worldUp);
  const lookTarget = pos.clone().addScaledVector(forward, 220).addScaledVector(worldUp, -14);
  camera.lookAt(lookTarget);
  aimPlaneLight(planeLight, pos, camera);

  // Place the ring ahead and to the centre-right of the framed view (along the camera's
  // actual look direction), so it never strands beside the sun or off to one side, and
  // clears the aircraft's own silhouette instead of overlapping it.
  const ring = createTargetRing(14);
  const viewDir = lookTarget.clone().sub(camera.position).normalize();
  const viewRight = new THREE.Vector3().crossVectors(viewDir, worldUp).normalize();
  const ringPos = camera.position.clone().addScaledVector(viewDir, 130).addScaledVector(viewRight, 45).addScaledVector(worldUp, -8);
  ring.position.copy(ringPos);
  ring.lookAt(camera.position);
  scene.add(ring);

  const hud = createHud();
  setHud(hud, { airspeedKt: 108, altitudeFt: Math.round((pos.y - worldHeightAt(pos.x, pos.z)) * UNITS.M_TO_FT), headingDeg: 215, bankDeg: THREE.MathUtils.radToDeg(bank), missionText: 'SCOOP & DROP — DROP ON THE FIRE' });

  paintTwiceThenReady(renderer, scene, camera);
}

function runScoopShot(seed) {
  const { renderer, scene, camera, plane, effects, terrain, planeLight } = buildWorld(seed);
  const z = 760;
  const riverX = riverXAt(z);
  const heading = Math.PI + 0.1; // flying back toward the camp, along the river
  const forward = directionFrom(heading, 0);
  const right = rightFrom(heading, 0);
  const waterY = worldHeightAt(riverX, z);
  const pos = new THREE.Vector3(riverX, waterY + FLIGHT.groundSkimHeight + 0.6, z);
  plane.group.position.copy(pos);
  faceHeading(plane.group, heading, 0.05, -0.01);
  plane.setBank(0.05);
  plane.setPropSpeed(70);

  const up = new THREE.Vector3(0, 1, 0);
  const chase = createChaseCamera(camera);
  chase.snapTo(fakeTarget(pos, forward, up, 0.05));
  chase.update(fakeTarget(pos, forward, up, 0.05), 0.016);
  aimPlaneLight(planeLight, pos, camera);

  const floatOffset = forward.clone().multiplyScalar(2);
  effects.spawnScoop(pos.clone().add(new THREE.Vector3(-1.6, -0.6, 0)).add(floatOffset));
  effects.spawnScoop(pos.clone().add(new THREE.Vector3(1.6, -0.6, 0)).add(floatOffset));
  for (let i = 0; i < 6; i++) effects.update(0.045);
  effects.spawnScoop(pos.clone().add(new THREE.Vector3(-1.6, -0.6, 0)).add(floatOffset));
  effects.spawnScoop(pos.clone().add(new THREE.Vector3(1.6, -0.6, 0)).add(floatOffset));

  const hud = createHud();
  setHud(hud, { airspeedKt: 58, altitudeFt: 6, headingDeg: 180, throttle: 0.55, bankDeg: 0, missionText: 'SCOOP & DROP (1/2) — SCOOP WATER FROM RIVER' });

  paintTwiceThenReady(renderer, scene, camera);
}

function runDropShot(seed) {
  const { renderer, scene, camera, plane, fire, effects, terrain, planeLight } = buildWorld(seed);
  const target = fire.clusters[Math.floor(fire.clusters.length / 2)];
  const heading = Math.PI * 0.03;
  const forward = directionFrom(heading, -0.05);
  const pos = new THREE.Vector3(target.x - 10, target.y + 46, target.z + 70);
  plane.group.position.copy(pos);
  faceHeading(plane.group, heading, 0.05, -0.05);
  plane.setPropSpeed(60);

  const up = new THREE.Vector3(0, 1, 0);
  const chase = createChaseCamera(camera);
  chase.snapTo(fakeTarget(pos, forward, up, 0.05));
  chase.update(fakeTarget(pos, forward, up, 0.05), 0.016);
  aimPlaneLight(planeLight, pos, camera);

  const dropOrigin = pos.clone().addScaledVector(forward, 4).add(new THREE.Vector3(0, -2.5, 0));
  effects.spawnDrop(dropOrigin, forward);
  for (let i = 0; i < 6; i++) effects.update(0.08);
  effects.spawnDrop(dropOrigin.clone().addScaledVector(forward, -6), forward);
  for (let i = 0; i < 3; i++) effects.update(0.08);

  const ring = createTargetRing(16);
  ring.position.set(target.x + 32, target.y + 26, target.z - 10);
  ring.lookAt(camera.position);
  scene.add(ring);

  const hud = createHud();
  setHud(hud, { airspeedKt: 72, altitudeFt: 150, headingDeg: 185, throttle: 0.5, bankDeg: 3, missionText: 'SCOOP & DROP (2/2) — DROP ON THE FIRE' });

  paintTwiceThenReady(renderer, scene, camera);
}

function runTouchdownShot(seed) {
  const { renderer, scene, camera, plane, terrain, planeLight } = buildWorld(seed);
  const strip = terrain.strip;
  const heading = Math.PI + 0.03;
  const forward = directionFrom(heading, 0);
  const groundY = worldHeightAt(strip.x, strip.z - 40);
  const pos = new THREE.Vector3(strip.x, groundY + 2.6, strip.z - 40);
  plane.group.position.copy(pos);
  faceHeading(plane.group, heading, 0, -0.04);
  plane.setPropSpeed(28);

  const up = new THREE.Vector3(0, 1, 0);
  const chase = createChaseCamera(camera);
  chase.snapTo(fakeTarget(pos, forward, up, 0));
  chase.update(fakeTarget(pos, forward, up, 0), 0.016);
  aimPlaneLight(planeLight, pos, camera);

  scene.add(buildRunwayMarkings(strip));
  const sockX = strip.x - strip.width * 1.4;
  const sockZ = strip.z - 10;
  scene.add(buildWindsock(new THREE.Vector3(sockX, worldHeightAt(sockX, sockZ), sockZ)));

  const ring = createTargetRing(14);
  ring.position.set(strip.x, groundY + 10, strip.z + 90);
  ring.lookAt(camera.position);
  scene.add(ring);

  const hud = createHud();
  setHud(hud, { airspeedKt: 32, altitudeFt: 4, headingDeg: 90, throttle: 0.15, bankDeg: 0, missionText: 'RETURN TO BASE — TOUCH DOWN ON THE STRIP' });

  paintTwiceThenReady(renderer, scene, camera);
}

const SHOTS = {
  cover: runCoverShot,
  scoop: runScoopShot,
  drop: runDropShot,
  touchdown: runTouchdownShot,
};

export function runShot(name, seed) {
  const fn = SHOTS[name] || SHOTS.cover;
  fn(seed);
}

export default runShot;
