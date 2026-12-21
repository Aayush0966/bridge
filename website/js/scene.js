import { drawHero, resizeHero } from './hero.js';
import { drawPortal } from './portal.js';
import { drawTerrain } from './terrain.js';
import { passage } from './camera.js';
import { drawTab, drawSignal, drawVista } from './aurora.js';
import { lerp } from './geometry.js';
import { canvasSize, lightDevice } from './render-budget.js';
import * as player from './player.js';

const el = (s) => document.querySelector(s);
const stage = el('.stage');
const layers = [...document.querySelectorAll('.set')];
// A context is created and sized only as its scene approaches the viewport.
const surfaces = layers.map((layer) => ({ canvas: layer.querySelector('canvas'), ctx: null, active: false }));
const reflection = document.createElement('canvas').getContext('2d');
const summit = new Image();
let summitRequested = false;
const nodes = {
  stack: el('.stack'),
  pair: [...document.querySelectorAll('.pairing .lock>*,.peer')],
  qr: el('.qr i'),
  sun: el('.sun'),
  transfer: el('.transfer'),
  timeline: el('.timeline'),
  handoff: el('.handoff'),
  player: el('.player'),
  wave: el('.wave'),
  seek: el('.wave input'),
  current: el('.scrub span'),
  total: el('.scrub span:last-child'),
  finish: el('.finish'),
};
let frame, pose, schedule = () => {};
let targetX = 0, targetY = 0, x = 0, y = 0, time = 0;
let slowFrames = 0, adaptiveLight = false, lastSoundUpdate = -Infinity;
export function onSceneChange(callback) {
  schedule = callback;
}
function setPointer(nx, ny) {
  if (Math.abs(targetX - nx) + Math.abs(targetY - ny) < 0.001) return;
  targetX = nx;
  targetY = ny;
  schedule();
}
stage.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'touch' && frame && !frame.mobile && !frame.reduced)
    setPointer(e.clientX / frame.width - 0.5, e.clientY / frame.height - 0.5);
}, { passive: true });
stage.addEventListener('pointerleave', () => setPointer(0, 0), { passive: true });

function fit(surface, budget) {
  const canvas = surface.canvas;
  if (!surface.ctx) surface.ctx = canvas.getContext('2d');
  if (canvas.width !== budget.width || canvas.height !== budget.height) {
    canvas.width = budget.width;
    canvas.height = budget.height;
  }
  surface.ctx.setTransform(canvas.width / frame.width, 0, 0, canvas.height / frame.height, 0, 0);
  surface.active = true;
  return surface.ctx;
}
function release(surface) {
  if (!surface.active) return;
  surface.active = false;
  // Let hidden scenes release their large backing stores. Re-entering a scene
  // recreates its canvas without refetching assets or losing simulation state.
  surface.canvas.width = 1;
  surface.canvas.height = 1;
}
function style(node, name, value) {
  const str = String(value);
  if (node.style[name] !== str) node.style[name] = str;
}
function text(node, value) {
  const str = String(value);
  if (node.textContent !== str) node.textContent = str;
}
export function resize() {
  const width = Math.max(1, stage.clientWidth);
  const height = Math.max(1, stage.clientHeight);
  const mobile = width / height <= 1.1;
  frame = {
    width, height, mobile,
    light: lightDevice(mobile, navigator.hardwareConcurrency || 0, navigator.deviceMemory || 0),
    reduced: document.documentElement.dataset.reduced === 'true',
  };
  pose = null;
}
function stamp(t) {
  const secs = Number.isFinite(t) ? Math.max(0, Math.floor(t + 0.001)) : 0;
  return Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
}
function drawSound(ctx, view, s, now) {
  const progress = player.time();
  drawSignal(ctx, frame, view, s.track, frame.reduced ? null : player.spectrum());
  style(nodes.player, 'opacity', view.text);
  // The media clock need not cause style/layout updates on every visual frame.
  if (now - lastSoundUpdate >= 80 || s.phase !== 'playing') {
    lastSoundUpdate = now;
    nodes.wave.style.setProperty('--played', progress * 100 + '%');
    const dur = player.length();
    if (!nodes.seek.matches(':active')) nodes.seek.value = progress * 1000;
    if (nodes.seek.disabled !== player.unloaded()) nodes.seek.disabled = player.unloaded();
    text(nodes.current, stamp(dur * progress));
    text(nodes.total, stamp(dur));
  }
}
function requestSummit() {
  if (summitRequested) return;
  summitRequested = true;
  summit.onload = summit.onerror = schedule;
  summit.src = 'assets/summit.webp';
}
export function renderScene(position, states, dt, reduced, now) {
  if (!frame) resize();
  const begin = performance.now();
  const response = 1 - Math.exp(-(dt || 1 / 60) * 15);
  if (reduced || frame.mobile) {
    targetX = targetY = x = y = 0;
  } else {
    x = Math.abs(x - targetX) < 0.002 ? targetX : lerp(x, targetX, response);
    y = Math.abs(y - targetY) < 0.002 ? targetY : lerp(y, targetY, response);
  }
  time = reduced ? 0 : time + dt;
  const views = layers.map((_, i) => passage(position, i));
  const overlapping = views.filter((v) => v.visible && v.alpha > 0.001).length > 1;
  const light = frame.light || adaptiveLight || reduced || overlapping;
  const budget = canvasSize(frame.width, frame.height, devicePixelRatio, frame.light || adaptiveLight || reduced);
  Object.assign(frame, { x, y, time, reduced, lowDetail: light });
  // Hide/release earlier than showing new surfaces, bounding peak memory even
  // on a long jump between two unrelated features.
  for (let i = 0; i < layers.length; i++) {
    if (!views[i].visible || views[i].alpha <= 0.001) {
      if (!layers[i].inert) layers[i].inert = true;
      if (!layers[i].hidden) layers[i].hidden = true;
      release(surfaces[i]);
    }
  }
  for (const [i, layer] of layers.entries()) {
    const view = views[i];
    if (!view.visible || view.alpha <= 0.001) continue;
    if (layer.hidden) layer.hidden = false;
    style(layer, 'visibility', 'visible');
    style(layer, 'opacity', view.alpha);
    const { incoming, outgoing, text } = view;
    const inert = text < 0.2 || i !== Math.round(position);
    if (layer.inert !== inert) layer.inert = inert;
    const s = states[i];
    const ctx = fit(surfaces[i], budget);
    switch (s.id) {
      case 'drop':
        if (!pose) pose = resizeHero(frame);
        drawHero(frame, view, s, pose);
        break;
      case 'pair':
        drawPortal(ctx, frame, view, s);
        for (const node of nodes.pair) style(node, 'opacity', text);
        style(nodes.qr, 'top', s.progress * 100 + '%');
        break;
      case 'resume':
        drawTerrain(ctx, frame, view, s);
        style(nodes.sun, 'transform', `translateY(${(1 - incoming) * 160}px) scale(${1 + outgoing * 1.85})`);
        style(nodes.transfer, 'opacity', text);
        style(nodes.timeline, 'opacity', text);
        style(nodes.transfer, 'transform', `translateY(${(1 - incoming - outgoing) * 90}px)`);
        break;
      case 'read':
        drawTab(ctx, frame, view, s, nodes.stack);
        style(nodes.handoff, 'opacity', text);
        style(nodes.handoff, 'transform', `translateY(${(1 - incoming - outgoing) * 55}px)`);
        break;
      case 'music':
        drawSound(ctx, view, s, now);
        break;
      case 'edit': {
        requestSummit();
        const width = Math.min(512, Math.round(frame.width));
        if (reflection.canvas.width !== width || reflection.canvas.height !== 32) {
          reflection.canvas.width = width;
          reflection.canvas.height = 32;
        }
        drawVista(ctx, frame, view, summit, s.warmth, reflection);
        style(nodes.finish, 'opacity', text);
        break;
      }
    }
  }
  // If draws exceed a frame's budget repeatedly, keep the lighter profile
  // for the rest of this visit. No flapping between quality levels.
  const elapsed = performance.now() - begin;
  if (!light && elapsed > 13) {
    if (++slowFrames >= 3) {
      adaptiveLight = true;
      schedule();
    }
  } else if (!light) slowFrames = Math.max(0, slowFrames - 1);
  return !reduced && (x !== targetX || y !== targetY);
}
