import { transferPoint, smooth } from './geometry.js';
import { cameraAt, exposure, ramp } from './camera.js';
import { chapters } from './demo.js';
import { mountDevices } from './devices.js';
import { renderLight } from './light.js';

const el = (s) => document.querySelector(s);
const world = el('.world'),
  back = el('.ambient').getContext('2d'),
  front = el('.light').getContext('2d');
const phone = el('.phone'),
  laptop = el('.laptop'),
  cargo = el('.cargo');
const narrow = matchMedia('(max-aspect-ratio:11/10)');
let frame,
  targetX = 0,
  targetY = 0,
  orbitX = 0,
  orbitY = 0,
  clock = 0,
  particles = 0,
  spin = 0;

mountDevices();
const lid = el('.lid'),
  copy = el('.copy'),
  horizon = el('.horizon');
const displays = [...world.querySelectorAll('.display')];
const highlights = [...world.querySelectorAll('.sheen')];
// Each backdrop is a static gradient. Crossfading layers avoids repainting
// full-screen gradients on every wheel event.
const skies = chapters.map(({ id }, i) => {
  const node = i ? document.createElement('div') : el('.atmosphere');
  node.className = 'atmosphere';
  node.dataset.sky = id;
  if (i) {
    node.style.opacity = 0;
    horizon.before(node);
  }
  return node;
});
const offline = document.createElement('div');
offline.className = 'atmosphere';
offline.dataset.sky = 'offline';
horizon.before(offline);
let previousPosition = -1;
const skiesOnGlass = [
  'var(--screen)',
  'linear-gradient(163deg,#086cd454,#01053824),var(--screen)',
  'url(assets/trail.webp)',
  'url(assets/sleeve-0.webp)',
  'url(assets/summit.webp)',
];
function direct(position, camera, light) {
  if (previousPosition === position) return;
  if (previousPosition < 0 || Math.floor(previousPosition) !== Math.floor(position))
    world.style.setProperty('--vista', skiesOnGlass[camera.section]);
  previousPosition = position;
  const { travel, section, fraction } = camera;
  const { screen, offset } = light;
  const blend = ramp(fraction, 0.07, 0.93);
  skies.forEach((node, index) => {
    const alpha = index === section ? 1 - blend : index === section + 1 ? blend : 0;
    node.style.opacity = alpha;
  });
  const trail = 1 - ramp(Math.abs(position - 3), 0.035, 0.9);
  horizon.style.opacity = trail * 0.69;
  horizon.style.transform = 'scale(' + (1 + 0.1 * (1 - trail)) + ')';
  copy.style.opacity = light.copy;
  const side = document.documentElement.dataset.side;
  const x = frame.mobile || side === 'top' ? 0 : (side === 'left' ? -1 : 1) * 38 * (1 - light.copy);
  copy.style.transform = 'translate3d(' + x + 'px,' + -Math.sign(offset) * 28 * (1 - light.copy) + 'px,0)';
  const inTransit = light.copy < 0.35;
  document.documentElement.toggleAttribute('data-transit', inTransit);
  if (copy.inert !== inTransit) copy.inert = inTransit;
  el('.progress button').style.setProperty('--cursor', (position * 100) / 0.76 + '%');
  displays.forEach((display, i) => {
    display.style.opacity = screen;
    display.style.transform =
      'translateY(' + -offset * (1 - screen) * 36 + 'px) scale(' + (1 - 0.055 * (1 - screen)) + ')';
    const sheen = highlights[i];
    sheen.style.opacity = travel * 0.9;
    const sweep = (fraction - 0.5) * 202 * ((section + i) % 2 ? 1 : -1);
    sheen.style.transform = 'translateX(' + sweep + '%)';
  });
  lid.style.transform = 'rotateX(' + camera.lid + 'deg)';
}
window.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'touch') {
    targetX = e.clientX / frame.width - 0.5;
    targetY = e.clientY / frame.height - 0.5;
  }
});
document.documentElement.addEventListener('pointerleave', () => {
  targetX = targetY = 0;
});

export function resizeScene() {
  const width = world.clientWidth,
    height = world.clientHeight;
  previousPosition = -1;
  const top = copy.offsetTop + copy.offsetHeight + 30;
  const bottom = el('footer').getBoundingClientRect().top - 4;
  frame = { width, height, top, bottom, mobile: narrow.matches };
  const dpr = Math.min(devicePixelRatio, 1.6, 2100 / width, 1980 / height);
  for (const ctx of [back, front]) {
    const w = Math.round(width * dpr),
      h = Math.round(height * dpr);
    if (ctx.canvas.width !== w || ctx.canvas.height !== h) {
      ctx.canvas.width = w;
      ctx.canvas.height = h;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }
}
function perspective(distance) {
  const m = new DOMMatrix();
  m.m34 = -1 / distance;
  return m;
}

// Project each light source from the same matrix as the model. This keeps
// the beam attached to the glass without a layout read on every frame.
function model(element, pose, isLaptop, hinge, s) {
  const [x, y, size, rx, ry, rz] = pose,
    still = s.id === 'edit' && s.phase === 'active';
  const float = still || s.reduced ? 0 : Math.sin(clock * 0.75 + (isLaptop ? 1.8 : 0));
  const orbit = still ? 0 : orbitX * 8;
  let matrix = new DOMMatrix()
    .translate(x, y + float * size * 0.019)
    .scale(size / (isLaptop ? 720 : 300))
    .multiply(perspective(isLaptop ? 2250 : 1550))
    .rotate(0, 0, rz + float);
  const pitch = rx - (still ? 0 : orbitY * 5);
  if (isLaptop) matrix = matrix.rotate(pitch, 0, 0).rotate(0, ry + orbit, 0);
  else matrix = matrix.rotate(0, ry + orbit, 0).rotate(pitch, 0, 0);
  element.style.transform = matrix.toString();
  const anchor = isLaptop
    ? matrix
        .rotate(hinge, 0, 0)
        .transformPoint(new DOMPoint(s.id === 'drop' ? 135 : s.id === 'pair' ? -143 : 0, -215, 0))
    : matrix.transformPoint(new DOMPoint(36, s.id === 'drop' ? -37 : 0, 0));
  return { x: anchor.x / anchor.w, y: anchor.y / anchor.w };
}
function object(path, s, fade) {
  const { id, progress, phase, reduced } = s;
  if (!fade || id === 'pair' || id === 'edit') {
    cargo.hidden = true;
    return;
  }
  cargo.hidden = false;
  const { unit, record } = path;
  if (id === 'music') {
    cargo.style.opacity = fade;
    cargo.style.transform = new DOMMatrix()
      .translate(record[0], record[1])
      .scale((record[2] / 320) * (0.78 + 0.22 * fade))
      .multiply(perspective(1250))
      .rotate(-9, -17, 4 + orbitX * 7)
      .translate(-160, -160)
      .toString();
    cargo.firstElementChild.style.transform = `rotate(${spin}deg)`;
    return;
  }
  const running = phase !== 'idle';
  const t = running ? (reduced ? 0.5 : smooth(progress)) : 0.488 + Math.sin(clock * 0.61) * 0.02;
  const p = transferPoint(path, id === 'drop' ? t : 1 - t);
  const scale =
    phase === 'done' ? 0 : running && !reduced ? smooth(progress * 6) * smooth((1 - progress) * 6) : 1;
  const float = reduced || phase === 'offline' ? 0 : Math.sin(clock * 1.7);
  let size = unit * { drop: 0.123, read: 0.114, resume: 0.073 }[id] * (frame.mobile ? 1.42 : 1);
  const [cx, cy] = id === 'resume' ? [65, 65] : id === 'read' ? [127, 167] : [90, 67];
  const yaw =
    id === 'resume' ? -31 + float * 9 + progress * 360 * (reduced ? 0 : 1) : id === 'read' ? 25 : -25;
  cargo.style.transform = new DOMMatrix()
    .translate(p.x, p.y)
    .scale(((Math.max(0.001, scale) * size * (0.69 + 0.31 * fade)) / (cx * 2)) * (0.91 + p.z / unit))
    .multiply(perspective(750))
    .rotate(0, 0, (id === 'drop' ? 12 : -6) + float * 2)
    .rotate(id === 'resume' ? -21 : -10, yaw + orbitX * 14 + (t - 0.5) * 38, 0)
    .translate(-cx, -cy)
    .toString();
  cargo.style.opacity = fade * scale;
}
export function renderScene(s, position, dt, bins, flight) {
  if (s.reduced) {
    orbitX = orbitY = clock = particles = spin = 0;
    position = s.chapter;
  } else {
    const response = 1 - Math.exp(-dt * 6);
    orbitX += (targetX - orbitX) * response;
    orbitY += (targetY - orbitY) * response;
    clock += dt;
    if (s.phase !== 'offline' && s.phase !== 'paused') particles += dt * (s.phase === 'playing' ? 2 : 1);
    if (s.id === 'music' && s.phase === 'playing') spin += dt * 78;
  }

  const camera = cameraAt(position, frame),
    light = exposure(position, flight);
  direct(position, camera, light);
  const a = model(phone, camera.phone, false, camera.lid, s);
  const b = model(laptop, camera.laptop, true, camera.lid, s);
  const path = { ...frame, ...camera, a, b, id: s.id };
  renderLight(back, front, path, s, particles, s.reduced ? null : bins, light.details);
  object(path, s, light.details);
}
