// Stone physics: slide, curl, sweeping and collisions, stepped in metres.
// The same stepper drives the live game, the rival skip's shot planning, the
// dotted predicted line and the tests, so what the player is shown is what
// the stone does.

import { STONE_RADIUS, isOutOfPlay, stoppedShortOfHog } from './rink-geometry.js';

export const ICE_FRICTION = 0.55;      // m/s^2 of drag on a sliding stone
export const SWEPT_FRICTION_SCALE = 0.52; // sweeping melts a film: less drag
export const SWEPT_CURL_SCALE = 0.4;      // ...and the line straightens visibly
export const CURL_ACCEL = 0.085;          // sideways pull of the turning handle
export const RESTITUTION = 0.92;          // granite on granite keeps most speed
export const STOP_SPEED = 0.045;          // below this a stone is at rest
export const DRAW_WEIGHT = 3.05;          // release speed that rests on the tee
export const GUARD_WEIGHT = 2.45;         // release speed that rests as a guard
export const TAKEOUT_WEIGHT = 4.6;        // release speed that clears the house
export const MAX_WEIGHT = 5.6;

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++, team, x, y, vx: 0, vy: 0,
    angle: 0, spin: 0, moving: false, removed: false, thrownBy: null,
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export function releaseStone(stone, aimAngle, weight, curlDirection, options = {}) {
  const speed = clampWeight(weight);
  stone.vx = Math.cos(aimAngle) * speed;
  stone.vy = Math.sin(aimAngle) * speed;
  stone.spin = options.trueLine ? 0 : curlDirection;
  stone.heavyHand = Boolean(options.heavyHand);
  stone.moving = true;
  stone.removed = false;
  return stone;
}

export function clampWeight(weight) {
  if (!Number.isFinite(weight)) return DRAW_WEIGHT;
  return Math.min(MAX_WEIGHT, Math.max(0.6, weight));
}

// One physics tick. `sweeping` is true while the brushes work the ice ahead
// of the thrown stone; it only helps a stone that is still sliding.
export function stepStones(stones, dt, sweeping = false) {
  if (!Number.isFinite(dt) || dt <= 0) return stones;
  const step = Math.min(dt, 1 / 30);
  for (const stone of stones) {
    if (stone.removed || !stone.moving) continue;
    const speed = Math.hypot(stone.vx, stone.vy);
    if (speed <= STOP_SPEED) { restStone(stone); continue; }
    const swept = sweeping && stone.isThrownStone;
    const friction = ICE_FRICTION * (swept ? SWEPT_FRICTION_SCALE : 1);
    // Curl bites harder as the stone slows: the classic late break.
    const curlScale = Math.min(1.5, Math.max(0.35, 1.9 - speed * 0.42));
    const curlAccel = CURL_ACCEL * curlScale * (swept ? SWEPT_CURL_SCALE : 1);
    // Sideways is perpendicular to travel, signed by the handle turn.
    const sideX = -stone.vy / speed;
    const sideY = stone.vx / speed;
    stone.vx += (sideX * curlAccel * stone.spin - (stone.vx / speed) * friction) * step;
    stone.vy += (sideY * curlAccel * stone.spin - (stone.vy / speed) * friction) * step;
    stone.x += stone.vx * step;
    stone.y += stone.vy * step;
    stone.angle += stone.spin * step * 1.4;
    if (Math.hypot(stone.vx, stone.vy) <= STOP_SPEED) restStone(stone);
    if (isOutOfPlay(stone)) { stone.removed = true; stone.moving = false; }
  }
  resolveCollisions(stones);
  return stones;
}

function restStone(stone) {
  stone.vx = 0; stone.vy = 0; stone.moving = false;
}

// Equal granite discs: exchange the velocity along the line of centres,
// keeping RESTITUTION of it. A Heavy Hand stone plays as if it were heavier,
// so it drives through the hit instead of dying on contact.
export function resolveCollisions(stones) {
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i];
      const b = stones[j];
      if (a.removed || b.removed) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = STONE_RADIUS * 2;
      if (dist === 0 || dist >= minDist) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDist - dist) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const relNormal = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (relNormal >= 0) continue;
      const massA = a.heavyHand && a.moving ? 1.9 : 1;
      const massB = b.heavyHand && b.moving ? 1.9 : 1;
      const impulse = (-(1 + RESTITUTION) * relNormal) / (1 / massA + 1 / massB);
      a.vx -= (impulse / massA) * nx; a.vy -= (impulse / massA) * ny;
      b.vx += (impulse / massB) * nx; b.vy += (impulse / massB) * ny;
      a.moving = Math.hypot(a.vx, a.vy) > STOP_SPEED;
      b.moving = Math.hypot(b.vx, b.vy) > STOP_SPEED;
      a.lastHitAt = b.lastHitAt = performanceNow();
    }
  }
}

function performanceNow() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export function anyStoneMoving(stones) {
  return stones.some((s) => !s.removed && s.moving);
}

// After everything rests: stones short of the hog line come off, as do any
// that left the sheet. Returns the stones still in play.
export function settleStones(stones) {
  for (const stone of stones) {
    if (stone.removed) continue;
    if (isOutOfPlay(stone) || stoppedShortOfHog(stone)) stone.removed = true;
    stone.isThrownStone = false;
    stone.heavyHand = false;
  }
  return stones.filter((s) => !s.removed);
}

// Headless throw used by the rival skip, the predicted line and the tests:
// clone the board, release one stone, step until rest. The input board is
// never touched. `sweepPlan` may request sweeping for the whole slide.
export function simulateShot(stones, team, aimAngle, weight, curlDirection, options = {}) {
  const board = cloneStones(stones.filter((s) => !s.removed));
  const thrown = makeStone(team, 0.15, 0);
  thrown.isThrownStone = true;
  board.push(thrown);
  releaseStone(thrown, aimAngle, weight, curlDirection, options);
  const path = [{ x: thrown.x, y: thrown.y }];
  let guard = 0;
  while (anyStoneMoving(board) && guard < 60 * 30) {
    stepStones(board, 1 / 60, Boolean(options.sweep));
    if (guard % 6 === 0) path.push({ x: thrown.x, y: thrown.y });
    guard++;
  }
  settleStones(board);
  return { stones: board, thrown, path };
}

// The dotted line the player aims with: the thrown stone's own path if it
// met nothing, so curl and weight read honestly before release.
export function predictedPath(aimAngle, weight, curlDirection, options = {}) {
  const { path, thrown } = simulateShot([], 'red', aimAngle, weight, curlDirection, options);
  return { path, restX: thrown.x, restY: thrown.y, removed: thrown.removed };
}
