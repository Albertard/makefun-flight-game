// Ember Sky — the world: flight model, canyon, missions and scoring.
// One clear job: the whole simulation. It knows nothing about pixels;
// the renderer reads this state and draws it.
import { FLIGHT, MISSIONS, SCORE, STEP } from './config.js';
import { clamp, mulberry32, range } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_BRIEFING = 'briefing';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_MISSION_DONE = 'mission-done';
export const SCREEN_CRASHED = 'crashed';
export const SCREEN_CAMPAIGN_DONE = 'campaign-done';

export const EVENT_NONE = 0;
export const EVENT_RING = 1;
export const EVENT_CRATE = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_MISSION_DONE = 16;
export const EVENT_LANDED = 32;

// How far ahead the renderer and the autopilot can see, in feet.
export const VIEW_DISTANCE = 5200;
// Rings sit this far apart along the canyon.
export const RING_SPACING = 620;

/** Ground height at lateral x: a flat canyon floor with steep walls. */
export function groundHeightAt(x) {
  const wall = Math.max(0, Math.abs(x) - FLIGHT.canyonHalfWidth);
  return Math.min(FLIGHT.wallHeight, wall * wall * 0.055);
}

/** The river snakes down the canyon floor. */
export function riverXAt(z) {
  return 26 * Math.sin(z * 0.0011) + 10 * Math.sin(z * 0.0027 + 1.7);
}

/** A mountain peak's silhouette height at lateral x, for the horizon. */
export function ridgeHeightAt(x, seed) {
  const s = Math.sin(x * 0.021 + seed * 1.3) * 0.5 + Math.sin(x * 0.047 + seed * 2.9) * 0.3 + Math.sin(x * 0.11 + seed * 0.7) * 0.2;
  return 60 + s * 95;
}

function makeRing(random, z, index, mission, previous) {
  const targetX = clamp((previous ? previous.x : 0) + range(random, -34, 34), -52, 52);
  const targetY = clamp((previous ? previous.y : 95) + range(random, -38, 38), 34, 150);
  return {
    kind: index < mission.fuelRings && index % 3 === 2 ? 'fuel' : 'ring',
    x: targetX,
    y: targetY,
    z,
    radius: 16,
    passed: false,
    phase: random() * Math.PI * 2,
  };
}

function makeBalloon(random, z, rings) {
  // Keep balloons clear of the ring line so a fair line always exists.
  let x = range(random, -58, 58);
  let y = range(random, 30, 165);
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const near = rings.some((ring) => Math.abs(ring.z - z) < 260 && Math.hypot(ring.x - x, ring.y - y) < 42);
    if (!near) break;
    x = range(random, -58, 58);
    y = range(random, 30, 165);
  }
  return { x, y, z, radius: 11, phase: random() * Math.PI * 2, bob: range(random, 3, 8) };
}

function makeCrate(random, z, rings) {
  let x = range(random, -50, 50);
  let y = range(random, 45, 150);
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const near = rings.some((ring) => Math.abs(ring.z - z) < 220 && Math.hypot(ring.x - x, ring.y - y) < 36);
    if (!near) break;
    x = range(random, -50, 50);
    y = range(random, 45, 150);
  }
  return { x, y, z, radius: 9, taken: false, phase: random() * Math.PI * 2 };
}

function buildMission(random, mission) {
  const rings = [];
  let previous = null;
  for (let index = 0; index < mission.rings; index += 1) {
    const ring = makeRing(random, 700 + index * RING_SPACING, index, mission, previous);
    rings.push(ring);
    previous = ring;
  }
  const balloons = [];
  for (let index = 0; index < mission.balloons; index += 1) {
    balloons.push(makeBalloon(random, range(random, 500, 500 + mission.rings * RING_SPACING), rings));
  }
  const crates = [];
  for (let index = 0; index < mission.crates; index += 1) {
    crates.push(makeCrate(random, 650 + index * ((mission.rings * RING_SPACING) / Math.max(1, mission.crates)), rings));
  }
  // Peaks stand off to the sides and far ahead, never on the flight line.
  const peaks = [];
  for (let index = 0; index < 26; index += 1) {
    const side = index % 2 === 0 ? -1 : 1;
    peaks.push({
      x: side * range(random, 95, 260),
      z: range(random, 400, 400 + mission.rings * RING_SPACING + 2600),
      height: range(random, 150, 330),
      width: range(random, 130, 260),
    });
  }
  const clouds = [];
  for (let index = 0; index < 14; index += 1) {
    clouds.push({ x: range(random, -320, 320), y: range(random, 240, 400), z: range(random, 300, 6000), size: range(random, 30, 80) });
  }
  const runwayZ = mission.runwayAtEnd ? 700 + mission.rings * RING_SPACING + 900 : 0;
  return { rings, balloons, crates, peaks, clouds, runwayZ };
}

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.state = null;
    this.reset();
  }

  reset() {
    this.missionIndex = 0;
    this.totalScore = 0;
    this.bestCombo = 0;
    this.startMission(0);
    this.screen = SCREEN_TITLE;
    this.message = '';
    this.messageTimer = 0;
    this.shake = 0;
    this.time = 0;
  }

  startMission(index) {
    const mission = MISSIONS[index];
    const random = mulberry32(this.seed * 1000 + index * 77 + 13);
    const layout = buildMission(random, mission);
    this.mission = mission;
    this.layout = layout;
    this.state = {
      // The plane flies along +z; x is lateral, y is altitude in feet.
      x: 0,
      y: 95,
      z: 0,
      heading: 0,
      pitch: 0,
      roll: 0,
      speed: 0,
      throttle: 0.55,
      fuel: FLIGHT.fuelCapacity,
      damage: 0,
      score: 0,
      combo: 0,
      ringsHit: 0,
      cratesGot: 0,
      missionTime: 0,
      landed: false,
      stalled: false,
      boosting: false,
      nearMissTimer: 0,
      flashTimer: 0,
    };
    this.screen = SCREEN_BRIEFING;
    this.message = '';
    this.messageTimer = 0;
    this.shake = 0;
  }

  get plane() {
    return this.state;
  }

  get ringsLeft() {
    return this.layout.rings.filter((ring) => !ring.passed).length;
  }

  get nextRing() {
    return this.layout.rings.find((ring) => !ring.passed) ?? null;
  }

  nextCrate() {
    return this.layout.crates.find((crate) => !crate.taken) ?? null;
  }

  missionComplete() {
    if (this.mission.crates > 0) {
      return this.state.cratesGot >= this.mission.crates && (!this.mission.runwayAtEnd || this.state.landed);
    }
    return this.state.ringsHit >= this.mission.rings;
  }

  /** One fixed simulation step. `input` is {left,right,up,down,throttleUp,throttleDown,boost}. */
  step(dt, input, autopilot = false) {
    const plane = this.state;
    let events = EVENT_NONE;
    if (this.screen !== SCREEN_PLAY) return events;
    this.time += dt;
    plane.missionTime += dt;

    // --- Throttle and speed ---
    if (input.throttleUp) plane.throttle = clamp(plane.throttle + dt * 0.55, 0, 1);
    if (input.throttleDown) plane.throttle = clamp(plane.throttle - dt * 0.7, 0, 1);
    plane.boosting = Boolean(input.boost) && plane.fuel > 0;
    const targetSpeed = FLIGHT.minSpeed + plane.throttle * (FLIGHT.maxSpeed - FLIGHT.minSpeed) + (plane.boosting ? FLIGHT.boostSpeed : 0);
    plane.speed += (targetSpeed - plane.speed) * Math.min(1, dt * 0.9);
    plane.stalled = plane.speed < FLIGHT.stallSpeed;

    // --- Steering: bank into the turn, pitch climbs and dives ---
    // Lateral speed comes from the bank (arcade style): the heading only
    // drifts a little, so the compass moves while the canyon stays ahead.
    const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const pitchInput = (input.up ? 1 : 0) - (input.down ? 1 : 0);
    const targetRoll = steer * FLIGHT.maxBank;
    plane.roll += (targetRoll - plane.roll) * Math.min(1, dt * 4.5);
    plane.heading = (plane.heading + steer * FLIGHT.turnRate * dt + 360) % 360;
    const targetPitch = pitchInput * 18;
    plane.pitch += (targetPitch - plane.pitch) * Math.min(1, dt * 3.5);

    // --- Motion ---
    const rollRad = (plane.roll * Math.PI) / 180;
    const climb = plane.stalled ? -14 : Math.sin((plane.pitch * Math.PI) / 180) * FLIGHT.climbRate * (plane.speed / FLIGHT.cruiseSpeed);
    plane.x += Math.sin(rollRad) * plane.speed * dt * 0.85;
    plane.z += Math.cos(rollRad * 0.6) * plane.speed * dt * 0.55;
    plane.y = clamp(plane.y + climb * dt, 0, FLIGHT.maxAltitude);
    // The canyon walls push back: scraping along one just holds the line.
    if (Math.abs(plane.x) > FLIGHT.canyonHalfWidth + 26) {
      plane.x = Math.sign(plane.x) * (FLIGHT.canyonHalfWidth + 26);
      plane.roll *= 0.5;
    }

    // --- Fuel ---
    const drain = FLIGHT.fuelDrainPerSecond * (0.4 + plane.throttle) * (plane.boosting ? FLIGHT.fuelDrainBoost : 1);
    plane.fuel = Math.max(0, plane.fuel - drain * dt);

    // --- Rings ---
    for (const ring of this.layout.rings) {
      if (ring.passed) continue;
      if (plane.z >= ring.z - 14 && plane.z <= ring.z + 14) {
        const distance = Math.hypot(plane.x - ring.x, plane.y - ring.y);
        if (distance < ring.radius + 4) {
          ring.passed = true;
          plane.ringsHit += 1;
          plane.combo += 1;
          this.bestCombo = Math.max(this.bestCombo, plane.combo);
          const gained = SCORE.ring + (plane.combo - 1) * SCORE.ringComboStep;
          plane.score += gained;
          if (ring.kind === 'fuel') {
            plane.fuel = Math.min(FLIGHT.fuelCapacity, plane.fuel + 34);
            plane.score += SCORE.fuelRing;
            this.showMessage('FUEL RING  +34 FUEL');
          } else {
            this.showMessage(plane.combo > 1 ? `RING ${plane.ringsHit}  +${gained}  COMBO x${plane.combo}` : `RING ${plane.ringsHit}  +${gained}`);
          }
          plane.flashTimer = 0.35;
          events |= EVENT_RING;
        }
      }
      // A ring flown past unhit breaks the combo.
      if (!ring.passed && plane.z > ring.z + 20 && plane.combo > 0) {
        plane.combo = 0;
        this.showMessage('RING MISSED — COMBO LOST');
      }
    }

    // --- Crates ---
    for (const crate of this.layout.crates) {
      if (crate.taken) continue;
      if (Math.abs(plane.z - crate.z) < 18 && Math.hypot(plane.x - crate.x, plane.y - crate.y) < crate.radius + 6) {
        crate.taken = true;
        plane.cratesGot += 1;
        plane.score += SCORE.crate;
        this.showMessage(`CARGO ${plane.cratesGot}/${this.mission.crates}  +${SCORE.crate}`);
        plane.flashTimer = 0.35;
        events |= EVENT_CRATE;
      }
    }

    // --- Balloons: a graze costs damage, a centre hit costs more ---
    for (const balloon of this.layout.balloons) {
      if (balloon.hit) continue;
      const dz = plane.z - balloon.z;
      if (Math.abs(dz) < 16) {
        const bobY = balloon.y + Math.sin(this.time * 0.7 + balloon.phase) * balloon.bob;
        const distance = Math.hypot(plane.x - balloon.x, plane.y - bobY);
        if (distance < balloon.radius + 7) {
          balloon.hit = true;
          plane.damage += 1;
          plane.combo = 0;
          plane.score = Math.max(0, plane.score - 50);
          this.shake = 0.6;
          this.showMessage(plane.damage >= FLIGHT.maxDamage ? 'BALLOON STRIKE — AIRFRAME GONE' : 'BALLOON STRIKE — DAMAGE!');
          events |= EVENT_HIT;
        } else if (distance < balloon.radius + 26 && plane.nearMissTimer <= 0) {
          plane.score += SCORE.nearMiss;
          plane.nearMissTimer = 1.5;
          this.showMessage(`NEAR MISS  +${SCORE.nearMiss}`);
        }
      }
    }
    plane.nearMissTimer = Math.max(0, plane.nearMissTimer - dt);
    plane.flashTimer = Math.max(0, plane.flashTimer - dt);
    this.shake = Math.max(0, this.shake - dt);
    if (this.messageTimer > 0) this.messageTimer -= dt;

    // --- Terrain: the floor and the walls are fatal (unless landing) ---
    const ground = groundHeightAt(plane.x);
    const landingZone = this.mission.runwayAtEnd && plane.z >= this.layout.runwayZ - 60 && plane.z <= this.layout.runwayZ + 420;
    if (plane.y <= ground + 2 && plane.speed > 4 && !(landingZone && this.onRunway())) {
      return this.crash(plane, 'TERRAIN STRIKE');
    }

    // --- Fuel out: glide down, then a forced landing or a crash ---
    if (plane.fuel <= 0) {
      plane.throttle = 0;
      if (plane.y <= ground + 2) {
        if (this.mission.runwayAtEnd && this.onRunway()) {
          return this.land(plane);
        }
        return this.crash(plane, 'OUT OF FUEL');
      }
    }

    // --- Landing: slow, level and on the strip ---
    if (this.mission.runwayAtEnd && this.layout.runwayZ > 0) {
      if (plane.z >= this.layout.runwayZ - 60 && plane.z <= this.layout.runwayZ + 420) {
        if (this.onRunway() && plane.y <= 4 && plane.speed < 120 && Math.abs(plane.roll) < 18) {
          return this.land(plane);
        }
        if (plane.y <= 2 && !this.onRunway()) {
          return this.crash(plane, 'MISSED THE RUNWAY');
        }
      }
    }

    // --- Time limit ---
    if (this.mission.timeLimit > 0 && plane.missionTime > this.mission.timeLimit && !this.missionComplete()) {
      return this.crash(plane, 'TIME UP');
    }

    // --- Damage out ---
    if (plane.damage >= FLIGHT.maxDamage) {
      return this.crash(plane, 'AIRFRAME FAILURE');
    }

    // --- Mission complete ---
    if (this.missionComplete()) {
      const timeBonus = Math.max(0, Math.round((this.mission.parSeconds - plane.missionTime) * SCORE.timeBonusPerSecond));
      plane.score += timeBonus;
      this.totalScore += plane.score;
      this.screen = this.missionIndex >= MISSIONS.length - 1 ? SCREEN_CAMPAIGN_DONE : SCREEN_MISSION_DONE;
      this.message = `TIME BONUS +${timeBonus}`;
      this.messageTimer = 4;
      return events | EVENT_MISSION_DONE;
    }
    return events;
  }

  onRunway() {
    const plane = this.state;
    return Math.abs(plane.x) < 13 && plane.z >= this.layout.runwayZ && plane.z <= this.layout.runwayZ + 420;
  }

  land(plane) {
    plane.landed = true;
    const soft = plane.speed < 85 && Math.abs(plane.pitch) < 6;
    const bonus = soft ? SCORE.landingSoft : SCORE.landingOk;
    plane.score += bonus;
    this.totalScore += plane.score;
    this.showMessage(soft ? `GREASED IT! LANDING +${bonus}` : `DOWN SAFE. LANDING +${bonus}`);
    this.screen = this.missionIndex >= MISSIONS.length - 1 ? SCREEN_CAMPAIGN_DONE : SCREEN_MISSION_DONE;
    return EVENT_LANDED | EVENT_MISSION_DONE;
  }

  crash(plane, reason) {
    plane.score = Math.max(0, plane.score - 100);
    this.screen = SCREEN_CRASHED;
    this.message = reason;
    this.messageTimer = 6;
    this.shake = 1;
    return EVENT_OVER;
  }

  showMessage(text) {
    this.message = text;
    this.messageTimer = 2.2;
  }

  /** Advance to the next sortie, or restart the campaign. */
  nextMission() {
    if (this.missionIndex < MISSIONS.length - 1) {
      this.missionIndex += 1;
      this.startMission(this.missionIndex);
    } else {
      this.reset();
    }
  }

  /** Retry the current sortie, keeping the campaign total so far. */
  retryMission() {
    this.startMission(this.missionIndex);
  }

  /** The live step used by the main loop (fixed slices). */
  stepReal(dt, input) {
    let events = EVENT_NONE;
    let remaining = dt;
    while (remaining > 0) {
      const slice = Math.min(STEP, remaining);
      events |= this.step(slice, input, false);
      remaining -= slice;
      if (this.screen !== SCREEN_PLAY) break;
    }
    return events;
  }
}
