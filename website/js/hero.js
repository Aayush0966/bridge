import { mountDevices, icon } from './devices.js';
import { heroPose, transferPoint, smooth } from './geometry.js';
import { stream } from './light.js';
const el = (s) => document.querySelector(s);
mountDevices();
const phone = el('.phone'),
  laptop = el('.laptop'),
  cargo = el('.cargo'),
  hero = el('.opening'),
  copy = el('.copy');
const ctx = el('.light').getContext('2d');
el('.phone .display').innerHTML =
  `<div class="thumbnail"></div><div class="sheet"><strong>Share</strong><div>${icon('arch')}Bridge<b>›</b></div></div>`;
el('.laptop .display').innerHTML =
  '<div class="viewer"><span>summit.jpg</span><div class="thumbnail"></div></div>';
export function resizeHero(frame) {
  const bottom = el('footer').offsetTop - 4;
  const top = copy.offsetTop + copy.offsetHeight + 30;
  return heroPose({ ...frame, top, bottom });
}
function perspective(distance) {
  const matrix = new DOMMatrix();
  matrix.m34 = -1 / distance;
  return matrix;
}
function model(element, pose, isLaptop, frame, dolly) {
  const { width, height, time, x: mx, y: my } = frame;
  const [x, y, size, rx, ry, rz] = pose;
  const float = frame.reduced ? 0 : Math.sin(time * 0.75 + (isLaptop ? 1.8 : 0));
  const scale = 1 + 1.35 * dolly;
  let matrix = new DOMMatrix()
    .translate(
      width * 0.5 + (x - width * 0.5) * scale,
      height * 0.5 + (y - height * 0.5) * scale + float * size * 0.019,
    )
    .scale((size * scale) / (isLaptop ? 720 : 300))
    .multiply(perspective(isLaptop ? 2250 : 1550))
    .rotate(0, 0, rz + float + (isLaptop ? 8 : -14) * dolly);
  const pitch = rx - my * 5,
    orbit = ry + mx * 8 + (isLaptop ? -22 : 24) * dolly;
  matrix = isLaptop
    ? matrix.rotate(pitch, 0, 0).rotate(0, orbit, 0)
    : matrix.rotate(0, orbit, 0).rotate(pitch, 0, 0);
  element.style.transform = matrix.toString();
  const anchor = isLaptop
    ? matrix.rotate(24, 0, 0).transformPoint(new DOMPoint(135, -215, 0))
    : matrix.transformPoint(new DOMPoint(36, -37, 0));
  return { x: anchor.x / anchor.w, y: anchor.y / anchor.w };
}
export function drawHero(frame, view, s, pose) {
  const { time, width, height, reduced } = frame;
  const { progress, phase } = s;
  const a = model(phone, pose.phone, false, frame, view.outgoing);
  const b = model(laptop, pose.laptop, true, frame, view.outgoing);
  const path = { a, b, unit: pose.unit };
  copy.style.opacity = view.text;
  copy.style.transform = `translateY(${-48 * (1 - view.text)}px)`;
  ctx.clearRect(0, 0, width, height);
  stream(ctx, path, phase === 'paused' ? progress * 3 : time, frame.lowDetail);
  const t = phase === 'idle' || reduced ? 0.488 + 0.02 * Math.sin(time * 0.61) : smooth(progress);
  const p = transferPoint(path, t);
  const scale =
    phase === 'done'
      ? 0
      : phase !== 'idle' && !reduced
        ? smooth(progress * 6) * smooth((1 - progress) * 6)
        : 1;
  const size = pose.unit * 0.123 * (frame.mobile ? 1.42 : 1);
  cargo.style.transform = new DOMMatrix()
    .translate(p.x, p.y)
    .scale(((Math.max(0.0001, scale) * size) / 180) * (0.91 + p.z / path.unit) * (1 + view.outgoing * 1.7))
    .multiply(perspective(750))
    .rotate(0, 0, 12 + Math.sin(time * 1.7) * 2)
    .rotate(-10, -25 + frame.x * 14 + (t - 0.5) * 38, 0)
    .translate(-90, -67)
    .toString();
  cargo.style.opacity = scale * view.text;
}
