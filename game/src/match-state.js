// Match state: an 8-end match as a small state machine. Phases run
// skip-select -> call -> aim -> sliding -> call ... -> end-score -> call,
// and match-over after the eighth end. The renderer only reads this state;
// every rule change happens here or in the pure modules it calls.

import { otherTeam } from './rink-geometry.js';
import { makeStone, releaseStone, settleStones, DRAW_WEIGHT } from './stone-physics.js';
import {
  callById, snapshotForCall, judgeCall, bankMomentum, spendMomentum,
  TRUE_LINE_COST, HEAVY_HAND_COST,
} from './called-shots.js';
import {
  ENDS_IN_MATCH, STONES_PER_TEAM, scoreEnd, nextHammer, throwingOrder,
  emptyScorecard, totalsFromScorecard, matchWinner,
} from './end-scoring.js';
import { skipById, planSkipShot } from './rival-skips.js';

export function seededRng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createMatch({ skipId = 'voss', seed = 20261228 } = {}) {
  const state = {
    phase: 'skip-select',
    skip: skipById(skipId),
    rng: seededRng(seed),
    end: 1,
    hammer: 'red', // the player opens with last stone
    order: throwingOrder('red'),
    throwIndex: 0,
    stones: [],
    scorecard: emptyScorecard(),
    momentum: { red: 1, gold: 1 },
    callStats: { red: { kept: 0, declared: 0 }, gold: { kept: 0, declared: 0 } },
    currentCall: null,
    callSnapshot: null,
    thrownStone: null,
    armedSpend: { trueLine: false, heavyHand: false },
    aim: { angle: 0, weight: DRAW_WEIGHT, curl: 1 },
    sweep: { active: false, vigor: 1, trail: [] },
    log: ['Pick your rival skip. Eight ends, eight stones a side.'],
    lastCallResult: null,
    lastEndResult: null,
    winner: null,
    demo: false,
  };
  return state;
}

export function startMatch(state, skipId) {
  state.skip = skipById(skipId);
  state.phase = 'call';
  pushLog(state, `${state.skip.name}, ${state.skip.title}, takes the far hack. You hold the hammer.`);
  return state;
}

export function currentThrower(state) {
  return state.order[state.throwIndex] ?? null;
}

export function stonesLeftFor(state, team) {
  return state.order.slice(state.throwIndex).filter((t) => t === team).length;
}

export function totals(state) {
  return totalsFromScorecard(state.scorecard);
}

export function pushLog(state, line) {
  state.log.push(line);
  if (state.log.length > 6) state.log.shift();
}

export function declareCall(state, callId) {
  state.currentCall = callById(callId).id;
  state.armedSpend = { trueLine: false, heavyHand: false };
  if (state.phase === 'call') state.phase = 'aim';
  return state.currentCall;
}

// Arm or disarm a Momentum spend for the stone about to be thrown. The
// points leave the bank at release, so disarming costs nothing.
export function toggleSpend(state, kind) {
  const team = currentThrower(state);
  const cost = kind === 'trueLine' ? TRUE_LINE_COST : HEAVY_HAND_COST;
  const otherCost = state.armedSpend[kind === 'trueLine' ? 'heavyHand' : 'trueLine']
    ? (kind === 'trueLine' ? HEAVY_HAND_COST : TRUE_LINE_COST) : 0;
  if (!state.armedSpend[kind] && state.momentum[team] < cost + otherCost) return false;
  state.armedSpend[kind] = !state.armedSpend[kind];
  return true;
}

export function releaseCurrentStone(state, { aimAngle, weight, curlDirection }) {
  const team = currentThrower(state);
  if (!team || !state.currentCall) return null;
  let momentum = state.momentum;
  if (state.armedSpend.trueLine) momentum = spendMomentum(momentum, team, TRUE_LINE_COST) ?? momentum;
  if (state.armedSpend.heavyHand) momentum = spendMomentum(momentum, team, HEAVY_HAND_COST) ?? momentum;
  state.momentum = momentum;
  state.callSnapshot = snapshotForCall(state.stones, team);
  state.callStats[team].declared++;
  const stone = makeStone(team, 0.15, 0);
  stone.isThrownStone = true;
  stone.thrownBy = team;
  releaseStone(stone, aimAngle, weight, state.armedSpend.trueLine ? 0 : curlDirection, {
    trueLine: state.armedSpend.trueLine,
    heavyHand: state.armedSpend.heavyHand,
  });
  state.stones.push(stone);
  state.thrownStone = stone;
  state.sweep = { active: false, vigor: 1, trail: [] };
  state.phase = 'sliding';
  return stone;
}

// The ice has gone still: settle, judge the declared call, bank Momentum,
// then hand the hack to the next thrower or close the end.
export function finishSlide(state) {
  const team = currentThrower(state);
  settleStones(state.stones);
  const judged = judgeCall(state.currentCall, state.thrownStone, state.stones, state.callSnapshot);
  state.lastCallResult = { team, callId: state.currentCall, ...judged };
  if (judged.kept) state.callStats[team].kept++;
  state.momentum = bankMomentum(state.momentum, team, judged.kept);
  const callName = callById(state.currentCall).name;
  pushLog(state, judged.kept
    ? `${team === 'red' ? 'RED' : 'GOLD'} kept the ${callName} call — ${judged.reason}. +1 Momentum.`
    : `${team === 'red' ? 'RED' : 'GOLD'} missed the ${callName} call — ${judged.reason}.`);
  state.currentCall = null;
  state.thrownStone = null;
  state.armedSpend = { trueLine: false, heavyHand: false };
  state.throwIndex++;
  if (state.throwIndex >= state.order.length) {
    closeEnd(state);
  } else {
    state.phase = 'call';
  }
  return judged;
}

export function closeEnd(state) {
  const result = scoreEnd(state.stones);
  state.lastEndResult = { end: state.end, ...result };
  state.scorecard[state.end - 1] = {
    red: result.scorer === 'red' ? result.points : 0,
    gold: result.scorer === 'gold' ? result.points : 0,
  };
  state.hammer = nextHammer(state.hammer, result);
  if (result.scorer) {
    pushLog(state, `End ${state.end}: ${result.scorer === 'red' ? 'RED' : 'GOLD'} scores ${result.points}. Hammer to ${state.hammer === 'red' ? 'RED' : 'GOLD'}.`);
  } else {
    pushLog(state, `End ${state.end} blanked. Hammer stays with ${state.hammer === 'red' ? 'RED' : 'GOLD'}.`);
  }
  state.phase = 'end-score';
  return result;
}

export function startNextEnd(state) {
  if (state.end >= ENDS_IN_MATCH) {
    state.winner = matchWinner(totals(state), state.end);
    state.phase = 'match-over';
    return state;
  }
  state.end++;
  state.stones = [];
  state.order = throwingOrder(state.hammer);
  state.throwIndex = 0;
  state.lastEndResult = null;
  state.phase = 'call';
  pushLog(state, `End ${state.end} of ${ENDS_IN_MATCH}. ${state.hammer === 'red' ? 'You hold' : `${state.skip.name} holds`} the hammer.`);
  return state;
}

// Plan and declare the rival's stone. The caller releases it after a beat so
// the player can read the call marker before the stone comes down.
export function planRivalStone(state) {
  const team = currentThrower(state);
  const plan = planSkipShot({
    stones: state.stones,
    team,
    skip: state.skip,
    momentum: state.momentum[team],
    stonesLeftForTeam: stonesLeftFor(state, team),
    rng: state.rng,
  });
  declareCall(state, plan.callId);
  state.armedSpend = { ...plan.spend };
  state.aim = { angle: plan.aimAngle, weight: plan.weight, curl: plan.curlDirection };
  pushLog(state, `${state.skip.name} calls ${callById(plan.callId).name}: ${plan.label}.`);
  return plan;
}

export { ENDS_IN_MATCH, STONES_PER_TEAM, otherTeam };
