// Main loop: owns the canvas, advances sliding stones through the physics,
// lets the rival skip plan and throw on its turn, and hands every frame to
// the sheet and panel renderers.

import { STAGE } from './rink-geometry.js';
import {
  createMatch, startMatch, releaseCurrentStone, finishSlide, startNextEnd,
  currentThrower, planRivalStone,
} from './match-state.js';
import { stepStones, anyStoneMoving } from './stone-physics.js';
import { drawSheet } from './render-sheet.js';
import { drawPanels } from './render-panels.js';
import { attachInput } from './input-controls.js';
import { demoSceneByName } from './demo-scenes.js';

const canvas = document.getElementById('rink');
canvas.width = STAGE.width;
canvas.height = STAGE.height;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const demoState = demoSceneByName(params.get('scene'), Number(params.get('seed')) || undefined);
let state = demoState ?? createMatch({ seed: (Date.now() % 100000) + 7 });
let rivalTimer = 0;
let lastTrailAt = 0;

function releaseFromAim() {
  releaseCurrentStone(state, {
    aimAngle: state.aim.angle,
    weight: state.aim.weight,
    curlDirection: state.aim.curl,
  });
}

attachInput(canvas, state, {
  onSkipPick: (skipId) => { if (!state.demo) startMatch(state, skipId); },
  onRelease: releaseFromAim,
  onAdvanceEnd: () => startNextEnd(state),
  onRestart: () => {
    const fresh = createMatch({ seed: (Date.now() % 100000) + 11 });
    Object.assign(state, fresh);
  },
});

function advanceSliding(dt, now) {
  const stone = state.thrownStone;
  const playerStone = stone && stone.thrownBy === 'red';
  const wantSweep = playerStone
    ? Boolean(state.sweep.held)
    : Boolean(state.aiWillSweep && stone && stone.x > 2.4 && stone.x < 7.4);
  state.sweep.active = wantSweep && state.sweep.vigor > 0.04;
  if (state.sweep.active) {
    state.sweep.vigor = Math.max(0, state.sweep.vigor - dt * 0.2);
    if (stone && now - lastTrailAt > 55) {
      state.sweep.trail.push({ x: stone.x + 0.42, y: stone.y });
      if (state.sweep.trail.length > 90) state.sweep.trail.shift();
      lastTrailAt = now;
    }
  } else {
    state.sweep.vigor = Math.min(1, state.sweep.vigor + dt * 0.12);
  }
  const subSteps = 3;
  for (let i = 0; i < subSteps; i++) stepStones(state.stones, dt / subSteps, state.sweep.active);
  if (!anyStoneMoving(state.stones)) {
    state.aiWillSweep = false;
    finishSlide(state);
    rivalTimer = 0;
  }
}

function advanceRival(dt) {
  if (state.demo || state.phase === 'sliding') return;
  if (currentThrower(state) !== 'gold') return;
  if (state.phase !== 'call' && state.phase !== 'aim') return;
  rivalTimer += dt;
  if (state.phase === 'call' && rivalTimer > 0.85) {
    planRivalStone(state);
    state.aiWillSweep = state.rng() < state.skip.sweepSkill;
    rivalTimer = 0;
  } else if (state.phase === 'aim' && rivalTimer > 1.25) {
    releaseFromAim();
    rivalTimer = 0;
  }
}

let lastNow = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  if (!state.frozen) {
    if (state.phase === 'sliding') advanceSliding(dt, now);
    else advanceRival(dt);
  }
  ctx.fillStyle = '#0a1626';
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  drawSheet(ctx, state, now);
  drawPanels(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for the screenshot rig and curious players in the console.
window.__callTheButton = state;
