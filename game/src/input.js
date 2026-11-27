// Keyboard (W/S throttle, A/D or arrow keys bank/pitch, Space drop, Shift scoop) plus a
// light mouse-look nudge on the chase camera. Pure state — main.js reads it each tick.
export function createInput(canvas) {
  const keys = new Set();
  let dropQueued = false;
  const look = { x: 0, y: 0 };
  let pointerLocked = false;

  function onKeyDown(e) {
    keys.add(e.code);
    if (e.code === 'Space') dropQueued = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  }
  function onKeyUp(e) {
    keys.delete(e.code);
  }
  function onMouseMove(e) {
    if (!pointerLocked) return;
    look.x += e.movementX || 0;
    look.y += e.movementY || 0;
  }
  function onClick() {
    if (canvas.requestPointerLock) {
      try { canvas.requestPointerLock(); } catch { /* ignore: not every environment supports it */ }
    }
  }
  function onLockChange() {
    pointerLocked = document.pointerLockElement === canvas;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('click', onClick);
  document.addEventListener('pointerlockchange', onLockChange);

  function held(...codes) {
    return codes.some((c) => keys.has(c));
  }

  function getState() {
    const throttle = (held('KeyW') ? 1 : 0) - (held('KeyS') ? 1 : 0);
    const roll = (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0);
    const pitch = (held('ArrowUp') ? 1 : 0) - (held('ArrowDown') ? 1 : 0);
    const scoop = held('ShiftLeft', 'ShiftRight');
    return { throttle, roll, pitch, scoop };
  }

  function consumeDrop() {
    if (dropQueued) {
      dropQueued = false;
      return true;
    }
    return false;
  }

  function consumeLook() {
    const out = { x: look.x, y: look.y };
    look.x = 0;
    look.y = 0;
    return out;
  }

  function destroy() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('click', onClick);
    document.removeEventListener('pointerlockchange', onLockChange);
  }

  return { getState, consumeDrop, consumeLook, destroy };
}

export default createInput;
