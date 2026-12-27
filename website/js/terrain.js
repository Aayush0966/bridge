import { lerp, smooth } from './geometry.js';

function hash(x, z) {
  let v = Math.imul(374761393, x) + Math.imul(668265263, z);
  v = Math.imul(v ^ (v >>> 13), 1274126177);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}
function noise(x, z) {
  const i = Math.floor(x),
    j = Math.floor(z);
  const u = smooth(x - i),
    v = smooth(z - j);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
export function altitude(x, z) {
  const dx = x - 0.31;
  const crest = Math.max(0, 1 - Math.hypot(dx * 0.97, (z - 0.38) * 1.83));
  let ridges = 0,
    amp = 0.23,
    scale = 4;
  for (let i = 0; i < 6; i++) {
    const n = noise(x * scale + 1.23, z * scale + 5.13);
    ridges += amp * (1 - Math.abs(n * 2 - 1));
    scale *= 2.08;
    amp *= 0.55;
  }
  return Math.pow(crest, 2) * 0.88 + (0.43 + crest * 1.45) * ridges + 0.14 * Math.sin(x * 5 + z * 8) ** 2;
}
const grids = new Map();
function grid(lowDetail) {
  if (grids.has(lowDetail)) return grids.get(lowDetail);
  const rows = lowDetail ? 46 : 65;
  const cols = lowDetail ? 96 : 148;
  const heights = new Float32Array(rows * cols);
  const shade = new Float32Array(heights.length);
  const brightnessSeed = new Float32Array(heights.length);
  const dx = new Float32Array(cols), z = new Float32Array(rows);
  const xs = new Float32Array(cols), ys = new Float32Array(cols), brightness = new Float32Array(cols);
  for (let i = 0; i < cols; i++) dx[i] = (i / (cols - 1)) * 3.3 - 1.96;
  for (let j = 0; j < rows; j++) {
    z[j] = j / (rows - 1);
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      heights[k] = altitude(dx[i] + 0.31, z[j]);
      shade[k] = i ? Math.max(-0.65, Math.min(0.75, (heights[k] - heights[k - 1]) * 8)) : 0;
      brightnessSeed[k] = hash(i, j);
    }
  }
  const value = { rows, cols, heights, shade, brightnessSeed, dx, z, xs, ys, brightness };
  grids.set(lowDetail, value);
  return value;
}
export function drawTerrain(ctx, f, view, s) {
  const { width: w, height: h, time, x: mx, y: my, mobile } = f;
  const { rows, cols, heights, shade, brightnessSeed, dx, z: zValues, xs, ys, brightness } = grid(Boolean(f.lowDetail));
  const enter = 1 - view.incoming,
    leaving = view.outgoing;
  const point = mobile ? 0.52 : 0.674,
    horizon = mobile ? 0.727 : 0.59;
  const angle = 0.05 * Math.sin(time * 0.19) + mx * 0.115 + enter * 0.56 - leaving * 0.38;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const surge = 1 + 0.68 * enter + 0.52 * leaving;
  const spread = mobile ? 0.61 : 0.5;
  const height = mobile ? 0.173 : 0.272;
  const reveal = s.progress;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  // Stars stream toward the camera while descending through the ring.
  for (let i = 0; i < (f.lowDetail ? 90 : 160); i++) {
    const t = (hash(i, 0) + 0.013 * time) % 1;
    const px = w * (point + (hash(i, 2) - point) * (1 + enter * 3));
    const py = h * (hash(i, 3) * 0.66 - 0.1 + t * 0.088);
    ctx.globalAlpha = 0.2 + t * 0.46;
    ctx.fillStyle = i % 3 ? '#c5c0ff' : '#ffc493';
    ctx.fillRect(px, py, t * 1.6 + 0.2, 1 + t * enter * 11);
  }
  ctx.globalAlpha = 1;
  const grad = ctx.createLinearGradient(0, h * 0.23, 0, h * 0.95);
  grad.addColorStop(0, '#ffc696');
  grad.addColorStop(0.29, '#ff876e');
  grad.addColorStop(0.5, '#b287fa');
  grad.addColorStop(0.73, '#4953c4');
  grad.addColorStop(1, '#29205b');
  ctx.strokeStyle = grad;
  ctx.lineWidth = mobile ? 0.64 : 0.82;
  // Draw from the far ridge forward, occluding the rows behind each crest.
  for (let j = 0; j < rows; j++) {
    const z = zValues[j];
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i,
        dxValue = dx[i],
        dz = z - 0.38;
      const depth = dz * cos + dxValue * sin * 0.5,
        side = dxValue * cos - dz * sin;
      const p = 1 / (1 - depth * 0.58);
      const restored = smooth((reveal - 0.45 - (i / cols - 0.6) * 0.52) * 4);
      const scale = 0.84 + 0.16 * restored;
      xs[i] = w * (point + side * spread * p * surge);
      ys[i] =
        h *
        (horizon +
          (depth * 0.44 - (heights[k] * scale - 0.09) * height) * p * surge +
          my * 0.05 -
          0.16 * enter +
          0.26 * leaving);
      brightness[i] = heights[k] + shade[k] * 0.62 + restored * 0.17;
    }
    ctx.beginPath();
    ctx.moveTo(xs[0], h + 4);
    for (let i = 0; i < cols; i++) ctx.lineTo(xs[i], ys[i]);
    ctx.lineTo(xs[cols - 1], h + 4);
    ctx.closePath();
    ctx.fillStyle = 'rgba(11,10,38,.59)';
    ctx.fill();
    ctx.globalAlpha = 0.45;
    ctx.stroke();
    for (let i = 0; i < cols; i++) {
      const x = xs[i],
        y = ys[i];
      if (x < -5 || x > w + 5 || y > h) continue;
      const intensity = brightness[i],
        bright = brightnessSeed[j * cols + i];
      const wave = Math.exp(-Math.abs(x / w - reveal) * 55);
      const size = Math.max(
        0.55,
        (f.lowDetail ? 1.24 : 1.38) * (0.65 + bright * 0.85 + intensity * 0.6 + wave * 1.17),
      );
      ctx.globalAlpha = Math.min(1, Math.max(0.25, 0.45 + intensity * 0.44 + bright * 0.27));
      ctx.fillStyle =
        wave > 0.33
          ? '#fffbe0'
          : intensity > 1.08
            ? '#fff4c7'
            : intensity > 0.8
              ? '#ffb394'
              : intensity > 0.53
                ? '#f898cf'
                : intensity > 0.29
                  ? '#b292ff'
                  : '#6b68d6';
      ctx.fillRect(x, y, size, size);
      if (bright > 0.961 && z < 0.58) {
        const p = (bright * 100 + time * 0.12) % 1;
        ctx.globalAlpha = (1 - p) * 0.94;
        ctx.fillRect(x + p * 34, y - p * p * h * 0.21, size * 0.8, size * 0.8);
      }
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
