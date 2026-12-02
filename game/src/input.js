// Keyboard + mouse/touch input. The game reads a plain input state every
// frame; buttons on the canvas (gas/brake/steer) work with mouse or touch.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';

export function createInput(canvas, world) {
  const keys = new Set();
  const state = {
    steer: 0, throttle: false, brake: false, drift: false,
    pressed: new Set(), // edge-triggered actions, consumed by main.js
  };
  const touch = { left: false, right: false, gas: false, brake: false };

  function keyName(e) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    return k;
  }

  window.addEventListener('keydown', (e) => {
    const k = keyName(e);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!keys.has(k)) {
      if (k === 'enter') state.pressed.add(ACTION_CONFIRM);
      if (k === 'p') state.pressed.add(ACTION_PAUSE);
      if (k === 'r') state.pressed.add(ACTION_RESTART);
    }
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(keyName(e)));
  window.addEventListener('blur', () => keys.clear());

  function pointInButton(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const sx = 1280 / rect.width;
    const sy = 720 / rect.height;
    const x = (clientX - rect.left) * sx;
    const y = (clientY - rect.top) * sy;
    for (const b of world.touchButtons || []) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
    }
    return null;
  }

  const pointers = new Map();
  function down(e) {
    const id = pointInButton(e.clientX, e.clientY);
    if (id) {
      pointers.set(e.pointerId, id);
      touch[id] = true;
      world.touchActive = { ...touch };
      e.preventDefault();
    } else {
      // Click anywhere else = confirm (start the race from the title).
      state.pressed.add(ACTION_CONFIRM);
    }
  }
  function up(e) {
    const id = pointers.get(e.pointerId);
    if (id) {
      pointers.delete(e.pointerId);
      touch[id] = false;
      world.touchActive = { ...touch };
    }
  }
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', up);

  function poll() {
    const left = keys.has('arrowleft') || keys.has('a') || touch.left;
    const right = keys.has('arrowright') || keys.has('d') || touch.right;
    state.steer = (right ? 1 : 0) - (left ? 1 : 0);
    state.throttle = keys.has('arrowup') || keys.has('w') || touch.gas;
    state.brake = keys.has('arrowdown') || keys.has('s') || touch.brake;
    state.drift = keys.has(' ');
    return state;
  }

  return { state, poll };
}
