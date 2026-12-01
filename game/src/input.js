// Keyboard + mouse input, kept as plain state the world reads each step.
// Arrow keys and WASD move; the mouse aims; hold click (or Space) to fire;
// Shift or right-click dashes; P pauses; M mutes; R restarts; Enter starts.

export const KEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  fire: ['Space'],
  dash: ['ShiftLeft', 'ShiftRight'],
  pause: ['KeyP'],
  mute: ['KeyM'],
  restart: ['KeyR'],
  start: ['Enter'],
};

export function makeInput() {
  return {
    held: new Set(),
    pressed: new Set(),
    mouse: { x: 0, y: 0, down: false, rightDown: false },
    /** Convert a client position to logical field coordinates. */
    scale: { x: 1, y: 1, ox: 0, oy: 0 },
  };
}

export function attachInput(input, canvas) {
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) input.pressed.add(event.code);
    input.held.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    input.held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.held.clear();
    input.mouse.down = false;
    input.mouse.rightDown = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = (event.clientX - rect.left) * input.scale.x + input.scale.ox;
    input.mouse.y = (event.clientY - rect.top) * input.scale.y + input.scale.oy;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) input.mouse.down = true;
    if (event.button === 2) input.mouse.rightDown = true;
    input.pressed.add(event.button === 0 ? 'MouseLeft' : 'MouseRight');
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.mouse.down = false;
    if (event.button === 2) input.mouse.rightDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

/** True while any of the named keys is held down. */
export function isHeld(input, name) {
  return KEYS[name].some((code) => input.held.has(code));
}

/** True only on the step the key (or mouse button) went down; consumes it. */
export function wasPressed(input, name) {
  for (const code of KEYS[name]) {
    if (input.pressed.has(code)) {
      input.pressed.delete(code);
      return true;
    }
  }
  if (name === 'start' && input.pressed.has('MouseLeft')) {
    input.pressed.delete('MouseLeft');
    return true;
  }
  if (name === 'dash' && input.pressed.has('MouseRight')) {
    input.pressed.delete('MouseRight');
    return true;
  }
  return false;
}

/** The move direction from the held keys, as a unit vector (or 0, 0). */
export function moveVector(input) {
  let x = 0;
  let y = 0;
  if (isHeld(input, 'left')) x -= 1;
  if (isHeld(input, 'right')) x += 1;
  if (isHeld(input, 'up')) y -= 1;
  if (isHeld(input, 'down')) y += 1;
  if (x !== 0 && y !== 0) {
    const len = Math.hypot(x, y);
    x /= len;
    y /= len;
  }
  return { x, y };
}

/** Clear the edge-triggered presses at the end of a step. */
export function endStep(input) {
  input.pressed.clear();
}
