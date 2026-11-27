// Sky gradient dome (indigo zenith to amber horizon), a low glowing sun disc,
// thin drifting cloud layers, and warm haze fog.
import { createRandom } from './random.js';
import { PALETTE, CAMERA } from './config.js';

function makeRadialTexture(stops, size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [offset, color] of stops) grad.addColorStop(offset, color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function makeCloudTexture(rand, size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const blobs = 10 + Math.floor(rand.range(0, 6));
  for (let i = 0; i < blobs; i++) {
    const x = rand.range(size * 0.15, size * 0.85);
    const y = rand.range(size * 0.35, size * 0.65);
    const r = rand.range(size * 0.08, size * 0.22);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const alpha = rand.range(0.18, 0.4);
    g.addColorStop(0, `rgba(255,244,230,${alpha})`);
    g.addColorStop(1, 'rgba(255,244,230,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function buildSky(scene, seed) {
  const rand = createRandom((seed >>> 0) ^ 0x51ee5);
  const radius = CAMERA.far * 0.92;

  // Gradient dome: a full inverted sphere (not just a cap) so there is never a gap to the
  // renderer's clear colour, however far the camera pitches up or down — vertex-coloured
  // from indigo zenith through amber horizon. Below the horizon is normally hidden behind
  // the terrain, so it stays flat at the horizon colour rather than its own gradient: an
  // elevated camera's visual horizon dips slightly below the dome's mathematical one, and
  // any steeper gradient there used to show through as a dark band right above the ridgeline.
  const domeGeo = new THREE.SphereGeometry(radius, 24, 16);
  const zenith = new THREE.Color(PALETTE.skyZenith);
  const mid = new THREE.Color(PALETTE.skyMid);
  const horizon = new THREE.Color(PALETTE.skyHorizon);
  const pos = domeGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const ny = pos.getY(i) / radius; // -1 (nadir) .. 0 (horizon) .. 1 (zenith)
    const t = Math.min(1, Math.max(0, ny) / 0.6);
    const c = t < 0.5 ? horizon.clone().lerp(mid, t * 2) : mid.clone().lerp(zenith, (t - 0.5) * 2);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  domeGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const domeMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.renderOrder = -10;
  dome.name = 'skyDome';
  // Recenter on the camera every frame: a static dome's far vertices (radius ~5980) plus the
  // camera's distance from the origin can exceed camera.far (6500) as the plane flies away
  // from spawn, clipping a hole straight through the sky in whatever direction it is looking.
  // Keeping the dome camera-centered makes every vertex exactly `radius` away, always, like a
  // real skybox.
  dome.onBeforeRender = (renderer, sceneArg, cam) => dome.position.copy(cam.position);
  scene.add(dome);

  // Low sun disc with glow, hanging toward the ridge the player will fly over.
  const sunDir = new THREE.Vector3(0.25, 0.14, -1).normalize();
  const sunDistance = radius * 0.97;
  const sunPos = sunDir.clone().multiplyScalar(sunDistance);

  const haloTex = makeRadialTexture([
    [0, 'rgba(255,241,194,0.95)'],
    [0.25, 'rgba(255,214,140,0.55)'],
    [0.6, 'rgba(255,178,90,0.18)'],
    [1, 'rgba(255,178,90,0)'],
  ]);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: 0xffffff, transparent: true, depthWrite: false, depthTest: true, fog: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(1400);
  halo.position.copy(sunPos);
  halo.renderOrder = -9;
  scene.add(halo);

  const coreTex = makeRadialTexture([
    [0, 'rgba(255,255,255,1)'],
    [0.5, 'rgba(255,241,194,0.9)'],
    [1, 'rgba(255,241,194,0)'],
  ]);
  const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: coreTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  core.scale.setScalar(260);
  core.position.copy(sunPos);
  core.renderOrder = -8;
  scene.add(core);

  // Thin cloud layers: a few large soft planes, high up, drifting very slowly.
  const cloudGroup = new THREE.Group();
  cloudGroup.name = 'clouds';
  const cloudTex = makeCloudTexture(rand);
  const layerCount = 3;
  const clock = { t: 0, last: performance.now() };
  for (let i = 0; i < layerCount; i++) {
    const mat = new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, opacity: rand.range(0.5, 0.85) });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2600, 1100), mat);
    plane.position.set(rand.range(-800, 800), 420 + i * 140, -900 - i * 400);
    plane.rotation.x = -Math.PI / 2 + rand.range(-0.08, 0.08);
    plane.renderOrder = -7;
    const speed = 1.2 + i * 0.6;
    plane.onBeforeRender = () => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - clock.last) / 1000);
      clock.last = now;
      mat.map.offset.x += dt * speed * 0.0006;
    };
    cloudGroup.add(plane);
  }
  scene.add(cloudGroup);

  scene.fog = new THREE.Fog(PALETTE.skyHorizon, 900, CAMERA.far * 0.85);

  return { dome, halo, core, clouds: cloudGroup, sunDirection: sunDir };
}

export default buildSky;
