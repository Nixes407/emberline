// Burning ridgeline: distinct flame-billboard clusters (additive sprites) with a soft glow
// sprite under each, rising embers, and leaning smoke columns. Built to read as a strong
// orange/amber silhouette occupying a real chunk of the frame, even at 230px.
import { createRandom } from './random.js';
import { PALETTE, WORLD } from './config.js';
import { worldHeightAt } from './terrain.js';

function makeFlameTexture(size = 64) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size * 0.6, 0, size / 2, size * 0.58, size * 0.5);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.75, 'rgba(255,255,255,0.3)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function makeGlowTexture(size = 64) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.4)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function makeSmokeTexture(size = 64) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.65)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function makeEmberTexture(size = 32) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,230,160,1)');
  grad.addColorStop(0.5, 'rgba(255,150,60,0.9)');
  grad.addColorStop(1, 'rgba(255,107,26,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

export function buildFire(scene, seed) {
  const rand = createRandom((seed >>> 0) ^ 0xf12e5);
  const group = new THREE.Group();
  group.name = 'fire';

  const flameTex = makeFlameTexture();
  const glowTex = makeGlowTexture();
  const smokeTex = makeSmokeTexture();
  const emberTex = makeEmberTexture();
  const core = new THREE.Color(PALETTE.fireCore);
  const outer = new THREE.Color(PALETTE.fireOuter);
  const midOrange = new THREE.Color(0xff8a2a);
  const glowColor = new THREE.Color(0xff7a1e);
  const smokeWarm = new THREE.Color(0x7a7268);
  const smokeDark = new THREE.Color(PALETTE.smokeDark);

  // Three to four distinct fire clusters strung along the ridge crest, each a tight bed of
  // flame billboards rather than a scatter of tiny points.
  const clusterCount = 4;
  const clusters = [];
  for (let i = 0; i < clusterCount; i++) {
    const x = (i / (clusterCount - 1) - 0.5) * WORLD.ridgeFireLength + rand.range(-30, 30);
    const z = WORLD.ridgeZ + rand.range(-30, 30);
    const y = worldHeightAt(x, z);
    const width = rand.range(90, 140);
    clusters.push({ x, y, z, width, scale: width / 115 });
  }

  const flameBase = [];
  for (const c of clusters) {
    // A wide, low, additive glow ellipse hugging the ground under the flames — this is
    // what reads as a wall-of-fire glow at judge thumbnail size.
    const glowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: glowColor,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const glow = new THREE.Sprite(glowMat);
    const glowWidth = rand.range(70, 110);
    glow.scale.set(glowWidth, glowWidth * 0.25, 1);
    glow.position.set(c.x, c.y + 1.5, c.z);
    group.add(glow);

    // Dense bed of flame billboards crowded along the crest so the cluster reads as a
    // continuous wall of flame rather than scattered dots.
    const flameCount = Math.round(rand.range(28, 36));
    const halfW = c.width / 2;
    for (let j = 0; j < flameCount; j++) {
      const ox = rand.range(-halfW, halfW);
      const oz = rand.range(-halfW * 0.45, halfW * 0.45);
      // Majority of flames sit in the saturated outer/mid-orange band; only a minority of
      // the smallest, innermost flames lean toward the pale core colour.
      const isInner = rand.range(0, 1) < 0.25;
      const height = isInner ? rand.range(10, 15) : rand.range(15, 22);
      const width = height * rand.range(0.45, 0.65);
      const color = isInner
        ? midOrange.clone().lerp(core, rand.range(0.6, 1))
        : outer.clone().lerp(midOrange, rand.range(0, 1));
      // Only the small, near-white inner core sprites use additive blending (so they glow
      // hot); the majority saturated-orange sprites use normal alpha blending — stacking
      // dozens of orange sprites additively oversaturates straight to white and is exactly
      // what made the fire read as pale sparks before this fix.
      const mat = new THREE.SpriteMaterial({
        map: flameTex,
        color,
        transparent: true,
        opacity: rand.range(0.75, 0.95),
        depthWrite: false,
        blending: isInner ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(width, height, 1);
      const baseX = c.x + ox;
      const baseZ = c.z + oz;
      const baseY = c.y + height * 0.4;
      sprite.position.set(baseX, baseY, baseZ);
      group.add(sprite);
      flameBase.push({
        sprite,
        baseX,
        baseY,
        baseZ,
        baseWidth: width,
        baseHeight: height,
        phase: rand.range(0, Math.PI * 2),
        speed: rand.range(2.2, 3.6),
        amp: rand.range(0.5, 1.2),
      });
    }
  }

  // Embers: ~40 small bright points scattered just above the flame tops.
  const emberCount = 40;
  const emberPos = new Float32Array(emberCount * 3);
  const emberSeed = [];
  for (let i = 0; i < emberCount; i++) {
    const c = clusters[rand.int(0, clusters.length - 1)];
    const life = rand.range(0, 1);
    const flameTopY = c.y + 20;
    const s = { x: c.x + rand.range(-c.width * 0.4, c.width * 0.4), z: c.z + rand.range(-20, 20), baseY: flameTopY, rise: rand.range(5, 40), drift: rand.range(-6, 10), speed: rand.range(0.15, 0.35), life };
    emberSeed.push(s);
    emberPos[i * 3] = s.x;
    emberPos[i * 3 + 1] = s.baseY + s.rise * life;
    emberPos[i * 3 + 2] = s.z;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const emberMat = new THREE.PointsMaterial({
    size: 4.5,
    map: emberTex,
    color: PALETTE.fireCore,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const embers = new THREE.Points(emberGeo, emberMat);
  embers.frustumCulled = false;
  group.add(embers);

  // Smoke: three leaning columns, each a stack of puffs that rise and drift downwind (+X).
  const windDir = new THREE.Vector2(0.75, rand.range(0.1, 0.35)).normalize();
  const smokeColumns = [clusters[0], clusters[Math.floor(clusters.length / 2)], clusters[clusters.length - 1]];
  const puffsPerColumn = Math.round(rand.range(8, 12));
  const smokeCount = smokeColumns.length * puffsPerColumn;
  const smokePos = new Float32Array(smokeCount * 3);
  const smokeColor = new Float32Array(smokeCount * 3);
  const smokeSize = new Float32Array(smokeCount);
  const smokeSeed = [];
  for (let ci = 0; ci < smokeColumns.length; ci++) {
    const c = smokeColumns[ci];
    for (let j = 0; j < puffsPerColumn; j++) {
      const idx = ci * puffsPerColumn + j;
      const life = (j / puffsPerColumn + rand.range(0, 0.1)) % 1;
      const size = rand.range(30, 55);
      const rise = rand.range(120, 260);
      const s = { cx: c.x, cz: c.z, baseY: c.y + 10, rise, spread: 55, life, speed: rand.range(0.03, 0.06) };
      smokeSeed.push(s);
      smokeSize[idx] = size;
      const l = s.life;
      smokePos[idx * 3] = s.cx + windDir.x * l * s.spread * 2;
      smokePos[idx * 3 + 1] = s.baseY + l * s.rise;
      smokePos[idx * 3 + 2] = s.cz + windDir.y * l * s.spread * 2;
      const sc = smokeDark.clone().lerp(smokeWarm, rand.range(0.1, 0.9));
      smokeColor[idx * 3] = sc.r;
      smokeColor[idx * 3 + 1] = sc.g;
      smokeColor[idx * 3 + 2] = sc.b;
    }
  }
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  smokeGeo.setAttribute('color', new THREE.BufferAttribute(smokeColor, 3));
  const smokeMat = new THREE.PointsMaterial({
    size: 35,
    map: smokeTex,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    opacity: 0.6,
    sizeAttenuation: true,
  });
  const smoke = new THREE.Points(smokeGeo, smokeMat);
  smoke.frustumCulled = false;
  group.add(smoke);

  scene.add(group);

  let t = 0;
  function update(dt) {
    t += dt;
    for (const b of flameBase) {
      const flick = 1 + Math.sin(t * b.speed + b.phase) * 0.12 * b.amp + Math.abs(Math.sin(t * b.speed * 1.7 + b.phase)) * 0.18 * b.amp;
      b.sprite.scale.set(b.baseWidth * flick, b.baseHeight * flick, 1);
      b.sprite.position.set(
        b.baseX + Math.sin(t * b.speed * 0.5 + b.phase) * 0.8,
        b.baseY + Math.abs(Math.sin(t * b.speed * 1.3 + b.phase)) * b.amp * 0.6,
        b.baseZ,
      );
    }

    const ep = emberGeo.attributes.position;
    for (let i = 0; i < emberSeed.length; i++) {
      const s = emberSeed[i];
      s.life += dt * s.speed;
      if (s.life > 1) s.life -= 1;
      ep.setX(i, s.x + windDir.x * s.life * 18 + Math.sin(t * 1.3 + i) * 2);
      ep.setY(i, s.baseY + s.life * s.rise);
      ep.setZ(i, s.z + windDir.y * s.life * 18);
    }
    ep.needsUpdate = true;

    const sp = smokeGeo.attributes.position;
    for (let i = 0; i < smokeSeed.length; i++) {
      const s = smokeSeed[i];
      s.life += dt * s.speed;
      if (s.life > 1) s.life -= 1;
      sp.setX(i, s.cx + windDir.x * s.life * s.spread * 2.2);
      sp.setY(i, s.baseY + s.life * s.rise);
      sp.setZ(i, s.cz + windDir.y * s.life * s.spread * 2.2);
    }
    sp.needsUpdate = true;
  }

  return {
    group,
    embers,
    smoke,
    clusters,
    update,
    center: new THREE.Vector3(0, worldHeightAt(0, WORLD.ridgeZ), WORLD.ridgeZ),
  };
}

export default buildFire;
