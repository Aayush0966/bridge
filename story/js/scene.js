import { composition, interpolate, transferPoint, smooth } from './geometry.js';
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
  const copy = el('.copy');
  const top = copy.offsetTop + copy.offsetHeight + 30;
  const bottom = el('footer').getBoundingClientRect().top - 4;
  frame = { width, height, top, bottom, mobile: narrow.matches };
  const dpr = Math.min(devicePixelRatio, 1.75, 2250 / width);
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
function model(element, pose, isLaptop, travel, s) {
  const [x, y, size, rx, ry, rz] = pose,
    still = s.id === 'edit' && s.phase === 'active';
  const float = still || s.reduced ? 0 : Math.sin(clock * 0.75 + (isLaptop ? 1.8 : 0));
  const orbit = still ? 0 : orbitX * 9 + travel * (isLaptop ? 12 : -10);
  let matrix = new DOMMatrix()
    .translate(x, y + float * size * 0.019)
    .scale(size / (isLaptop ? 720 : 300))
    .multiply(perspective(isLaptop ? 2250 : 1550))
    .rotate(0, 0, rz + float + travel * (isLaptop ? 4 : -6));
  const pitch = rx - (still ? 0 : orbitY * 5);
  if (isLaptop) matrix = matrix.rotate(pitch, 0, 0).rotate(0, ry + orbit, 0);
  else matrix = matrix.rotate(0, ry + orbit, 0).rotate(pitch, 0, 0);
  element.style.transform = matrix.toString();
  const anchor = isLaptop
    ? matrix
        .rotate(24, 0, 0)
        .transformPoint(new DOMPoint(s.id === 'drop' ? 135 : s.id === 'pair' ? -143 : 0, -215, 0))
    : matrix.transformPoint(new DOMPoint(36, s.id === 'drop' ? -37 : 0, 0));
  return { x: anchor.x / anchor.w, y: anchor.y / anchor.w };
}
function object(path, s, fade) {
  const { id, progress, phase, reduced } = s;
  if (id === 'pair' || id === 'edit') {
    cargo.hidden = true;
    return;
  }
  cargo.hidden = false;
  const { unit, record } = path;
  if (id === 'music') {
    cargo.style.opacity = fade;
    cargo.style.transform = new DOMMatrix()
      .translate(record[0], record[1])
      .scale(record[2] / 320)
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
    .scale(((Math.max(0.001, scale) * size) / (cx * 2)) * (0.91 + p.z / unit))
    .multiply(perspective(750))
    .rotate(0, 0, (id === 'drop' ? 12 : -6) + float * 2)
    .rotate(id === 'resume' ? -21 : -10, yaw + orbitX * 14 + (t - 0.5) * 38, 0)
    .translate(-cx, -cy)
    .toString();
  cargo.style.opacity = fade * scale;
}
export function renderScene(s, position, dt, bins) {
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
  const i = Math.floor(position),
    next = Math.ceil(position),
    mix = smooth(position - i);
  const from = composition(i, frame),
    to = composition(next, frame);
  const travel = Math.sin(Math.PI * mix);
  const p = interpolate(from.phone, to.phone, mix),
    l = interpolate(from.laptop, to.laptop, mix);
  p[2] *= 1 + 0.11 * travel;
  l[2] *= 1 - 0.14 * travel;
  p[1] += travel * from.unit * 0.036;
  const a = model(phone, p, false, travel, s),
    b = model(laptop, l, true, travel, s);
  const path = {
    ...frame,
    a,
    b,
    unit: from.unit,
    id: s.id,
    record: interpolate(from.record, to.record, mix),
  };
  const fade = 1 - smooth(Math.abs(position - s.chapter) * 2.4);
  renderLight(back, front, path, s, particles, s.reduced ? null : bins, fade);
  object(path, s, fade);
}
