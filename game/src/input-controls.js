// Keyboard and mouse: declare a call, aim with the mouse, set weight and
// turn, arm a Momentum spend, release, then sweep. Hit-testing reuses the
// rects the panels draw, so what looks clickable is clickable.

import { pxToWorld } from './rink-geometry.js';
import { CALLS } from './called-shots.js';
import { clampWeight } from './stone-physics.js';
import { declareCall, toggleSpend, currentThrower } from './match-state.js';
import { CALL_CARD_RECTS, SPEND_RECTS, SKIP_CARD_RECTS } from './render-panels.js';

function inside(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

export function attachInput(canvas, state, hooks) {
  const toStage = (event) => {
    const box = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * canvas.width,
      y: ((event.clientY - box.top) / box.height) * canvas.height,
    };
  };
  const playerTurn = () => currentThrower(state) === 'red' && !state.demo;

  const onMouseMove = (event) => {
    if (state.phase !== 'aim' || !playerTurn()) return;
    const pos = toStage(event);
    const world = pxToWorld(pos.x, pos.y);
    const angle = Math.atan2(world.y, Math.max(0.6, world.x - 0.15));
    state.aim.angle = Math.min(0.38, Math.max(-0.38, angle));
  };

  const onWheel = (event) => {
    if (state.phase !== 'aim' || !playerTurn()) return;
    event.preventDefault();
    state.aim.weight = clampWeight(state.aim.weight - Math.sign(event.deltaY) * 0.07);
  };

  const onMouseDown = (event) => {
    const pos = toStage(event);
    if (state.phase === 'skip-select') {
      const hit = SKIP_CARD_RECTS.find((r) => inside(r, pos.x, pos.y));
      if (hit) hooks.onSkipPick(hit.skipId);
      return;
    }
    if (state.phase === 'sliding') { state.sweep.held = true; return; }
    if (!playerTurn()) return;
    if (state.phase === 'call' || state.phase === 'aim') {
      const card = CALL_CARD_RECTS.find((r) => inside(r, pos.x, pos.y));
      if (card) { declareCall(state, card.callId); return; }
      const spend = SPEND_RECTS.find((r) => inside(r, pos.x, pos.y));
      if (spend && state.phase === 'aim') toggleSpend(state, spend.kind);
    }
  };

  const onMouseUp = () => { state.sweep.held = false; };

  const onKeyDown = (event) => {
    const key = event.key.toLowerCase();
    if (state.phase === 'skip-select') {
      const index = ['1', '2', '3'].indexOf(key);
      if (index >= 0) hooks.onSkipPick(['voss', 'flint', 'halden'][index]);
      return;
    }
    if (key === 'r' && (state.phase === 'match-over' || state.phase === 'end-score')) {
      hooks.onRestart();
      return;
    }
    if (key === ' ' || key === 'spacebar') {
      event.preventDefault();
      if (state.phase === 'aim' && playerTurn()) hooks.onRelease();
      else if (state.phase === 'sliding') state.sweep.held = true;
      else if (state.phase === 'end-score') hooks.onAdvanceEnd();
      return;
    }
    if (!playerTurn()) return;
    const call = CALLS.find((c) => c.key === key);
    if (call && (state.phase === 'call' || state.phase === 'aim')) {
      declareCall(state, call.id);
      return;
    }
    if (state.phase !== 'aim') return;
    if (key === 'a') state.aim.curl = -1;
    else if (key === 'd') state.aim.curl = 1;
    else if (key === 'w' || key === 'arrowup') state.aim.weight = clampWeight(state.aim.weight + 0.06);
    else if (key === 's' || key === 'arrowdown') state.aim.weight = clampWeight(state.aim.weight - 0.06);
    else if (key === 'q') toggleSpend(state, 'trueLine');
    else if (key === 'e') toggleSpend(state, 'heavyHand');
    else if (key === 'arrowleft') state.aim.angle = Math.max(-0.38, state.aim.angle - 0.004);
    else if (key === 'arrowright') state.aim.angle = Math.min(0.38, state.aim.angle + 0.004);
  };

  const onKeyUp = (event) => {
    if (event.key === ' ') state.sweep.held = false;
  };

  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  return () => {
    canvas.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
    canvas.removeEventListener('wheel', onWheel);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
  };
}
