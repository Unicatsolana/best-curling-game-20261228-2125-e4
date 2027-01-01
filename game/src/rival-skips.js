// The three rival skips and how a skip plans a stone. A skip does not roll
// dice on a script: it lays out candidate shots (draws, guards, takeouts,
// freezes), throws each one headlessly through the real physics, values the
// board that comes back, and plays the best line its style allows. Skill is
// aim error; style is which boards it prefers.

import { TEE_X, distanceToTee, isInHouse, isInGuardZone, otherTeam } from './rink-geometry.js';
import { simulateShot, DRAW_WEIGHT, GUARD_WEIGHT, TAKEOUT_WEIGHT, ICE_FRICTION } from './stone-physics.js';
import { scoreEnd } from './end-scoring.js';
import { bestStoneOf, judgeCall, snapshotForCall } from './called-shots.js';

export const RIVAL_SKIPS = [
  {
    id: 'voss', name: 'Mara Voss', title: 'The Draw Artist',
    blurb: 'Calls BUTTON and FREEZE. Feather weight, hates giving up shot stone.',
    aimError: 0.0035, weightError: 0.035,
    style: { button: 1.5, freeze: 1.45, guard: 0.75, takeout: 0.8 },
    sweepSkill: 0.9, spendsHeavyHand: false,
  },
  {
    id: 'flint', name: 'Dario Flint', title: 'The Hitter',
    blurb: 'Calls TAKEOUT. Clears the house first, asks questions after.',
    aimError: 0.006, weightError: 0.06,
    style: { button: 0.8, freeze: 0.6, guard: 0.55, takeout: 1.7 },
    sweepSkill: 0.55, spendsHeavyHand: true,
  },
  {
    id: 'halden', name: 'Ines Halden', title: 'The Guard Builder',
    blurb: 'Calls GUARD early, FREEZE late. Builds a wall, then hides behind it.',
    aimError: 0.0045, weightError: 0.045,
    style: { button: 1.0, freeze: 1.3, guard: 1.65, takeout: 0.7 },
    sweepSkill: 0.75, spendsHeavyHand: false,
  },
];

export function skipById(id) {
  return RIVAL_SKIPS.find((s) => s.id === id) ?? RIVAL_SKIPS[0];
}

// Value of a settled board for `team`: counting stones are worth most, shot
// stone next, a guard in front of your own shot stone is a small wall.
export function valueBoard(stones, team) {
  const rival = otherTeam(team);
  const result = scoreEnd(stones);
  let value = 0;
  if (result.scorer === team) value += 3 + result.points * 2.2;
  if (result.scorer === rival) value -= 3 + result.points * 2.2;
  for (const stone of stones) {
    if (stone.removed) continue;
    const sign = stone.team === team ? 1 : -1;
    if (isInHouse(stone)) value += sign * Math.max(0, 1.9 - distanceToTee(stone)) * 0.55;
    else if (isInGuardZone(stone)) value += sign * 0.38;
  }
  const myBest = bestStoneOf(stones, team);
  if (myBest) {
    const wall = stones.some((s) => !s.removed && s.team === team && isInGuardZone(s)
      && Math.abs(s.y - myBest.y) < 0.55);
    if (wall) value += 0.8;
  }
  return value;
}

// Solve aim + weight for a stone meant to rest at (tx, ty): throw it
// headlessly, read where it stopped, correct line and weight, throw again.
// Curl is inside the simulation, so the solved line already bends.
export function solveDrawLine(stones, team, tx, ty, curlDirection, startWeight = DRAW_WEIGHT) {
  let aimAngle = Math.atan2(ty, tx - 0.15);
  let weight = startWeight;
  let outcome = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    outcome = simulateShot(stones, team, aimAngle, weight, curlDirection);
    const rest = outcome.thrown;
    if (rest.removed) { weight *= 0.94; continue; }
    const alongError = tx - rest.x;
    const sideError = ty - rest.y;
    if (Math.abs(alongError) < 0.03 && Math.abs(sideError) < 0.03) break;
    aimAngle += sideError / Math.max(2, tx);
    weight = Math.sqrt(Math.max(0.4, weight * weight + 2 * ICE_FRICTION * alongError));
  }
  return { aimAngle, weight, outcome };
}

function candidateShots(stones, team, skip, stonesLeftForTeam) {
  const rival = otherTeam(team);
  const candidates = [];
  const rivalHouse = stones.filter((s) => !s.removed && s.team === rival && isInHouse(s));
  const rivalBest = bestStoneOf(stones, rival);
  const late = stonesLeftForTeam <= 2;

  candidates.push({ callId: 'button', label: 'draw to the button', tx: TEE_X, ty: 0, weight: DRAW_WEIGHT });
  candidates.push({ callId: 'button', label: 'draw to the four-foot', tx: TEE_X - 0.35, ty: 0.3, weight: DRAW_WEIGHT });
  if (!late || !rivalBest) {
    candidates.push({ callId: 'guard', label: 'centre guard', tx: 5.55, ty: 0, weight: GUARD_WEIGHT });
    candidates.push({ callId: 'guard', label: 'corner guard', tx: 5.7, ty: rivalBest && rivalBest.y > 0 ? 0.85 : -0.85, weight: GUARD_WEIGHT });
  }
  for (const target of rivalHouse.slice(0, 3)) {
    candidates.push({
      callId: 'takeout', label: `takeout on the ${target.team} stone`,
      tx: target.x, ty: target.y, weight: TAKEOUT_WEIGHT, hitting: true,
    });
  }
  if (rivalBest) {
    candidates.push({
      callId: 'freeze', label: 'freeze to shot stone',
      tx: rivalBest.x - 0.3, ty: rivalBest.y, weight: DRAW_WEIGHT,
    });
  }
  return candidates;
}

// Plan one stone for a skip. `rng` is injected so demo scenes and tests can
// seed the same match twice. Returns everything the match state needs to
// release the stone, including the call it declares and any Momentum spend.
export function planSkipShot({ stones, team, skip, momentum, stonesLeftForTeam, rng }) {
  const snapshot = snapshotForCall(stones, team);
  let best = null;
  for (const candidate of candidateShots(stones, team, skip, stonesLeftForTeam)) {
    const curlDirection = candidate.ty >= 0 ? 1 : -1;
    const solved = solveDrawLine(
      candidate.hitting ? [] : stones, team, candidate.tx, candidate.ty,
      curlDirection, candidate.weight,
    );
    const weight = candidate.hitting ? candidate.weight : solved.weight;
    const outcome = simulateShot(stones, team, solved.aimAngle, weight, curlDirection);
    let value = valueBoard(outcome.stones, team);
    const judged = judgeCall(candidate.callId, outcome.thrown, outcome.stones, snapshot);
    if (judged.kept) value += 0.9; // a kept call banks Momentum for later
    value *= skip.style[candidate.callId] ?? 1;
    if (!best || value > best.value) {
      best = { ...candidate, aimAngle: solved.aimAngle, weight, curlDirection, value };
    }
  }
  // Skill is error on top of the solved line, never a different plan.
  const gauss = () => (rng() + rng() + rng() - 1.5) / 1.5;
  const aimAngle = best.aimAngle + gauss() * skip.aimError * 2;
  const weight = best.weight * (1 + gauss() * skip.weightError);
  const spend = { trueLine: false, heavyHand: false };
  if (best.callId === 'takeout' && skip.spendsHeavyHand && momentum >= 2) spend.heavyHand = true;
  if ((best.callId === 'button' || best.callId === 'freeze') && momentum >= 3 && stonesLeftForTeam <= 2) {
    spend.trueLine = true;
  }
  return {
    callId: best.callId, label: best.label, aimAngle, weight,
    curlDirection: spend.trueLine ? 0 : best.curlDirection, spend,
  };
}
