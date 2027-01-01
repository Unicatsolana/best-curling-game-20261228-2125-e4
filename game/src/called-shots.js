// Called shots: the heart of this rink. Before every stone the thrower
// declares one call and a marker goes down on the ice where the promise
// lives. Keep the promise and the team banks Momentum; spend Momentum to
// bend the next stone's physics. Both teams call, so every end is a duel
// of declarations, not just of aim.

import {
  TEE_X, FOUR_FOOT_RADIUS, GUARD_ZONE, distanceToTee, isInHouse, isInGuardZone,
} from './rink-geometry.js';

export const MAX_MOMENTUM = 5;
export const TRUE_LINE_COST = 1;   // spend 1: the stone runs straight, no curl
export const HEAVY_HAND_COST = 2;  // spend 2: the stone drives through contact

export const CALLS = [
  {
    id: 'button', key: '1', name: 'BUTTON', short: 'Draw to the 4-foot',
    promise: 'Rest in the 4-foot ring',
    marker: () => ({ x: TEE_X, y: 0, radius: FOUR_FOOT_RADIUS }),
  },
  {
    id: 'guard', key: '2', name: 'GUARD', short: 'Sit in front of the house',
    promise: 'Sit in the guard zone',
    marker: () => ({ x: (GUARD_ZONE.minX + GUARD_ZONE.maxX) / 2, y: 0, radius: 0.55 }),
  },
  {
    id: 'takeout', key: '3', name: 'TAKEOUT', short: 'Clear a rival stone out',
    promise: 'Clear a rival house stone',
    marker: (board, team) => {
      const target = bestStoneOf(board, team === 'red' ? 'gold' : 'red');
      return target ? { x: target.x, y: target.y, radius: 0.34, targetId: target.id }
        : { x: TEE_X, y: 0, radius: 0.34 };
    },
  },
  {
    id: 'freeze', key: '4', name: 'FREEZE', short: 'Stop touching their best',
    promise: 'Stop by their shot stone',
    marker: (board, team) => {
      const target = bestStoneOf(board, team === 'red' ? 'gold' : 'red');
      return target ? { x: target.x, y: target.y, radius: 0.42, targetId: target.id }
        : { x: TEE_X, y: 0, radius: 0.42 };
    },
  },
];

export function callById(id) {
  return CALLS.find((c) => c.id === id) ?? CALLS[0];
}

export function bestStoneOf(stones, team) {
  let best = null;
  for (const stone of stones) {
    if (stone.removed || stone.team !== team || !isInHouse(stone)) continue;
    if (!best || distanceToTee(stone) < distanceToTee(best)) best = stone;
  }
  return best;
}

// Snapshot taken at release: which rival stones sat in the house, and which
// was shot stone. The call is judged against this, after everything rests.
export function snapshotForCall(stones, team) {
  const rival = team === 'red' ? 'gold' : 'red';
  return {
    rivalHouseIds: stones.filter((s) => !s.removed && s.team === rival && isInHouse(s)).map((s) => s.id),
    rivalBestId: bestStoneOf(stones, rival)?.id ?? null,
  };
}

// Judge a declared call once the ice is still. `thrown` is the stone that
// was released; `stones` is the settled board. Returns kept + a plain reason
// the score desk can print.
export function judgeCall(callId, thrown, stones, snapshot) {
  if (!thrown || thrown.removed) {
    return { kept: false, reason: 'the stone left play' };
  }
  switch (callId) {
    case 'button': {
      const d = distanceToTee(thrown);
      return d <= FOUR_FOOT_RADIUS
        ? { kept: true, reason: `rested ${(d * 100).toFixed(0)} cm from the button` }
        : { kept: false, reason: `rested ${(d * 100).toFixed(0)} cm from the button` };
    }
    case 'guard':
      return isInGuardZone(thrown)
        ? { kept: true, reason: 'sitting in the guard zone' }
        : { kept: false, reason: isInHouse(thrown) ? 'slid into the house' : 'missed the guard zone' };
    case 'takeout': {
      const cleared = snapshot.rivalHouseIds.some((id) => {
        const stone = stones.find((s) => s.id === id);
        return !stone || stone.removed || !isInHouse(stone);
      });
      return cleared
        ? { kept: true, reason: 'rival stone cleared from the house' }
        : { kept: false, reason: 'no rival stone left the house' };
    }
    case 'freeze': {
      const target = stones.find((s) => s.id === snapshot.rivalBestId);
      if (!target || target.removed || !isInHouse(target)) {
        return { kept: false, reason: 'the shot stone was moved, not frozen' };
      }
      const gap = Math.hypot(thrown.x - target.x, thrown.y - target.y);
      return gap <= 0.46
        ? { kept: true, reason: `froze ${(gap * 100).toFixed(0)} cm from shot stone` }
        : { kept: false, reason: `stopped ${(gap * 100).toFixed(0)} cm from shot stone` };
    }
    default:
      return { kept: false, reason: 'unknown call' };
  }
}

export function bankMomentum(momentum, team, kept) {
  if (!kept) return momentum;
  return { ...momentum, [team]: Math.min(MAX_MOMENTUM, (momentum[team] ?? 0) + 1) };
}

export function spendMomentum(momentum, team, cost) {
  if ((momentum[team] ?? 0) < cost) return null;
  return { ...momentum, [team]: momentum[team] - cost };
}
