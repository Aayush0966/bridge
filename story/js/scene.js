import { composition, clamp, smooth, transferPoint } from './geometry.js';
import { mountDevices } from './devices.js';
import { drawLight } from './light.js';

const el = (s) => document.querySelector(s);
const world = el('.world');
const canvas = el('.light');
const ctx = canvas.getContext('2d');
const phone = el('.phone'),
  laptop = el('.laptop');
const parcels = [...world.querySelectorAll('.cargo')];
const portrait = matchMedia('(max-aspect-ratio: 11/10), (max-width:720px) and (orientation:portrait)');
let width, height, layout;
let pointerX = 0,
  pointerY = 0,
  orbitX = 0,
  orbitY = 0;
let clock = 0,
  particles = 0;

mountDevices();
window.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch') return;
  pointerX = event.clientX / window.innerWidth - 0.5;
  pointerY = event.clientY / window.innerHeight - 0.5;
});
document.documentElement.addEventListener('pointerleave', () => {
  pointerX = pointerY = 0;
});

function floor(name, x, y, w) {
  const shade = el('.' + name + '-floor');
  Object.assign(shade.style, {
    left: x + 'px',
    top: y + 'px',
    width: w + 'px',
    height: w * 0.17 + 'px',
  });
}

export function resizeScene(design) {
  width = world.clientWidth;
  height = world.clientHeight;
  const dpr = Math.min(devicePixelRatio, 2, 2400 / width);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  layout = composition(design, width, height, portrait.matches);
  const { phone: p, laptop: l } = layout;
  floor('phone', p.x, p.y + p.size, p.size * 1.72);
  floor('laptop', l.x - l.size * 0.12, l.y + l.size * (design === 'pocket' ? 0.205 : 0.13), l.size * 1.29);
}

function perspective(distance) {
  const m = new DOMMatrix();
  m.m34 = -1 / distance;
  return m;
}

// The same matrix drives the CSS model and its light emitter. Projecting the
// anchor this way avoids reading layout after writing transforms in the loop.
function model(element, pose, isLaptop, isAir, travel, focus, time) {
  const { x, y, size, xRot, yRot, zRot } = pose;
  const scale = size / (isLaptop ? 720 : 300);
  const breathing = isAir ? Math.sin(time * 0.79 + (isLaptop ? 1.9 : 0)) * size * 0.021 : 0;
  const orbit = orbitX * (isAir ? 10 : 5) + travel * (isLaptop ? 8 : -6);
  let matrix = new DOMMatrix()
    .translate(x, y + breathing)
    .scale(scale * (1 + (isAir ? focus * 0.048 : 0)))
    .multiply(perspective(isLaptop ? 2250 : 1550))
    .rotate(0, 0, zRot + (isAir ? Math.sin(time * 0.63) * 1.2 : 0));
  if (isLaptop) matrix = matrix.rotate(xRot - orbitY * 5, 0, 0).rotate(0, yRot + orbit, 0);
  else matrix = matrix.rotate(0, yRot + orbit, 0).rotate(xRot - orbitY * 5, 0, 0);
  const transform = matrix.toString();
  if (element.style.transform !== transform) element.style.transform = transform;
  const anchor = isLaptop
    ? matrix.rotate(24, 0, 0).transformPoint(new DOMPoint(isAir ? 135 : -75, -215, 0))
    : matrix.transformPoint(new DOMPoint(36, isAir ? -37 : -17, 0));
  return { x: anchor.x / anchor.w, y: anchor.y / anchor.w };
}

function parcelPose(box, path, t, index, state, scale) {
  const { design, chapter, reduced, phase } = state;
  const { x, y, z } = transferPoint(path, t);
  const toy = design === 'pocket';
  const depth = z / width;
  const floating = reduced || phase === 'offline' ? 0 : Math.sin(clock * 1.8 + index * 1.7);
  const angle = design === 'aurora' ? 12 : toy ? [-7, -12, 8][index] : 0;
  let size = layout.fileWidth * (0.92 + depth * 1.1) * scale;
  if (toy && chapter !== 0) size *= 1.28;
  if (chapter === 2 && phase === 'playing' && !reduced) size *= 1 + Math.sin(clock * 7) * 0.044;
  const yaw = (design === 'aurora' ? -26 : toy ? 21 : -7) + orbitX * 14 + (t - 0.5) * 48;
  const lift = toy ? floating * width * 0.004 : 0;
  box.style.transform = new DOMMatrix()
    .translate(x, y + lift, 0)
    .scale(size / 180)
    .multiply(perspective(600))
    .rotate(0, 0, angle + floating * 2)
    .rotate(0, yaw, 0)
    .rotate(design === 'aurora' ? -10 : 2, 0, 0)
    .translate(-(chapter === 0 && !toy ? 90 : 80), -(chapter === 0 && !toy ? 67 : 80), 0)
    .toString();
  box.style.opacity = scale;
}

export function renderScene(state, scroll, dt) {
  const { design, phase, chapter, reduced, progress } = state;
  if (reduced) {
    orbitX = orbitY = clock = particles = 0;
  } else {
    const response = 1 - Math.exp(-dt * 6);
    orbitX += (pointerX - orbitX) * response;
    orbitY += (pointerY - orbitY) * response;
    clock += dt;
    if (phase !== 'offline' && phase !== 'paused') particles += dt * (phase === 'playing' ? 2 : 1);
  }
  const travel = reduced ? 0 : Math.sin(scroll * Math.PI * 0.75);
  const focus = reduced ? 0 : Math.sin(scroll * Math.PI) ** 2;
  const air = design === 'aurora';
  const a = model(phone, layout.phone, false, air, travel, focus, clock);
  const b = model(laptop, layout.laptop, true, air, travel, -focus, clock);
  const path = { a, b, design, width, height };
  drawLight(ctx, path, particles, state);
  const toy = design === 'pocket';
  const group = toy && chapter === 0;
  const running = phase !== 'idle' && chapter !== 2;
  for (let i = 0; i < (group ? 3 : 1); i++) {
    const resting = group ? [0.305, 0.442, 0.574][i] : 0.49 + Math.sin(clock * 0.64) * 0.019;
    const u = group ? clamp(progress * 1.32 - (2 - i) * 0.16) : progress;
    const position = running && !reduced ? smooth(u) : resting;
    const scale = running && !reduced ? smooth(u * 6) * smooth((1 - u) * 6) : 1;
    parcelPose(parcels[i], path, chapter === 1 ? 1 - position : position, i, state, scale);
  }
}
