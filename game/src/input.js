// Keyboard and pointer input. Held keys give a steering direction and
// an aim; one-shot presses (swing, eat, craft, start, pause) are queued
// as bit flags and taken once by the loop, so a press between two frames
// is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SWING = 4;
export const ACTION_EAT = 8;
export const ACTION_CRAFT_FIRE = 16;
export const ACTION_CRAFT_TORCH = 32;
export const ACTION_CRAFT_SPEAR = 64;
export const ACTION_CRAFT_SHELTER = 128;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const EAT = new Set(['KeyQ']);

export function createInput(canvas) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseSeen = false;

  function keyDown(event) {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (EAT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_EAT;
    } else if (event.code === 'Digit1') {
      if (!event.repeat) actions |= ACTION_CRAFT_FIRE;
    } else if (event.code === 'Digit2') {
      if (!event.repeat) actions |= ACTION_CRAFT_TORCH;
    } else if (event.code === 'Digit3') {
      if (!event.repeat) actions |= ACTION_CRAFT_SPEAR;
    } else if (event.code === 'Digit4') {
      if (!event.repeat) actions |= ACTION_CRAFT_SHELTER;
    } else return;
    event.preventDefault();
  }

  function keyUp(event) {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  // A key released while the tab is hidden never sends keyup: let go of
  // everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    up = false;
    down = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
    mouseSeen = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
    mouseSeen = true;
    actions |= ACTION_SWING;
  });

  return {
    /** Steering: -1, 0 or 1 on each axis. */
    move() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    /** The mouse position in canvas pixels, or null before it moves. */
    mouse() {
      return mouseSeen ? { x: mouseX, y: mouseY } : null;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
