// Procedural ridge terrain: heightfield mesh (vertex-coloured pine green), a winding
// turquoise-banked river carved through it, and distant mountain silhouettes.
import { createRandom } from './random.js';
import { PALETTE, WORLD } from './config.js';

const tmpColor = new THREE.Color();
const low = new THREE.Color(PALETTE.ridgeLow);
const high = new THREE.Color(PALETTE.ridgeHigh);
const rock = new THREE.Color(PALETTE.ridgeRock);
const dirt = new THREE.Color(PALETTE.dirt);
const bank = new THREE.Color(PALETTE.river).lerp(new THREE.Color(0x224a3e), 0.5);

// Smooth 2D value noise built on a seeded permutation table — no external deps.
function makeNoise2D(rand) {
  const SIZE = 256;
  const MASK = SIZE - 1;
  const perm = new Uint8Array(SIZE * 2);
  const table = new Uint8Array(SIZE);
  for (let i = 0; i < SIZE; i++) table[i] = i;
  for (let i = SIZE - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const t = table[i];
    table[i] = table[j];
    table[j] = t;
  }
  for (let i = 0; i < SIZE * 2; i++) perm[i] = table[i & MASK];
  const grad = new Float32Array(SIZE * 2);
  for (let i = 0; i < SIZE; i++) {
    const a = rand() * Math.PI * 2;
    grad[i * 2] = Math.cos(a);
    grad[i * 2 + 1] = Math.sin(a);
  }
  function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  function dot(ix, iy, x, y) {
    const idx = perm[(ix & MASK) + perm[iy & MASK]] & MASK;
    return grad[idx * 2] * (x - ix) + grad[idx * 2 + 1] * (y - iy);
  }
  return function noise2D(x, y) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const sx = fade(x - x0);
    const sy = fade(y - y0);
    const n0 = dot(x0, y0, x, y);
    const n1 = dot(x0 + 1, y0, x, y);
    const ix0 = n0 + sx * (n1 - n0);
    const n2 = dot(x0, y0 + 1, x, y);
    const n3 = dot(x0 + 1, y0 + 1, x, y);
    const ix1 = n2 + sx * (n3 - n2);
    return (ix0 + sy * (ix1 - ix0)) * 1.4;
  };
}

function fbm(noise, x, y, octaves, lacunarity, gain) {
  let amp = 1, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x * freq, y * freq) * amp;
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// The river's wander offsets and the ground-height function, set by buildTerrain and reused by
// modules (water.js, fire.js, missions.js) that need the exact same terrain without holding a
// reference to the instance built by main.js.
let currentRiverOffsets = { p1: 0, p2: 0, p3: 0 };
let currentHeightAt = () => 0;

/** Ground height at (x, z) for the most recently built terrain. */
export function worldHeightAt(x, z) {
  return currentHeightAt(x, z);
}

/** River centerline x at a given z — a lazy double-sine wander, using the last built terrain's seed. */
export function riverXAt(z, seedOffsets = currentRiverOffsets) {
  const { p1, p2, p3 } = seedOffsets;
  return (
    Math.sin(z * WORLD.riverFrequency + p1) * WORLD.riverAmplitude +
    Math.sin(z * WORLD.riverFrequency * 2.3 + p2) * WORLD.riverAmplitude * 0.32 +
    Math.sin(z * WORLD.riverFrequency * 0.5 + p3) * WORLD.riverAmplitude * 0.18
  );
}

export function buildTerrain(scene, seed) {
  const rand = createRandom((seed >>> 0) ^ 0xa5a5a5);
  const noise = makeNoise2D(rand.next);
  const riverOffsets = { p1: rand.range(0, Math.PI * 2), p2: rand.range(0, Math.PI * 2), p3: rand.range(0, Math.PI * 2) };
  currentRiverOffsets = riverOffsets;
  const ridgeCrestSeed = rand.range(0, 1000);

  function ridgeBump(x, z) {
    const dz = z - WORLD.ridgeZ;
    const envelope = Math.exp(-(dz * dz) / (2 * WORLD.ridgeHalfWidth * WORLD.ridgeHalfWidth));
    const crest = 0.6 + 0.4 * Math.sin(x * 0.006 + ridgeCrestSeed) + 0.25 * Math.sin(x * 0.017 + ridgeCrestSeed * 1.7);
    return envelope * WORLD.ridgeAmplitude * crest;
  }

  function stripFlatten(x, z, h) {
    const s = WORLD.strip;
    const dx = Math.abs(x - s.x);
    const dz = Math.abs(z - s.z);
    const t = smoothstep(s.width * 1.8, s.width * 0.9, dx) * smoothstep(s.length * 0.65, s.length * 0.4, dz);
    return h * (1 - t) + 2.5 * t;
  }

  /** Terrain height (world units) before the river carve. */
  function baseHeight(x, z) {
    const rolling = fbm(noise, x * 0.0035, z * 0.0035, 4, 2.05, 0.5) * 55;
    const detail = fbm(noise, x * 0.015, z * 0.015, 3, 2.1, 0.5) * 10;
    const ridge = ridgeBump(x, z);
    return rolling + detail + ridge;
  }

  function heightAt(x, z) {
    let h = baseHeight(x, z);
    const riverX = riverXAt(z, riverOffsets);
    const d = Math.abs(x - riverX);
    const half = WORLD.riverWidth / 2;
    if (d < half * 3) {
      const carve = 1 - smoothstep(half, half * 3, d);
      h = h * (1 - carve) + -3 * carve;
    }
    h = stripFlatten(x, z, h);
    return h;
  }
  currentHeightAt = heightAt;

  const seg = WORLD.terrainSegments;
  const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const riverHalf = WORLD.riverWidth / 2;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);

    const riverX = riverXAt(z, riverOffsets);
    const d = Math.abs(x - riverX);
    let c;
    if (d < riverHalf) {
      c = bank.clone().lerp(low, 0.25);
    } else {
      const slopeMix = smoothstep(0, 70, h);
      c = low.clone().lerp(high, slopeMix);
      if (d < riverHalf * 2.2) c = c.lerp(bank, smoothstep(riverHalf * 2.2, riverHalf, d) * 0.6);
      if (h > 95) c = c.lerp(rock, smoothstep(95, 170, h));
      const s = WORLD.strip;
      const dx = Math.abs(x - s.x);
      const dz = Math.abs(z - s.z);
      const stripT = smoothstep(s.width * 1.8, s.width * 0.9, dx) * smoothstep(s.length * 0.65, s.length * 0.4, dz);
      if (stripT > 0) c = c.lerp(dirt, stripT);
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 1,
    metalness: 0,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = false;
  mesh.name = 'terrain';
  scene.add(mesh);

  // Distant mountain range: a single continuous ridge band (a flattened ring, inner edge
  // low and smooth, outer edge serrated with layered sine noise into irregular peaks) so
  // the horizon reads as one unbroken range instead of isolated cones.
  const innerR = 3200;
  const outerR = 3900;
  const ringSegments = 96;
  const mountainLow = new THREE.Color(PALETTE.ridgeLow).lerp(new THREE.Color(0x0a1424), 0.55);
  const mountainHigh = mountainLow.clone().lerp(new THREE.Color(0x4a5a72), 0.55);
  const mountainGeo = new THREE.RingGeometry(innerR, outerR, ringSegments, 1);
  mountainGeo.rotateX(-Math.PI / 2);
  const mPos = mountainGeo.attributes.position;
  const mColors = new Float32Array(mPos.count * 3);
  const peakSeed = rand.range(0, 1000);
  for (let i = 0; i < mPos.count; i++) {
    const x = mPos.getX(i);
    const z = mPos.getZ(i);
    const r = Math.sqrt(x * x + z * z);
    const outerT = smoothstep(innerR, outerR, r);
    const ang = Math.atan2(z, x);
    const serration =
      fbm(noise, Math.cos(ang) * 6 + peakSeed, Math.sin(ang) * 6 + peakSeed, 4, 2.1, 0.5) * 0.5 + 0.5;
    const peakHeight = 90 + serration * 130; // 90-220 amplitude range
    const y = outerT * peakHeight - 15;
    mPos.setY(i, y);
    const c = mountainLow.clone().lerp(mountainHigh, outerT * (0.5 + 0.5 * serration));
    mColors[i * 3] = c.r;
    mColors[i * 3 + 1] = c.g;
    mColors[i * 3 + 2] = c.b;
  }
  mountainGeo.setAttribute('color', new THREE.BufferAttribute(mColors, 3));
  mountainGeo.computeVertexNormals();
  const mountainGroup = new THREE.Mesh(
    mountainGeo,
    new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }),
  );
  mountainGroup.name = 'mountains';
  scene.add(mountainGroup);

  return {
    mesh,
    mountains: mountainGroup,
    heightAt,
    riverXAt: (z) => riverXAt(z, riverOffsets),
    riverWidth: WORLD.riverWidth,
    ridgeZ: WORLD.ridgeZ,
    strip: WORLD.strip,
  };
}

export default buildTerrain;
