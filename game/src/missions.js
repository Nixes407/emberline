// Three mission types — SCOOP & DROP, RETARDANT LINE, RESCUE BEACON — with seeded targets,
// step-by-step progress, and win/lose state. Mission logic only tracks objectives; main.js
// still owns the actual scoop/drop physics and reports them in as events each tick.
import { createRandom } from './random.js';
import { WORLD, MISSIONS, PALETTE } from './config.js';
import { riverXAt, worldHeightAt } from './terrain.js';

function makeGlowTexture(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,214,102,0.8)');
  grad.addColorStop(0.5, 'rgba(255,178,60,0.3)');
  grad.addColorStop(1, 'rgba(255,178,60,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

/** A glowing amber target ring: a torus plus a soft additive halo sprite. Used for the live
 * mission target and for the hero cover shot's "ring dead ahead". */
export function createTargetRing(radius = MISSIONS.ringRadius) {
  const group = new THREE.Group();
  group.name = 'targetRing';
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(radius, radius * 0.08, 10, 28),
    new THREE.MeshBasicMaterial({ color: PALETTE.hudAmber }),
  );
  group.add(torus);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  halo.scale.setScalar(radius * 3.2);
  group.add(halo);
  let t = 0;
  torus.onBeforeRender = () => {
    t += 0.016;
    const pulse = 1 + Math.sin(t * 2.4) * 0.06;
    halo.scale.setScalar(radius * 3.2 * pulse);
  };
  return group;
}

const DWELL_TARGET = 1.6;

function riverPoint(z) {
  const x = riverXAt(z);
  return new THREE.Vector3(x, worldHeightAt(x, z), z);
}

function ridgePoint(x, zJitter = 0) {
  const z = WORLD.ridgeZ + zJitter;
  return new THREE.Vector3(x, worldHeightAt(x, z) + 10, z);
}

function buildScoopAndDrop(rand) {
  const scoopZ = rand.range(500, 900);
  const dropX = rand.range(-200, 200);
  return {
    id: 'scoop-drop',
    name: 'SCOOP & DROP',
    brief: 'Scoop water from the river, then drop it on the fire.',
    steps: [
      { kind: 'scoop', point: riverPoint(scoopZ), radius: 50, label: 'SCOOP WATER FROM RIVER' },
      { kind: 'drop', point: ridgePoint(dropX), radius: MISSIONS.ringRadius, label: 'DROP ON THE FIRE' },
    ],
  };
}

function buildRetardantLine(rand) {
  const steps = [{ kind: 'scoop', point: riverPoint(rand.range(500, 800)), radius: 50, label: 'SCOOP WATER FROM RIVER' }];
  const count = MISSIONS.lineSegments;
  const startX = -((count - 1) / 2) * MISSIONS.lineSegmentSpacing;
  for (let i = 0; i < count; i++) {
    steps.push({
      kind: 'drop',
      point: ridgePoint(startX + i * MISSIONS.lineSegmentSpacing, rand.range(-20, 20)),
      radius: MISSIONS.ringRadius * 0.9,
      label: `LAY RETARDANT LINE ${i + 1}/${count}`,
    });
  }
  return { id: 'retardant-line', name: 'RETARDANT LINE', brief: 'Lay a retardant line along the ridge, upwind of the fire.', steps };
}

function buildRescueBeacon(rand) {
  const x = rand.range(-WORLD.half * 0.5, WORLD.half * 0.5);
  const z = rand.range(-200, 300);
  const point = new THREE.Vector3(x, worldHeightAt(x, z) + 2, z);
  return {
    id: 'rescue-beacon',
    name: 'RESCUE BEACON',
    brief: 'Find the stranded crew and fly low and slow over the beacon.',
    steps: [{ kind: 'beacon', point, radius: MISSIONS.beaconRadius, label: 'FLY LOW OVER THE BEACON', maxAltitude: 60, maxSpeed: 45 }],
  };
}

export function createMissions(seed) {
  const rand = createRandom((seed >>> 0) ^ 0x3310c0);
  const missions = [buildScoopAndDrop(rand), buildRetardantLine(rand), buildRescueBeacon(rand)];

  let index = 0;
  let stepIndex = 0;
  let status = 'active'; // active | complete | failed
  let dwell = 0;

  function current() {
    return missions[index];
  }
  function step() {
    return current().steps[stepIndex];
  }

  function restartStep() {
    stepIndex = 0;
    status = 'active';
    dwell = 0;
  }

  function select(i) {
    index = ((i % missions.length) + missions.length) % missions.length;
    restartStep();
  }

  function next() {
    select(index + 1);
  }

  function update(dt, ctx) {
    if (status !== 'active') return status;
    const s = step();
    if (!s) return status;
    const dist = ctx.position.distanceTo(s.point);
    const within = dist < s.radius;

    if (s.kind === 'scoop') {
      if (within && ctx.justScooped) {
        stepIndex++;
        dwell = 0;
        if (stepIndex >= current().steps.length) status = 'complete';
      }
    } else if (s.kind === 'drop') {
      if (within && ctx.justDropped && ctx.hadWater) {
        stepIndex++;
        dwell = 0;
        if (stepIndex >= current().steps.length) status = 'complete';
      }
    } else if (s.kind === 'beacon') {
      const lowAndSlow = ctx.altitude < s.maxAltitude && ctx.speed < s.maxSpeed;
      if (within && lowAndSlow) {
        dwell += dt;
        if (dwell >= DWELL_TARGET) {
          stepIndex++;
          dwell = 0;
          if (stepIndex >= current().steps.length) status = 'complete';
        }
      } else {
        dwell = Math.max(0, dwell - dt * 2);
      }
    }
    return status;
  }

  function targetInfo() {
    const s = step();
    if (!s) return null;
    return { point: s.point, radius: s.radius, label: s.label, kind: s.kind };
  }

  function statusText() {
    const m = current();
    const s = step();
    if (status === 'complete') return `${m.name} — COMPLETE`;
    if (!s) return `${m.name}`;
    const stepNum = stepIndex + 1;
    const stepTotal = m.steps.length;
    return `${m.name} (${stepNum}/${stepTotal}) — ${s.label}`;
  }

  return {
    missions,
    get index() { return index; },
    get status() { return status; },
    get dwellFraction() { return dwell / DWELL_TARGET; },
    current,
    select,
    next,
    restartStep,
    update,
    targetInfo,
    statusText,
  };
}

export default createMissions;
