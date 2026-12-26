import { drawHero, resizeHero } from './hero.js';
import { drawPortal } from './portal.js';
import { drawTerrain } from './terrain.js';
import { passage } from './camera.js';
import { drawTab, drawSignal, drawVista } from './aurora.js';
import { lerp } from './geometry.js';
import * as player from './player.js';
const el = (s) => document.querySelector(s);
const layers = [...document.querySelectorAll('.set')];
const gate = el('.gate').getContext('2d'),
  terrain = el('.terrain').getContext('2d'),
  flightLines = el('.flight-lines').getContext('2d'),
  signal = el('.signal').getContext('2d'),
  vista = el('.vista').getContext('2d');
const reflection = document.createElement('canvas').getContext('2d');
reflection.canvas.height = 90;
const summit = new Image();
summit.src = 'assets/summit.webp';
const stack = el('.stack');
const intro = el('.opening');
let frame, pose;
let targetX = 0,
  targetY = 0,
  x = 0,
  y = 0,
  time = 0;
window.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'touch' && frame) {
    targetX = e.clientX / frame.width - 0.5;
    targetY = e.clientY / frame.height - 0.5;
  }
});
document.documentElement.addEventListener('pointerleave', () => {
  targetX = targetY = 0;
});
function fit(ctx, width, height, dpr) {
  const w = Math.round(width * dpr),
    h = Math.round(height * dpr);
  if (ctx.canvas.width !== w || ctx.canvas.height !== h) {
    ctx.canvas.width = w;
    ctx.canvas.height = h;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}
export function resize() {
  const width = intro.clientWidth,
    height = intro.clientHeight;
  // Bound the canvas buffers independently of the DOM text and device geometry.
  const dpr = Math.min(
    devicePixelRatio,
    1.65,
    2130 / width,
    1980 / height,
    Math.sqrt(2050000 / (width * height)),
  );
  frame = {
    width,
    height,
    mobile: matchMedia('(max-aspect-ratio:11/10)').matches,
  };
  pose = resizeHero(frame);
  reflection.canvas.width = Math.min(1024, width);
  for (const ctx of [gate, terrain, flightLines, signal, vista, el('.light').getContext('2d')])
    fit(ctx, width, height, dpr);
}
function stamp(t) {
  return '0:' + String(Math.floor(t + 0.001)).padStart(2, '0');
}
function drawSound(view, s) {
  const progress = player.time();
  drawSignal(signal, frame, view, s.track, frame.reduced ? null : player.spectrum());
  el('.player').style.opacity = view.text;
  el('.wave').style.setProperty('--played', progress * 100 + '%');
  const dur = player.length();
  const input = el('.wave input');
  if (!input.matches(':active')) input.value = progress * 1000;
  if (input.disabled !== player.unloaded()) input.disabled = player.unloaded();
  const currentTime = el('.scrub span'),
    totalTime = el('.scrub span:last-child');
  if (currentTime.textContent !== stamp(dur * progress)) currentTime.textContent = stamp(dur * progress);
  if (totalTime.textContent !== stamp(dur)) totalTime.textContent = stamp(dur);
}
export function renderScene(position, states, dt, reduced, flight) {
  const response = 1 - Math.exp(-(dt || 1 / 60) * 7);
  x = reduced ? 0 : lerp(x, targetX, response);
  y = reduced ? 0 : lerp(y, targetY, response);
  time = reduced ? 0 : time + dt;
  Object.assign(frame, { x, y, time, reduced });
  for (const [i, layer] of layers.entries()) {
    const view = passage(position, i, flight);
    if (!view.visible) {
      if (layer.style.visibility !== 'hidden') layer.style.visibility = 'hidden';
      continue;
    }
    if (layer.style.visibility !== 'visible') layer.style.visibility = 'visible';
    const { alpha, incoming, outgoing, text } = view;
    const s = states[i];
    layer.style.opacity = alpha;
    const inert = text < 0.2;
    if (layer.inert !== inert) layer.inert = inert;
    switch (s.id) {
      case 'drop':
        drawHero(frame, view, s, pose);
        break;
      case 'pair':
        drawPortal(gate, frame, view, s);
        for (const node of layer.querySelectorAll('.lock>*,.peer')) node.style.opacity = text;
        el('.qr i').style.top = s.progress * 100 + '%';
        break;
      case 'resume':
        drawTerrain(terrain, frame, view, s);
        el('.sun').style.transform = `translateY(${(1 - incoming) * 160}px) scale(${1 + outgoing * 1.85})`;
        el('.transfer').style.opacity = el('.timeline').style.opacity = text;
        el('.transfer').style.transform = `translateY(${(1 - incoming - outgoing) * 90}px)`;
        break;
      case 'read':
        drawTab(flightLines, frame, view, s, stack);
        el('.handoff').style.opacity = text;
        el('.handoff').style.transform = `translateY(${(1 - incoming - outgoing) * 55}px)`;
        break;
      case 'music':
        drawSound(view, s);
        break;
      case 'edit':
        drawVista(vista, frame, view, summit, s.warmth, reflection);
        el('.finish').style.opacity = text;
        break;
    }
  }
}
