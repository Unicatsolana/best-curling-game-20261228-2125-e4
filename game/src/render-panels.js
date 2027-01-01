// The broadcast desk around the ice: score strip, side rails with hammer,
// stones left and Momentum, the called-shot cards, the weight meter, the
// per-end scorecard, and the skip-select / end-score / match-over overlays.
// Rects exported here are the same rects the input module hit-tests.

import { TEAMS, STAGE } from './rink-geometry.js';
import { CALLS, MAX_MOMENTUM, TRUE_LINE_COST, HEAVY_HAND_COST } from './called-shots.js';
import { ENDS_IN_MATCH, STONES_PER_TEAM } from './end-scoring.js';
import { RIVAL_SKIPS } from './rival-skips.js';
import { currentThrower, stonesLeftFor, totals } from './match-state.js';
import { GUARD_WEIGHT, DRAW_WEIGHT, TAKEOUT_WEIGHT, MAX_WEIGHT } from './stone-physics.js';
import { roundRect, INK, PANEL, PANEL_EDGE, PAPER, AMBER } from './render-sheet.js';

export const CALL_CARD_RECTS = CALLS.map((call, i) => ({
  callId: call.id, x: 16 + i * 164, y: 566, w: 154, h: 96,
}));
export const SPEND_RECTS = [
  { kind: 'trueLine', x: 692, y: 616, w: 142, h: 46 },
  { kind: 'heavyHand', x: 844, y: 616, w: 142, h: 46 },
];
export const SKIP_CARD_RECTS = RIVAL_SKIPS.map((skip, i) => ({
  skipId: skip.id, x: 150 + i * 340, y: 300, w: 320, h: 210,
}));

const FONT = '"Segoe UI", system-ui, sans-serif';

function text(g, str, x, y, size, color = PAPER, align = 'left', weight = 700) {
  g.fillStyle = color;
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(str, x, y);
}

function panel(g, x, y, w, h, fill = PANEL) {
  g.fillStyle = fill;
  roundRect(g, x, y, w, h, 12); g.fill();
  g.strokeStyle = PANEL_EDGE;
  g.lineWidth = 1.5;
  roundRect(g, x, y, w, h, 12); g.stroke();
}

function wrapText(g, str, x, y, maxWidth, size, color, lineHeight) {
  g.font = `600 ${size}px ${FONT}`;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    if (g.measureText(`${line} ${word}`).width > maxWidth && line) {
      text(g, line, x, cy, size, color, 'left', 600);
      line = word; cy += lineHeight;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) text(g, line, x, cy, size, color, 'left', 600);
  return cy;
}

function momentumPips(g, x, y, value, color) {
  for (let i = 0; i < MAX_MOMENTUM; i++) {
    g.beginPath();
    g.arc(x + i * 24, y, 8, 0, Math.PI * 2);
    g.fillStyle = i < value ? color : 'rgba(238,244,250,0.16)';
    g.fill();
    g.strokeStyle = 'rgba(238,244,250,0.45)';
    g.lineWidth = 1;
    g.stroke();
  }
}

function stoneDots(g, x, y, left, team) {
  for (let i = 0; i < STONES_PER_TEAM; i++) {
    g.beginPath();
    g.arc(x + (i % 4) * 26, y + Math.floor(i / 4) * 26, 10, 0, Math.PI * 2);
    g.fillStyle = i < left ? '#d7e3ee' : 'rgba(238,244,250,0.14)';
    g.fill();
    g.fillStyle = i < left ? TEAMS[team].handle : 'rgba(238,244,250,0.2)';
    roundRect(g, x + (i % 4) * 26 - 7, y + Math.floor(i / 4) * 26 - 3, 14, 6, 3);
    g.fill();
  }
}

export function drawPanels(g, state) {
  const score = totals(state);
  const thrower = currentThrower(state);
  // ---- top strip -------------------------------------------------------
  panel(g, 12, 10, STAGE.width - 24, 68);
  text(g, 'CALL THE BUTTON', 28, 34, 27, PAPER, 'left', 900);
  text(g, '8-end curling · declare every stone · bank Momentum', 28, 60, 14, '#9fc0dd', 'left', 600);
  text(g, `END ${Math.min(state.end, ENDS_IN_MATCH)} / ${ENDS_IN_MATCH}`, 640, 32, 26, AMBER, 'center', 900);
  text(g, `HAMMER: ${TEAMS[state.hammer].name}${state.hammer === 'red' ? ' (YOU)' : ''}`, 640, 60, 15, PAPER, 'center', 800);
  text(g, `RED ${score.red} — ${score.gold} GOLD`, 1252, 34, 28, PAPER, 'right', 900);
  text(g, thrower ? `to throw: ${TEAMS[thrower].name}` : 'match complete', 1252, 60, 14, '#9fc0dd', 'right', 600);

  // ---- left rail: stones left + Momentum --------------------------------
  panel(g, 12, 92, 162, 424);
  text(g, 'STONES LEFT', 28, 116, 14, '#9fc0dd', 'left', 800);
  text(g, 'RED · YOU', 28, 142, 15, '#ff8a94', 'left', 900);
  stoneDots(g, 40, 168, stonesLeftFor(state, 'red'), 'red');
  text(g, 'GOLD · RIVAL', 28, 232, 15, '#ffd35c', 'left', 900);
  stoneDots(g, 40, 258, stonesLeftFor(state, 'gold'), 'gold');
  text(g, 'MOMENTUM', 28, 322, 14, '#9fc0dd', 'left', 800);
  text(g, 'RED', 28, 346, 14, '#ff8a94', 'left', 900);
  momentumPips(g, 40, 370, state.momentum.red, '#ff5c6a');
  text(g, 'GOLD', 28, 398, 14, '#ffd35c', 'left', 900);
  momentumPips(g, 40, 422, state.momentum.gold, AMBER);
  text(g, `calls kept  RED ${state.callStats.red.kept}/${state.callStats.red.declared}`, 28, 458, 13, PAPER, 'left', 700);
  text(g, `calls kept  GOLD ${state.callStats.gold.kept}/${state.callStats.gold.declared}`, 28, 480, 13, PAPER, 'left', 700);

  // ---- right rail: rival skip + log --------------------------------------
  panel(g, 1106, 92, 162, 424);
  text(g, 'RIVAL SKIP', 1122, 116, 14, '#9fc0dd', 'left', 800);
  text(g, state.skip.name, 1122, 142, 19, PAPER, 'left', 900);
  text(g, state.skip.title, 1122, 166, 14, AMBER, 'left', 800);
  wrapText(g, state.skip.blurb, 1122, 192, 132, 13, '#c9dcee', 18);
  text(g, 'ICE LOG', 1122, 300, 14, '#9fc0dd', 'left', 800);
  let logY = 326;
  for (const line of state.log.slice(-3)) {
    logY = wrapText(g, line, 1122, logY, 132, 12.5, '#c9dcee', 16) + 22;
    if (logY > 500) break;
  }

  drawShotDesk(g, state, thrower);
  if (state.phase === 'skip-select') drawSkipSelect(g, state);
  if (state.phase === 'end-score') drawEndScore(g, state);
  if (state.phase === 'match-over') drawMatchOver(g, state);
}

function drawShotDesk(g, state, thrower) {
  panel(g, 12, 528, STAGE.width - 24, 182);
  const mine = thrower === 'red';
  const heading = state.phase === 'match-over' ? 'FULL TIME — EIGHT ENDS PLAYED'
    : state.phase === 'end-score' ? 'END COMPLETE'
    : state.phase === 'skip-select' ? 'DECLARE EVERY STONE BEFORE YOU THROW IT'
    : state.phase === 'sliding'
    ? (state.sweep.active ? 'SWEEPING — hold to bend the line' : 'STONE AWAY — hold SPACE / mouse to sweep')
    : mine
      ? (state.phase === 'call' ? 'DECLARE YOUR CALL — keys 1-4 or click a card' : 'AIM WITH MOUSE · W/S WEIGHT · A/D TURN · SPACE RELEASE')
      : `${state.skip.name.toUpperCase()} IS AT THE HACK`;
  text(g, heading, 16, 546, 16, AMBER, 'left', 900);

  // Called-shot cards.
  for (const rect of CALL_CARD_RECTS) {
    const call = CALLS.find((c) => c.id === rect.callId);
    const selected = state.currentCall === call.id;
    g.fillStyle = selected ? '#7a5203' : '#0e1f38';
    roundRect(g, rect.x, rect.y, rect.w, rect.h, 10); g.fill();
    g.strokeStyle = selected ? AMBER : PANEL_EDGE;
    g.lineWidth = selected ? 3.5 : 1.5;
    roundRect(g, rect.x, rect.y, rect.w, rect.h, 10); g.stroke();
    text(g, call.key, rect.x + 14, rect.y + 20, 15, AMBER, 'left', 900);
    text(g, call.name, rect.x + rect.w / 2, rect.y + 22, 20, PAPER, 'center', 900);
    wrapText(g, call.promise, rect.x + 12, rect.y + 50, rect.w - 24, 12.5, '#c9dcee', 16);
    text(g, '+1 MOMENTUM', rect.x + rect.w / 2, rect.y + rect.h - 13, 12, AMBER, 'center', 900);
  }

  // Weight meter with the sport's own landmarks.
  const meterX = 692; const meterW = 294; const meterY = 578;
  text(g, 'WEIGHT', meterX, 546 + 0, 14, '#9fc0dd', 'left', 800);
  text(g, `TURN ${state.aim.curl > 0 ? '▶ in-turn' : state.aim.curl < 0 ? '◀ out-turn' : '— true line'}`,
    meterX + meterW, 546, 14, PAPER, 'right', 800);
  g.fillStyle = '#0e1f38';
  roundRect(g, meterX, meterY, meterW, 18, 9); g.fill();
  const frac = (w) => (w - 1.6) / (MAX_WEIGHT - 1.6);
  const zones = [[GUARD_WEIGHT, 'GUARD'], [DRAW_WEIGHT, 'DRAW'], [TAKEOUT_WEIGHT, 'TAKEOUT']];
  for (const [w, name] of zones) {
    const zx = meterX + frac(w) * meterW;
    g.strokeStyle = 'rgba(238,244,250,0.55)';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(zx, meterY - 3); g.lineTo(zx, meterY + 21); g.stroke();
    text(g, name, zx + (name === 'GUARD' ? -10 : name === 'DRAW' ? 12 : 0), meterY + 34, 11.5, '#9fc0dd', 'center', 800);
  }
  const needleX = meterX + Math.min(1, Math.max(0, frac(state.aim.weight))) * meterW;
  g.fillStyle = AMBER;
  roundRect(g, meterX, meterY, needleX - meterX, 18, 9); g.fill();
  g.fillStyle = PAPER;
  g.beginPath();
  g.moveTo(needleX, meterY - 8); g.lineTo(needleX - 7, meterY - 18); g.lineTo(needleX + 7, meterY - 18);
  g.closePath(); g.fill();

  // Momentum spends.
  const spends = [
    { kind: 'trueLine', name: 'TRUE LINE', cost: TRUE_LINE_COST, desc: 'no curl' },
    { kind: 'heavyHand', name: 'HEAVY HAND', cost: HEAVY_HAND_COST, desc: 'drives through' },
  ];
  for (const rect of SPEND_RECTS) {
    const spend = spends.find((s) => s.kind === rect.kind);
    const armed = state.armedSpend[rect.kind];
    const affordable = thrower && state.momentum[thrower] >= spend.cost;
    g.fillStyle = armed ? '#7a5203' : '#0e1f38';
    roundRect(g, rect.x, rect.y, rect.w, rect.h, 9); g.fill();
    g.strokeStyle = armed ? AMBER : PANEL_EDGE;
    g.lineWidth = armed ? 3 : 1.5;
    roundRect(g, rect.x, rect.y, rect.w, rect.h, 9); g.stroke();
    text(g, `${spend.name} · ${spend.cost}`, rect.x + rect.w / 2, rect.y + 15, 14.5,
      affordable || armed ? PAPER : '#6d87a5', 'center', 900);
    text(g, spend.desc, rect.x + rect.w / 2, rect.y + 34, 12, '#9fc0dd', 'center', 600);
  }
  text(g, 'Q / E arm a spend', 692, 684, 12.5, '#9fc0dd', 'left', 600);
  if (state.phase === 'sliding') {
    text(g, `SWEEP VIGOR ${Math.round(state.sweep.vigor * 100)}%`, 844, 684, 12.5,
      state.sweep.active ? AMBER : '#9fc0dd', 'left', 800);
  }

  drawScorecard(g, state, 1006, 546);
}

function drawScorecard(g, state, x, y) {
  text(g, 'SCORECARD', x, y, 14, '#9fc0dd', 'left', 800);
  const colW = 29;
  const rows = [['', null], ['RED', 'red'], ['GOLD', 'gold']];
  rows.forEach(([label, team], r) => {
    const ry = y + 26 + r * 34;
    text(g, label, x, ry, 13, team === 'red' ? '#ff8a94' : team === 'gold' ? '#ffd35c' : PAPER, 'left', 900);
    for (let e = 0; e < ENDS_IN_MATCH; e++) {
      const cx = x + 52 + e * colW;
      const isCurrent = e === state.end - 1;
      g.fillStyle = isCurrent ? 'rgba(242,176,30,0.22)' : 'rgba(238,244,250,0.06)';
      roundRect(g, cx - 13, ry - 14, 26, 28, 5); g.fill();
      const value = team ? state.scorecard[e][team] : e + 1;
      text(g, value === null || value === undefined ? '·' : String(value), cx, ry, 15,
        team ? PAPER : '#9fc0dd', 'center', 900);
    }
  });
  const score = totals(state);
  text(g, `TOTAL  RED ${score.red} · GOLD ${score.gold}`, x, y + 138, 15, PAPER, 'left', 900);
}

function overlay(g, title, subtitle) {
  g.fillStyle = 'rgba(6,14,26,0.72)';
  g.fillRect(0, 0, STAGE.width, STAGE.height);
  text(g, title, 640, 150, 44, PAPER, 'center', 900);
  text(g, subtitle, 640, 192, 19, AMBER, 'center', 800);
}

function drawSkipSelect(g, state) {
  overlay(g, 'CHOOSE YOUR RIVAL SKIP', 'Eight ends · eight stones a side · declare every stone before you throw it');
  for (const rect of SKIP_CARD_RECTS) {
    const skip = RIVAL_SKIPS.find((s) => s.id === rect.skipId);
    panel(g, rect.x, rect.y, rect.w, rect.h, '#10233c');
    text(g, skip.name, rect.x + rect.w / 2, rect.y + 40, 27, PAPER, 'center', 900);
    text(g, skip.title, rect.x + rect.w / 2, rect.y + 74, 17, AMBER, 'center', 800);
    wrapText(g, skip.blurb, rect.x + 26, rect.y + 112, rect.w - 52, 15, '#c9dcee', 21);
    const calls = Object.entries(skip.style).sort((a, b) => b[1] - a[1]).slice(0, 2)
      .map(([id]) => id.toUpperCase()).join(' + ');
    text(g, `favourite calls: ${calls}`, rect.x + rect.w / 2, rect.y + rect.h - 28, 14, PAPER, 'center', 800);
  }
  text(g, 'click a skip, or press 1 · 2 · 3', 640, 556, 16, PAPER, 'center', 700);
  void state;
}

function drawEndScore(g, state) {
  const result = state.lastEndResult;
  if (!result) return;
  g.fillStyle = 'rgba(6,14,26,0.55)';
  g.fillRect(0, 0, STAGE.width, STAGE.height);
  panel(g, 390, 210, 500, 250, '#10233c');
  const headline = result.scorer
    ? `${TEAMS[result.scorer].name} SCORES ${result.points}`
    : 'BLANK END';
  text(g, `END ${result.end} COMPLETE`, 640, 252, 20, '#9fc0dd', 'center', 800);
  text(g, headline, 640, 300, 42, AMBER, 'center', 900);
  const score = totals(state);
  text(g, `RED ${score.red} — ${score.gold} GOLD`, 640, 348, 26, PAPER, 'center', 900);
  text(g, `hammer next: ${TEAMS[state.hammer].name}`, 640, 386, 17, PAPER, 'center', 700);
  text(g, state.end >= ENDS_IN_MATCH ? 'press SPACE for the final result' : 'press SPACE for the next end',
    640, 426, 15, '#9fc0dd', 'center', 600);
}

function drawMatchOver(g, state) {
  const score = totals(state);
  g.fillStyle = 'rgba(6,14,26,0.6)';
  g.fillRect(0, 0, STAGE.width, STAGE.height);
  panel(g, 340, 170, 600, 330, '#10233c');
  const headline = state.winner === 'draw' ? 'MATCH DRAWN'
    : state.winner === 'red' ? 'RED TAKES THE MATCH' : `${state.skip.name.toUpperCase()} TAKES IT`;
  text(g, 'FULL TIME · 8 ENDS', 640, 212, 19, '#9fc0dd', 'center', 800);
  text(g, headline, 640, 262, 40, AMBER, 'center', 900);
  text(g, `RED ${score.red} — ${score.gold} GOLD`, 640, 314, 34, PAPER, 'center', 900);
  text(g, `called shots kept:  RED ${state.callStats.red.kept}/${state.callStats.red.declared}`
    + `   ·   GOLD ${state.callStats.gold.kept}/${state.callStats.gold.declared}`,
  640, 362, 17, PAPER, 'center', 700);
  text(g, `Momentum left:  RED ${state.momentum.red}  ·  GOLD ${state.momentum.gold}`,
    640, 394, 17, PAPER, 'center', 700);
  text(g, 'press R to play another match', 640, 448, 16, '#9fc0dd', 'center', 600);
}

export { INK };
