// Star Sling probe — Node, standard library only.
// Grid-searches launches (angle 0-359 step 1 deg, speed 700 down to 150 step 5)
// for a one-launch clear per level; replays the found launches for a full-game
// proof; checks determinism (same launch twice -> byte-identical JSON).
// With --write, writes game/solutions.js. Exit 0 only when all 5 levels clear.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const core = require('../game/core.js');

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = dirname(HERE);
const WRITE = process.argv.includes('--write');

function findSolution(levelIdx) {
  for (let deg = 0; deg < 360; deg += 1) {
    for (let speed = 700; speed >= 150; speed -= 5) {
      const r = core.simulateLaunch(levelIdx, deg, speed);
      if (r.result === 'cleared') return { deg, speed, steps: r.steps };
    }
  }
  return null;
}

const solutions = [];
let allClear = true;
for (let i = 0; i < core.LEVELS.length; i++) {
  const sol = findSolution(i);
  if (sol) {
    solutions.push({ deg: sol.deg, speed: sol.speed });
    console.log(
      `L${i + 1} ${core.LEVELS[i].name}: CLEAR deg ${sol.deg} speed ${sol.speed} steps ${sol.steps}`
    );
  } else {
    allClear = false;
    console.log(`L${i + 1} ${core.LEVELS[i].name}: NO SOLUTION`);
  }
}

// Full-game proof: one launch per level, 3 probes per level.
const levelResults = [];
let totalShards = 0;
if (allClear) {
  for (let i = 0; i < core.LEVELS.length; i++) {
    const r = core.simulateLaunch(i, solutions[i].deg, solutions[i].speed);
    levelResults.push({ shards: r.shards, cleared: r.result === 'cleared', probesLeft: 2 });
    totalShards += r.shards;
    console.log(`proof L${i + 1}: ${r.result} shards ${r.shards}/${core.LEVELS[i].shards.length}`);
  }
  const score = core.scoreFor(levelResults);
  console.log(`full game: ${totalShards} shards, 10 probes left, final score ${score}`);
  if (totalShards !== 19 || score !== 6900) {
    console.log('FULL GAME MISMATCH: expected 19 shards / score 6900');
    allClear = false;
  }
}

// Determinism: same launch twice -> byte-identical JSON.
let determinism = true;
if (allClear) {
  for (let i = 0; i < core.LEVELS.length; i++) {
    const a = JSON.stringify(core.simulateLaunch(i, solutions[i].deg, solutions[i].speed));
    const b = JSON.stringify(core.simulateLaunch(i, solutions[i].deg, solutions[i].speed));
    if (a !== b) {
      determinism = false;
      console.log(`determinism L${i + 1}: FAIL`);
    }
  }
  console.log(`determinism: ${determinism ? 'PASS' : 'FAIL'}`);
  if (!determinism) allClear = false;
}

if (WRITE && allClear) {
  const out =
    'window.STAR_SLING_SOLUTIONS = ' +
    JSON.stringify(solutions.map((s) => ({ deg: s.deg, speed: s.speed }))) +
    ';\n';
  writeFileSync(join(ROOT, 'game', 'solutions.js'), out);
  console.log('wrote game/solutions.js');
}

process.exit(allClear ? 0 : 1);
