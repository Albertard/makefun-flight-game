// Ember Sky — input: keyboard, mouse and touch, one state object.
// One clear job: turn every device into the same {left,right,up,down,
// throttleUp,throttleDown,boost} shape the world steps with, plus the
// edge-triggered keys (pause, restart, mute, confirm) the loop polls.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouseX = null;
    this.mouseActive = false;
    this.mouseBoost = false;
    this.touchX = null;
    this.touchY = null;
    this.touchActive = false;
    this.onKey = null;
    this.attach();
  }

  attach() {
    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      this.keys.add(event.code);
      this.pressed.add(event.code);
      if (this.onKey) this.onKey(event.code);
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) event.preventDefault();
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseActive = false;
      this.touchActive = false;
    });
    this.canvas.addEventListener('pointermove', (event) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseX = (event.clientX - rect.left) / rect.width;
      this.mouseActive = true;
    });
    this.canvas.addEventListener('pointerdown', (event) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseX = (event.clientX - rect.left) / rect.width;
      this.mouseActive = true;
      this.mouseBoost = true;
    });
    window.addEventListener('pointerup', () => {
      this.mouseBoost = false;
    });
    this.canvas.addEventListener('touchstart', (event) => {
      const touch = event.touches[0];
      const rect = this.canvas.getBoundingClientRect();
      this.touchX = (touch.clientX - rect.left) / rect.width;
      this.touchY = (touch.clientY - rect.top) / rect.height;
      this.touchActive = true;
      event.preventDefault();
    }, { passive: false });
    this.canvas.addEventListener('touchmove', (event) => {
      const touch = event.touches[0];
      const rect = this.canvas.getBoundingClientRect();
      this.touchX = (touch.clientX - rect.left) / rect.width;
      this.touchY = (touch.clientY - rect.top) / rect.height;
      event.preventDefault();
    }, { passive: false });
    this.canvas.addEventListener('touchend', () => {
      this.touchActive = false;
    });
  }

  /** True while the key is held. */
  held(code) {
    return this.keys.has(code);
  }

  /** True once, for the frame after the key went down. */
  wasPressed(code) {
    return this.pressed.has(code);
  }

  endFrame() {
    this.pressed.clear();
  }

  /** The steering shape the world consumes. */
  read() {
    const left = this.held('ArrowLeft') || this.held('KeyA');
    const right = this.held('ArrowRight') || this.held('KeyD');
    const up = this.held('ArrowUp') || this.held('KeyW');
    const down = this.held('ArrowDown') || this.held('KeyS');
    const state = {
      left,
      right,
      up,
      down,
      throttleUp: this.held('ShiftLeft') || this.held('ShiftRight') || this.held('KeyE'),
      throttleDown: this.held('ControlLeft') || this.held('ControlRight') || this.held('KeyQ'),
      boost: this.held('Space') || this.mouseBoost,
    };
    // Mouse steers laterally: the plane banks toward the cursor.
    if (this.mouseActive && this.mouseX !== null) {
      const offset = this.mouseX - 0.5;
      if (offset < -0.06) { state.left = true; state.right = false; }
      if (offset > 0.06) { state.right = true; state.left = false; }
    }
    // Touch drags steer both axes: drag up to climb, down to dive.
    if (this.touchActive && this.touchX !== null && this.touchY !== null) {
      const offsetX = this.touchX - 0.5;
      const offsetY = this.touchY - 0.5;
      if (offsetX < -0.06) { state.left = true; state.right = false; }
      if (offsetX > 0.06) { state.right = true; state.left = false; }
      if (offsetY < -0.08) { state.up = true; state.down = false; }
      if (offsetY > 0.08) { state.down = true; state.up = false; }
    }
    return state;
  }
}
