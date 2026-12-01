// Keyboard and pointer input. Held keys give a movement vector; one-shot presses (attack,
// gather, eat, build, pause, confirm) are queued as bit flags and taken once by the loop, so
// a press between two frames is never lost and never counted twice. The mouse position is
// reported in field coordinates and converted to world coordinates by the caller.
export const ACT_ATTACK = 1;
export const ACT_GATHER = 2;
export const ACT_EAT = 4;
export const ACT_BUILD_FIRE = 8;
export const ACT_BUILD_FENCE = 16;
export const ACT_PAUSE = 32;
export const ACT_CONFIRM = 64;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);

export function createInput(canvas) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let actions = 0;
  let mouseX = 640;
  let mouseY = 360;
  let mouseDown = false;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (event.code === 'KeyE') {
      if (!event.repeat) actions |= ACT_GATHER;
    } else if (event.code === 'KeyF') {
      if (!event.repeat) actions |= ACT_EAT;
    } else if (event.code === 'KeyB') {
      if (!event.repeat) actions |= ACT_BUILD_FIRE;
    } else if (event.code === 'KeyV') {
      if (!event.repeat) actions |= ACT_BUILD_FENCE;
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      if (!event.repeat) actions |= ACT_PAUSE;
    } else if (event.code === 'Space' || event.code === 'Enter') {
      if (!event.repeat) actions |= ACT_CONFIRM;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    up = false;
    down = false;
    left = false;
    right = false;
    mouseDown = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / rect.width) * 1280;
    mouseY = ((event.clientY - rect.top) / rect.height) * 720;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / rect.width) * 1280;
    mouseY = ((event.clientY - rect.top) / rect.height) * 720;
    mouseDown = true;
    actions |= ACT_ATTACK;
    actions |= ACT_CONFIRM;
    event.preventDefault();
  });
  canvas.addEventListener('pointerup', () => {
    mouseDown = false;
  });

  return {
    /** Movement vector, each component -1, 0 or 1. */
    move() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    /** Mouse position in field coordinates. */
    mouse() {
      return { x: mouseX, y: mouseY };
    },
    mouseDown() {
      return mouseDown;
    },
    /** The one-shot presses since the last call, as ACT_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
