// Keyboard + mouse input: held keys, edge-triggered presses, canvas-space mouse.
export const heldKeys = new Set();
const pressedKeys = new Set();
export const mouse = { x: 640, y: 360, down: false, clicked: false, clickX: 640, clickY: 360 };

export function initInput(canvas) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressedKeys.add(e.code);
    heldKeys.add(e.code);
  });
  window.addEventListener('keyup', (e) => heldKeys.delete(e.code));
  window.addEventListener('blur', () => { heldKeys.clear(); mouse.down = false; });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    mouse.down = true;
    mouse.clicked = true;
    const r = canvas.getBoundingClientRect();
    mouse.clickX = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.clickY = (e.clientY - r.top) * (canvas.height / r.height);
    e.preventDefault();
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
}

// True once for the frame the key went down; main loop calls endFrameInput each tick.
export function justPressed(code) { return pressedKeys.has(code); }
export function endFrameInput() { pressedKeys.clear(); mouse.clicked = false; }

// WASD / arrow movement axis, normalised.
export function moveAxis() {
  let x = 0, y = 0;
  if (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft')) x -= 1;
  if (heldKeys.has('KeyD') || heldKeys.has('ArrowRight')) x += 1;
  if (heldKeys.has('KeyW') || heldKeys.has('ArrowUp')) y -= 1;
  if (heldKeys.has('KeyS') || heldKeys.has('ArrowDown')) y += 1;
  if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
  return { x, y };
}
export function sprinting() { return heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight'); }
export function shootHeld() { return heldKeys.has('Space'); }
