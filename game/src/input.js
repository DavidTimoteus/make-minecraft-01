// Keyboard and mouse: pointer lock, movement keys, both mouse buttons, hotbar digits and the
// one-shot keys. Motion and clicks are gathered until the game reads them, one tick at a time.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const motion = { dx: 0, dy: 0 };
  const buttons = { left: false, right: false };
  let clickLeft = false;
  let clickRight = false;

  window.addEventListener('keydown', (event) => {
    if (!event.repeat) {
      keys.add(event.code);
      pressed.add(event.code);
    }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => {
    keys.clear();
    buttons.left = false;
    buttons.right = false;
  });

  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) {
      buttons.left = true;
      clickLeft = true;
    } else if (event.button === 2) {
      buttons.right = true;
      clickRight = true;
    }
    event.preventDefault();
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) buttons.left = false;
    if (event.button === 2) buttons.right = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  document.addEventListener('mousemove', (event) => {
    if (document.pointerLockElement !== canvas) return;
    motion.dx += event.movementX;
    motion.dy += event.movementY;
  });

  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement !== canvas) {
      buttons.left = false;
      buttons.right = false;
    }
  });

  return {
    mouse: motion,
    lock() {
      if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
        const asked = canvas.requestPointerLock();
        if (asked && asked.catch) asked.catch(() => {});
      }
    },
    unlock() {
      if (document.pointerLockElement === canvas && document.exitPointerLock) document.exitPointerLock();
    },
    isLocked() {
      return document.pointerLockElement === canvas;
    },
    move() {
      return {
        forward: keys.has('KeyW') || keys.has('ArrowUp'),
        back: keys.has('KeyS') || keys.has('ArrowDown'),
        left: keys.has('KeyA') || keys.has('ArrowLeft'),
        right: keys.has('KeyD') || keys.has('ArrowRight'),
        jump: keys.has('Space'),
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      };
    },
    take() {
      const out = { dx: motion.dx, dy: motion.dy, clickLeft, clickRight, left: buttons.left, right: buttons.right };
      motion.dx = 0;
      motion.dy = 0;
      clickLeft = false;
      clickRight = false;
      return out;
    },
    takePressed() {
      const list = Array.from(pressed);
      pressed.clear();
      return list;
    },
    clear() {
      keys.clear();
      pressed.clear();
      motion.dx = 0;
      motion.dy = 0;
      clickLeft = false;
      clickRight = false;
      buttons.left = false;
      buttons.right = false;
    },
  };
}
