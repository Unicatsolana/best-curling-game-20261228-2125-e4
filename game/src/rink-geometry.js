// Rink geometry: one sheet of ice in metres, and where it lands on the canvas.
// World axes: x runs hack -> house (0 at the hack, TEE_X at the button),
// y runs across the sheet, 0 on the centre line. Every other module speaks
// metres; only the renderer converts to pixels.

export const TEE_X = 8.0;            // button / centre of the house
export const SHEET_HALF_WIDTH = 2.4; // side lines at y = +/-2.4
export const SHEET_BACK_X = 10.35;   // back boards behind the house
export const HACK_X = 0.0;           // delivery point
export const HOG_LINE_X = 4.9;      // a stone stopping short of this is removed
export const HOUSE_RADIUS = 1.83;    // 12-foot ring
export const EIGHT_FOOT_RADIUS = 1.22;
export const FOUR_FOOT_RADIUS = 0.61;
export const BUTTON_RADIUS = 0.15;
export const STONE_RADIUS = 0.145;
export const GUARD_ZONE = { minX: HOG_LINE_X, maxX: TEE_X - HOUSE_RADIUS, maxAbsY: 1.35 };

// Canvas layout: the sheet lies across the 1280x720 stage, hack left, house
// right, with a score strip above and the shot desk below.
export const STAGE = { width: 1280, height: 720 };
export const SHEET_VIEW = { left: 188, top: 92, width: 904, height: 424 };
const WORLD = { minX: -0.85, maxX: 10.75, minY: -2.72, maxY: 2.72 };

export function worldToPx(x, y) {
  const px = SHEET_VIEW.left + ((x - WORLD.minX) / (WORLD.maxX - WORLD.minX)) * SHEET_VIEW.width;
  const py = SHEET_VIEW.top + ((y - WORLD.minY) / (WORLD.maxY - WORLD.minY)) * SHEET_VIEW.height;
  return { px, py };
}

export function pxToWorld(px, py) {
  const x = WORLD.minX + ((px - SHEET_VIEW.left) / SHEET_VIEW.width) * (WORLD.maxX - WORLD.minX);
  const y = WORLD.minY + ((py - SHEET_VIEW.top) / SHEET_VIEW.height) * (WORLD.maxY - WORLD.minY);
  return { x, y };
}

// Pixels per metre, averaged: stones and rings stay round on screen.
export const PX_PER_METRE = SHEET_VIEW.width / (WORLD.maxX - WORLD.minX);

export function distanceToTee(stone) {
  return Math.hypot(stone.x - TEE_X, stone.y);
}

export function isInHouse(stone) {
  return distanceToTee(stone) <= HOUSE_RADIUS + STONE_RADIUS;
}

export function isInGuardZone(stone) {
  return stone.x >= GUARD_ZONE.minX && stone.x <= GUARD_ZONE.maxX
    && Math.abs(stone.y) <= GUARD_ZONE.maxAbsY && !isInHouse(stone);
}

export function isOutOfPlay(stone) {
  return Math.abs(stone.y) > SHEET_HALF_WIDTH - STONE_RADIUS * 0.4
    || stone.x > SHEET_BACK_X
    || stone.x < HACK_X - 0.6;
}

// A stone that never crossed the hog line comes off the ice, as in the sport.
export function stoppedShortOfHog(stone) {
  return stone.x + STONE_RADIUS < HOG_LINE_X;
}

export const TEAMS = {
  red: { id: 'red', name: 'RED', handle: '#c62f3b', handleDark: '#7e1620', label: 'You' },
  gold: { id: 'gold', name: 'GOLD', handle: '#e8a812', handleDark: '#8a5f04', label: 'Rival' },
};

export function otherTeam(team) {
  return team === 'red' ? 'gold' : 'red';
}
