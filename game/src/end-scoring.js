// End scoring and the shape of an 8-end match: who scores, who takes the
// hammer next, and when the match is decided. Pure functions over the board,
// shared by the live game and the tests.

import { distanceToTee, isInHouse, otherTeam } from './rink-geometry.js';

export const ENDS_IN_MATCH = 8;
export const STONES_PER_TEAM = 8; // eight stones a side, sixteen an end

// Only the team holding shot stone scores: one point for each of its stones
// nearer the button than the rival's best. A blank end scores nobody.
export function scoreEnd(stones) {
  const inHouse = stones
    .filter((s) => !s.removed && isInHouse(s))
    .sort((a, b) => distanceToTee(a) - distanceToTee(b));
  if (inHouse.length === 0) return { scorer: null, points: 0, countingIds: [] };
  const scorer = inHouse[0].team;
  const rivalBest = inHouse.find((s) => s.team !== scorer);
  const rivalDistance = rivalBest ? distanceToTee(rivalBest) : Infinity;
  const counting = inHouse.filter(
    (s) => s.team === scorer && distanceToTee(s) < rivalDistance,
  );
  return { scorer, points: counting.length, countingIds: counting.map((s) => s.id) };
}

// The team that did not score takes the hammer; a blank end keeps it where
// it was, which is why blanking on purpose is a real plan.
export function nextHammer(currentHammer, endResult) {
  if (!endResult.scorer) return currentHammer;
  return otherTeam(endResult.scorer);
}

// Throwing order for an end: the hammer team throws last, so it starts
// second. Returns the 16 throwers in order.
export function throwingOrder(hammerTeam) {
  const first = otherTeam(hammerTeam);
  const order = [];
  for (let i = 0; i < STONES_PER_TEAM; i++) order.push(first, hammerTeam);
  return order;
}

export function matchWinner(totals, endsPlayed) {
  if (endsPlayed < ENDS_IN_MATCH) return null;
  if (totals.red === totals.gold) return 'draw';
  return totals.red > totals.gold ? 'red' : 'gold';
}

export function emptyScorecard() {
  return Array.from({ length: ENDS_IN_MATCH }, () => ({ red: null, gold: null }));
}

export function totalsFromScorecard(scorecard) {
  const totals = { red: 0, gold: 0 };
  for (const end of scorecard) {
    totals.red += end.red ?? 0;
    totals.gold += end.gold ?? 0;
  }
  return totals;
}
