// A compact but genuine flight model: lift grows with speed and angle of attack until it
// stalls, drag opposes motion, thrust comes from throttle, and turns are bank-limited —
// the pilot commands pitch and roll attitude; yaw (heading) emerges from the banked lift
// vector, exactly as a real aircraft turns without separate rudder input.
export function createFlightModel(config) {
  const F = config.FLIGHT;

  const state = {
    position: new THREE.Vector3(0, 220, 900),
    velocity: new THREE.Vector3(0, 0, -F.cruiseSpeed),
    heading: 0, // heading 0 faces world -Z, matching the initial velocity below
    pitch: 0,
    bank: 0,
    throttle: 0.55,
    fuel: F.fuelMax,
    hull: F.hullMax,
    waterLoad: 0,
    speed: F.cruiseSpeed,
    alpha: 0,
    forward: new THREE.Vector3(0, 0, -1),
    up: new THREE.Vector3(0, 1, 0),
    right: new THREE.Vector3(1, 0, 0),
    onGround: false,
    stalled: false,
  };

  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  function reset(opts = {}) {
    state.position.set(opts.x ?? 0, opts.y ?? 220, opts.z ?? 900);
    state.velocity.set(0, 0, -(opts.speed ?? F.cruiseSpeed));
    state.heading = opts.heading ?? 0;
    state.pitch = 0;
    state.bank = 0;
    state.throttle = opts.throttle ?? 0.55;
    state.fuel = F.fuelMax;
    state.hull = F.hullMax;
    state.waterLoad = 0;
  }

  function orientation() {
    euler.set(state.pitch, state.heading, -state.bank);
    quat.setFromEuler(euler);
    state.forward.set(0, 0, -1).applyQuaternion(quat);
    state.up.set(0, 1, 0).applyQuaternion(quat);
    state.right.set(1, 0, 0).applyQuaternion(quat);
  }

  function update(dt, input) {
    if (dt <= 0) return state;
    const rollInput = input.roll || 0;
    const pitchInput = input.pitch || 0;
    const throttleInput = input.throttle || 0;

    // Throttle: direct rate-limited control.
    state.throttle = THREE.MathUtils.clamp(state.throttle + throttleInput * F.throttleRate * dt, 0, 1);

    // Attitude: pilot commands bank and pitch; both relax toward level when uncommanded.
    state.bank += rollInput * F.rollRate * dt;
    state.bank -= state.bank * Math.min(1, F.rollDamping * dt) * (1 - Math.abs(rollInput));
    state.bank = THREE.MathUtils.clamp(state.bank, -F.maxBank, F.maxBank);

    state.pitch += pitchInput * F.pitchRate * dt;
    state.pitch -= state.pitch * Math.min(1, F.pitchDamping * dt) * (1 - Math.abs(pitchInput));
    state.pitch = THREE.MathUtils.clamp(state.pitch, -F.maxPitch, F.maxPitch);

    // Bank-limited turn: heading comes from the horizontal component of a tilted lift vector.
    const speedForTurn = Math.max(state.speed, F.stallSpeed * 0.6);
    const headingRate = ((F.gravity * Math.tan(state.bank)) / speedForTurn) * F.yawFromBank;
    state.heading += headingRate * dt;

    orientation();

    const velocity = state.velocity;
    let speed = velocity.length();
    if (speed < 0.05) speed = 0.05;
    state.speed = speed;

    const velDir = velocity.clone().divideScalar(speed);
    const climbAngle = Math.asin(THREE.MathUtils.clamp(velDir.y, -1, 1));
    let alpha = state.pitch - climbAngle;
    alpha = THREE.MathUtils.clamp(alpha, -0.9, 0.9);
    state.alpha = alpha;

    let cl = F.liftSlope * (alpha - F.zeroLiftAoA);
    const stallMargin = Math.abs(alpha) - F.stallAoA;
    state.stalled = stallMargin > 0;
    if (state.stalled) {
      const falloff = Math.max(0.12, 1 - stallMargin * 4.2);
      cl *= falloff;
    }

    const rho = F.airDensity;
    const q = 0.5 * rho * speed * speed * F.wingArea;
    const lift = q * cl;
    const drag = q * (F.dragCoeff0 + F.inducedDragK * cl * cl) + (state.stalled ? q * 0.04 : 0);

    const mass = F.mass * (1 + (state.waterLoad / F.waterCapacity) * F.waterWeightFactor);
    const thrust = state.fuel > 0 ? state.throttle * F.thrustMax : 0;

    const accel = new THREE.Vector3();
    accel.addScaledVector(state.forward, thrust / mass);
    accel.addScaledVector(state.up, lift / mass);
    accel.addScaledVector(velDir, -drag / mass);
    accel.y -= F.gravity;

    velocity.addScaledVector(accel, dt);
    state.position.addScaledVector(velocity, dt);

    // Fuel burn scales with throttle.
    state.fuel = Math.max(0, state.fuel - (F.fuelBurnIdle + (F.fuelBurnFull - F.fuelBurnIdle) * state.throttle) * dt);

    return state;
  }

  orientation();

  return { state, update, reset };
}

export default createFlightModel;
