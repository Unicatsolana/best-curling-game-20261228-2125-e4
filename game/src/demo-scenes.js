// Demo scenes: seeded positions reached by actually throwing stones through
// the match rules — both skips plan with the real planner, the physics
// settles every stone, calls are judged and Momentum banked. Used for the
// attract mode and to stage screenshots of genuine mid-match boards.

import {
  createMatch, startMatch, declareCall, releaseCurrentStone, finishSlide,
  currentThrower, stonesLeftFor, pushLog,
} from './match-state.js';
import { planSkipShot, skipById } from './rival-skips.js';
import { stepStones, anyStoneMoving } from './stone-physics.js';
import { throwingOrder } from './end-scoring.js';

// Throw one stone headlessly for whoever holds the hack, optionally sweeping
// it down the sheet and keeping the brush trail it leaves.
export function throwDemoStone(state, { sweep = false } = {}) {
  const team = currentThrower(state);
  const profile = team === 'gold' ? state.skip : skipById('halden');
  const plan = planSkipShot({
    stones: state.stones, team, skip: profile,
    momentum: state.momentum[team],
    stonesLeftForTeam: stonesLeftFor(state, team),
    rng: state.rng,
  });
  declareCall(state, plan.callId);
  state.armedSpend = { ...plan.spend };
  state.aim = { angle: plan.aimAngle, weight: plan.weight, curl: plan.curlDirection };
  const stone = releaseCurrentStone(state, {
    aimAngle: plan.aimAngle, weight: plan.weight, curlDirection: plan.curlDirection,
  });
  const trail = [];
  let ticks = 0;
  while (anyStoneMoving(state.stones) && ticks < 60 * 30) {
    const sweeping = sweep && stone.x > 2.2 && stone.x < 7.6;
    stepStones(state.stones, 1 / 60, sweeping);
    if (sweeping && ticks % 4 === 0) trail.push({ x: stone.x + 0.42, y: stone.y });
    ticks++;
  }
  finishSlide(state);
  if (trail.length > 2) {
    state.sweep.trail = trail;
    state.sweep.active = false;
  }
  return plan;
}

function presetScorecard(state, ends) {
  ends.forEach(([red, gold], i) => { state.scorecard[i] = { red, gold }; });
}

// Cover board: end 5, RED 4 — 3 GOLD, eleven stones down, the player to
// throw with a BUTTON call declared and a swept brush trail on the ice.
export function coverScene(seed = 21) {
  const state = createMatch({ skipId: 'flint', seed });
  startMatch(state, 'flint');
  presetScorecard(state, [[2, 0], [0, 1], [1, 0], [1, 2]]);
  state.end = 5;
  state.hammer = 'red';
  state.order = throwingOrder('red');
  state.momentum = { red: 2, gold: 2 };
  for (let i = 0; i < 11; i++) throwDemoStone(state, { sweep: i === 10 });
  state.momentum = { red: 3, gold: 2 };
  declareCall(state, 'button');
  state.aim = { angle: -0.085, weight: 3.02, curl: 1 };
  state.demo = true;
  state.frozen = true;
  pushLog(state, 'End 5: you call BUTTON with the hammer still to come.');
  return state;
}

// Mid-slide: a draw being swept hard toward the house, brushes working.
export function sweepScene(seed = 17) {
  const state = createMatch({ skipId: 'voss', seed });
  startMatch(state, 'voss');
  presetScorecard(state, [[1, 0], [0, 2]]);
  state.end = 3;
  state.hammer = 'gold';
  state.order = throwingOrder('gold');
  for (let i = 0; i < 6; i++) throwDemoStone(state);
  declareCall(state, 'freeze');
  state.momentum = { red: 2, gold: 1 };
  const stone = releaseCurrentStone(state, { aimAngle: -0.07, weight: 3.1, curlDirection: 1 });
  const trail = [];
  for (let ticks = 0; ticks < 60 * 1.95 && anyStoneMoving(state.stones); ticks++) {
    const sweeping = stone.x > 2.0;
    stepStones(state.stones, 1 / 60, sweeping);
    if (sweeping && ticks % 4 === 0) trail.push({ x: stone.x + 0.42, y: stone.y });
  }
  state.sweep = { active: true, vigor: 0.72, trail, held: true };
  state.demo = true;
  state.frozen = true;
  pushLog(state, 'Sweeping bends the line and carries the weight.');
  return state;
}

// The choice of rival, over a live sheet.
export function skipSelectScene(seed = 23) {
  const state = createMatch({ skipId: 'voss', seed });
  startMatch(state, 'voss');
  for (let i = 0; i < 7; i++) throwDemoStone(state, { sweep: i === 6 });
  state.phase = 'skip-select';
  state.currentCall = null;
  state.demo = true;
  state.frozen = true;
  return state;
}

// Full time after eight ends, final board still on the ice.
export function finalScene(seed = 59) {
  const state = createMatch({ skipId: 'halden', seed });
  startMatch(state, 'halden');
  presetScorecard(state, [[2, 0], [0, 1], [1, 0], [0, 2], [2, 0], [1, 0], [0, 1], [1, 0]]);
  state.end = 8;
  state.hammer = 'gold';
  state.order = throwingOrder('gold');
  for (let i = 0; i < 13; i++) throwDemoStone(state, { sweep: i === 12 });
  state.throwIndex = 16;
  state.currentCall = null;
  state.winner = 'red';
  state.phase = 'match-over';
  state.momentum = { red: 2, gold: 1 };
  state.demo = true;
  state.frozen = true;
  return state;
}

export function demoSceneByName(name, seed) {
  switch (name) {
    case 'cover': return coverScene(seed);
    case 'sweep': return sweepScene(seed);
    case 'skips': return skipSelectScene(seed);
    case 'final': return finalScene(seed);
    default: return null;
  }
}
