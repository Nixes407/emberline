// HUD drawn as a DOM overlay so the numerals stay crisp even when the screenshot is
// shrunk to a 230px stamp: big AIRSPEED / ALTITUDE / HEADING, a throttle bar, fuel and
// hull gauges, and a compact CSS artificial horizon.
import { PALETTE, HUD } from './config.js';

const STYLE_ID = 'emberline-hud-style';

function hex(n) {
  return '#' + n.toString(16).padStart(6, '0');
}

function injectStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .el-hud { position: fixed; inset: 0; pointer-events: none; font-family: 'Segoe UI', Arial, sans-serif; z-index: 20; user-select: none; }
    .el-hud .el-readout { position: absolute; color: ${hex(PALETTE.hudGreen)}; text-shadow: 0 0 6px rgba(0,0,0,0.85), 0 2px 2px rgba(0,0,0,0.9); font-weight: 800; }
    .el-hud .el-readout .el-label { display: block; font-size: 13px; letter-spacing: 2px; opacity: 0.85; color: #e9fff2; }
    .el-hud .el-readout .el-value { display: block; font-size: 46px; line-height: 1; font-variant-numeric: tabular-nums; letter-spacing: 2px; }
    .el-hud .el-readout .el-unit { font-size: 16px; margin-left: 4px; opacity: 0.8; }
    .el-airspeed { left: 28px; bottom: 120px; text-align: left; }
    .el-altitude { right: 28px; bottom: 120px; text-align: right; }
    .el-heading { top: 14px; left: 50%; transform: translateX(-50%); text-align: center; }
    .el-heading .el-value { font-size: 26px; }
    .el-bar-wrap { position: absolute; left: 28px; bottom: 36px; width: 170px; }
    .el-bar-label { font-size: 11px; letter-spacing: 1.5px; color: #e9fff2; text-shadow: 0 1px 2px rgba(0,0,0,0.9); margin-bottom: 3px; }
    .el-bar-track { width: 100%; height: 12px; background: rgba(10,14,24,0.55); border: 1px solid rgba(255,255,255,0.35); border-radius: 3px; overflow: hidden; margin-bottom: 8px; }
    .el-bar-fill { height: 100%; width: 50%; background: ${hex(PALETTE.hudGreen)}; }
    .el-throttle-wrap { position: absolute; left: 28px; top: 50%; transform: translateY(-50%); width: 18px; height: 180px; background: rgba(10,14,24,0.55); border: 1px solid rgba(255,255,255,0.35); border-radius: 4px; overflow: hidden; }
    .el-throttle-fill { position: absolute; bottom: 0; left: 0; width: 100%; background: ${hex(PALETTE.hudAmber)}; }
    .el-throttle-label { position: absolute; left: 28px; top: calc(50% - 108px); font-size: 11px; letter-spacing: 1.5px; color: #e9fff2; text-shadow: 0 1px 2px rgba(0,0,0,0.9); }
    .el-horizon { position: absolute; right: 28px; top: 20px; width: 118px; height: 118px; border-radius: 50%; overflow: hidden; border: 3px solid rgba(255,255,255,0.65); box-shadow: 0 2px 10px rgba(0,0,0,0.6); }
    .el-horizon-inner { position: absolute; left: -40%; top: -40%; width: 180%; height: 180%; }
    .el-horizon-sky { position: absolute; top: 0; left: 0; width: 100%; height: 50%; background: linear-gradient(#5fa0ff, #bcd9ff); }
    .el-horizon-ground { position: absolute; top: 50%; left: 0; width: 100%; height: 50%; background: linear-gradient(#5a3f22, #2e2313); }
    .el-horizon-line { position: absolute; top: 50%; left: 0; width: 100%; height: 2px; background: #fff; }
    .el-horizon-dot { position: absolute; left: 50%; top: 50%; width: 6px; height: 6px; margin: -3px 0 0 -3px; background: ${hex(PALETTE.hudAmber)}; border-radius: 50%; }
    .el-mission { position: absolute; left: 50%; bottom: 92px; transform: translateX(-50%); text-align: center; color: #fff6e0; text-shadow: 0 2px 4px rgba(0,0,0,0.9); font-weight: 700; font-size: 15px; letter-spacing: 1px; }
    .el-warn { color: ${hex(PALETTE.hudRed)} !important; }
  `;
  document.head.appendChild(style);
}

function el(tag, className, parent) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (parent) parent.appendChild(e);
  return e;
}

export function createHud() {
  injectStyle();
  const root = el('div', 'el-hud');
  document.body.appendChild(root);

  const airspeedBox = el('div', 'el-readout el-airspeed', root);
  el('span', 'el-label', airspeedBox).textContent = 'AIRSPEED';
  const airspeedValue = el('span', 'el-value', airspeedBox);
  airspeedValue.innerHTML = '000<span class="el-unit">kt</span>';

  const altitudeBox = el('div', 'el-readout el-altitude', root);
  el('span', 'el-label', altitudeBox).textContent = 'ALTITUDE';
  const altitudeValue = el('span', 'el-value', altitudeBox);
  altitudeValue.innerHTML = '0000<span class="el-unit">ft</span>';

  const headingBox = el('div', 'el-readout el-heading', root);
  el('span', 'el-label', headingBox).textContent = 'HEADING';
  const headingValue = el('span', 'el-value', headingBox);
  headingValue.innerHTML = '000<span class="el-unit">&deg;</span>';

  const throttleLabel = el('div', 'el-throttle-label', root);
  throttleLabel.textContent = 'THR';
  const throttleWrap = el('div', 'el-throttle-wrap', root);
  const throttleFill = el('div', 'el-throttle-fill', throttleWrap);

  const barWrap = el('div', 'el-bar-wrap', root);
  const fuelLabel = el('div', 'el-bar-label', barWrap);
  fuelLabel.textContent = 'FUEL';
  const fuelTrack = el('div', 'el-bar-track', barWrap);
  const fuelFill = el('div', 'el-bar-fill', fuelTrack);
  const hullLabel = el('div', 'el-bar-label', barWrap);
  hullLabel.textContent = 'HULL';
  const hullTrack = el('div', 'el-bar-track', barWrap);
  const hullFill = el('div', 'el-bar-fill', hullTrack);

  const horizon = el('div', 'el-horizon', root);
  const horizonInner = el('div', 'el-horizon-inner', horizon);
  el('div', 'el-horizon-sky', horizonInner);
  el('div', 'el-horizon-ground', horizonInner);
  el('div', 'el-horizon-line', horizonInner);
  el('div', 'el-horizon-dot', horizon);

  const missionBox = el('div', 'el-mission', root);
  missionBox.textContent = '';

  function pad(n, len) {
    return String(Math.max(0, Math.round(n))).padStart(len, '0');
  }

  function update(state) {
    const { airspeedKt = 0, altitudeFt = 0, headingDeg = 0, throttle = 0, fuelFraction = 1, hullFraction = 1, pitchDeg = 0, bankDeg = 0, missionText = '' } = state;

    airspeedValue.innerHTML = `${pad(airspeedKt, 3)}<span class="el-unit">kt</span>`;
    altitudeValue.innerHTML = `${pad(altitudeFt, 4)}<span class="el-unit">ft</span>`;
    headingValue.innerHTML = `${pad(((headingDeg % 360) + 360) % 360, 3)}<span class="el-unit">&deg;</span>`;

    throttleFill.style.height = `${Math.round(throttle * 100)}%`;

    fuelFill.style.width = `${Math.round(fuelFraction * 100)}%`;
    fuelFill.style.background = fuelFraction < HUD.lowFuelFraction ? hex(PALETTE.hudRed) : hex(PALETTE.hudGreen);
    fuelLabel.classList.toggle('el-warn', fuelFraction < HUD.lowFuelFraction);

    hullFill.style.width = `${Math.round(hullFraction * 100)}%`;
    hullFill.style.background = hullFraction < HUD.lowHullFraction ? hex(PALETTE.hudRed) : hex(PALETTE.hudGreen);
    hullLabel.classList.toggle('el-warn', hullFraction < HUD.lowHullFraction);

    horizonInner.style.transform = `translateY(${THREE.MathUtils.clamp(pitchDeg, -30, 30) * 1.6}px) rotate(${-bankDeg}deg)`;

    missionBox.textContent = missionText;
  }

  function destroy() {
    root.remove();
  }

  return { root, update, destroy };
}

export default createHud;
