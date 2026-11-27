// Boot: parse ?shot and ?seed, build the scene, run the fixed-timestep loop, wire up
// HUD/input/missions/audio, or dispatch straight to a staged shot when ?shot is present.
import { PALETTE, CAMERA, FLIGHT, UNITS, MISSIONS } from './config.js';
import { hashSeed } from './random.js';
import { buildTerrain, worldHeightAt, riverXAt } from './terrain.js';
import { buildSky } from './sky.js';
import { buildWater } from './water.js';
import { buildFire } from './fire.js';
import { buildPlane } from './plane.js';
import { createFlightModel } from './flight-model.js';
import { createChaseCamera } from './camera.js';
import { createHud } from './hud.js';
import { createInput } from './input.js';
import { createMissions, createTargetRing } from './missions.js';
import { createEffects } from './smoke.js';
import { createAudio } from './audio.js';
import { runShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = params.get('seed');
const seed = seedParam === null ? 1 : (/^-?\d+$/.test(seedParam) ? Number(seedParam) : hashSeed(seedParam));

if (shotName) {
  runShot(shotName, seed >>> 0);
} else {
  boot(seed >>> 0);
}

function addLighting(scene) {
  const sun = new THREE.DirectionalLight(0xfff1c2, 1.4);
  sun.position.set(40, 60, -140);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(PALETTE.skyZenith, PALETTE.ridgeLow, 0.75));
  scene.add(new THREE.AmbientLight(0xffffff, 0.18));
}

function boot(seed) {
  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, window.innerWidth / window.innerHeight, CAMERA.near, CAMERA.far);

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  addLighting(scene);
  buildSky(scene, seed);
  const terrain = buildTerrain(scene, seed);
  buildWater(scene);
  const fire = buildFire(scene, seed);
  const plane = buildPlane();
  scene.add(plane.group);
  const effects = createEffects(scene);

  const startX = 0;
  const startZ = 1100;
  const flight = createFlightModel({ FLIGHT });
  flight.reset({ x: startX, y: worldHeightAt(startX, startZ) + 180, z: startZ, heading: Math.PI, speed: FLIGHT.cruiseSpeed });

  const chase = createChaseCamera(camera);
  chase.snapTo(flight.state);

  const hud = createHud();
  const input = createInput(canvas);
  const missions = createMissions(seed);
  const audio = createAudio();

  const ring = createTargetRing(MISSIONS.ringRadius);
  scene.add(ring);

  let audioStarted = false;
  function startAudioOnce() {
    if (audioStarted) return;
    audioStarted = true;
    audio.start();
  }
  window.addEventListener('keydown', startAudioOnce, { once: true });
  canvas.addEventListener('click', startAudioOnce, { once: true });

  let wasOnGround = false;
  let respawnTimer = 0;

  function fixedStep(dt) {
    const inputState = input.getState();
    flight.update(dt, inputState);

    const state = flight.state;
    const groundY = worldHeightAt(state.position.x, state.position.z);
    const clearance = groundY + FLIGHT.groundSkimHeight;

    // Scoop: low, slow, near the river, holding Shift.
    const riverX = riverXAt(state.position.z);
    const nearRiver = Math.abs(state.position.x - riverX) < 60;
    const altitudeAboveGround = state.position.y - groundY;
    let justScooped = false;
    const canScoop = nearRiver && altitudeAboveGround < 8 && state.speed < FLIGHT.cruiseSpeed * 1.2 && inputState.scoop;
    if (canScoop && state.waterLoad < FLIGHT.waterCapacity) {
      state.waterLoad = Math.min(FLIGHT.waterCapacity, state.waterLoad + dt * 60);
      justScooped = true;
      effects.spawnScoop(state.position.clone().addScaledVector(state.forward, 2).add(new THREE.Vector3(0, -1, 0)));
    }

    // Drop: Space, if carrying water.
    let justDropped = false;
    let hadWater = false;
    if (input.consumeDrop() && state.waterLoad > 0) {
      hadWater = true;
      justDropped = true;
      effects.spawnDrop(state.position.clone().addScaledVector(state.forward, 3).add(new THREE.Vector3(0, -1.5, 0)), state.forward);
      state.waterLoad = 0;
    }

    // Ground contact: clamp, damp vertical speed, and scuff the hull on a hard landing.
    if (state.position.y < clearance) {
      const impactSpeed = -state.velocity.y;
      state.position.y = clearance;
      if (state.velocity.y < 0) state.velocity.y = 0;
      state.onGround = true;
      if (!wasOnGround && impactSpeed > 12) {
        state.hull = Math.max(0, state.hull - (impactSpeed - 12) * 2.2);
      }
    } else {
      state.onGround = false;
    }
    wasOnGround = state.onGround;

    if (state.hull <= 0 && respawnTimer <= 0) respawnTimer = 2.5;
    if (respawnTimer > 0) {
      respawnTimer -= dt;
      if (respawnTimer <= 0) {
        flight.reset({ x: startX, y: worldHeightAt(startX, startZ) + 180, z: startZ, heading: Math.PI, speed: FLIGHT.cruiseSpeed });
        missions.restartStep();
      }
    }

    missions.update(dt, {
      position: state.position,
      speed: state.speed,
      altitude: altitudeAboveGround,
      justScooped,
      justDropped,
      hadWater,
    });

    fire.update(dt);
    effects.update(dt);
    plane.setBank(state.bank);
    plane.setPropSpeed(500 + state.throttle * 2600);
    audio.setThrottle(state.throttle);

    const fireCenterDist = new THREE.Vector2(state.position.x - fire.center.x, state.position.z - fire.center.z).length();
    audio.setFireProximity(THREE.MathUtils.clamp(1 - fireCenterDist / 500, 0, 1));

    const info = missions.targetInfo();
    if (info) {
      ring.visible = true;
      ring.position.copy(info.point);
      ring.scale.setScalar(Math.max(0.4, info.radius / MISSIONS.ringRadius));
    } else {
      ring.visible = false;
    }
  }

  const FIXED_DT = 1 / 60;
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    dt = Math.min(dt, 0.25);
    accumulator += dt;
    let steps = 0;
    while (accumulator >= FIXED_DT && steps < 6) {
      fixedStep(FIXED_DT);
      accumulator -= FIXED_DT;
      steps++;
    }

    const state = flight.state;
    plane.group.position.copy(state.position);
    plane.group.rotation.order = 'YXZ';
    plane.group.rotation.set(state.pitch, state.heading, -state.bank);

    ring.lookAt(camera.position);
    chase.update(state, Math.min(dt, 0.1));

    const groundY = worldHeightAt(state.position.x, state.position.z);
    hud.update({
      airspeedKt: state.speed * UNITS.MS_TO_KT,
      altitudeFt: Math.max(0, (state.position.y - groundY)) * UNITS.M_TO_FT,
      headingDeg: THREE.MathUtils.radToDeg(state.heading),
      throttle: state.throttle,
      fuelFraction: state.fuel / FLIGHT.fuelMax,
      hullFraction: state.hull / FLIGHT.hullMax,
      pitchDeg: THREE.MathUtils.radToDeg(state.pitch),
      bankDeg: THREE.MathUtils.radToDeg(state.bank),
      missionText: missions.statusText(),
    });

    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
}
