import { transferPoint } from './geometry.js';
function stroke(ctx, points, width, color, alpha) {
  ctx.beginPath();
  for (const p of points) ctx.lineTo(p.x, p.y);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

export function stream(ctx, path, time, lowDetail = false) {
  const { a, b, unit } = path;
  const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  const palette = ['#bd96ff', '#653ffc', '#25dcff', '#63ffe8', '#00b7ff', '#9d73ff', '#6bfffc'];
  palette.forEach((c, i) => g.addColorStop(i / (palette.length - 1), c));
  const spread = unit * 0.029;
  const segments = lowDetail ? 40 : 64;
  const line = Array.from({ length: segments + 1 }, (_, i) => transferPoint(path, i / segments));
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 5; i > 0; i--) stroke(ctx, line, spread * i * 0.72, g, (6 - i) * 0.012);
  const count = lowDetail ? 15 : 25;
  const strand = line.map((p) => ({ x: p.x, y: p.y }));
  for (let n = 0; n < count; n++) {
    const k = n / (count - 1) - 0.5;
    for (let i = 0; i < line.length; i++) {
      const t = i / segments;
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
      0.76,
    );
  }
  {
    const speed = 0.092;
    for (let i = 0; i < (lowDetail ? 76 : 150); i++) {
      const u = (((i * 0.618 + time * speed) % 1) + 1) % 1;
      const { x, y } = line[Math.floor(u * segments)];
      const yOffset = Math.sin(i * 88.3) * Math.cos(time * 0.53 + i * 23) * 0.068;
      ctx.fillStyle = i % 3 === 0 ? palette[2] : '#fff';
      ctx.globalAlpha = (0.53 + 0.42 * Math.sin(i + time * 2)) * Math.sin(u * Math.PI);
      const r = Math.max(0.83, unit * (i % 6 === 0 ? 0.0016 : 0.00096));
      ctx.fillRect(x, y + yOffset * unit, r, r);
    }
  }
  ctx.restore();
}
