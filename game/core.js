// Star Sling — pure simulation, no DOM.
// Works in the browser as window.STAR_SLING and in Node as module.exports.
// Physics: fixed step dt = 1/120 s, seeded RNG only, no clock, no unseeded randomness.

const W = 1280;
const H = 800;
const DT = 1 / 120;
const MAX_STEPS = 1440; // 12 s per launch
const GRAV_SOFT = 12000;
const COLLECT_R = 34;
const GOAL_R = 34;
const CRASH_PAD = 6;
const OFFSCREEN = 60;
const LAUNCH_K = 3.0;
const MAX_SPEED = 700;

const PROMPT =
  'Build me a tiny browser game: a gravity slingshot where I fling a probe ' +
  'around planets to collect star shards. 5 levels, drag to aim, release to ' +
  'launch. Dark space, neon colours, canvas, one file.';

const LEVELS = [
  {
    name: 'First Light',
    start: { x: 140, y: 640 },
    planets: [],
    shards: [
      { x: 430, y: 520 },
      { x: 700, y: 430 },
      { x: 950, y: 360 },
    ],
    goal: { x: 1150, y: 300 },
  },
  {
    name: 'Bend',
    start: { x: 140, y: 660 },
    planets: [{ x: 640, y: 420, r: 46, power: 2.0e7, color: '#a78bfa' }],
    shards: [
      { x: 300, y: 505 },
      { x: 505, y: 330 },
      { x: 755, y: 215 },
    ],
    goal: { x: 1080, y: 120 },
  },
  {
    name: 'Twin Suns',
    start: { x: 140, y: 400 },
    planets: [
      { x: 480, y: 300, r: 40, power: 1.8e7, color: '#fb923c' },
      { x: 820, y: 520, r: 44, power: 1.8e7, color: '#2dd4bf' },
    ],
    shards: [
      { x: 300, y: 285 },
      { x: 540, y: 200 },
      { x: 770, y: 220 },
      { x: 970, y: 290 },
    ],
    goal: { x: 1130, y: 400 },
  },
  {
    name: 'Gauntlet',
    start: { x: 130, y: 620 },
    planets: [{ x: 700, y: 400, r: 52, power: 2.6e7, color: '#f472b6' }],
    shards: [
      { x: 265, y: 495 },
      { x: 405, y: 370 },
      { x: 575, y: 250 },
      { x: 770, y: 170 },
    ],
    goal: { x: 960, y: 120 },
  },
  {
    name: 'Home Run',
    start: { x: 130, y: 200 },
    planets: [
      { x: 520, y: 560, r: 42, power: 2.0e7, color: '#818cf8' },
      { x: 860, y: 260, r: 46, power: 2.0e7, color: '#fb923c' },
    ],
    shards: [
      { x: 280, y: 255 },
      { x: 435, y: 310 },
      { x: 605, y: 390 },
      { x: 775, y: 485 },
      { x: 940, y: 570 },
    ],
    goal: { x: 1125, y: 655 },
  },
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function starfield(seed, count) {
  const rand = mulberry32(seed);
  const stars = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: rand() * W,
      y: rand() * H,
      r: 0.5 + rand() * 1.6,
      a: 0.25 + rand() * 0.65,
    });
  }
  return stars;
}

function makeState(levelIdx) {
  const level = LEVELS[levelIdx];
  return {
    levelIdx,
    pos: { x: level.start.x, y: level.start.y },
    vel: { x: 0, y: 0 },
    launched: false,
    steps: 0,
    collected: level.shards.map(() => false),
    collectedCount: 0,
    status: 'aiming', // aiming | flying | cleared | crashed | lost | spent
    trail: [{ x: level.start.x, y: level.start.y }],
    bursts: [], // {x, y, birth} birth = sim step at collect; ring fades over 40 steps
  };
}

function cloneState(s) {
  return {
    levelIdx: s.levelIdx,
    pos: { x: s.pos.x, y: s.pos.y },
    vel: { x: s.vel.x, y: s.vel.y },
    launched: s.launched,
    steps: s.steps,
    collected: s.collected.slice(),
    collectedCount: s.collectedCount,
    status: s.status,
    trail: s.trail.map((p) => ({ x: p.x, y: p.y })),
    bursts: s.bursts.map((b) => ({ x: b.x, y: b.y, birth: b.birth })),
  };
}

function launch(state, deg, speed) {
  const rad = (deg * Math.PI) / 180;
  const v = Math.min(speed, MAX_SPEED);
  state.vel.x = v * Math.cos(rad);
  state.vel.y = v * Math.sin(rad);
  state.launched = true;
  state.status = 'flying';
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function step(state) {
  if (state.status !== 'flying') return;
  const level = LEVELS[state.levelIdx];
  // Gravity from each planet.
  for (const p of level.planets) {
    const dx = p.x - state.pos.x;
    const dy = p.y - state.pos.y;
    const d2 = dx * dx + dy * dy;
    const d = Math.sqrt(d2) || 1;
    const a = p.power / (d2 + GRAV_SOFT);
    state.vel.x += (a * dx) / d * DT;
    state.vel.y += (a * dy) / d * DT;
  }
  state.pos.x += state.vel.x * DT;
  state.pos.y += state.vel.y * DT;
  state.steps += 1;
  state.trail.push({ x: state.pos.x, y: state.pos.y });

  // Collect shards.
  for (let i = 0; i < level.shards.length; i++) {
    if (state.collected[i]) continue;
    const s = level.shards[i];
    if (dist(state.pos.x, state.pos.y, s.x, s.y) < COLLECT_R) {
      state.collected[i] = true;
      state.collectedCount += 1;
      state.bursts.push({ x: s.x, y: s.y, birth: state.steps });
    }
  }
  // Crash into a planet.
  for (const p of level.planets) {
    if (dist(state.pos.x, state.pos.y, p.x, p.y) < p.r + CRASH_PAD) {
      state.status = 'crashed';
      return;
    }
  }
  // Reach the goal ring (only counts once every shard is collected).
  if (
    state.collectedCount === level.shards.length &&
    dist(state.pos.x, state.pos.y, level.goal.x, level.goal.y) < GOAL_R
  ) {
    state.status = 'cleared';
    return;
  }
  // Off-screen.
  if (
    state.pos.x < -OFFSCREEN ||
    state.pos.x > W + OFFSCREEN ||
    state.pos.y < -OFFSCREEN ||
    state.pos.y > H + OFFSCREEN
  ) {
    state.status = 'lost';
    return;
  }
  // Out of time.
  if (state.steps >= MAX_STEPS) {
    state.status = 'spent';
  }
}

function simulateLaunch(levelIdx, deg, speed) {
  const state = makeState(levelIdx);
  launch(state, deg, speed);
  while (state.status === 'flying') step(state);
  return {
    result: state.status,
    shards: state.collectedCount,
    steps: state.steps,
    trail: state.trail,
  };
}

// Dotted aim preview: simulate n steps ahead on a cloned state.
function preview(state, deg, speed, n) {
  const sim = cloneState(state);
  launch(sim, deg, speed);
  const points = [];
  for (let i = 0; i < (n || 120); i++) {
    if (sim.status !== 'flying') break;
    step(sim);
    if (i % 2 === 0) points.push({ x: sim.pos.x, y: sim.pos.y });
  }
  return points;
}

// Score for a finished game: per-level {shards, cleared, probesLeft}.
function scoreFor(levelResults) {
  let shards = 0;
  let cleared = 0;
  let spare = 0;
  for (const r of levelResults) {
    shards += r.shards;
    if (r.cleared) cleared += 1;
    spare += r.probesLeft;
  }
  return 100 * shards + 500 * cleared + 250 * spare;
}

const STAR_SLING = {
  W,
  H,
  DT,
  MAX_STEPS,
  GRAV_SOFT,
  COLLECT_R,
  GOAL_R,
  CRASH_PAD,
  OFFSCREEN,
  LAUNCH_K,
  MAX_SPEED,
  PROMPT,
  LEVELS,
  mulberry32,
  starfield,
  makeState,
  cloneState,
  launch,
  step,
  simulateLaunch,
  preview,
  scoreFor,
};

if (typeof module !== 'undefined' && module.exports) module.exports = STAR_SLING;
if (typeof window !== 'undefined') window.STAR_SLING = STAR_SLING;
