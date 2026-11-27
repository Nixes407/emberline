// Staged deterministic hero scenes for ?shot=cover|cockpit|scoop|drop|touchdown. Each builds the
// full world, poses the aircraft and camera, paints twice, then flags window.__shotReady.
import { PALETTE, CAMERA, WORLD, UNITS } from './config.js';
import { createRandom, mulberry32 } from './random.js';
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
  scene.add(new THREE.HemisphereLight(PALETTE.skyZenith, PALETTE.ridgeLow, 0.75));
  scene.add(new THREE.AmbientLight(0xffffff, 0.18));

  // A key light on the camera side keeps the yellow aircraft legible even against the sun.
  const planeLight = new THREE.DirectionalLight(0xffe6b0, 1.8);
  scene.add(planeLight, planeLight.target);
  return planeLight;
}

function buildWorld(seed) {
  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(1);
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, window.innerWidth / window.innerHeight, CAMERA.near, CAMERA.far);
  const planeLight = addLighting(scene);
  const sky = buildSky(scene, seed);
  const terrain = buildTerrain(scene, seed);
  // Lower the distant backdrop's foot below the visible horizon in elevated shots.
  // This closes the sky gap between the playfield and the far mountain silhouette.
  terrain.mountains.scale.y = 2.6;
  terrain.mountains.position.y = -175;
  const water = buildWater(scene);
  const fire = buildFire(scene, seed);
  fire.update(2);
  const plane = buildPlane();
  scene.add(plane.group);
  const particles = new THREE.Group();
  scene.add(particles);
  const effects = createEffects(particles);
  const [drop, scoop] = particles.children;

  // Freeze the wall-clock animation hooks for these stills. The water ribbon faces down,
  // so show its back face when shooting from above. The live scene is not affected.
  for (const cloud of sky.clouds.children) cloud.onBeforeRender = () => {};
  water.mesh.onBeforeRender = () => {};
  water.mesh.material.side = THREE.DoubleSide;
  water.texture.repeat.set(5, 0.5);
  water.texture.colorSpace = THREE.SRGBColorSpace;
  water.mesh.material.roughness = 0.48;
  water.mesh.material.metalness = 0;

  return { renderer, scene, camera, water, fire, plane, effects, drop, scoop, planeLight };
}

function aimPlaneLight(planeLight, planePos, camera) {
  const side = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  planeLight.position.copy(planePos).addScaledVector(side, -35).add(new THREE.Vector3(0, 40, 20));
  planeLight.target.position.copy(planePos);
  planeLight.target.updateMatrixWorld();
}

function faceHeading(group, headingRad, bankRad = 0, pitchRad = 0) {
  group.rotation.set(pitchRad, headingRad, -bankRad, 'YXZ');
}

function directionFrom(headingRad) {
  return new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), headingRad);
}

function fakeTarget(position, forward, up, bank) {
  return { position, forward, up, bank };
}

function frameChase(camera, pos, heading, bank, { distance, height, shoulder, focus, fov = CAMERA.fov }) {
  const up = new THREE.Vector3(0, 1, 0);
  const forward = directionFrom(heading);
  const right = new THREE.Vector3().crossVectors(forward, up);
  const target = fakeTarget(pos, forward, up, bank);
  const chase = createChaseCamera(camera);
  chase.snapTo(target);
  chase.update(target, 0);
  camera.position.addScaledVector(forward, CAMERA.distance - distance)
    .addScaledVector(up, height - CAMERA.height).addScaledVector(right, shoulder);
  camera.lookAt(focus);
  camera.fov = fov;
  camera.updateProjectionMatrix();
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

function setHud(fire, readings, { cockpit = false } = {}) {
  const hud = createHud({ cockpit });
  hud.update({ throttle: 0.75, fuelFraction: 0.72, fireClusters: fire.clusters, ...readings });
  return hud;
}

function aircraftHud(pos, heading, bank, pitch, clearance = pos.y - worldHeightAt(pos.x, pos.z)) {
  return {
    aircraftPosition: pos,
    headingDeg: THREE.MathUtils.radToDeg(heading),
    altitudeFt: clearance * UNITS.M_TO_FT,
    pitchDeg: THREE.MathUtils.radToDeg(pitch),
    bankDeg: THREE.MathUtils.radToDeg(bank),
  };
}

function paintTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function flameCard(rand) {
  return paintTexture(64, 96, ctx => {
    if (rand.next() < 0.5) {
      ctx.translate(64, 0);
      ctx.scale(-1, 1);
    }
    const tip = rand.range(16, 48);
    const flame = ctx.createLinearGradient(0, 85, 0, 4);
    flame.addColorStop(0, 'rgba(198,44,13,0.16)');
    flame.addColorStop(0.24, '#f65516');
    flame.addColorStop(0.58, '#ff9a2c');
    flame.addColorStop(1, 'rgba(255,156,46,0.52)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(9, 86);
    ctx.bezierCurveTo(-5, 62, 23, 55, rand.range(9, 25), 38);
    ctx.bezierCurveTo(25, 58, tip + 5, 34, tip, 4);
    ctx.bezierCurveTo(tip + 26, 31, 43, 40, 47, 54);
    ctx.quadraticCurveTo(53, 50, 56, 42);
    ctx.quadraticCurveTo(68, 68, 52, 86);
    ctx.closePath();
    ctx.fill();

    const core = ctx.createLinearGradient(0, 86, 0, 29);
    core.addColorStop(0, 'rgba(255,110,15,0)');
    core.addColorStop(0.38, '#ffb744');
    core.addColorStop(0.68, '#ffdb7a');
    core.addColorStop(1, 'rgba(255,214,122,0.1)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.moveTo(18, 86);
    ctx.bezierCurveTo(12, 70, 35, 63, tip + 5, rand.range(28, 45));
    ctx.bezierCurveTo(46, 50, 34, 58, 44, 69);
    ctx.quadraticCurveTo(49, 78, 43, 86);
    ctx.closePath();
    ctx.fill();
  });
}

function stageFire(fire, seed, heightScale, widthScale, smokeDensity = 0.76) {
  const crest = fire.clusters.reduce((highest, cluster) => cluster.y > highest.y ? cluster : highest);
  const rand = createRandom(seed ^ 0x9ea1);
  const cards = Array.from({ length: 6 }, () => flameCard(rand));
  const sprites = fire.group.children.filter(child => child.isSprite);
  const flames = sprites.filter(sprite => sprite.scale.y > sprite.scale.x);
  const glows = sprites.filter(sprite => sprite.scale.y <= sprite.scale.x);
  const span = crest.width * widthScale;

  // Dress the existing fire cards as three staggered rows rooted on the visible face.
  // A lower front row shows the hot base without cutting off the taller flame tips.
  for (const [i, sprite] of flames.entries()) {
    const row = i % 3;
    const along = (Math.floor(i / 3) + row / 3) / Math.ceil(flames.length / 3) - 0.5;
    const x = crest.x + span * along + rand.range(-2, 2);
    const z = crest.z + row * 9 - 6 + rand.range(-3, 3);
    const h = rand.range(13, 28) * heightScale * (1.13 - row * 0.19);
    sprite.center.set(0.5, 0.10);
    sprite.position.set(x, worldHeightAt(x, z) + 0.1, z);
    sprite.scale.set(h * rand.range(0.48, 0.68), h, 1);
    sprite.material.map = rand.pick(cards);
    sprite.material.rotation = rand.range(-0.14, 0.14);
    sprite.material.color.set([0xe28654, 0xffffff, 0xffca91][row]);
    sprite.material.blending = THREE.NormalBlending;
    sprite.material.opacity = rand.range(0.8, 0.98);
  }
  for (const [i, glow] of glows.entries()) {
    const x = crest.x + span * ((i + 0.5) / glows.length - 0.5);
    const z = crest.z + 15;
    const width = span / glows.length * 1.7;
    glow.scale.set(width, width * 0.39, 1);
    glow.position.set(x, worldHeightAt(x, z) + 3, z);
  }

  // Fan the existing smoke texture into uneven, downwind columns over the same fire line.
  fire.smoke.visible = false;
  for (const offset of [-0.34, -0.09, 0.19, 0.39]) {
    const x = crest.x + span * offset;
    const z = crest.z - 13;
    const y = worldHeightAt(x, z) + 8;
    const rise = rand.range(111, 174);
    for (let i = 0; i < 13; i++) {
      const t = i / 13;
      const smoke = new THREE.Sprite(new THREE.SpriteMaterial({
        map: fire.smoke.material.map, color: i < 4 ? 0x453333 : 0x51424a,
        opacity: smokeDensity * (0.95 - t * 0.74) * rand.range(0.8, 1), transparent: true, depthWrite: false,
      }));
      smoke.position.set(x + 69 * t ** 1.4 + rand.range(-12, 12) * t, y + t * rise, z - t * 39);
      const size = 28 + t * rand.range(55, 84);
      smoke.scale.set(size, size * rand.range(0.68, 1.05), 1);
      fire.group.add(smoke);
    }
  }
  const embers = fire.embers.geometry.attributes.position;
  for (let i = 0; i < embers.count; i++) {
    const x = crest.x + rand.range(-0.49, 0.49) * span;
    const z = crest.z + rand.range(-8, 19);
    embers.setXYZ(i, x, worldHeightAt(x, z) + rand.range(13, 54) * heightScale, z);
  }
  embers.needsUpdate = true;
  fire.embers.material.size = 1.7;
  return crest;
}

function frameRing(scene, camera, target, radius) {
  const ring = createTargetRing(radius);
  ring.position.copy(target).lerp(camera.position, 0.13);
  ring.lookAt(camera.position);
  ring.children.find(child => child.isSprite).material.opacity = 0.24;
  scene.add(ring);
  return ring.position;
}

function lockOn(camera, position, point, ringCenter, radius) {
  camera.updateMatrixWorld();
  const projected = ringCenter.clone().project(camera);
  const depth = -ringCenter.clone().applyMatrix4(camera.matrixWorldInverse).z;
  const size = radius * window.innerHeight / (depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) + 22;
  return {
    position: point,
    distanceKm: position.distanceTo(point) / 1000,
    screen: depth > 0 && projected.z < 1 && Math.abs(projected.x) < 0.86 && Math.abs(projected.y) < 0.82
      ? { x: (projected.x + 1) / 2, y: (1 - projected.y) / 2, size } : undefined,
  };
}

function dressScoopWater(water, seed) {
  const rand = createRandom(seed ^ 0x212e);
  const ripples = paintTexture(256, 256, ctx => {
    ctx.fillStyle = '#258f82';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) {
      const x = rand.range(0, 256);
      const y = rand.range(0, 256);
      const width = rand.range(2, 14);
      const height = rand.range(0.5, 1.5);
      const tilt = rand.range(-0.08, 0.08);
      ctx.fillStyle = i % 3 ? `rgba(173,234,220,${rand.range(0.07, 0.29)})` : '#123e4425';
      for (const dx of [-256, 0, 256]) {
        ctx.beginPath();
        ctx.ellipse(x + dx, y, width, height, tilt, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping;
  ripples.repeat.set(3, 1.6);
  ripples.anisotropy = 4;
  water.mesh.material.map = ripples;
  water.mesh.material.roughness = 0.59;
}

function buildScoopWake(pos, heading, waterY, seed) {
  const rand = createRandom(seed ^ 0xa216);
  const texture = paintTexture(128, 256, ctx => {
    const foam = ctx.createLinearGradient(0, 0, 0, 256);
    foam.addColorStop(0, 'rgba(223,255,249,0)');
    foam.addColorStop(0.11, 'rgba(246,255,255,0.9)');
    foam.addColorStop(0.43, 'rgba(213,251,246,0.38)');
    foam.addColorStop(0.78, 'rgba(168,233,226,0.07)');
    foam.addColorStop(1, 'rgba(168,233,226,0)');
    ctx.strokeStyle = foam;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const x = 64 + 20 * side + rand.range(-5, 5);
        ctx.lineWidth = rand.range(0.65, 2.4);
        ctx.beginPath();
        ctx.moveTo(x, rand.range(8, 36));
        ctx.bezierCurveTo(x + rand.range(-6, 6), 90, x + side * 12, 190, x + side * rand.range(13, 32), 256);
        ctx.stroke();
      }
    }
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(12, 25), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  mesh.position.copy(pos).addScaledVector(directionFrom(heading), -12);
  mesh.position.y = waterY + 0.025;
  mesh.rotation.set(-Math.PI / 2, heading, 0, 'YXZ');
  mesh.renderOrder = 1;
  return mesh;
}

function buildRunwayMarkings(strip, length, seed) {
  const rand = createRandom(seed ^ 0x3601);
  const texture = paintTexture(256, 1024, ctx => {
    const dirt = ctx.createLinearGradient(0, 0, 256, 0);
    dirt.addColorStop(0, '#685641');
    dirt.addColorStop(0.48, '#8c7457');
    dirt.addColorStop(1, '#6c5844');
    ctx.fillStyle = dirt;
    ctx.fillRect(0, 0, 256, 1024);
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = rand.next() < 0.5 ? '#ceb49720' : '#392a2324';
      ctx.fillRect(rand.range(0, 256), rand.range(0, 1024), rand.range(1, 4), rand.range(2, 13));
    }
    ctx.fillStyle = '#e9dcc0';
    for (let z = 218; z < 804; z += 96) ctx.fillRect(125, z, 6, 42);
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(31 + i * 35, 19, 15, 54);
      ctx.fillRect(31 + i * 35, 951, 15, 54);
    }
    ctx.fillStyle = '#e5d8bb';
    ctx.fillRect(7, 18, 2, 988);
    ctx.fillRect(247, 18, 2, 988);
    ctx.font = 'bold 69px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('36', 128, 870);
    ctx.translate(128, 154);
    ctx.rotate(Math.PI);
    ctx.fillText('18', 0, 0);
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(strip.width, length), new THREE.MeshBasicMaterial({ map: texture }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(strip.x, worldHeightAt(strip.x, strip.z) + 0.23, strip.z);
  return mesh;
}

function buildWindsock(position) {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 12, 8), new THREE.MeshStandardMaterial({ color: 0xdddddd }));
  pole.position.y = 6;
  group.add(pole);
  const bands = paintTexture(4, 50, ctx => {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#fff1d5' : '#e74e23';
      ctx.fillRect(0, i * 10, 4, 10);
    }
  });
  const sockGeo = new THREE.CylinderGeometry(1.05, 0.27, 5.5, 12, 1, true);
  const sock = new THREE.Mesh(sockGeo, new THREE.MeshStandardMaterial({ map: bands, side: THREE.DoubleSide, flatShading: true }));
  sock.rotation.z = Math.PI / 2 + 0.12;
  sock.position.set(2.8, 11.4, 0);
  group.add(sock);
  group.position.copy(position);
  return group;
}

function groundShadow(scene, pos, map) {
  // The float bottoms and their shadows meet on the same marked surface.
  const material = new THREE.MeshBasicMaterial({ map, color: 0x161411, transparent: true, opacity: 0.8, depthWrite: false });
  const geometry = new THREE.PlaneGeometry(2, 7.5);
  for (const side of [-1, 1]) {
    const shadow = new THREE.Mesh(geometry, material);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(pos.x + side * 2 - 0.22, worldHeightAt(pos.x, pos.z) + 0.24, pos.z + 0.45);
    scene.add(shadow);
  }
}

function dressStrip(scene, strip, seed) {
  const rand = createRandom(seed ^ 0x7ee5);
  const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 5), new THREE.MeshStandardMaterial({ flatShading: true }), 160);
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  let count = 0;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 40; i++) {
      const z = strip.z + rand.range(-390, 58);
      const x = strip.x + side * rand.range(strip.width * 1.34, strip.width * 5.4);
      if (Math.abs(x - riverXAt(z)) < WORLD.riverWidth * 0.74) continue;
      const y = worldHeightAt(x, z) + 0.65;
      const h = rand.range(5, 14);
      const r = h * rand.range(0.2, 0.28);
      color.set(rand.pick([0x203328, 0x293c2c, 0x202e26, 0x2d3b32]));
      pose.rotation.y = rand.range(0, Math.PI * 2);
      for (const tier of [0, 1]) {
        pose.position.set(x, y + h * (0.34 + tier * 0.32), z);
        pose.scale.set(r * (1 - tier * 0.28), h * 0.69, r * (1 - tier * 0.28));
        pose.updateMatrix();
        crowns.setMatrixAt(count, pose.matrix);
        crowns.setColorAt(count++, color);
      }
    }
  }
  crowns.count = count;
  scene.add(crowns);
}

function titleLockup() {
  const title = document.createElement('header');
  title.setAttribute('aria-label', 'Emberline — Aerial Firefighting');
  title.style.cssText = `position:fixed;z-index:20;top:12%;left:4.5vw;color:#fff3d4;
    font-family:'Segoe UI',Arial,sans-serif;text-shadow:0 3px 16px #211823bb;`;
  title.innerHTML = `
    <div style="width:95%;height:2px;background:linear-gradient(90deg,#ffd23f,#ffe9b225)"></div>
    <h1 style="margin:.07em 0 .05em;font-size:clamp(42px,9.3vw,138px);font-weight:900;
      line-height:.96;letter-spacing:-.042em">EMBERLINE</h1>
    <div style="font-size:clamp(14px,2.45vw,32px);font-weight:800;letter-spacing:.18em">AERIAL FIREFIGHTING</div>
    <div style="margin-top:.7em;font-size:clamp(11px,1.45vw,21px);font-weight:800;letter-spacing:.23em;color:#ffd681">SCOOP · DROP · RETURN</div>`;
  document.body.appendChild(title);
}

function runCoverShot(seed) {
  const { renderer, scene, camera, plane, fire, planeLight } = buildWorld(seed);
  const crest = stageFire(fire, seed, 1.22, 1.7, 0.55);
  const heading = -0.2;
  const bank = 0.2;
  const pitch = -0.03;
  const pos = new THREE.Vector3(crest.x - 2, crest.y + 27, crest.z + 149);
  plane.group.position.copy(pos);
  faceHeading(plane.group, heading, bank, pitch);
  plane.setBank(bank);

  frameChase(camera, pos, heading, bank, {
    distance: 20, height: 8.5, shoulder: 5,
    focus: new THREE.Vector3(crest.x - 25, crest.y + 17, crest.z + 6),
  });
  aimPlaneLight(planeLight, pos, camera);

  // The ring leads into the right shoulder of the same fire line, not the next valley.
  const x = crest.x + crest.width * 0.28;
  const z = crest.z + 11;
  frameRing(scene, camera, new THREE.Vector3(x, worldHeightAt(x, z) + 19, z), 17);

  titleLockup();
  paintTwiceThenReady(renderer, scene, camera);
}

function runCockpitShot(seed) {
  const { renderer, scene, camera, plane, fire, planeLight } = buildWorld(seed);
  const crest = stageFire(fire, seed, 1.32, 1.78, 0.72);
  const x = crest.x + crest.width * 0.28;
  const z = crest.z + 11;
  const point = new THREE.Vector3(x, worldHeightAt(x, z) + 37, z);
  const pos = new THREE.Vector3(crest.x + 10, crest.y + 33, crest.z + 160);
  const heading = Math.atan2(pos.x - point.x, pos.z - point.z);
  const bank = 0.075;
  const pitch = -0.06;
  plane.group.position.copy(pos);
  faceHeading(plane.group, heading, bank, pitch);
  plane.setBank(bank);

  // Look from the existing aircraft just above its canopy, forward over the nose.
  camera.position.copy(plane.group.localToWorld(new THREE.Vector3(0, 1.58, -1.32)));
  camera.up.set(0, 1, 0).applyQuaternion(plane.group.quaternion);
  camera.lookAt(camera.position.clone().add(directionFrom(heading)).add(new THREE.Vector3(0, -0.29, 0)));
  camera.fov = 72;
  camera.near = 0.16;
  camera.updateProjectionMatrix();
  aimPlaneLight(planeLight, pos, camera);
  const radius = 14;
  const ringCenter = frameRing(scene, camera, point, radius);

  setHud(fire, { ...aircraftHud(pos, heading, bank, pitch), airspeedKt: 105, verticalSpeedFpm: -310,
    tankFraction: 1, tanksDelivered: 2, missionText: 'LINE UP · DROP ON FLAME',
    target: lockOn(camera, pos, point, ringCenter, radius) }, { cockpit: true });
  paintTwiceThenReady(renderer, scene, camera);
}

function runScoopShot(seed) {
  const { renderer, scene, camera, plane, water, fire, effects, drop, scoop, planeLight } = buildWorld(seed);
  stageFire(fire, seed, 1.22, 1.75);
  dressScoopWater(water, seed);
  const z = 670;
  const waterY = water.mesh.geometry.attributes.position.getY(0);
  const heading = Math.atan2(riverXAt(z + 2) - riverXAt(z - 2), 4);
  const forward = directionFrom(heading);
  const bank = -0.026;
  const pitch = 0.018;
  const pos = new THREE.Vector3(riverXAt(z), waterY + 2, z);
  plane.group.position.copy(pos);
  faceHeading(plane.group, heading, bank, pitch);
  plane.setBank(bank);

  frameChase(camera, pos, heading, bank, {
    distance: 32, height: 14.5, shoulder: 18, fov: 54,
    focus: new THREE.Vector3(riverXAt(z - 58) - 13, waterY - 2.5, z - 58),
  });
  aimPlaneLight(planeLight, pos, camera);
  scene.add(buildScoopWake(pos, heading, waterY, seed));

  scoop.material.map = drop.material.map;
  scoop.material.color.set(0xf2ffff);
  scoop.material.size = 1.32;
  for (const distance of [10, 5, 1.35]) {
    for (const side of [-1, 1]) {
      const origin = plane.group.localToWorld(new THREE.Vector3(side * 2, -1.8, 1.25));
      effects.spawnScoop(origin.addScaledVector(forward, -distance));
    }
    effects.update(0.13);
  }

  setHud(fire, { ...aircraftHud(pos, heading, bank, pitch, pos.y - waterY), airspeedKt: 58, throttle: 0.55,
    tankFraction: 3 / 8, tanksDelivered: 2, missionText: 'SCOOP WATER FROM RIVER' });
  paintTwiceThenReady(renderer, scene, camera);
}

function runDropShot(seed) {
  const { renderer, scene, camera, plane, fire, effects, drop, planeLight } = buildWorld(seed);
  const crest = stageFire(fire, seed, 1.48, 2.05);
  const heading = 0.11;
  const forward = directionFrom(heading);
  const bank = -0.1;
  const pitch = -0.04;
  const pos = new THREE.Vector3(crest.x + 30, crest.y + 56, crest.z + 69);
  plane.group.position.copy(pos);
  faceHeading(plane.group, heading, bank, pitch);
  plane.setBank(bank);

  frameChase(camera, pos, heading, bank, {
    distance: 28, height: 9, shoulder: 9,
    focus: new THREE.Vector3(crest.x + 22, crest.y + 40, crest.z + 7),
  });
  aimPlaneLight(planeLight, pos, camera);

  // Age successive pockets from tail to belly so the plume is attached at release and
  // opens as it falls. Pink-white retardant stays distinct from the orange fire below.
  const release = plane.group.localToWorld(new THREE.Vector3(0, -1.3, 0.4));
  drop.material.color.set(0xffa196);
  drop.material.size = 2.8;
  drop.material.opacity = 0.74;
  // The whole particle pool sorts as one transparent object; put the foreground release
  // after the distant fire cards so the small, fresh burst is not painted over.
  drop.renderOrder = 1;
  for (let i = 6; i >= 0; i--) {
    effects.spawnDrop(release.clone().addScaledVector(forward, -1.8 * i), forward);
    effects.update(i > 0 ? 0.085 : 0.06);
  }
  const x = crest.x + crest.width * 0.29;
  const z = crest.z + 8;
  const point = new THREE.Vector3(x, crest.y + 39, z);
  const radius = 10;
  const ringCenter = frameRing(scene, camera, point, radius);

  setHud(fire, { ...aircraftHud(pos, heading, bank, pitch), airspeedKt: 72, throttle: 0.5,
    verticalSpeedFpm: -160, tankFraction: 0, tanksDelivered: 3, missionText: 'RETARDANT AWAY · CLEAR THE RIDGE',
    target: lockOn(camera, pos, point, ringCenter, radius) });
  paintTwiceThenReady(renderer, scene, camera);
}

function runTouchdownShot(seed) {
  const { renderer, scene, camera, plane, fire, planeLight } = buildWorld(seed);
  stageFire(fire, seed, 1.31, 1.85, 1.04);
  const strip = WORLD.strip;
  const length = strip.length * 0.75;
  const z = strip.z + length * 0.34 - 4;
  const groundY = worldHeightAt(strip.x, z);
  const heading = 0;
  const pitch = 0.021;
  const pos = new THREE.Vector3(strip.x, groundY + 2.23, z);
  plane.group.position.copy(pos);
  faceHeading(plane.group, heading, 0, pitch);

  // Approach from the south so the runway's vanishing point opens onto the fire ridge.
  frameChase(camera, pos, heading, 0, {
    distance: 31, height: 9.4, shoulder: -10, fov: 49,
    focus: new THREE.Vector3(strip.x - 3, groundY + 2, strip.z - 19),
  });
  aimPlaneLight(planeLight, pos, camera);
  scene.add(buildRunwayMarkings(strip, length, seed));
  groundShadow(scene, pos, fire.smoke.material.map);
  const sockX = strip.x + strip.width * 0.91;
  const sockZ = strip.z + 28;
  scene.add(buildWindsock(new THREE.Vector3(sockX, worldHeightAt(sockX, sockZ), sockZ)));
  dressStrip(scene, strip, seed);

  const hud = setHud(fire, { ...aircraftHud(pos, heading, 0, pitch), airspeedKt: 32, throttle: 0.15,
    fuelFraction: 0.58, tankFraction: 0, tanksDelivered: 3, missionText: 'RETURN TO BASE · ON THE STRIP',
    target: { position: strip } });
  const stamp = document.createElement('div');
  stamp.className = 'el-panel';
  stamp.style.cssText = `position:absolute;left:19%;bottom:26px;width:min(480px,53vw);padding:11px 16px;
    border-left:4px solid var(--amber);background:#102126d9;color:var(--mint);font-size:clamp(12px,1.85vw,24px);`;
  stamp.innerHTML = `MISSION COMPLETE <time datetime="PT4M12S" style="float:right;color:var(--amber)">04:12</time>
    <div style="color:#e9fff2;font-size:.62em;margin-top:4px">— 3 TANKS DELIVERED</div>`;
  hud.root.appendChild(stamp);
  paintTwiceThenReady(renderer, scene, camera);
}

const SHOTS = {
  cover: runCoverShot,
  cockpit: runCockpitShot,
  scoop: runScoopShot,
  drop: runDropShot,
  touchdown: runTouchdownShot,
};

export function runShot(name, seed) {
  const fn = Object.hasOwn(SHOTS, name) ? SHOTS[name] : SHOTS.cover;
  // The water texture and particle bursts still use Math.random. Seed just this synchronous
  // staging pass; restore the browser RNG before handing off to requestAnimationFrame.
  const random = Math.random;
  Math.random = mulberry32(seed ^ 0x5a07);
  try {
    fn(seed);
  } finally {
    Math.random = random;
  }
}

export default runShot;
