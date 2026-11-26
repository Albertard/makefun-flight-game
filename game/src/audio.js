// Ember Sky — sound: everything synthesised with WebAudio, no files.
// One clear job: an engine hum that follows throttle and speed, plus
// short cues for rings, cargo, warnings, crashes and landings.
export class Sound {
  constructor() {
    this.context = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.muted = false;
    this.started = false;
  }

  ensure() {
    if (this.context) {
      if (this.context.state === 'suspended') void this.context.resume();
      return;
    }
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      this.context = new AudioContextClass();
      this.engineOsc = this.context.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      this.engineFilter = this.context.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 320;
      this.engineGain = this.context.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.context.destination);
      this.engineOsc.start();
      this.started = true;
    } catch {
      this.context = null;
    }
  }

  /** Call every frame while flying: the hum follows the plane. */
  engine(throttle, speed, active) {
    if (!this.context || !this.engineGain) return;
    const target = this.muted || !active ? 0 : 0.045 + throttle * 0.05;
    const now = this.context.currentTime;
    this.engineGain.gain.setTargetAtTime(target, now, 0.12);
    this.engineOsc.frequency.setTargetAtTime(48 + throttle * 55 + speed * 0.12, now, 0.1);
    this.engineFilter.frequency.setTargetAtTime(280 + throttle * 700, now, 0.15);
  }

  tone(frequency, duration, type = 'sine', volume = 0.16, slideTo = 0) {
    if (!this.context || this.muted) return;
    try {
      const now = this.context.currentTime;
      const osc = this.context.createOscillator();
      const gain = this.context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, now);
      if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.context.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  ring() {
    this.tone(880, 0.18, 'sine', 0.2, 1320);
    setTimeout(() => this.tone(1320, 0.22, 'sine', 0.14, 1760), 70);
  }

  crate() {
    this.tone(520, 0.12, 'triangle', 0.2, 780);
    setTimeout(() => this.tone(780, 0.16, 'triangle', 0.16, 1040), 80);
  }

  hit() {
    this.tone(140, 0.35, 'sawtooth', 0.22, 60);
  }

  warning() {
    this.tone(660, 0.12, 'square', 0.07, 660);
  }

  crash() {
    this.tone(90, 0.9, 'sawtooth', 0.25, 30);
    this.tone(55, 1.1, 'square', 0.14, 28);
  }

  land() {
    [523, 659, 784, 1046].forEach((note, index) => {
      setTimeout(() => this.tone(note, 0.3, 'triangle', 0.16), index * 110);
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.engineGain && this.context) {
      this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.05, this.context.currentTime, 0.05);
    }
    return this.muted;
  }
}
