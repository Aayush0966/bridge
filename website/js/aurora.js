import { smooth, lerp } from './geometry.js';
const tau = 2 * Math.PI;
const frac = (n) => n - Math.floor(n);
function gradient(ctx, w, colors, start = 0) {
  const g = ctx.createLinearGradient(start, 0, w, 0);
  colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
  return g;
}
function flare(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.05, color);
  g.addColorStop(0.22, color + '45');
  g.addColorStop(1, color + '00');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function dust(ctx, w, h, time, drift = 0, lowDetail = false) {
  ctx.fillStyle = '#acdaff';
  for (let i = 0; i < (lowDetail ? 100 : 210); i++) {
    const x = frac(i * 0.61803399 + 0.009 * Math.sin(i * 52.7) + drift * (i % 7) * 0.003);
    const y = frac(i * 0.39633 + 0.097 * Math.cos(i * 4.21) - time * 0.001 * (i % 5));
    const size = i % 9 === 0 ? 1.85 : 0.94;
    ctx.globalAlpha = 0.39 + 0.29 * Math.cos(time * 0.67 + i * 3.07);
    ctx.fillRect(x * w, y * h, size, size);
  }
  ctx.globalAlpha = 1;
}
export function tabPose(progress, enter, leave) {
  const travel = Math.sin(Math.PI * progress),
    delivered = smooth((progress - 0.35) / 0.56);
  return {
    roll: lerp(-7, 4, delivered) - enter * 16 + leave * 27,
    yaw: lerp(25, -12, delivered) - enter * 57 + leave * 54 + travel * 37,
    scale: (1 - 0.65 * travel ** 2) * (1 - 0.78 * enter + leave * 0.38),
    width: 1 - 0.47 * delivered,
    height: 0.695 + 0.12 * delivered,
    spread: (1 + 0.46 * travel) * (1 - delivered),
  };
}
export function drawTab(ctx, f, view, s, stack) {
  const { width: w, height: h, mobile, time: t, x, y } = f;
  const enter = 1 - view.incoming,
    leave = view.outgoing;
  const p = f.reduced ? Number(s.phase === 'done') : s.progress;
  const pose = tabPose(p, enter, leave);
  const lift = Math.sin(Math.PI * p);
  const nextWidth = pose.width + 'em', nextHeight = pose.height + 'em';
  if (stack.style.width !== nextWidth) stack.style.width = nextWidth;
  if (stack.style.height !== nextHeight) stack.style.height = nextHeight;
  stack.style.transform = `translate3d(${-enter * 68 + leave * 87 + lift * 29}%,${enter * 55 - leave * 46 + Math.sin(0.82 * t) * 1.55}%,0) rotateZ(${pose.roll + x * 4}deg) rotateY(${pose.yaw + x * 12}deg) rotateX(${7 - y * 9}deg) scale(${pose.scale})`;
  for (let i = 0; i < 3; i++) {
    const distance = (3 - i) * pose.spread;
    const pane = stack.children[i];
    pane.style.transform = `translate3d(${-distance * 5}%,${-distance * 3}%,${-distance * 0.083}em) rotateZ(${distance * (-2 + Math.sin(t * 0.64) * 0.94)}deg)`;
    pane.style.opacity = pose.spread * (0.35 + i * 0.16);
  }
  const cx = w * (mobile ? 0.51 : 0.32),
    cy = h * (mobile ? 0.32 : 0.5),
    unit = Math.min(w * (mobile ? 0.7 : 0.4), h * (mobile ? 0.4 : 0.74));
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  dust(ctx, w, h, t, x, f.lowDetail);
  ctx.translate(cx, cy);
  ctx.rotate(-0.28 + 0.05 * x);
  const paint = gradient(ctx, unit * 0.63, ['#7b80ff', '#40dfff', '#7bffe5', '#428bff']);
  ctx.globalCompositeOperation = 'lighter';
  // Twist each orbit through the depth of the stack.
  const strands = f.lowDetail ? 20 : 30, samples = f.lowDetail ? 56 : 80;
  for (let n = 0; n < strands; n++) {
    const v = n / (strands - 1);
    ctx.beginPath();
    for (let j = 0; j <= samples; j++) {
      const a = (tau * j) / samples,
        z = Math.sin(a) * 0.37,
        r = 1 / (1 - z * 0.47);
      const width = 0.68 + 0.19 * v + 0.04 * Math.sin(a * 4 + t * 0.59 + v * 2);
      const height = 0.32 + 0.175 * v + 0.076 * Math.sin(a * 2 + t * 0.52 + v * 2);
      const px = Math.cos(a) * width,
        py = Math.sin(a) * height;
      ctx.lineTo(unit * r * px, unit * r * (py + px * (v - 0.5) * 0.58));
    }
    ctx.lineWidth = n % 11 === 0 ? 1.32 : 0.74;
    ctx.globalAlpha = n % 11 === 0 ? 0.52 : 0.135;
    ctx.strokeStyle = paint;
    ctx.stroke();
  }
  for (let i = 0; i < (f.lowDetail ? 150 : 280); i++) {
    const a = tau * i * 0.618 + t * 0.18 + p * 3,
      r = 1 / (1 - Math.sin(a) * 0.174);
    const k = 0.92 + 0.23 * frac(i * 1.75 + 0.37 * Math.sin(i * 3.38));
    const px = Math.cos(a) * unit * 0.74 * r * k,
      py = Math.sin(a) * unit * 0.48 * r * k + Math.sin(i * 11.7 + t * 0.77) * unit * 0.077;
    ctx.globalAlpha = 0.46 + 0.34 * Math.sin(t + i);
    if (i % 131 === 0) flare(ctx, px, py, unit * 0.055, '#73fff3');
    else {
      ctx.fillStyle = paint;
      ctx.fillRect(px, py, 1 + (i % 3) * 0.7, 1.4);
    }
  }
  ctx.restore();
}

// Sample a family of sine waves in depth. Frequency bands deform the ribbon
// along its length while a narrow waist leaves room for playback controls.
export function signalPoint(u, v, t, energy, track) {
  const side = u - 0.5,
    z = v * 2 - 1;
  const phase = side * 11 + track * 1.31;
  const angle = t * 0.76 + phase * 1.34 + 2.1 * z;
  const amp = smooth((Math.abs(side) - 0.035) * 4.25) * (0.12 + energy * 0.105);
  const helix = Math.sin(angle) * 0.69 + Math.sin(phase - t * 0.44 - z * 1.6) * 0.41;
  const fold = Math.cos(phase * 1.47 - t * 0.65 + z * 0.3);
  return [side * (1 + 0.074 * z), amp * (helix + z * fold + 0.14 * Math.cos(phase * 3 + t + z)), z];
}
const tints = [
  ['#2347db', '#8076ff', '#60ceff', '#87ffe8', '#00efe9', '#4591fc', '#6a48ff'],
  ['#2745ff', '#38c5ff', '#68ffe8', '#62a8ff', '#83baff', '#61ffea', '#2596fc'],
  ['#e36f94', '#ffba96', '#b38bff', '#8cfdff', '#8effde', '#ac75f2', '#756dff'],
];
export function drawSignal(ctx, f, view, track, bins) {
  const { width: w, height: h, time: t, mobile, x, y } = f;
  const enter = 1 - view.incoming,
    leave = view.outgoing;
  const mid = h * (mobile ? 0.49 : h <= 650 ? 0.5 : 0.51);
  const paint = gradient(ctx, w * 0.51, tints[track], -w * 0.51);
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  dust(ctx, w, h, t, x, f.lowDetail);
  ctx.translate(w * 0.5, mid);
  ctx.rotate(enter * -0.56 + leave * 0.57 + x * 0.055);
  ctx.scale(1 + enter * 0.4 + leave * 0.48, 1 + leave * 1.3);
  ctx.globalCompositeOperation = 'lighter';
  const count = f.lowDetail ? 24 : 40,
    samples = f.lowDetail ? 64 : 105;
  const gain = new Float32Array(samples + 1);
  const bass = bins ? (bins[1] + bins[2] + bins[3] + bins[4]) / 1020 : 0;
  for (let i = 0; i <= samples; i++) {
    const band = Math.floor((1 - Math.abs(i / samples - 0.5) * 2) ** 2 * 48);
    gain[i] = bins ? bass * 0.36 + ((bins[band] + bins[band + 1] + bins[band + 2]) * 0.64) / 765 : 0;
  }
  const span = mobile ? h * 0.75 : h;
  for (let n = 0; n < count; n++) {
    const v = n / (count - 1);
    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      const u = (i / samples) * 1.12 - 0.06;
      const [px, py, z] = signalPoint(u, v, t, gain[i], track);
      const sy = (0.226 * Math.tanh(py / 0.226) + y * 0.033 * z) * span;
      ctx.lineTo(px * w, sy);
      if ((i + n * 3) % 9 === 0) {
        ctx.globalAlpha = 0.53;
        ctx.fillStyle = paint;
        const s = 1.05 + v * 0.66;
        ctx.fillRect(px * w, sy, s, s);
      }
    }
    ctx.strokeStyle = paint;
    ctx.lineWidth = n % 12 === 0 ? 1.55 : 0.74;
    ctx.globalAlpha = n % 12 === 0 ? 0.5 : 0.18;
    ctx.stroke();
    if (n % 12 === 0) {
      ctx.globalAlpha = 0.039;
      ctx.lineWidth = 13;
      ctx.stroke();
      ctx.globalAlpha = 0.016;
      ctx.lineWidth = 45;
      ctx.stroke();
    }
  }
  for (let i = 0; i < (f.lowDetail ? 90 : 180); i++) {
    const u = frac(i * 0.618 + t * 0.032),
      v = frac(i * 0.414);
    const [a, b] = signalPoint(u, v, t, gain[Math.floor(u * samples)], track);
    const offset = Math.cos(i * 51 + t * 0.86);
    ctx.globalAlpha = 0.38 + 0.32 * offset;
    ctx.fillStyle = paint;
    ctx.fillRect(a * w, (b + offset * 0.098) * span, 1.8, 1.8);
  }
  ctx.restore();
}
export function archPoint(u, v, t) {
  const a = u * Math.PI,
    b = v * tau + Math.cos(a * 3 - t * 0.54) * 1.6 + a * 5;
  const r = 1.07 + 0.053 * Math.cos(b) + 0.018 * Math.sin(7 * a + t * 0.65);
  const z = 0.091 * Math.sin(b);
  const perspective = 1 / (1 - 0.49 * z);
  return [Math.cos(a) * r * perspective, -Math.sin(a) * r * perspective, z];
}

export function grade(warmth) {
  return { color: warmth < 50 ? '#2468ed' : '#ff8a33', alpha: Math.abs(warmth - 50) * 0.015 };
}

export function drawVista(ctx, f, view, picture, warmth, reflection) {
  const { width: w, height: h, mobile, time: t, x, y } = f;
  const enter = 1 - view.incoming;
  const horizon = h * (mobile ? 0.49 : h < 650 ? 0.47 : 0.531) + enter * h * 0.2;
  const r =
    Math.min(w * (mobile ? 0.405 : 0.365), h * (mobile ? 0.34 : h < 650 ? 0.355 : 0.403)) *
    (1 - enter * 0.71);
  const cx = w * 0.5 + x * w * 0.019;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  const sky = ctx.createRadialGradient(cx, horizon, 0, cx, horizon, r * 1.88);
  ['#5a6cae', '#174f78', '#092548', '#040d24', '#020511'].forEach((c, i) => sky.addColorStop(i / 4, c));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  dust(ctx, w, horizon, t, x, f.lowDetail);
  ctx.translate(cx, horizon);
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI, tau);
  ctx.clip();
  if (picture.complete && picture.naturalWidth) {
    // Crop into the summit, leaving some headroom for the ridge.
    const scale = r * 2.15;
    ctx.drawImage(picture, -scale * (0.46 + 0.025 * x), -r * (1.04 + y * 0.05), scale, (scale * 2) / 3);
    const tint = grade(warmth);
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = tint.alpha;
    ctx.fillStyle = tint.color;
    ctx.fillRect(-r, -r, r * 2, r);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  const arcPaint = gradient(ctx, r, ['#4efde0', '#8aa8ff', '#8866fd']);
  ctx.globalCompositeOperation = 'lighter';
  const count = f.lowDetail ? 23 : 34;
  const samples = f.lowDetail ? 64 : 88;
  for (let n = 0; n < count; n++) {
    const v = n / count;
    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      const [px, py] = archPoint(i / samples, v, t);
      ctx.lineTo(r * px, r * py);
    }
    ctx.strokeStyle = arcPaint;
    ctx.globalAlpha = n % 9 === 0 ? 0.54 : 0.17;
    ctx.lineWidth = n % 9 === 0 ? 1.6 : 0.82;
    ctx.stroke();
  }
  for (let n = 0; n < (f.lowDetail ? 200 : 385); n++) {
    const u = frac(n * 0.61731 + t * 0.024),
      v = frac(n * 0.4528);
    const [px, py] = archPoint(u, v, t);
    const k = 1 + 0.12 * Math.sin(n * 17.632 + t * 0.52) ** 7;
    ctx.globalAlpha = 0.52 + 0.42 * Math.sin(n + t);
    ctx.fillStyle = arcPaint;
    ctx.fillRect(px * k * r, py * k * r, 1.4, 1.4);
  }
  const floor = ctx.createLinearGradient(-w * 0.52, 0, w * 0.52, 0);
  ['#215cff00', '#58caff', '#d1fdff', '#958bff', '#6924fe00'].forEach((c, i) =>
    floor.addColorStop(i / 4, c),
  );
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = floor;
  ctx.fillRect(-w * 0.53, -1, w * 1.06, 2);
  for (const side of [-1, 1])
    flare(ctx, side * 1.066 * r, 0, 0.23 * r, side === 1 ? '#867fff' : '#49ffec');
  ctx.restore();
  // Mirror narrow horizontal bands from above the horizon. Distort each
  // band along the surface so the reflected photo follows the grade.
  const dpr = ctx.canvas.height / h;
  const depth = Math.min(r * 0.64, h - horizon);
  // Snapshot once. Copying the main canvas into itself per band can
  // force a full GPU readback on each iteration.
  const bands = reflection.canvas.height;
  const buffer = reflection.canvas;
  const sourceH = depth * 1.42;
  reflection.drawImage(
    ctx.canvas,
    0,
    (horizon - sourceH) * dpr,
    ctx.canvas.width,
    sourceH * dpr,
    0,
    0,
    buffer.width,
    bands,
  );
  ctx.save();
  ctx.fillStyle = '#020511';
  ctx.fillRect(0, horizon, w, h - horizon);
  for (let i = 0; i < bands; i++) {
    const u = i / bands,
      height = depth / bands;
    const ripple =
      (0.002 + 0.051 * u) * w * Math.sin(i * 21.52 + t * 1.14) * Math.cos(i * 0.47 + t * 0.74);
    ctx.globalAlpha = 0.52 * (1 - u) ** 2 * (0.72 + 0.28 * Math.sin(i * 4.307 + t));
    ctx.drawImage(
      buffer,
      0,
      bands - 1 - i,
      buffer.width,
      1,
      ripple,
      horizon + i * height,
      w,
      height + 0.5,
    );
  }
  ctx.restore();
}
