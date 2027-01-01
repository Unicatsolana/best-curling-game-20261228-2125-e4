// Rendering the sheet from above: pebbled ice, the house, both teams'
// stones, the called-shot marker, the dotted aim line and the brush trail
// sweeping leaves behind. Everything here reads match state; nothing here
// changes it.

import {
  TEE_X, HOG_LINE_X, HOUSE_RADIUS, EIGHT_FOOT_RADIUS, FOUR_FOOT_RADIUS,
  BUTTON_RADIUS, STONE_RADIUS, SHEET_HALF_WIDTH, SHEET_BACK_X, GUARD_ZONE,
  TEAMS, worldToPx, PX_PER_METRE, SHEET_VIEW,
} from './rink-geometry.js';
import { callById } from './called-shots.js';
import { predictedPath } from './stone-physics.js';

export const INK = '#10233c';
export const PANEL = '#132741';
export const PANEL_EDGE = '#2c4a73';
export const PAPER = '#eef4fa';
export const AMBER = '#f2b01e';

let iceCanvas = null;

function buildIceTexture() {
  iceCanvas = document.createElement('canvas');
  iceCanvas.width = SHEET_VIEW.width;
  iceCanvas.height = SHEET_VIEW.height;
  const g = iceCanvas.getContext('2d');
  const grad = g.createLinearGradient(0, 0, SHEET_VIEW.width, 0);
  grad.addColorStop(0, '#cfe0ee');
  grad.addColorStop(0.55, '#e6f0f7');
  grad.addColorStop(1, '#d7e7f2');
  g.fillStyle = grad;
  g.fillRect(0, 0, SHEET_VIEW.width, SHEET_VIEW.height);
  // Pebble: thousands of frozen droplets catching the light.
  let seed = 987654321;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 5200; i++) {
    const x = rand() * SHEET_VIEW.width;
    const y = rand() * SHEET_VIEW.height;
    g.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(140,175,205,0.28)';
    g.fillRect(x, y, 1.6, 1.6);
  }
  // Skate scuffs and old slide paths worn into the surface.
  g.strokeStyle = 'rgba(120,160,195,0.20)';
  g.lineWidth = 5;
  for (let i = 0; i < 14; i++) {
    g.beginPath();
    const y = 40 + rand() * (SHEET_VIEW.height - 80);
    g.moveTo(60, y);
    g.bezierCurveTo(420, y + (rand() - 0.5) * 90, 820, y + (rand() - 0.5) * 90, 1120, y + (rand() - 0.5) * 60);
    g.stroke();
  }
  return iceCanvas;
}

function line(g, x1, y1, x2, y2, color, width, dash = []) {
  const a = worldToPx(x1, y1);
  const b = worldToPx(x2, y2);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.setLineDash(dash);
  g.beginPath(); g.moveTo(a.px, a.py); g.lineTo(b.px, b.py); g.stroke();
  g.setLineDash([]);
}

function ring(g, radius, fill, stroke) {
  const c = worldToPx(TEE_X, 0);
  g.beginPath();
  g.arc(c.px, c.py, radius * PX_PER_METRE, 0, Math.PI * 2);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = 2; g.stroke(); }
}

function label(g, text, x, y, size, color, align = 'center', weight = 800) {
  const p = worldToPx(x, y);
  g.fillStyle = color;
  g.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(text, p.px, p.py);
}

export function drawSheet(g, state, timeMs) {
  if (!iceCanvas) buildIceTexture();
  // Boards around the ice.
  g.fillStyle = '#0a1a30';
  roundRect(g, SHEET_VIEW.left - 14, SHEET_VIEW.top - 14, SHEET_VIEW.width + 28, SHEET_VIEW.height + 28, 16);
  g.fill();
  g.fillStyle = '#1d4e79';
  roundRect(g, SHEET_VIEW.left - 8, SHEET_VIEW.top - 8, SHEET_VIEW.width + 16, SHEET_VIEW.height + 16, 12);
  g.fill();
  g.save();
  roundRect(g, SHEET_VIEW.left, SHEET_VIEW.top, SHEET_VIEW.width, SHEET_VIEW.height, 8);
  g.clip();
  g.drawImage(iceCanvas, SHEET_VIEW.left, SHEET_VIEW.top);

  // Guard zone shading: where a GUARD call has to sit.
  const gzA = worldToPx(GUARD_ZONE.minX, -GUARD_ZONE.maxAbsY);
  const gzB = worldToPx(GUARD_ZONE.maxX, GUARD_ZONE.maxAbsY);
  g.fillStyle = 'rgba(242,176,30,0.13)';
  g.fillRect(gzA.px, gzA.py, gzB.px - gzA.px, gzB.py - gzA.py);

  // House rings, painted under the ice.
  ring(g, HOUSE_RADIUS, '#2a6db0');
  ring(g, EIGHT_FOOT_RADIUS, '#f4f8fb');
  ring(g, FOUR_FOOT_RADIUS, '#c62f3b');
  ring(g, BUTTON_RADIUS, '#f4f8fb');

  // Lines of the sport.
  line(g, -0.4, -SHEET_HALF_WIDTH, SHEET_BACK_X, -SHEET_HALF_WIDTH, 'rgba(16,35,60,0.55)', 3);
  line(g, -0.4, SHEET_HALF_WIDTH, SHEET_BACK_X, SHEET_HALF_WIDTH, 'rgba(16,35,60,0.55)', 3);
  line(g, -0.4, 0, SHEET_BACK_X, 0, 'rgba(16,35,60,0.35)', 2, [10, 8]);
  line(g, HOG_LINE_X, -SHEET_HALF_WIDTH, HOG_LINE_X, SHEET_HALF_WIDTH, '#c62f3b', 5);
  line(g, TEE_X, -SHEET_HALF_WIDTH, TEE_X, SHEET_HALF_WIDTH, 'rgba(16,35,60,0.4)', 2);
  line(g, TEE_X + HOUSE_RADIUS, -SHEET_HALF_WIDTH, TEE_X + HOUSE_RADIUS, SHEET_HALF_WIDTH, 'rgba(16,35,60,0.4)', 2);
  // Hack: the foothold every stone leaves from.
  const hack = worldToPx(0.15, 0);
  g.fillStyle = '#10233c';
  roundRect(g, hack.px - 8, hack.py - 30, 16, 60, 5); g.fill();
  g.fillStyle = AMBER;
  roundRect(g, hack.px - 8, hack.py - 30, 16, 7, 3); g.fill();

  label(g, 'HOG LINE', HOG_LINE_X, -SHEET_HALF_WIDTH + 0.18, 13, 'rgba(126,22,32,0.85)');
  label(g, 'GUARD ZONE', (GUARD_ZONE.minX + GUARD_ZONE.maxX) / 2, GUARD_ZONE.maxAbsY + 0.22, 13, 'rgba(138,95,4,0.9)');
  label(g, 'HOUSE', TEE_X, -HOUSE_RADIUS - 0.24, 14, 'rgba(16,35,60,0.75)');
  label(g, 'HACK', 0.15, 0.62, 12, 'rgba(16,35,60,0.7)');

  drawBrushTrail(g, state);
  if (state.phase === 'aim' && state.currentCall) drawAimLine(g, state, timeMs);
  for (const stone of state.stones) if (!stone.removed) drawStone(g, stone, state);
  drawCallMarker(g, state, timeMs);
  if (state.phase === 'sliding' && state.sweep.active) drawBrushes(g, state, timeMs);
  g.restore();
}

function drawBrushTrail(g, state) {
  const trail = state.sweep.trail;
  if (!trail || trail.length < 2) return;
  // The melted track the brushes left: a wide pale streak with bristle lines.
  for (const [width, color] of [[26, 'rgba(255,255,255,0.38)'], [15, 'rgba(190,220,245,0.45)']]) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    trail.forEach((point, i) => {
      const p = worldToPx(point.x, point.y);
      if (i === 0) g.moveTo(p.px, p.py); else g.lineTo(p.px, p.py);
    });
    g.stroke();
  }
  g.strokeStyle = 'rgba(90,140,190,0.5)';
  g.lineWidth = 1.6;
  for (const offset of [-8, 0, 8]) {
    g.beginPath();
    trail.forEach((point, i) => {
      const p = worldToPx(point.x, point.y);
      if (i === 0) g.moveTo(p.px, p.py + offset); else g.lineTo(p.px, p.py + offset);
    });
    g.stroke();
  }
}

function drawAimLine(g, state, timeMs) {
  const { angle, weight, curl } = state.aim;
  const { path, restX, restY, removed } = predictedPath(angle, weight, curl, {
    trueLine: state.armedSpend.trueLine,
  });
  g.fillStyle = 'rgba(16,35,60,0.85)';
  path.forEach((point, i) => {
    if (i % 2 === 1) return;
    const p = worldToPx(point.x, point.y);
    g.beginPath(); g.arc(p.px, p.py, 3.2, 0, Math.PI * 2); g.fill();
  });
  if (!removed) {
    const rest = worldToPx(restX, restY);
    g.strokeStyle = INK;
    g.lineWidth = 2.5;
    g.setLineDash([5, 4]);
    g.beginPath(); g.arc(rest.px, rest.py, STONE_RADIUS * PX_PER_METRE, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    g.fillStyle = INK;
    g.font = '800 12px "Segoe UI", system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('RESTS HERE', rest.px + 38, rest.py + STONE_RADIUS * PX_PER_METRE + 12);
  }
  void timeMs;
}

function drawCallMarker(g, state, timeMs) {
  if (!state.currentCall || state.phase === 'skip-select') return;
  const thrower = state.order[state.throwIndex];
  const call = callById(state.currentCall);
  const marker = call.marker(state.stones, thrower);
  const c = worldToPx(marker.x, marker.y);
  const pulse = 1 + Math.sin(timeMs / 240) * 0.05;
  const radius = marker.radius * PX_PER_METRE * pulse;
  g.strokeStyle = AMBER;
  g.lineWidth = 4;
  g.setLineDash([12, 7]);
  g.beginPath(); g.arc(c.px, c.py, radius, 0, Math.PI * 2); g.stroke();
  g.setLineDash([]);
  g.strokeStyle = 'rgba(16,35,60,0.8)';
  g.lineWidth = 1.5;
  g.beginPath(); g.arc(c.px, c.py, radius + 4, 0, Math.PI * 2); g.stroke();
  // Flag label above the marker.
  const text = `CALLED: ${call.name}  +1 MOMENTUM`;
  g.font = '900 15px "Segoe UI", system-ui, sans-serif';
  const w = g.measureText(text).width + 22;
  const flagY = SHEET_VIEW.top + 24;
  g.fillStyle = INK;
  roundRect(g, c.px - w / 2, flagY - 15, w, 30, 8); g.fill();
  g.fillStyle = AMBER;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, c.px, flagY + 1);
}

export function drawStone(g, stone, state) {
  const p = worldToPx(stone.x, stone.y);
  const r = STONE_RADIUS * PX_PER_METRE;
  const team = TEAMS[stone.team];
  // Shadow, body, running band.
  g.fillStyle = 'rgba(16,35,60,0.30)';
  g.beginPath(); g.ellipse(p.px + 3, p.py + 5, r, r * 0.82, 0, 0, Math.PI * 2); g.fill();
  const body = g.createRadialGradient(p.px - r * 0.35, p.py - r * 0.4, r * 0.15, p.px, p.py, r);
  body.addColorStop(0, '#f7fafc');
  body.addColorStop(0.65, '#c3d2de');
  body.addColorStop(1, '#7e97ab');
  g.fillStyle = body;
  g.beginPath(); g.arc(p.px, p.py, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(16,35,60,0.65)';
  g.lineWidth = 1.6;
  g.stroke();
  g.strokeStyle = 'rgba(90,120,150,0.7)';
  g.beginPath(); g.arc(p.px, p.py, r * 0.78, 0, Math.PI * 2); g.stroke();
  // Handle: a coloured grip across the top, turning with the stone.
  g.save();
  g.translate(p.px, p.py);
  g.rotate(stone.angle);
  g.fillStyle = team.handleDark;
  roundRect(g, -r * 0.72, -r * 0.30, r * 1.44, r * 0.60, r * 0.30); g.fill();
  g.fillStyle = team.handle;
  roundRect(g, -r * 0.72, -r * 0.30, r * 1.44, r * 0.38, r * 0.19); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.beginPath(); g.arc(r * 0.5, 0, r * 0.13, 0, Math.PI * 2); g.fill();
  g.restore();
  if (state && state.thrownStone === stone && state.phase === 'sliding') {
    g.strokeStyle = AMBER;
    g.lineWidth = 3;
    g.beginPath(); g.arc(p.px, p.py, r + 5, 0, Math.PI * 2); g.stroke();
  }
}

function drawBrushes(g, state, timeMs) {
  const stone = state.thrownStone;
  if (!stone) return;
  const p = worldToPx(stone.x, stone.y);
  const wiggle = Math.sin(timeMs / 45) * 7;
  for (const side of [-1, 1]) {
    const bx = p.px + 34;
    const by = p.py + side * 17 + wiggle * side;
    // Shaft back to the sweeper, head working the ice ahead of the stone.
    g.strokeStyle = '#5b4326';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(bx + 36, by + side * 24); g.lineTo(bx, by); g.stroke();
    g.fillStyle = side < 0 ? '#c62f3b' : '#2a6db0';
    roundRect(g, bx - 7, by - 13, 14, 26, 4); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.lineWidth = 1.4;
    for (let i = -2; i <= 2; i++) {
      g.beginPath(); g.moveTo(bx - 7, by + i * 5); g.lineTo(bx - 13, by + i * 5); g.stroke();
    }
  }
  g.fillStyle = INK;
  g.font = '900 16px "Segoe UI", system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('SWEEP!', p.px + 30, p.py - 44);
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
