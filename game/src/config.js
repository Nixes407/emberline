// EMBERLINE — shared constants: palette, world scale, tuning, HUD layout.
// Single source of truth so every module agrees on colour and units.

export const PALETTE = {
  skyZenith: 0x1b1f4b,
  skyMid: 0x4a3d78,
  skyHorizon: 0xffb648,
  sunCore: 0xfff3d4,
  sunHalo: 0xffb648,
  ridgeLow: 0x16301f,
  ridgeHigh: 0x24482c,
  ridgeRock: 0x3a3a2e,
  dirt: 0x8a6a46,
  river: 0x2ec4b6,
  riverDeep: 0x1b8f85,
  fireOuter: 0xff6b1a,
  fireCore: 0xffd166,
  smoke: 0x8c8880,
  smokeDark: 0x5c584f,
  retardant: 0xf4f1e8,
  planeYellow: 0xffd23f,
  navyTrim: 0x16213e,
  navLightRed: 0xff3b3b,
  navLightGreen: 0x3bff6a,
  hudGreen: 0x8dffc8,
  hudAmber: 0xffd23f,
  hudRed: 0xff5a4a,
};

export const UNITS = {
  M_TO_FT: 3.28084,
  MS_TO_KT: 1.94384,
};

export const WORLD = {
  size: 4000,
  half: 2000,
  terrainSegments: 110,
  riverWidth: 90,
  riverAmplitude: 420,
  riverFrequency: 0.0016,
  ridgeFireLength: 900,
  ridgeZ: -480,
  ridgeAmplitude: 130,
  ridgeHalfWidth: 220,
  strip: { x: 60, z: 420, length: 240, width: 26 },
  mountainRadius: 3600,
};

export const FLIGHT = {
  mass: 2200,
  thrustMax: 9000,
  wingArea: 22,
  liftSlope: 5.8,
  zeroLiftAoA: -0.03,
  stallAoA: 0.27,
  dragCoeff0: 0.045,
  inducedDragK: 0.055,
  stallSpeed: 28,
  cruiseSpeed: 55,
  maxSpeed: 95,
  gravity: 9.81,
  pitchRate: 0.9,
  rollRate: 1.9,
  yawFromBank: 0.55,
  maxBank: 1.05,
  maxPitch: 0.55,
  rollDamping: 2.2,
  pitchDamping: 2.6,
  fuelMax: 100,
  fuelBurnIdle: 0.25,
  fuelBurnFull: 2.4,
  throttleRate: 0.6,
  hullMax: 100,
  waterCapacity: 100,
  waterWeightFactor: 0.35,
  groundSkimHeight: 2.2,
  airDensity: 1.225,
};

export const CAMERA = {
  distance: 19,
  height: 6.5,
  lookAhead: 12,
  stiffness: 6.5,
  damping: 4.2,
  bankFollow: 0.35,
  fov: 58,
  near: 0.5,
  far: 6500,
};

export const HUD = {
  lowFuelFraction: 0.2,
  lowHullFraction: 0.3,
};

export const MISSIONS = {
  ringRadius: 14,
  beaconRadius: 20,
  lineSegmentSpacing: 60,
  lineSegments: 5,
};

export const CONFIG = { PALETTE, UNITS, WORLD, FLIGHT, CAMERA, HUD, MISSIONS };
export default CONFIG;
