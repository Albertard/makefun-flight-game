// Ember Sky — the main loop: wire input, sound, world and renderer.
// One clear job: run the game. It owns the screens' transitions, the
// keyboard shortcuts, the score that persists, and the ?shot= scenes.
import { STEP } from './config.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { Sound } from './audio.js';
import { stageShot } from './shots.js';
import { EVENT_CRATE, EVENT_HIT, EVENT_LANDED, EVENT_MISSION_DONE, EVENT_OVER, EVENT_RING, SCREEN_BRIEFING, SCREEN_CAMPAIGN_DONE, SCREEN_CRASHED, SCREEN_MISSION_DONE, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, World } from './world.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? '1') || 1;

const world = new World(seed);
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const sound = new Sound();
renderer.resize();
window.addEventListener('resize', () => renderer.resize());

let best = 0;
try {
  best = Number(window.localStorage.getItem('ember-sky-best') ?? '0') || 0;
} catch {
  best = 0;
}
renderer.best = best;

function saveBest(score) {
  if (score > best) {
    best = score;
    renderer.best = best;
    try {
      window.localStorage.setItem('ember-sky-best', String(best));
    } catch {
      // Best score is a nicety, never a failure.
    }
  }
}

function announce() {
  if (!status) return;
  const plane = world.state;
  status.textContent = `${world.mission.name}. Score ${plane.score}. Altitude ${Math.round(plane.y * 10)} feet. Speed ${Math.round(plane.speed)} knots. Fuel ${Math.round(plane.fuel)} percent.`;
}

function handleEvents(events) {
  if (events & EVENT_RING) {
    sound.ring();
    const point = renderer.project(world, world.state.x, world.state.y, world.state.z);
    if (point) renderer.burst(point.x, point.y - 40, '#ffb03a', 26);
  }
  if (events & EVENT_CRATE) {
    sound.crate();
    const point = renderer.project(world, world.state.x, world.state.y, world.state.z);
    if (point) renderer.burst(point.x, point.y - 40, '#ffd76a', 20);
  }
  if (events & EVENT_HIT) sound.hit();
  if (events & EVENT_OVER) sound.crash();
  if (events & EVENT_LANDED) sound.land();
  if (events & EVENT_MISSION_DONE) {
    saveBest(world.totalScore);
    if (world.screen === SCREEN_CAMPAIGN_DONE) sound.land();
  }
  if (world.screen === SCREEN_CRASHED) announce();
}

function confirmKey() {
  return input.wasPressed('Enter') || input.wasPressed('NumpadEnter') || input.wasPressed('Space');
}

function stepScreens() {
  if (input.wasPressed('KeyM')) {
    sound.ensure();
    const muted = sound.toggleMute();
    world.showMessage(muted ? 'SOUND OFF' : 'SOUND ON');
  }
  if (world.screen === SCREEN_TITLE) {
    if (confirmKey()) {
      sound.ensure();
      world.screen = SCREEN_BRIEFING;
    }
    return;
  }
  if (world.screen === SCREEN_BRIEFING) {
    if (confirmKey()) {
      sound.ensure();
      world.screen = SCREEN_PLAY;
    }
    return;
  }
  if (world.screen === SCREEN_PLAY) {
    if (input.wasPressed('KeyP') || input.wasPressed('Escape')) {
      world.screen = SCREEN_PAUSED;
      return;
    }
    if (input.wasPressed('KeyR')) {
      world.retryMission();
      world.screen = SCREEN_PLAY;
    }
    return;
  }
  if (world.screen === SCREEN_PAUSED) {
    if (input.wasPressed('KeyP') || input.wasPressed('Escape') || confirmKey()) world.screen = SCREEN_PLAY;
    if (input.wasPressed('KeyR')) {
      world.retryMission();
      world.screen = SCREEN_PLAY;
    }
    return;
  }
  if (world.screen === SCREEN_MISSION_DONE) {
    if (confirmKey()) {
      world.nextMission();
      world.screen = SCREEN_BRIEFING;
    }
    return;
  }
  if (world.screen === SCREEN_CRASHED) {
    if (input.wasPressed('KeyR') || confirmKey()) {
      world.retryMission();
      world.screen = SCREEN_PLAY;
    }
    return;
  }
  if (world.screen === SCREEN_CAMPAIGN_DONE) {
    if (confirmKey()) {
      world.reset();
      world.screen = SCREEN_TITLE;
    }
  }
}

let last = performance.now();
let accumulator = 0;
let warned = false;

function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  stepScreens();
  if (world.screen === SCREEN_PLAY) {
    sound.ensure();
    accumulator += elapsed;
    let guard = 0;
    while (accumulator >= STEP && guard < 8) {
      const events = world.step(STEP, input.read(), false);
      handleEvents(events);
      accumulator -= STEP;
      guard += 1;
      if (world.screen !== SCREEN_PLAY) break;
    }
    if (guard >= 8) accumulator = 0;
    const plane = world.state;
    sound.engine(plane.throttle, plane.speed, world.screen === SCREEN_PLAY);
    if ((plane.stalled || plane.fuel < 20) && !warned) {
      sound.warning();
      warned = true;
      setTimeout(() => { warned = false; }, 900);
    }
    if (Math.floor(now / 500) !== Math.floor((now - elapsed * 1000) / 500)) announce();
  } else {
    sound.engine(0, 0, false);
  }
  renderer.render(world, { best, muted: sound.muted });
  input.endFrame();
  requestAnimationFrame(frame);
}

if (shotName) {
  // Deterministic screenshot mode: stage the scene once, then keep
  // painting it (the renderer animates clouds, flames and the HUD).
  const staged = stageShot(shotName, world);
  world.screen = staged.screen;
  renderer.best = staged.best;
  renderer.render(world, { best: staged.best, muted: true });
  requestAnimationFrame(frame);
} else {
  requestAnimationFrame(frame);
}
