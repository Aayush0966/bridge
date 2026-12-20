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
function orbits(ctx, point, time, unit, s) {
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
    ctx.globalAlpha = 0.44 - i * 0.059;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, tau);
    ctx.stroke();
    const t = time * (0.46 + i * 0.047) + i * 2.2;
    ctx.fillStyle = ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 12;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(Math.cos(t) * rx, Math.sin(t) * ry, Math.max(2, unit * 0.002), 0, tau);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

function soundWave(ctx, path, s, time, bins) {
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
    ctx.globalAlpha = 0.45 + peak * 0.55;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.92);
    ctx.lineTo(Math.cos(a) * (r + len), Math.sin(a) * (r + len) * 0.92);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderLight(back, front, path, s, time, bins, amount) {
  const { width, height, id, unit, a, b } = path;
  back.clearRect(0, 0, width, height);
  front.clearRect(0, 0, width, height);
  if (!amount) return;
  front.canvas.style.opacity = back.canvas.style.opacity = amount;
  if (id === 'pair') orbits(back, { x: b.x + unit * 0.068, y: b.y + unit * 0.04 }, time, unit, s);
  else if (id === 'music') soundWave(back, path, s, time, bins);
  else if (id === 'edit') {
    if (s.phase === 'active') {
      const end = { x: b.x + (s.warmth / 100 - 0.5) * unit * 0.27, y: b.y };
      back.setLineDash([2, 5]);
      stroke(back, [a, end], 2, '#91ffda', 0.62);
      back.setLineDash([]);
    }
  } else stream(front, path, s, time);
}
