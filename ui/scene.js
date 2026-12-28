// Device meshes share the website's geometry. Only the two outer transforms move.
mountDevices();
const scene = document.querySelector('.world');
const canvas = scene.querySelector('canvas');
const ctx = canvas.getContext('2d');
const phoneModel = scene.querySelector('.phone');
const laptopModel = scene.querySelector('.laptop');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let width = 0,
  height = 0,
  rx = 0,
  ry = 0,
  tx = 0,
  ty = 0,
  step = 0,
  goal = 0,
  frame = 0,
  then = 0,
  until = 0;
let stars = [];
function paint(time) {
  if (!width || !height) return;
  const s = Math.min(width / (width < 480 ? 810 : 742), height / 480);
  const cx = width * 0.55,
    cy = height * 0.51;
  ctx.clearRect(0, 0, width, height);
  for (const [x, y, r] of stars) {
    ctx.fillStyle = 'rgba(213,242,255,' + (0.2 + 0.55 * r) + ')';
    ctx.fillRect(x * width + rx * r * 10, y * height + ry * r * 8, 0.5 + r, 0.5 + r);
  }
  const phase = reduced.matches ? 0 : time * 0.0013;
  const sweep = Math.sin(phase);
  const angle = step * 0.46 + rx * 0.18;
  const hingeX = cx + s * (-68 - 30 * Math.sin(angle));
  const hingeY = cy + 78 * s;
  const tilt = -12 + ry * 7;
  laptopModel.style.transform =
    'translate3d(' +
    hingeX +
    'px,' +
    hingeY +
    'px,0) scale3d(' +
    s * 0.62 +
    ',' +
    s * 0.62 +
    ',' +
    s * 0.62 +
    ') rotateX(' +
    tilt +
    'deg) rotateY(' +
    (-16 + angle * 27) +
    'deg)';
  const px = cx + s * (160 - 4 * step + rx * 16),
    py = cy + s * (44 + ry * 8 + sweep * 5);
  phoneModel.style.transform =
    'translate3d(' +
    px +
    'px,' +
    py +
    'px,' +
    s * 300 +
    'px) scale3d(' +
    s * 0.4 +
    ',' +
    s * 0.4 +
    ',' +
    s * 0.4 +
    ') rotateY(' +
    (22 - angle * 28) +
    'deg) rotateZ(' +
    (6 - step * 3) +
    'deg)';
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.rotate(-0.32 + angle * 0.24);
  const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 324);
  glow.addColorStop(0, '#21e4cd58');
  glow.addColorStop(0.68, '#1681c040');
  glow.addColorStop(1, '#4483d200');
  ctx.fillStyle = glow;
  ctx.fillRect(-330, -330, 660, 660);
  for (let i = 0; i < 5; i++) {
    const a = 311 + i * 9,
      b = 118 + i * 10;
    ctx.beginPath();
    ctx.ellipse(0, 0, a, b, 0, 0, Math.PI * 2);
    ctx.strokeStyle = i === 1 ? '#88efdf66' : '#97d8ff24';
    ctx.lineWidth = 0.95;
    ctx.stroke();
    for (let j = 0; j < 3; j++) {
      const theta = phase * (0.33 + i * 0.09) + i * 1.72 + j * 2.09;
      const x = a * Math.cos(theta),
        y = b * Math.sin(theta);
      ctx.beginPath();
      ctx.arc(x, y, i === 1 ? 3 : 1.4, 0, Math.PI * 2);
      ctx.shadowBlur = 9;
      ctx.shadowColor = '#96fff3';
      ctx.fillStyle = i === 1 ? '#cdfff5' : '#75b7dd';
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }
  ctx.restore();
  // The packet travels along a projected route, anchored to verified byte progress.
  const packet = document.querySelector('.packet');
  if (progress !== null) {
    const x = hingeX + (px - hingeX) * progress;
    const y = cy + s * (40 - 136 * Math.sin(Math.PI * progress));
    packet.style.transform =
      'translate3d(' +
      x +
      'px,' +
      y +
      'px,0) translate(-50%,-50%) rotate(' +
      (progress * 34 - 17) +
      'deg)';
  }
}
function animate(t) {
  frame = 0;
  if (document.hidden || !scene.offsetWidth) return;
  const ratio = reduced.matches ? 1 : 1 - Math.exp(-Math.min(50, t - then) / 115);
  then = t;
  rx += (tx - rx) * ratio;
  ry += (ty - ry) * ratio;
  step += (goal - step) * ratio;
  paint(t);
  if (
    !reduced.matches &&
    (t < until || Math.abs(goal - step) + Math.abs(tx - rx) + Math.abs(ty - ry) > 0.002)
  )
    frame = requestAnimationFrame(animate);
}
function wake(ms = 2200) {
  until = performance.now() + ms;
  if (!frame) frame = requestAnimationFrame(animate);
}
let progress = null;
function delivery(d, phone) {
  const outbound = d?.out && d.sent > 0,
    item = outbound ? d.out : d?.in;
  const moving = item && (outbound || d.accepted);
  const badge = scene.querySelector('.packet');
  badge.hidden = !moving;
  if (!moving) {
    progress = null;
    return;
  }
  const pct = (outbound ? d.sent : d.received) / Math.max(1, item.size);
  progress = Boolean(outbound) === phone ? 1 - pct : pct;
  badge.textContent = Math.min(100, Math.round(100 * pct)) + '%';
  wake(450);
}
function moveScene(n) {
  goal = n;
  wake();
}
function clockFace() {
  const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  scene.querySelector('.system b').textContent = now;
  scene.querySelector('.panel').lastChild.textContent = now;
  scene.querySelector('.handset .display').textContent = now;
}
clockFace();
setInterval(clockFace, 30000);
new ResizeObserver(() => {
  width = scene.clientWidth;
  height = scene.clientHeight;
  if (!width || !height) {
    // Release the backing store while the control panel or camera replaces the scene.
    canvas.width = canvas.height = 0;
    return;
  }
  const density = Math.min(1.5, devicePixelRatio, Math.sqrt(480000 / (width * height)));
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  ctx.setTransform(density, 0, 0, density, 0, 0);
  if (!stars.length)
    stars = Array.from({ length: 135 }, () => [Math.random(), Math.random(), Math.random()]);
  wake();
}).observe(scene);
scene.addEventListener('pointermove', (e) => {
  if (reduced.matches || e.pointerType === 'touch') return;
  const rect = scene.getBoundingClientRect();
  tx = ((e.clientX - rect.left) / width) * 2 - 1;
  ty = ((e.clientY - rect.top) / height) * 2 - 1;
  wake(650);
});
scene.addEventListener('pointerleave', () => {
  tx = ty = 0;
  wake(500);
});
document.addEventListener('visibilitychange', () => wake());
