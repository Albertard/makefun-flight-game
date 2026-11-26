// Ember Sky — screenshot scenes: the real game, flown by an autopilot.
// One clear job: stage a deterministic frame for ?shot=start|play|storm|end
// by playing the real rules forward from a fresh world, so every screenshot
// is what a short game really looks like — same seed, same frame.
import { MISSIONS, STEP } from './config.js';
import { EVENT_MISSION_DONE, EVENT_OVER, SCREEN_MISSION_DONE, SCREEN_PLAY, SCREEN_TITLE, World } from './world.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 24;
const STORM_SECONDS = 30;
const END_LIMIT_SECONDS = 600;

/** Steer toward the next ring (or crate, or the runway) and mind the fuel. */
export function autopilot(world) {
  const plane = world.state;
  const target = world.nextRing ?? world.nextCrate() ?? null;
  const input = { left: false, right: false, up: false, down: false, throttleUp: false, throttleDown: false, boost: false };
  if (!target && world.mission.runwayAtEnd && plane.cratesGot >= world.mission.crates) {
    // Final approach: line up on the strip, slow down, sink gently.
    const runway = world.layout.runwayZ;
    if (plane.z < runway - 100) {
      input.left = plane.x > 2;
      input.right = plane.x < -2;
      input.up = plane.y < 42;
      input.down = plane.y > 55;
      input.throttleUp = plane.speed < 110;
      input.throttleDown = plane.speed > 130;
    } else {
      input.down = plane.y > 4;
      input.throttleDown = plane.speed > 80;
      input.left = plane.x > 1;
      input.right = plane.x < -1;
    }
    return input;
  }
  if (!target) return input;
  const dx = target.x - plane.x;
  const dy = target.y - plane.y;
  const dz = target.z - plane.z;
  // Turn toward the target; look further ahead when it is far away.
  if (dz > 60) {
    input.left = dx < -4;
    input.right = dx > 4;
  } else {
    input.left = dx < -1.5;
    input.right = dx > 1.5;
  }
  input.up = dy > 5;
  input.down = dy < -5;
  // Throttle discipline: fast on the straights, gentle near a ring.
  if (dz < 160) {
    input.throttleDown = plane.speed > 150;
    input.throttleUp = plane.speed < 110;
  } else {
    input.throttleUp = plane.speed < 165;
    input.throttleDown = plane.speed > 190;
  }
  if (plane.fuel < 25) input.throttleDown = true;
  if (plane.speed < 80) input.throttleUp = true;
  return input;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: title over a live canyon. play: mid-sortie with rings ahead.
 * storm: sortie 2 in the thick of it. end: sortie 1 complete.
 */
export function stageShot(name, world) {
  if (name === 'storm') {
    world.reset();
    world.missionIndex = 1;
    world.startMission(1);
    world.screen = SCREEN_PLAY;
    for (let index = 0; index < STORM_SECONDS / STEP; index += 1) {
      const events = world.step(STEP, autopilot(world), true);
      if (events & (EVENT_OVER | EVENT_MISSION_DONE)) break;
    }
    return { screen: world.screen, best: world.totalScore + world.state.score };
  }
  if (name === 'end') {
    world.reset();
    world.screen = SCREEN_PLAY;
    for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
      const events = world.step(STEP, autopilot(world), true);
      if (events & EVENT_MISSION_DONE) break;
      if (events & EVENT_OVER) {
        // A hurried pilot clips a balloon: retry the sortie once, slower.
        world.retryMission();
        world.screen = SCREEN_PLAY;
      }
    }
    if (world.screen !== SCREEN_MISSION_DONE) {
      // Fall back to the play scene rather than a crash frame.
      return stageShot('play', world);
    }
    return { screen: SCREEN_MISSION_DONE, best: world.totalScore };
  }
  if (name === 'play') {
    world.reset();
    world.screen = SCREEN_PLAY;
    for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
      const events = world.step(STEP, autopilot(world), true);
      if (events & (EVENT_OVER | EVENT_MISSION_DONE)) break;
    }
    return { screen: world.screen === SCREEN_PLAY ? SCREEN_PLAY : world.screen, best: world.state.score };
  }
  // start: a few seconds of flight behind the title card.
  world.reset();
  world.screen = SCREEN_PLAY;
  for (let index = 0; index < START_SECONDS / STEP; index += 1) {
    world.step(STEP, autopilot(world), true);
  }
  world.screen = SCREEN_TITLE;
  return { screen: SCREEN_TITLE, best: 0 };
}

export { MISSIONS, World };
