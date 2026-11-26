// Ember Sky — Canyon Courier: tuning, missions and palette.
// One clear job: every number the game balances on lives here, so the
// world, the renderer and the autopilot all read the same truth.
export const GAME_NAME = 'Ember Sky';
export const GAME_SUBTITLE = 'Canyon Courier';
export const VIEW = { width: 1280, height: 800 };

// Fixed-step simulation: the world always advances in these slices,
// which keeps the autopilot screenshots deterministic for any seed.
export const STEP = 1 / 60;

// Flight model. Speed is knots; altitude is feet; lateral x is feet
// from the canyon centre line. The canyon is 140 ft wide at the floor.
export const FLIGHT = {
  minSpeed: 55,
  maxSpeed: 235,
  cruiseSpeed: 130,
  climbRate: 46,
  sinkRate: 30,
  turnRate: 10,
  maxBank: 52,
  maxAltitude: 420,
  groundLevel: 0,
  canyonHalfWidth: 96,
  wallHeight: 110,
  fuelCapacity: 100,
  fuelDrainPerSecond: 0.55,
  fuelDrainBoost: 1.6,
  boostSpeed: 55,
  stallSpeed: 68,
  maxDamage: 3,
};

// Scoring.
export const SCORE = {
  ring: 100,
  ringComboStep: 25,
  fuelRing: 60,
  crate: 150,
  nearMiss: 25,
  landingSoft: 400,
  landingOk: 200,
  timeBonusPerSecond: 10,
};

// The three sorties. Same canyon, different goals: rings, then a timed
// storm run through balloons, then a night cargo run ending in a landing.
export const MISSIONS = [
  {
    id: 'canyon-rings',
    name: 'Sortie 1 — Canyon Rings',
    briefing: 'Thread 12 ember rings down the canyon. Fuel rings are green — fly through one to top up.',
    goal: 'Fly through 12 rings',
    rings: 12,
    fuelRings: 4,
    balloons: 4,
    crates: 0,
    timeLimit: 0,
    night: false,
    runwayAtEnd: false,
    parSeconds: 150,
  },
  {
    id: 'storm-run',
    name: 'Sortie 2 — Storm Run',
    briefing: 'A storm is coming down the canyon. 10 rings, 100 seconds, balloons everywhere. Do not dawdle.',
    goal: 'Fly through 10 rings in 100 s',
    rings: 10,
    fuelRings: 2,
    balloons: 12,
    crates: 0,
    timeLimit: 100,
    night: false,
    runwayAtEnd: false,
    parSeconds: 100,
  },
  {
    id: 'night-courier',
    name: 'Sortie 3 — Night Courier',
    briefing: 'Night over the canyon. Collect 8 cargo crates, then put her down on runway 27. Slow, level, gentle.',
    goal: 'Collect 8 crates, then land on runway 27',
    rings: 4,
    fuelRings: 2,
    balloons: 6,
    crates: 8,
    timeLimit: 0,
    night: true,
    runwayAtEnd: true,
    parSeconds: 210,
  },
];

// Sunset palette. One style for sky, terrain and instruments.
export const PALETTE = {
  skyTop: '#1c1440',
  skyMid: '#7a2d5e',
  skyHorizon: '#ff8a3c',
  skyNightTop: '#050816',
  skyNightMid: '#101a3d',
  skyNightHorizon: '#3d2b63',
  sun: '#ffd9a0',
  sunCore: '#fff3d6',
  groundNear: '#96522f',
  groundFar: '#b26a3d',
  groundSand: '#d99a5b',
  rockDark: '#5e2f23',
  rockLight: '#a85a38',
  river: '#3a9ec4',
  riverNight: '#2a6f9e',
  ring: '#ffb03a',
  ringFuel: '#37e08b',
  ringDone: '#8f7bff',
  hud: '#ffe9c4',
  hudDim: '#ffb37a',
  danger: '#ff4d4d',
  panel: '#14101f',
  panelEdge: '#ffb03a',
};
