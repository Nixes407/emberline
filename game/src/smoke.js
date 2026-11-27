// Retardant/water drop plume (white, falling, spreading) and scoop spray (off the floats).
// A small pool of Points systems is reused across spawns to keep draw calls flat.
import { PALETTE } from './config.js';

function makeSoftDot(size = 32, rgb = '255,255,255') {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, `rgba(${rgb},0.85)`);
  grad.addColorStop(0.6, `rgba(${rgb},0.4)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

class ParticleSystem {
  constructor(scene, count, texture, materialOpts) {
    this.count = count;
    this.alive = new Float32Array(count); // remaining life 0..1, 0 = dead
    this.vel = new Float32Array(count * 3);
    this.gravity = new Float32Array(count); // per-particle gravity scale
    const positions = new Float32Array(count * 3);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.mat = new THREE.PointsMaterial({ map: texture, transparent: true, depthWrite: false, sizeAttenuation: true, ...materialOpts });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.cursor = 0;
    scene.add(this.points);
  }

  spawn(position, velocity, life, gravityScale = 1) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.count;
    const p = this.geo.attributes.position;
    p.setXYZ(i, position.x, position.y, position.z);
    this.vel[i * 3] = velocity.x;
    this.vel[i * 3 + 1] = velocity.y;
    this.vel[i * 3 + 2] = velocity.z;
    this.alive[i] = life;
    this.gravity[i] = gravityScale;
    p.needsUpdate = true;
  }

  update(dt) {
    const p = this.geo.attributes.position;
    let any = false;
    for (let i = 0; i < this.count; i++) {
      if (this.alive[i] <= 0) continue;
      any = true;
      this.alive[i] -= dt * 0.45;
      this.vel[i * 3 + 1] -= 9.8 * this.gravity[i] * dt;
      p.setX(i, p.getX(i) + this.vel[i * 3] * dt);
      p.setY(i, Math.max(-5, p.getY(i) + this.vel[i * 3 + 1] * dt));
      p.setZ(i, p.getZ(i) + this.vel[i * 3 + 2] * dt);
      if (this.alive[i] <= 0) p.setY(i, -9999);
    }
    if (any) p.needsUpdate = true;
  }
}

export function createEffects(scene) {
  const whiteTex = makeSoftDot(32, '244,241,232');
  const waterTex = makeSoftDot(32, '140,225,218');

  const dropSystem = new ParticleSystem(scene, 220, whiteTex, { size: 3.2, color: PALETTE.retardant, opacity: 0.85 });
  const scoopSystem = new ParticleSystem(scene, 140, waterTex, { size: 2.2, color: PALETTE.river, opacity: 0.9, blending: THREE.AdditiveBlending });

  function spawnDrop(position, forward = new THREE.Vector3(0, 0, -1)) {
    for (let i = 0; i < 26; i++) {
      const spread = 7;
      const vel = new THREE.Vector3(
        forward.x * 6 + (Math.random() - 0.5) * spread,
        -5 - Math.random() * 4,
        forward.z * 6 + (Math.random() - 0.5) * spread,
      );
      const pos = position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3));
      dropSystem.spawn(pos, vel, 1, 0.6);
    }
  }

  function spawnScoop(position) {
    for (let i = 0; i < 18; i++) {
      const vel = new THREE.Vector3((Math.random() - 0.5) * 9, 5 + Math.random() * 6, (Math.random() - 0.5) * 9 - 4);
      scoopSystem.spawn(position.clone(), vel, 1, 1.1);
    }
  }

  function update(dt) {
    dropSystem.update(dt);
    scoopSystem.update(dt);
  }

  return { spawnDrop, spawnScoop, update };
}

export default createEffects;
