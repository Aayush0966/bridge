import { transferPoint } from './geometry.js';
const tau = Math.PI * 2;
const palettes = {
  drop: ['#bd96ff', '#653ffc', '#25dcff', '#63ffe8', '#00b7ff', '#9d73ff', '#6bfffc'],
  read: ['#ffe0c0', '#ffb286', '#ff9c7d', '#ffc1b8'],
  resume: ['#7794ff', '#39d6ff', '#b2deff', '#6fb4ff'],
  offline: ['#ff7f50', '#ffce90', '#ff8256'],
};
function stroke(ctx, points, width, color, alpha) {
  ctx.beginPath();
  for (const p of points) ctx.lineTo(p.x, p.y);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function stream(ctx, path, s, time) {
  const { a, b, id, unit } = path;
  const offline = s.phase === 'offline',
    hero = id === 'drop';
  const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  const palette = palettes[offline ? 'offline' : id];
  palette.forEach((c, i) => g.addColorStop(i / (palette.length - 1), c));
  const spread = unit * (hero ? 0.029 : 0.005);
  const line = Array.from({ length: 85 }, (_, i) => transferPoint(path, i / 84));
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (offline) ctx.setLineDash([unit * 0.006, unit * 0.012]);
  for (let i = 9; i > 0; i--) stroke(ctx, line, spread * i * 0.4, g, (10 - i) * 0.007);
  const count = hero ? 35 : 6;
  const strand = line.map((p) => ({ x: p.x, y: p.y }));
  for (let n = 0; n < count; n++) {
    const k = n / (count - 1) - 0.5;
    for (let i = 0; i < line.length; i++) {
      const t = i / 84;
      const wave =
        k * 1.72 * Math.cos(t * 6 + time * 0.52) +
        0.72 * Math.sin(t * 11 + time * 0.74 + n * 0.26) +
        0.16 * Math.sin(n * 3.43 + t * 8 + time);
      strand[i].y = line[i].y + Math.sin(Math.PI * t) * wave * spread;
    }
    stroke(
      ctx,
      strand,
      Math.max(0.47, unit * (n % 6 === 0 ? 0.00145 : 0.00067)),
      n % 10 === 0 ? '#f8fffa' : g,
      hero ? 0.76 : 0.85,
    );
  }
  if (!offline) {
    const speed = (hero ? 1 : -1) * 0.092;
    for (let i = 0; i < (hero ? 290 : 125); i++) {
      const u = (((i * 0.618 + time * speed) % 1) + 1) % 1;
      const { x, y } = line[Math.floor(u * 84)];
      const yOffset = Math.sin(i * 88.3) * Math.cos(time * 0.53 + i * 23) * (hero ? 0.068 : 0.029);
      ctx.fillStyle = i % 3 === 0 ? palette[2] : '#fff';
      ctx.globalAlpha = (0.53 + 0.42 * Math.sin(i + time * 2)) * Math.sin(u * Math.PI);
      const r = Math.max(0.83, unit * (i % 6 === 0 ? 0.0016 : 0.00096));
      ctx.fillRect(x, y + yOffset * unit, r, r);
    }
  }
  ctx.restore();
}

// Rotate a set of ellipses through space around the two devices.
function orbits(ctx, point, time, unit, s, amount) {
  const paired = s.phase === 'done';
  const r = unit * 0.32;
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(-0.23);
  for (let i = 0; i < 6; i++) {
    const k = 1 + i * 0.124;
    const ry = r * k * (0.42 + 0.16 * Math.sin(time * 0.41 + i * 0.48));
    const rx = r * k;
    ctx.strokeStyle = paired ? '#64ffc2' : '#82daff';
    ctx.globalAlpha = amount * (0.44 - i * 0.059);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, tau);
    ctx.stroke();
    const t = time * (0.46 + i * 0.047) + i * 2.2;
    ctx.fillStyle = ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 12;
    ctx.globalAlpha = 0.9 * amount;
    ctx.beginPath();
    ctx.arc(Math.cos(t) * rx, Math.sin(t) * ry, Math.max(2, unit * 0.002), 0, tau);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

function soundWave(ctx, path, s, time, bins, amount) {
  const { unit, record } = path;
  const [x, y, w] = record;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.23);
  const g = ctx.createLinearGradient(-w, 0, w, 0);
  g.addColorStop(0, '#5ec2ff');
  g.addColorStop(0.48, '#b586ff');
  g.addColorStop(1, '#ffc4b4');
  ctx.strokeStyle = g;
  ctx.lineWidth = Math.max(1, unit * 0.0019);
  ctx.lineCap = 'round';
  for (let i = 0; i < 160; i++) {
    const a = (i * tau) / 160;
    const k = i > 80 ? 160 - i : i;
    const peak = bins ? bins[Math.round(k * 0.64)] / 255 : 0;
    const r = w * 0.56;
    const len = (0.018 + 0.055 * (1 + Math.sin(a * 10 + time)) * 0.5 + peak * 0.25) * w;
    ctx.globalAlpha = amount * (0.45 + peak * 0.55);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.92);
    ctx.lineTo(Math.cos(a) * (r + len), Math.sin(a) * (r + len) * 0.92);
    ctx.stroke();
  }
  ctx.restore();
}

// A moving fold of light behind both models bridges the chapter-specific
// effects. The path is sampled in viewport space so a reversal retraces it.
const tints = [
  ['#5b85ff', '#cb8dff', '#538eff', '#44ffe1'],
  ['#5283e4', '#63e7ff', '#5586ff', '#86ceff'],
  ['#919aff', '#fcaab9', '#e6b2ff', '#ffb679'],
  ['#f78b61', '#ffbd99', '#ef97ff', '#bd9bff'],
  ['#b388ff', '#ffcbac', '#7b96ff', '#59ffed'],
];
function aurora(ctx, path, time, strength) {
  const { width: w, height: h, section, fraction } = path;
  const phase = (section + fraction) * Math.PI * 0.93;
  const stride = Math.min(w, h * 1.65);
  const height = Math.min(stride * 0.215, h * 0.195);
  const cy = h * (0.5 + 0.045 * Math.sin(phase));
  const sweep = ctx.createLinearGradient(0, 0, w, 0);
  sweep.addColorStop(0, '#4995ff00');
  tints[section].forEach((value, index) => sweep.addColorStop(0.15 + index * 0.23, value));
  sweep.addColorStop(1, '#37bfff00');
  const x0 = w * (0.5 + 0.16 * Math.cos(phase));
  ctx.save();
  const halo = ctx.createRadialGradient(x0, cy, 0, x0, cy, stride * 0.56);
  halo.addColorStop(0, '#365cb6');
  halo.addColorStop(0.56, '#27579570');
  halo.addColorStop(1, '#2653b800');
  ctx.globalAlpha = strength * 0.69;
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = sweep;
  ctx.lineJoin = 'round';
  // Build the broad halo and its fine filaments with the same moving center.
  for (let line = -3; line <= 21; line++) {
    const k = line <= 0 ? 0 : (line - 11) / 10;
    ctx.beginPath();
    for (let j = 0; j <= 72; j++) {
      const t = j / 72;
      const fold = t * 6 + phase + 0.12 * Math.sin(time * 0.48);
      const y =
        cy +
        height *
          (Math.sin(fold + k * 0.52) * 0.84 +
            Math.sin(t * 12 + phase * 1.3 + k * 0.64) * 0.31 +
            k * 0.13 * Math.cos(t * 11 + time * 0.26));
      ctx.lineTo(t * w, y);
    }
    ctx.lineWidth =
      line <= 0
        ? stride * (0.028 - line * 0.04)
        : Math.max(0.6, stride * (line % 6 === 0 ? 0.0015 : 0.00064));
    ctx.globalAlpha = strength * (line <= 0 ? 0.053 + line * 0.011 : 0.23 + 0.29 * (1 - Math.abs(k)));
    ctx.stroke();
  }
  for (let n = 0; n < 88; n++) {
    const t = (n * 0.6180339 + fraction * 0.127 + section * 0.127 + time * 0.006) % 1;
    const angle = t * 6 + phase;
    const y =
      cy +
      height *
        (0.84 * Math.sin(angle) + 0.31 * Math.sin(t * 12 + phase * 1.3) + 0.9 * Math.cos(n * 38.23));
    ctx.fillStyle = n % 4 === 0 ? '#72edfe' : '#d9e3ff';
    ctx.globalAlpha = strength * (0.48 + 0.33 * Math.sin(n + time)) * Math.sin(t * Math.PI);
    const size = (n % 5 === 0 ? 1.95 : 1.05) * Math.max(0.7, stride / 1480);
    ctx.fillRect(t * w, y, size, size);
  }
  ctx.restore();
}

export function renderLight(back, front, path, s, time, bins, amount) {
  const { width, height, id, unit, a, b } = path;
  back.clearRect(0, 0, width, height);
  front.clearRect(0, 0, width, height);
  if (path.travel > 0.001) aurora(back, path, time, path.travel * path.travel);
  if (!amount) return;
  front.canvas.style.opacity = amount;

  if (id === 'pair') orbits(back, { x: b.x + unit * 0.068, y: b.y + unit * 0.04 }, time, unit, s, amount);
  else if (id === 'music') soundWave(back, path, s, time, bins, amount);
  else if (id === 'edit') {
    if (s.phase === 'active') {
      const end = { x: b.x + (s.warmth / 100 - 0.5) * unit * 0.27, y: b.y };
      back.setLineDash([2, 5]);
      stroke(back, [a, end], 2, '#91ffda', 0.62 * amount);
      back.setLineDash([]);
    }
  } else stream(front, path, s, time);
}
