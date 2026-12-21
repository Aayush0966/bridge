const tau = 2 * Math.PI;
// Sweep a bundle of elliptical helices through a perspective projection.
// Each strand winds around the torus, changing both its radius and depth.
export function ringPoint(u, v, a, b) {
  const out = [0, 0, 0];
  projectRing(u, v, Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), out);
  return out;
}
// Use precomputed projection coefficients and a reusable point buffer in loops.
function projectRing(u, v, ca, sa, cb, sb, out) {
  const radius = 1 + 0.124 * Math.cos(v);
  const x = radius * Math.cos(u), y = radius * Math.sin(u), z = 0.182 * Math.sin(v);
  const pitchY = y * ca - z * sa, pitchZ = z * ca + y * sa;
  const qx = x * cb + pitchZ * sb, qz = pitchZ * cb - x * sb;
  const scale = 3.85 / (3.85 - qz);
  out[0] = qx * scale;
  out[1] = pitchY * scale;
  out[2] = qz;
}
const hues = ['#2ef7dc', '#3971ff', '#826cff', '#74f6ff', '#a5fffb', '#79ffcc'];
function spectrum(ctx, r, ready) {
  const g = ctx.createLinearGradient(-r, r * 0.7, r, -r * 0.7);
  hues.forEach((c, i) =>
    g.addColorStop(
      i / 5,
      ready ? ['#1acbff', '#2be8a2', '#9dffc6', '#b4ffe0', '#59fce1', '#48ccff'][i] : c,
    ),
  );
  return g;
}
function corona(ctx, r, rotation, alpha) {
  ctx.save();
  ctx.rotate(rotation);
  ctx.strokeStyle = '#b3f7ff';
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  for (let i = 0; i < 180; i++) {
    const a = (i * tau) / 180,
      d = r * (i % 15 === 0 ? 1.032 : i % 5 === 0 ? 1.017 : 1.009);
    ctx.moveTo(r * Math.cos(a), r * Math.sin(a));
    ctx.lineTo(d * Math.cos(a), d * Math.sin(a));
  }
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}
export function drawPortal(ctx, f, view, s) {
  const { width: w, height: h, time, x, y, mobile } = f;
  const leave = view.outgoing,
    enter = 1 - view.incoming;
  const scan = !f.reduced && s.phase === 'scanning' ? s.progress : 0,
    ready = s.phase === 'done';
  const r =
    Math.min(w * (mobile ? 0.396 : 0.295), h * (mobile ? 0.227 : 0.365)) *
    (1 + 3.7 * leave - 0.58 * enter);
  const cx = w * (0.5 + enter * (mobile ? 0.01 : 0.14)),
    cy = h * (0.5 + enter * (mobile ? 0.15 : -0.08));
  const a =
    0.18 +
    0.13 * Math.sin(time * 0.49) +
    0.32 * y +
    enter * 1.12 +
    leave * 0.33 +
    Math.sin(scan * Math.PI) * 0.42;
  const b = 0.13 + 0.16 * Math.cos(time * 0.4) + 0.3 * x - enter * 0.73 - 0.29 * leave;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(cx, cy);
  const gradient = spectrum(ctx, r, ready);
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.67);
  ['#06111b00', '#103c6911', '#1d758571', '#1148ec29', '#08152700'].forEach((c, i) =>
    halo.addColorStop([0, 0.33, 0.59, 0.72, 1][i], c),
  );
  ctx.fillStyle = halo;
  ctx.fillRect(-w, -h, 2 * w, 2 * h);
  corona(ctx, r * 1.256, time * 0.045, 0.42);
  corona(ctx, r * 0.764, -time * 0.055, 0.29);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round';
  // Reduce strand count on narrower displays while preserving the silhouette.
  const count = f.lowDetail ? 23 : 36;
  const segments = f.lowDetail ? 64 : 96;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  const point = [0, 0, 0];
  const project = (u, v) => projectRing(u, v, ca, sa, cb, sb, point);
  ctx.strokeStyle = gradient;
  for (let strand = 0; strand < count; strand++) {
    const p = strand / count;
    ctx.beginPath();
    for (let i = 0; i <= segments; i++) {
      const u = (i * tau) / segments;
      const v =
        tau * p +
        time * 0.48 +
        3 * u +
        Math.sin(u * 4 - time * 0.47) * 1.64 +
        p * 0.92 * Math.sin(6 * u + time * 0.3);
      project(u, v);
      ctx.lineTo(point[0] * r, point[1] * r);
    }
    ctx.globalAlpha = strand % 8 === 0 ? 0.43 : strand % 4 === 0 ? 0.26 : 0.148;
    ctx.lineWidth = (strand % 9 === 0 ? 2.3 : 0.88) * Math.max(0.73, r / 370);
    ctx.stroke();
  }
  for (let i = 0; i < (f.lowDetail ? 190 : 360); i++) {
    const phase = i * 2.39996 + time * 0.11;
    project(phase, i * 13.93 + time * 0.44);
    const [px, py, z] = point;
    const k = 1 + 0.24 * Math.pow(Math.sin(i * 25.081), 9);
    const size = Math.max(0.46, r * (0.0028 + 0.0019 * z) * (i % 15 === 0 ? 2.15 : 1));
    ctx.globalAlpha = 0.56 + 0.4 * Math.sin(i * 7.5 + time * 1.3);
    ctx.fillStyle = i % 5 === 0 ? '#caffff' : gradient;
    ctx.fillRect(px * r * k, py * r * k, size, size);
  }
  // Moving needles pinpoint the ends of the handshake.
  for (let i = 0; i < 2; i++) {
    const phi = (i ? Math.PI : 0) + (ready ? 0.3 : 0.7) * Math.sin(time * 0.47) + scan * tau;
    project(phi, time * 0.48 + phi * 3);
    const [px, py] = point;
    const x0 = r * px,
      y0 = r * py;
    const flare = ctx.createRadialGradient(x0, y0, 0, x0, y0, r * 0.21);
    flare.addColorStop(0, '#edffff');
    flare.addColorStop(0.09, '#99fff8');
    flare.addColorStop(0.34, i ? '#6d5cff99' : '#0de1ff93');
    flare.addColorStop(1, '#09dafa00');
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = flare;
    ctx.fillRect(x0 - r * 0.21, y0 - r * 0.21, r * 0.42, r * 0.42);
  }
  ctx.restore();
}
