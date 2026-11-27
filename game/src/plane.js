// The yellow amphibian water-bomber, built entirely from primitives: fuselage, high wing,
// twin floats, tail, spinning prop discs, nav lights, dark navy trim, panel lines.
// Forward is -Z, up is +Y, right is +X — matches the rest of EMBERLINE's world axes.
import { PALETTE } from './config.js';

function makePropTexture(size = 64) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.translate(size / 2, size / 2);
  ctx.fillStyle = 'rgba(30,34,46,0.85)';
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate((i / 3) * Math.PI * 2);
    ctx.beginPath();
    ctx.ellipse(0, -size * 0.28, size * 0.07, size * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.fillStyle = 'rgba(20,22,30,0.95)';
  ctx.arc(0, 0, size * 0.09, 0, Math.PI * 2);
  ctx.fill();
  return new THREE.CanvasTexture(canvas);
}

export function buildPlane() {
  const group = new THREE.Group();
  group.name = 'plane';

  const yellow = new THREE.MeshStandardMaterial({
    color: PALETTE.planeYellow,
    emissive: new THREE.Color(0xffb300),
    emissiveIntensity: 0.55,
    roughness: 0.6,
    metalness: 0,
    flatShading: true,
  });
  const navy = new THREE.MeshStandardMaterial({ color: PALETTE.navyTrim, roughness: 0.5, metalness: 0.2, flatShading: true });
  const glass = new THREE.MeshStandardMaterial({ color: 0x2a3a4a, roughness: 0.2, metalness: 0.6, flatShading: true });

  // --- Fuselage ---------------------------------------------------------
  const fuselageGeo = new THREE.CapsuleGeometry(1.05, 5.6, 4, 10);
  fuselageGeo.rotateX(Math.PI / 2);
  const fuselage = new THREE.Mesh(fuselageGeo, yellow);
  fuselage.position.y = 0;
  group.add(fuselage);

  const noseGeo = new THREE.ConeGeometry(1.0, 1.4, 10);
  noseGeo.rotateX(-Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, navy);
  nose.position.set(0, 0, -4.5);
  group.add(nose);

  const canopyGeo = new THREE.SphereGeometry(0.55, 8, 6, 0, Math.PI * 2, 0, Math.PI / 1.8);
  const canopy = new THREE.Mesh(canopyGeo, glass);
  canopy.scale.set(1, 0.8, 1.6);
  canopy.position.set(0, 0.85, -1.6);
  group.add(canopy);

  // Fuselage cheatline + panel lines, cheap: one LineSegments for the whole plane's edge detail.
  const panelGeo = new THREE.EdgesGeometry(fuselageGeo, 25);
  const panelLines = new THREE.LineSegments(panelGeo, new THREE.LineBasicMaterial({ color: PALETTE.navyTrim, transparent: true, opacity: 0.55 }));
  group.add(panelLines);

  // --- High wing ----------------------------------------------------------
  const wingGeo = new THREE.BoxGeometry(11.5, 0.22, 1.7);
  const wing = new THREE.Mesh(wingGeo, yellow);
  wing.position.set(0, 1.55, -0.6);
  group.add(wing);

  const wingTrimGeo = new THREE.BoxGeometry(11.5, 0.24, 0.3);
  const wingTrim = new THREE.Mesh(wingTrimGeo, navy);
  wingTrim.position.set(0, 1.55, -1.3);
  group.add(wingTrim);

  const strutGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.5, 6);
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(strutGeo, navy);
    strut.position.set(side * 2.6, 0.8, -0.6);
    strut.rotation.z = side * 0.12;
    group.add(strut);
  }

  // Ailerons: small trailing flaps that deflect opposite ways with bank, for a subtle visual cue.
  const aileronGeo = new THREE.BoxGeometry(2.4, 0.12, 0.5);
  const aileronL = new THREE.Mesh(aileronGeo, navy);
  aileronL.position.set(-4.3, 1.55, -1.5);
  const aileronR = new THREE.Mesh(aileronGeo, navy);
  aileronR.position.set(4.3, 1.55, -1.5);
  group.add(aileronL, aileronR);

  // --- Engine nacelles + prop discs ---------------------------------------
  const propTexture = makePropTexture();
  const nacelleGeo = new THREE.CylinderGeometry(0.5, 0.42, 1.6, 10);
  nacelleGeo.rotateX(Math.PI / 2);
  const propDiscGeo = new THREE.CircleGeometry(1.1, 16);
  const props = [];
  for (const side of [-1, 1]) {
    const nacelle = new THREE.Mesh(nacelleGeo, navy);
    nacelle.position.set(side * 3.6, 1.35, -0.6);
    group.add(nacelle);

    const disc = new THREE.Mesh(propDiscGeo, new THREE.MeshBasicMaterial({ map: propTexture, transparent: true, side: THREE.DoubleSide }));
    disc.position.set(side * 3.6, 1.35, -1.45);
    group.add(disc);
    props.push(disc);
  }

  // --- Twin floats ---------------------------------------------------------
  const floatGeo = new THREE.CapsuleGeometry(0.45, 4.6, 4, 8);
  floatGeo.rotateX(Math.PI / 2);
  const floatStrutGeo = new THREE.BoxGeometry(0.12, 1.0, 0.5);
  for (const side of [-1, 1]) {
    const float = new THREE.Mesh(floatGeo, yellow);
    float.position.set(side * 2.0, -1.55, -0.3);
    group.add(float);

    const floatTop = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 2.0, 2, 8), navy);
    floatTop.rotation.x = Math.PI / 2;
    floatTop.scale.set(1, 1, 0.5);
    floatTop.position.set(side * 2.0, -1.2, -0.3);
    group.add(floatTop);

    for (const dz of [-1.2, 1.2]) {
      const strut = new THREE.Mesh(floatStrutGeo, navy);
      strut.position.set(side * 2.0, -0.75, dz);
      group.add(strut);
    }
  }

  // --- Tail ------------------------------------------------------------
  const vStabGeo = new THREE.BoxGeometry(0.16, 1.7, 1.6);
  const vStab = new THREE.Mesh(vStabGeo, yellow);
  vStab.position.set(0, 1.2, 3.9);
  vStab.rotation.x = -0.12;
  group.add(vStab);

  const vStabTrimGeo = new THREE.BoxGeometry(0.2, 0.5, 1.2);
  const vStabTrim = new THREE.Mesh(vStabTrimGeo, navy);
  vStabTrim.position.set(0, 1.75, 4.1);
  group.add(vStabTrim);

  const hStabGeo = new THREE.BoxGeometry(3.6, 0.15, 1.0);
  const hStab = new THREE.Mesh(hStabGeo, yellow);
  hStab.position.set(0, 0.75, 4.0);
  group.add(hStab);

  // --- Nav lights ---------------------------------------------------------
  const lightGeo = new THREE.SphereGeometry(0.1, 6, 6);
  const redLight = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: PALETTE.navLightRed }));
  redLight.position.set(-5.75, 1.55, -0.6);
  const greenLight = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: PALETTE.navLightGreen }));
  greenLight.position.set(5.75, 1.55, -0.6);
  const tailLight = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
  tailLight.position.set(0, 1.2, 4.7);
  group.add(redLight, greenLight, tailLight);

  // --- Animated bits --------------------------------------------------
  let propSpeed = 0;
  const clock = { last: performance.now() };
  const spinner = () => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - clock.last) / 1000);
    clock.last = now;
    for (const disc of props) disc.rotation.z += propSpeed * dt;
  };
  props[0].onBeforeRender = spinner;

  function setBank(angle) {
    aileronL.rotation.x = angle * 0.35;
    aileronR.rotation.x = -angle * 0.35;
  }

  function setPropSpeed(speed) {
    propSpeed = speed;
  }

  return { group, setBank, setPropSpeed };
}

export default buildPlane;
