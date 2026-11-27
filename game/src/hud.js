// EMBERLINE avionics: a shared DOM instrument set with a north-up tactical canvas.
import { PALETTE, HUD, WORLD, UNITS } from './config.js';
import { riverXAt } from './terrain.js';

const STYLE_ID = 'emberline-hud-style';
const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const hex = n => '#' + n.toString(16).padStart(6, '0');
const wrap = n => (n % 360 + 360) % 360;
const pad = (n, digits) => String(Math.round(n)).padStart(digits, '0');
const degrees = n => `${pad(wrap(Math.round(n)), 3)}°`;
const bearing = (from, to) => Math.atan2(to.x - from.x, from.z - to.z) * 180 / Math.PI;
const percent = fraction => Math.round(Math.min(1, Math.max(0, fraction)) * 100);

function injectStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .el-hud { --mint: ${hex(PALETTE.hudGreen)}; --amber: ${hex(PALETTE.hudAmber)}; --line: #83c9b34d;
      position: fixed; inset: 0; z-index: 20; pointer-events: none; user-select: none;
      font: 800 12px/1.25 'Segoe UI', Arial, sans-serif; letter-spacing: .14em; color: #e9fff2; }
    .el-hud * { box-sizing: border-box; }
    .el-hud [hidden] { display: none !important; }
    .el-panel { background: linear-gradient(145deg,#152d31ed,#091719ed); border: 1px solid var(--line);
      border-radius: 10px; box-shadow: 0 4px 18px #0005, inset 0 1px #c0ffe21c; }
    .el-console { display: contents; }
    .el-compass { position: absolute; left: 50%; top: 18px; transform: translateX(-50%);
      width: min(430px, 44vw); height: 72px; text-align: center; }
    .el-compass-window { position: absolute; inset: 8px 10px 31px; overflow: hidden;
      mask-image: linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent); }
    .el-compass-tick { position: absolute; bottom: 0; height: 6px; width: 1px; background: #a7dcc69c; }
    .el-compass-tick.el-major { height: 11px; background: var(--mint); }
    .el-compass-tick span { position: absolute; left: 50%; bottom: 13px; transform: translateX(-50%); font-size: 14px; }
    .el-heading { position: absolute; left: 50%; bottom: 5px; transform: translateX(-50%);
      min-width: 78px; padding: 0 5px; border: 1px solid #ffd23f75; border-radius: 4px;
      color: var(--amber); background: #202921; font: 800 18px/22px monospace; letter-spacing: .06em; }
    .el-heading::before { content: ''; position: absolute; left: calc(50% - 4px); top: -6px;
      border: 4px solid transparent; border-top: 0; border-bottom: 5px solid var(--amber); }
    .el-readout { position: absolute; bottom: 20px; width: 192px; padding: 11px 12px; }
    .el-speed { left: 20px; }
    .el-alt { right: 20px; }
    .el-readout-main { display: flex; align-items: center; justify-content: space-between; min-height: 54px; }
    .el-readout-main strong { font: 800 42px/.97 'Segoe UI', Arial, sans-serif; color: var(--mint); font-variant-numeric: tabular-nums; letter-spacing: .025em; }
    .el-unit { margin-left: 4px; color: #b8decf; font-size: 12px; }
    .el-scale { width: 27px; height: 48px; position: relative; border-right: 1px solid var(--line); flex: none;
      background: repeating-linear-gradient(to bottom,#a7dcc689 0 1px,transparent 1px 8px) right top / 10px 64px; background-repeat: repeat-y; }
    .el-scale::after { content: ''; position: absolute; right: 0; top: 22px;
      border: 4px solid transparent; border-left: 0; border-right: 7px solid var(--amber); }
    .el-secondary { border-top: 1px solid var(--line); padding-top: 6px; color: #acd0c4; }
    .el-secondary b { float: right; color: var(--amber); font: 800 13px monospace; letter-spacing: 0; }
    .el-systems { position: absolute; bottom: 144px; right: 20px; width: 192px; padding: 9px 12px 11px; }
    .el-gauge + .el-gauge { margin-top: 6px; }
    .el-gauge-label { display: flex; justify-content: space-between; margin-bottom: 3px; font-size: 11px; }
    .el-track { height: 5px; border-radius: 2px; background: #ffffff26; overflow: hidden; }
    .el-fill { height: 100%; background: var(--mint); }
    .el-throttle .el-fill { background: var(--amber); }
    .el-tank { display: grid; grid-template-columns: repeat(8,1fr); gap: 3px; height: 9px; }
    .el-tank i { border: 1px solid #78bbe380; border-radius: 2px; background: #72cfff22; }
    .el-tank i.el-full { background: #84dfff; }
    .el-warn { color: ${hex(PALETTE.hudRed)}; }
    .el-warn .el-fill { background: ${hex(PALETTE.hudRed)}; }
    .el-attitude { position: absolute; top: 18px; right: 20px; padding: 6px; width: 140px; text-align: center; }
    .el-attitude svg { display: block; width: 100%; height: auto; }
    .el-attitude-label { padding: 1px 0 3px; font-size: 10px; }
    .el-map { position: absolute; top: 18px; right: 172px; width: 140px; padding: 6px; text-align: center; }
    .el-map canvas { display: block; width: 100%; aspect-ratio: 1; border-radius: 6px; }
    .el-map-label { padding: 4px 0 0; font-size: 10px; }
    .el-mission { position: absolute; left: 20px; top: 18px; width: 246px; padding: 10px 12px; }
    .el-mission small { display: block; color: var(--amber); font-size: 10px; margin-bottom: 5px; }
    .el-mission strong { display: block; color: var(--mint); font-size: 17px; letter-spacing: .09em; }
    .el-mission p { margin: 5px 0 0; font-size: 11px; letter-spacing: .08em; }
    .el-progress { display: flex; justify-content: space-between; gap: 4px; padding-top: 6px; margin-top: 7px; border-top: 1px solid var(--line); }
    .el-progress b { color: var(--amber); white-space: nowrap; }
    .el-lock { position: absolute; transform: translate(-50%,-50%); color: var(--mint); }
    .el-lock i { position: absolute; width: 23px; height: 23px; border: 3px solid currentColor; filter: drop-shadow(0 1px 2px #000); }
    .el-lock i:nth-child(1) { inset: 0 auto auto 0; border-width: 3px 0 0 3px; }
    .el-lock i:nth-child(2) { inset: 0 0 auto auto; border-width: 3px 3px 0 0; }
    .el-lock i:nth-child(3) { inset: auto auto 0 0; border-width: 0 0 3px 3px; }
    .el-lock i:nth-child(4) { inset: auto 0 0 auto; border-width: 0 3px 3px 0; }
    .el-lock span { position: absolute; left: calc(100% + 8px); top: 0; white-space: nowrap; padding: 5px 7px; letter-spacing: .11em; }
    .el-lock b { display: block; color: #e9fff2; font: 800 14px monospace; letter-spacing: 0; }
    .el-lock.el-lock-left span { left: auto; right: calc(100% + 8px); }
    .el-cockpit .el-lock { max-height: 72px; transform: translate(-50%,-105%); }
    .el-cockpit .el-console { display: grid; grid-template-columns: 1fr .94fr 138px .94fr 138px 1.3fr;
      align-items: center; gap: 10px; position: absolute; inset: auto 20px 17px; padding: 10px;
      border: 1px solid var(--line); border-top: 3px solid #709689; border-radius: 18px;
      background: #081418f5; box-shadow: 0 0 0 5px #10181995, 0 5px 20px #000b; }
    .el-cockpit .el-console > * { position: static; width: auto; }
    .el-cockpit .el-attitude { grid-column: 3; grid-row: 1; }
    .el-cockpit .el-map { grid-column: 5; grid-row: 1; }
    .el-cockpit .el-mission { grid-column: 6; grid-row: 1; }
    @media (max-width: 750px) {
      .el-readout { width: 134px; bottom: 10px; padding: 7px; }
      .el-readout-main strong { font-size: 29px; }
      .el-systems { width: 134px; bottom: 114px; }
      .el-attitude { right: 10px; width: 83px; top: 100px; }
      .el-map { right: 100px; width: 83px; top: 100px; }
      .el-mission { width: 160px; top: 100px; left: 10px; }
      .el-compass { width: min(430px, 80vw); }
      .el-cockpit .el-console { display: contents; }
      .el-cockpit .el-console > * { position: absolute; }
      .el-cockpit .el-readout, .el-cockpit .el-systems { width: 134px; }
      .el-cockpit .el-map, .el-cockpit .el-attitude { width: 83px; }
      .el-cockpit .el-mission { width: 160px; }
    }
  `;
  document.head.appendChild(style);
}

function el(tag, className, parent, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  parent.appendChild(node);
  return node;
}

function readout(parent, style, name, unit, secondary) {
  const panel = el('div', `el-panel el-readout ${style}`, parent);
  el('div', '', panel, name);
  const main = el('div', 'el-readout-main', panel);
  const numbers = el('div', '', main);
  const value = el('strong', '', numbers);
  el('span', 'el-unit', numbers, unit);
  const scale = el('div', 'el-scale', main);
  const detail = el('div', 'el-secondary', panel, secondary);
  return { value, scale, detail: el('b', '', detail) };
}

function gauge(parent, name, style = '') {
  const panel = el('div', `el-gauge ${style}`, parent);
  const label = el('div', 'el-gauge-label', panel, name);
  const value = el('span', '', label);
  const fill = el('div', 'el-fill', el('div', 'el-track', panel));
  return (fraction, low = 0) => {
    value.textContent = `${percent(fraction)}%`;
    fill.style.width = value.textContent;
    panel.classList.toggle('el-warn', fraction < low);
  };
}

function attitude(parent) {
  const panel = el('div', 'el-panel el-attitude', parent);
  // Clip moving sky/earth and ladder independently from the fixed bezel and aircraft.
  const clipId = `el-attitude-clip-${document.querySelectorAll('.el-attitude').length}`;
  const ladder = [-20, -10, 10, 20].map(angle => {
    const y = 64 - 1.65 * angle;
    const half = Math.abs(angle) === 10 ? 17 : 26;
    return `<path d="M${64 - half} ${y}h${half * 2}"/><text x="${68 + half}" y="${y + 3}">${Math.abs(angle)}</text>`;
  }).join('');
  const bankTicks = [-60, -45, -30, -15, 0, 15, 30, 45, 60].map(angle =>
    `<path d="M64 7v${angle % 30 === 0 ? 7 : 4}" transform="rotate(${angle} 64 64)"/>`).join('');
  panel.innerHTML = `<svg viewBox="0 0 128 128" aria-label="Artificial horizon">
    <defs><clipPath id="${clipId}"><circle cx="64" cy="64" r="51"/></clipPath></defs>
    <circle cx="64" cy="64" r="61" fill="#0b1b20" stroke="#74978c"/>
    <g clip-path="url(#${clipId})"><g class="el-roll"><g class="el-pitch">
      <path fill="#347b9a" d="M-96-96H224V64H-96z"/><path fill="#8b5734" d="M-96 64H224V224H-96z"/>
      <path d="M-96 64H224" stroke="#fff6df" stroke-width="2"/>
      <g fill="#fff6df" stroke="#fff6df" font-family="monospace" font-size="8" stroke-width=".6">${ladder}</g>
    </g></g></g>
    <circle cx="64" cy="64" r="51" fill="none" stroke="#c5eee2" stroke-opacity=".6"/>
    <g stroke="#c5eee2">${bankTicks}</g>
    <path class="el-bank" d="M64 14l-5 8h10z" fill="var(--amber)"/>
    <path d="M29 64h21l6 6m16 0 6-6h21" stroke="#142421" stroke-width="6" fill="none"/>
    <path d="M29 64h21l6 6m16 0 6-6h21" stroke="var(--amber)" stroke-width="3" fill="none"/>
    <circle cx="64" cy="64" r="3" fill="var(--amber)" stroke="#142421"/>
    </svg><div class="el-attitude-label">ATTITUDE</div>`;
  const roll = panel.querySelector('.el-roll');
  const pitch = panel.querySelector('.el-pitch');
  const pointer = panel.querySelector('.el-bank');
  return (pitchDeg, bankDeg) => {
    const bank = -bankDeg;
    roll.setAttribute('transform', `rotate(${bank} 64 64)`);
    pitch.setAttribute('transform', `translate(0 ${1.65 * Math.max(-50, Math.min(50, pitchDeg))})`);
    pointer.setAttribute('transform', `rotate(${bank} 64 64)`);
  };
}

function minimap(parent) {
  const panel = el('div', 'el-panel el-map', parent);
  const canvas = el('canvas', '', panel);
  canvas.width = canvas.height = 256;
  canvas.setAttribute('aria-label', 'North-up map: river, fires, airfield and aircraft');
  el('div', 'el-map-label', panel, 'AREA RADAR');
  const ctx = canvas.getContext('2d');
  return (position, heading, clusters) => {
    panel.hidden = !position;
    if (!position) return;
    const mid = 128;
    const scale = mid / 1300;
    const x = worldX => mid + (worldX - position.x) * scale;
    const y = z => mid + (z - position.z) * scale;
    ctx.fillStyle = '#091d23';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#30575a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const radius of [38, 76, 114]) {
      ctx.moveTo(mid + radius, mid);
      ctx.arc(mid, mid, radius, 0, Math.PI * 2);
    }
    ctx.moveTo(mid, 10); ctx.lineTo(mid, 246);
    ctx.moveTo(10, mid); ctx.lineTo(246, mid);
    ctx.stroke();

    ctx.strokeStyle = '#53b6d9';
    ctx.lineWidth = 5;
    ctx.beginPath();
    let first = true;
    for (let z = Math.max(-WORLD.half, position.z - 1320); z <= Math.min(WORLD.half, position.z + 1320); z += 20) {
      if (first) ctx.moveTo(x(riverXAt(z)), y(z));
      else ctx.lineTo(x(riverXAt(z)), y(z));
      first = false;
    }
    ctx.stroke();
    const { strip } = WORLD;
    ctx.strokeStyle = '#fff5dc';
    ctx.beginPath();
    const runwayX = x(strip.x);
    const northEnd = y(strip.z - strip.length / 2);
    const southEnd = y(strip.z + strip.length / 2);
    ctx.moveTo(runwayX, northEnd);
    ctx.lineTo(runwayX, southEnd);
    for (const end of [northEnd, southEnd]) {
      ctx.moveTo(runwayX - 5, end);
      ctx.lineTo(runwayX + 5, end);
    }
    ctx.stroke();

    ctx.fillStyle = '#ff9155';
    for (const fire of clusters) {
      ctx.beginPath();
      ctx.arc(x(fire.x), y(fire.z), 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(mid, mid);
    ctx.rotate(heading * Math.PI / 180);
    ctx.fillStyle = hex(PALETTE.hudGreen);
    ctx.strokeStyle = '#091d23';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -15); ctx.lineTo(11, 10); ctx.lineTo(0, 5); ctx.lineTo(-11, 10);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#b4e9d6';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('N', 12, 25);
  };
}

export function createHud({ cockpit = false } = {}) {
  injectStyle();
  const root = el('div', `el-hud${cockpit ? ' el-cockpit' : ''}`, document.body);
  const compass = el('div', 'el-panel el-compass', root);
  const window = el('div', 'el-compass-window', compass);
  const ticks = Array.from({ length: 25 }, () => {
    const tick = el('div', 'el-compass-tick', window);
    return { tick, label: el('span', '', tick) };
  });
  const headingValue = el('div', 'el-heading', compass);

  const lock = el('div', 'el-lock', root);
  for (let i = 0; i < 4; i++) el('i', '', lock);
  const distance = el('b', '', el('span', 'el-panel', lock, 'LOCKED'));

  const console = el('div', 'el-console', root);
  const airspeed = readout(console, 'el-speed', 'AIRSPEED', 'kt', 'G-LOAD');
  const systems = el('div', 'el-panel el-systems', console);
  const fuel = gauge(systems, 'FUEL');
  const hull = gauge(systems, 'HULL');
  const throttle = gauge(systems, 'THROTTLE', 'el-throttle');
  const tank = el('div', 'el-gauge', systems);
  const tankValue = el('span', '', el('div', 'el-gauge-label', tank, 'TANK'));
  const segments = el('div', 'el-tank', tank);
  const cells = Array.from({ length: 8 }, () => el('i', '', segments));
  const updateAttitude = attitude(console);
  const altitude = readout(console, 'el-alt', 'ALTITUDE AGL', 'ft', 'V/S');
  const updateMap = minimap(console);
  const mission = el('div', 'el-panel el-mission', console);
  el('small', '', mission, 'MISSION 01  /  FIRE OPS');
  el('strong', '', mission, 'RIDGELINE FIRE');
  const objective = el('p', '', mission);
  const footer = el('div', 'el-progress', mission);
  const progress = el('span', '', footer);
  const targetBearing = el('b', '', footer);

  function update(state) {
    const { airspeedKt = 0, altitudeFt = 0, headingDeg = 0, throttle: power = 0,
      fuelFraction = 1, hullFraction = 1, pitchDeg = 0, bankDeg = 0,
      verticalSpeedFpm = altitudeFt > 8 ? airspeedKt / UNITS.MS_TO_KT * UNITS.M_TO_FT * 60 * Math.sin(pitchDeg * Math.PI / 180) : 0,
      gLoad = 1 / Math.max(0.2, Math.cos(bankDeg * Math.PI / 180)),
      tankFraction, aircraftPosition, fireClusters = [], target, projectTarget,
      missionText = 'SCOOP LOW, DROP ON FLAME', tanksDelivered, tankGoal = 3 } = state;
    // The aircraft model's positive yaw turns west; compass headings increase eastward.
    const heading = wrap(-headingDeg);
    const base = Math.floor(heading / 5) * 5;
    ticks.forEach(({ tick, label }, index) => {
      const angle = base + (index - 12) * 5;
      tick.style.left = `calc(50% + ${(angle - heading) * 3.6}px)`;
      tick.classList.toggle('el-major', angle % 15 === 0);
      label.textContent = angle % 45 === 0 ? CARDINALS[wrap(angle) / 45] : angle % 15 === 0 ? pad(wrap(angle), 3) : '';
    });
    headingValue.textContent = degrees(heading);
    airspeed.value.textContent = pad(Math.max(airspeedKt, 0), 3);
    airspeed.detail.textContent = `${gLoad.toFixed(2)} G`;
    altitude.value.textContent = pad(Math.max(altitudeFt, 0), 4);
    airspeed.scale.style.backgroundPositionY = `${-(airspeedKt % 10) * .8}px`;
    altitude.scale.style.backgroundPositionY = `${-(altitudeFt % 100) * .08}px`;
    const rate = Math.round(verticalSpeedFpm / 10) * 10;
    altitude.detail.textContent = `${rate > 0 ? '+' : ''}${rate} fpm`;
    fuel(fuelFraction, HUD.lowFuelFraction);
    hull(hullFraction, HUD.lowHullFraction);
    throttle(power);
    const level = tankFraction == null ? null : Math.ceil(Math.max(0, Math.min(1, tankFraction)) * cells.length);
    tankValue.textContent = `${level ?? '—'}/${cells.length}`;
    cells.forEach((cell, i) => cell.classList.toggle('el-full', level != null && i < level));
    updateAttitude(pitchDeg, bankDeg);
    updateMap(aircraftPosition, heading, fireClusters);

    const nearest = aircraftPosition && fireClusters.reduce((best, fire) => {
      const range = point => Math.hypot(point.x - aircraftPosition.x, point.z - aircraftPosition.z);
      return !best || range(fire) < range(best) ? fire : best;
    }, null);
    const targetPosition = target?.position ?? nearest;
    const course = targetPosition && aircraftPosition ? bearing(aircraftPosition, targetPosition) : null;
    targetBearing.textContent = course == null ? '' : `BRG ${degrees(course)}`;
    objective.textContent = missionText;
    footer.hidden = tanksDelivered == null && course == null;
    progress.textContent = tanksDelivered == null ? '' : `DROP ${tanksDelivered} OF ${tankGoal}`;

    const rangeKm = target?.distanceKm ?? (targetPosition && aircraftPosition
      ? Math.hypot(targetPosition.x - aircraftPosition.x, targetPosition.z - aircraftPosition.z) / 1000 : null);
    const screen = target?.screen ?? (targetPosition && projectTarget?.(targetPosition));
    lock.hidden = !screen || rangeKm == null;
    if (!lock.hidden) {
      lock.style.left = `${screen.x * 100}%`;
      lock.style.top = `${screen.y * 100}%`;
      lock.style.width = lock.style.height = `${screen.size ?? 96}px`;
      lock.classList.toggle('el-lock-left', screen.x > .80);
      distance.textContent = `${rangeKm.toFixed(rangeKm < 1 ? 2 : 1)} km`;
    }
  }

  return { root, update, destroy: () => root.remove() };
}

export default createHud;
