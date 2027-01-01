// Logic tests for Call the Button. Run: node tests/run-tests.mjs
// Covers physics (draw weight, curl, sweeping, takeout, bad input), called
// shots and Momentum, end scoring and hammer, and a full AI-planned end.

import assert from 'node:assert/strict';
import { makeStone, simulateShot, predictedPath, clampWeight, stepStones, anyStoneMoving, DRAW_WEIGHT, TAKEOUT_WEIGHT } from '../game/src/stone-physics.js';
import { judgeCall, snapshotForCall, bankMomentum, spendMomentum, MAX_MOMENTUM } from '../game/src/called-shots.js';
import { scoreEnd, nextHammer, throwingOrder, matchWinner } from '../game/src/end-scoring.js';
import { createMatch, startMatch, declareCall, releaseCurrentStone, finishSlide, currentThrower, toggleSpend } from '../game/src/match-state.js';
import { throwDemoStone, coverScene } from '../game/src/demo-scenes.js';
import { distanceToTee, isInHouse } from '../game/src/rink-geometry.js';

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (err) {
    failed++;
    console.log(`FAIL ${name}: ${err.message}`);
  }
}

check('draw weight rests in the house near the tee', () => {
  const { thrown } = simulateShot([], 'red', -0.085, DRAW_WEIGHT, 1);
  assert.equal(thrown.removed, false);
  assert.ok(isInHouse(thrown), `rested at ${thrown.x},${thrown.y}`);
  assert.ok(distanceToTee(thrown) < 0.9, `distance ${distanceToTee(thrown)}`);
});

check('curl bends the stone sideways, turn direction flips it', () => {
  const inTurn = simulateShot([], 'red', 0, DRAW_WEIGHT, 1).thrown;
  const outTurn = simulateShot([], 'red', 0, DRAW_WEIGHT, -1).thrown;
  assert.ok(inTurn.y > 0.25, `in-turn y=${inTurn.y}`);
  assert.ok(outTurn.y < -0.25, `out-turn y=${outTurn.y}`);
});

check('sweeping carries the stone farther and straighter', () => {
  const plain = simulateShot([], 'red', 0, DRAW_WEIGHT, 1).thrown;
  const swept = simulateShot([], 'red', 0, DRAW_WEIGHT, 1, { sweep: true }).thrown;
  assert.ok(swept.x > plain.x + 0.4, `swept ${swept.x} vs plain ${plain.x}`);
  assert.ok(Math.abs(swept.y) < Math.abs(plain.y), `swept y ${swept.y} vs ${plain.y}`);
});

check('takeout weight clears a rival stone from the house', () => {
  const target = makeStone('gold', 8.0, 0.1);
  const { stones } = simulateShot([target], 'red', 0.012, TAKEOUT_WEIGHT, 0);
  const after = stones.find((s) => s.id === target.id);
  assert.ok(after.removed || !isInHouse(after), `target ended ${after.x},${after.y} removed=${after.removed}`);
});

check('bad input is clamped, never NaN', () => {
  assert.equal(clampWeight(Number.NaN), DRAW_WEIGHT);
  assert.equal(clampWeight(Infinity), DRAW_WEIGHT);
  assert.ok(clampWeight(999) <= 5.6);
  const path = predictedPath(0, Number.NaN, 1);
  assert.ok(Number.isFinite(path.restX) && Number.isFinite(path.restY));
});

check('a stone stopping short of the hog line is removed', () => {
  const { thrown } = simulateShot([], 'red', 0, 1.7, 1);
  assert.equal(thrown.removed, true);
});

check('button call kept inside the four-foot, missed outside', () => {
  const snap = snapshotForCall([], 'red');
  const inside = makeStone('red', 8.2, 0.15);
  const outside = makeStone('red', 7.0, 0.9);
  assert.equal(judgeCall('button', inside, [inside], snap).kept, true);
  assert.equal(judgeCall('button', outside, [outside], snap).kept, false);
});

check('guard call kept in the guard zone only', () => {
  const snap = snapshotForCall([], 'red');
  const guard = makeStone('red', 5.7, 0.2);
  const inHouse = makeStone('red', 8.0, 0);
  assert.equal(judgeCall('guard', guard, [guard], snap).kept, true);
  assert.equal(judgeCall('guard', inHouse, [inHouse], snap).kept, false);
});

check('takeout and freeze calls judge against the release snapshot', () => {
  const rival = makeStone('gold', 8.0, 0.1);
  const snap = snapshotForCall([rival], 'red');
  const cleared = { ...rival, x: 10.6, removed: true };
  const thrower = makeStone('red', 8.3, 0.4);
  assert.equal(judgeCall('takeout', thrower, [cleared, thrower], snap).kept, true);
  const frozen = makeStone('red', 7.72, 0.12);
  assert.equal(judgeCall('freeze', frozen, [rival, frozen], snap).kept, true);
  const far = makeStone('red', 6.6, -0.8);
  assert.equal(judgeCall('freeze', far, [rival, far], snap).kept, false);
});

check('momentum banks to a cap and spends only when affordable', () => {
  let momentum = { red: MAX_MOMENTUM, gold: 0 };
  momentum = bankMomentum(momentum, 'red', true);
  assert.equal(momentum.red, MAX_MOMENTUM);
  assert.equal(spendMomentum(momentum, 'gold', 1), null);
  assert.equal(spendMomentum({ red: 3, gold: 0 }, 'red', 2).red, 1);
});

check('only the shot-stone team scores, counting nearer stones', () => {
  const stones = [
    makeStone('red', 8.1, 0), makeStone('red', 7.7, 0.3),
    makeStone('gold', 8.55, -0.2), makeStone('gold', 5.6, 0),
  ];
  const result = scoreEnd(stones);
  assert.equal(result.scorer, 'red');
  assert.equal(result.points, 2);
  assert.equal(scoreEnd([makeStone('gold', 5.6, 0)]).scorer, null);
});

check('hammer passes to the team that did not score, blank keeps it', () => {
  assert.equal(nextHammer('red', { scorer: 'red', points: 2 }), 'gold');
  assert.equal(nextHammer('red', { scorer: 'gold', points: 1 }), 'red');
  assert.equal(nextHammer('red', { scorer: null, points: 0 }), 'red');
  const order = throwingOrder('red');
  assert.equal(order.length, 16);
  assert.equal(order[15], 'red');
});

check('match winner decided after eight ends', () => {
  assert.equal(matchWinner({ red: 7, gold: 5 }, 8), 'red');
  assert.equal(matchWinner({ red: 5, gold: 5 }, 8), 'draw');
  assert.equal(matchWinner({ red: 7, gold: 5 }, 7), null);
});

check('a full end throws sixteen stones and closes with a score', () => {
  const state = createMatch({ skipId: 'flint', seed: 99 });
  startMatch(state, 'flint');
  for (let i = 0; i < 16; i++) throwDemoStone(state);
  assert.equal(state.phase, 'end-score');
  assert.ok(state.lastEndResult);
  assert.equal(state.callStats.red.declared, 8);
  assert.equal(state.callStats.gold.declared, 8);
});

check('spend arming respects the momentum bank', () => {
  const state = createMatch({ seed: 5 });
  startMatch(state, 'voss');
  state.throwIndex = 1; // red to throw
  assert.equal(currentThrower(state), 'red');
  declareCall(state, 'button');
  state.momentum.red = 1;
  assert.equal(toggleSpend(state, 'heavyHand'), false);
  assert.equal(toggleSpend(state, 'trueLine'), true);
  const stone = releaseCurrentStone(state, { aimAngle: 0, weight: DRAW_WEIGHT, curlDirection: 1 });
  assert.equal(stone.spin, 0);
  assert.equal(state.momentum.red, 0);
});

check('cover demo scene reaches a live mid-end board', () => {
  const state = coverScene(41);
  assert.equal(state.end, 5);
  assert.equal(state.currentCall, 'button');
  const live = state.stones.filter((s) => !s.removed);
  assert.ok(live.length >= 7, `only ${live.length} stones live`);
  assert.ok(live.some((s) => s.team === 'red') && live.some((s) => s.team === 'gold'));
  assert.ok(state.sweep.trail.length > 4, 'brush trail recorded');
});

check('finishSlide judges the call and banks momentum', () => {
  const state = createMatch({ seed: 3 });
  startMatch(state, 'voss');
  state.throwIndex = 1;
  declareCall(state, 'guard');
  const before = state.momentum.red;
  releaseCurrentStone(state, { aimAngle: -0.05, weight: 2.45, curlDirection: 1 });
  // Step the real physics to rest, then settle through the match rules.
  let guard = 0;
  while (anyStoneMoving(state.stones) && guard++ < 60 * 30) stepStones(state.stones, 1 / 60, false);
  const judged = finishSlide(state);
  assert.equal(typeof judged.kept, 'boolean');
  if (judged.kept) assert.equal(state.momentum.red, Math.min(MAX_MOMENTUM, before + 1));
  assert.equal(state.phase, 'call');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
