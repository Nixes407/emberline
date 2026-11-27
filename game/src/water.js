// River/sea water surface: turquoise, with animated specular sparkle baked into a
// scrolling canvas texture so it costs a single draw call and needs no per-frame JS work
// from the caller (the sparkle animates itself via Object3D.onBeforeRender).
import { PALETTE, WORLD } from './config.js';
import { riverXAt } from './terrain.js';

function makeWaterTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const base = new THREE.Color(PALETTE.river);
  const deep = new THREE.Color(PALETTE.riverDeep);
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, `#${base.getHexString()}`);
  grad.addColorStop(1, `#${deep.getHexString()}`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 140; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() * 1.6 + 0.3;
    const a = Math.random() * 0.55 + 0.1;
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return new THREE.CanvasTexture(canvas);
}

export function buildWater(scene) {
  const texture = makeWaterTexture();
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(10, 40);

  const material = new THREE.MeshStandardMaterial({
    map: texture,
    color: 0xffffff,
    roughness: 0.28,
    metalness: 0.1,
    transparent: true,
    opacity: 0.92,
  });

  // A ribbon following the river's winding centerline, built once as one BufferGeometry.
  const samples = 160;
  const half = WORLD.riverWidth / 2;
  const positions = new Float32Array(samples * 2 * 3);
  const uvs = new Float32Array(samples * 2 * 2);
  const zStart = -WORLD.half;
  const zEnd = WORLD.half;
  for (let i = 0; i < samples; i++) {
    const t = i / (samples - 1);
    const z = zStart + t * (zEnd - zStart);
    const cx = riverXAt(z);
    const idx = i * 2;
    positions[idx * 3] = cx - half;
    positions[idx * 3 + 1] = -1.4;
    positions[idx * 3 + 2] = z;
    positions[(idx + 1) * 3] = cx + half;
    positions[(idx + 1) * 3 + 1] = -1.4;
    positions[(idx + 1) * 3 + 2] = z;
    uvs[idx * 2] = 0;
    uvs[idx * 2 + 1] = t * 40;
    uvs[(idx + 1) * 2] = 1;
    uvs[(idx + 1) * 2 + 1] = t * 40;
  }
  const indices = [];
  for (let i = 0; i < samples - 1; i++) {
    const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'water';
  const clock = { last: performance.now() };
  mesh.onBeforeRender = () => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - clock.last) / 1000);
    clock.last = now;
    texture.offset.y -= dt * 0.12;
  };
  scene.add(mesh);

  return { mesh, texture };
}

export default buildWater;
