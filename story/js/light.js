import { transferPoint } from './geometry.js';

const tau = Math.PI * 2;
const colors = {
  aurora: ['#c9a7ff', '#8851ff', '#0bf1fe', '#68ffe6', '#04caff', '#ae71ff', '#6bffee'],
  glow: ['#fff0cc', '#ff9733', '#ffedb1', '#fffdea', '#ffa336', '#fff1bb'],
  pocket: ['#ffe183', '#ff7616', '#ffcf6a'],
};

function gradient(ctx, path, offline) {
  const g = ctx.createLinearGradient(path.a.x, 0, path.b.x, 0);
  const stops = offline ? ['#ff975c', '#ffc675', '#ff704d'] : colors[path.design];
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

function stroke(ctx, points, width, color, alpha) {
  ctx.beginPath();
  for (const { x, y } of points) ctx.lineTo(x, y);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

// Many fine strands share one curve. The broad, translucent strokes supply
// the glow without a full-viewport blur pass on each frame.
function ribbon(ctx, path, time, state, points) {
  const { design, width } = path;
  const dark = design === 'aurora';
  const offline = state.phase === 'offline';
  const g = gradient(ctx, path, offline);
  const spread = width * (dark ? 0.043 : 0.004);
  const beat = state.chapter === 2 && state.phase === 'playing';
  if (offline) ctx.setLineDash([width * 0.009, width * 0.008]);
  for (let i = 12; i > 0; i--)
    stroke(ctx, points, spread * i * 0.32, g, (13 - i) * (dark ? 0.0036 : 0.007));
  const lines = dark ? 36 : 5;
  for (let n = 0; n < lines; n++) {
    const k = n / (lines - 1) - 0.5;
    const strand = points.map((p, i) => {
      const t = i / (points.length - 1),
        envelope = Math.sin(t * Math.PI);
      const wave =
        k * 1.75 * Math.cos(t * 6 + time * 0.55) +
        Math.sin(t * 11 + time * 0.8 + n * 0.26) * 0.68 +
        Math.sin(n * 3.43 + t * 8 + time) * 0.18;
      const pulse = beat ? Math.sin(t * 40 - time * 6) * Math.cos(55 * t + time * 7) * width * 0.045 : 0;
      return { x: p.x, y: p.y + envelope * (wave * spread + pulse) };
    });
    stroke(
      ctx,
      strand,
      Math.max(0.55, width * (n % 7 === 0 ? 0.0025 : 0.00115)),
      n % 9 === 0 ? '#fffbe5' : g,
      dark ? 0.78 : 0.86,
    );
  }
  ctx.setLineDash([]);
  stroke(
    ctx,
    points,
    Math.max(0.78, width * 0.0018),
    offline ? '#ffbc68' : '#fffbdc',
    offline ? 0.12 : 0.86,
  );
}

function sparks(ctx, path, time, state, points) {
  const { width, design } = path;
  const dark = design === 'aurora',
    toy = design === 'pocket';
  const direction = state.chapter === 1 ? -1 : 1;
  const speed = 0.085;
  const count = toy ? 24 : dark ? 265 : 126;
  for (let i = 0; i < count; i++) {
    const u = (i * 0.618034 + direction * time * speed + 1000) % 1;
    const p = points[Math.floor(u * (points.length - 1))];
    const fade = Math.sin(u * Math.PI);
    const offset = (0.16 + Math.sin(i * 333) * 0.94) * Math.cos(i * 3.77 + time * 0.36);
    const y = p.y + offset * width * (dark ? 0.097 : 0.047) * fade;
    ctx.globalAlpha = (0.55 + 0.43 * Math.sin(time * 2 + i)) * fade;
    ctx.fillStyle = i % 3 === 0 ? (dark ? '#61efff' : '#ffde7b') : '#fff9d9';
    const r = Math.max(0.55, (i % 9 === 0 ? 0.0017 : 0.00083) * width);
    ctx.beginPath();
    ctx.arc(p.x, y, r, 0, tau);
    ctx.fill();
  }
}

function water(ctx, width, height, time) {
  ctx.fillStyle = '#ffeb9c';
  for (let i = 0; i < 55; i++) {
    const x =
      width * (0.465 + Math.sin(i * 13) * (0.009 + 0.015 * (i / 55)) + 0.006 * Math.sin(i * 4.2 + time));
    const y = height * (0.675 + i / 230 + 0.0015 * Math.sin(i + time * 2));
    ctx.globalAlpha = 0.18 + 0.17 * Math.cos(i * 3 + time * 2);
    ctx.fillRect(x, y, width * (0.003 + 0.012 * Math.sin(i * 6.215)), height * 0.0016);
  }
}

export function drawLight(ctx, path, time, state) {
  const { width, height, design } = path;
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const points = Array.from({ length: 81 }, (_, i) => transferPoint(path, i / 80));
  if (design === 'glow') water(ctx, width, height, time);
  if (design !== 'pocket') {
    ctx.globalCompositeOperation = 'source-over';
    ribbon(ctx, path, time, state, points);
  }
  if (state.phase !== 'offline' && (design !== 'pocket' || state.phase === 'playing'))
    sparks(ctx, path, time, state, points);
  ctx.restore();
}
