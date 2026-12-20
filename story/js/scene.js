import { drawHero, resizeHero } from './hero.js';
import { drawPortal } from './portal.js';
import { drawTerrain } from './terrain.js';
import { passage } from './camera.js';
import { smooth, lerp } from './geometry.js';
import * as player from './player.js';
const el = (s) => document.querySelector(s);
const layers = [...document.querySelectorAll('.set')];
const gate = el('.gate').getContext('2d'),
  terrain = el('.terrain').getContext('2d'),
  wave = el('.wave canvas').getContext('2d');
const book = el('.book'),
  cover = el('.cover-page'),
  leaf = el('.verso'),
  plinth = el('.plinth'),
  record = el('.record');
const intro = el('.opening');
let frame, pose;
let targetX = 0,
  targetY = 0,
  x = 0,
  y = 0,
  time = 0,
  spin = 0;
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
    narrow: matchMedia('(max-aspect-ratio:3/5)').matches,
  };
  pose = resizeHero(frame);
  for (const ctx of [gate, terrain, el('.light').getContext('2d')]) fit(ctx, width, height, dpr);
  frame.waveW = wave.canvas.clientWidth;
  frame.waveH = wave.canvas.clientHeight;
  fit(wave, frame.waveW, frame.waveH, dpr);
}
function drawBook(view, s) {
  const fold = frame.reduced ? Number(s.phase === 'done') : smooth(s.progress);
  const enter = 1 - view.incoming,
    leave = view.outgoing;
  const yaw = frame.narrow ? 3 : 0;
  const shift = frame.narrow ? 0.143 * (1 - fold) - 0.25 * fold : -0.25 * fold;
  const pitch = 11 + enter * 49 - 10 * fold + frame.y * 7;
  const rotation = -6 + 4 * frame.x + fold * 6 + 22 * enter - 19 * leave;
  book.style.transform = `translate3d(${shift * 100}%,${enter * 82}%,${leave * 360}px) rotateX(${pitch}deg) rotateZ(${rotation}deg) rotateY(${yaw + 9 * frame.x - 28 * enter}deg)`;
  // The inside and outer cover rotate together around the sewn edge.
  const angle = lerp(4 + enter * 71, 174, fold);
  leaf.style.transform = `rotateY(${angle}deg)`;
  cover.style.transform = `rotateY(${angle}deg) translateX(-50%) rotateY(180deg) translateX(50%) translateZ(4px)`;
  el('.recto').style.transform = `rotateY(${-5 - enter * 54}deg)`;
  el('.handoff').style.opacity = view.text;
}
function stamp(t) {
  return '0:' + String(Math.floor(t + 0.001)).padStart(2, '0');
}
function drawSound(view, s, dt) {
  const { waveW: w, waveH: h } = frame,
    enter = 1 - view.incoming,
    leave = view.outgoing;
  if (!frame.reduced && s.phase === 'playing') spin = (spin + dt * 66) % 360;
  const roll = (frame.mobile ? -4 : -9) + frame.x * 5 - 32 * enter + 18 * leave;
  plinth.style.transform = `translate3d(${-enter * 55}%,${enter * 24}%,${leave * 420}px) rotateX(${17 + frame.y * 9 + enter * 28}deg) rotateY(${(frame.mobile ? 0 : 9) + frame.x * 8}deg) rotateZ(${roll}deg)`;
  record.style.transform = `rotate(${spin - view.offset * 115}deg)`;
  el('.player').style.opacity = view.text;
  el('.player').style.transform = `translateY(${(enter - leave) * 80}px)`;
  const progress = player.time(),
    bins = frame.reduced ? null : player.spectrum();
  wave.clearRect(0, 0, w, h);
  const count = Math.max(1, Math.floor(w / 5));
  for (let i = 0; i < count; i++) {
    const k = i / count;
    const level = bins ? bins[Math.floor(k * 70)] / 255 : 0;
    const pulse = Math.abs(
      Math.sin(i * 0.415 + s.track) * Math.cos(i * 2.532) + Math.sin(i * 1.875) * 0.41,
    );
    const size = Math.min(0.95, 0.09 + 0.35 * pulse + 0.5 * level) * h;
    wave.fillStyle = k <= progress ? '#ff8153' : '#96918b';
    wave.fillRect(i * 5, (h - size) / 2, 2.6, size);
  }
  const dur = player.length();
  const input = el('.wave input');
  if (!input.matches(':active')) input.value = progress * 1000;
  if (input.disabled !== player.unloaded()) input.disabled = player.unloaded();
  const currentTime = el('.times span'),
    totalTime = el('.times span:last-child');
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
        drawBook(view, s);
        break;
      case 'music':
        drawSound(view, s, dt);
        break;
      case 'edit':
        layer.style.clipPath =
          incoming >= 1
            ? 'none'
            : `circle(${incoming * 112}vmax at ${frame.mobile ? 50 : 21}% ${frame.mobile ? 28 : 52}%)`;
        el('.edit-title').style.opacity = s.phase === 'active' ? 0 : text;
        el('.grading').style.opacity = el('.finder').style.opacity = text;
        break;
    }
  }
  return !reduced && Math.max(Math.abs(x - targetX), Math.abs(y - targetY)) > 0.001;
}
