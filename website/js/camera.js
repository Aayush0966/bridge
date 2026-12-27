import { smooth, clamp } from './geometry.js';
export function ramp(value, lo, hi) {
  return smooth((value - lo) / (hi - lo));
}

// A short, bounded ease follows the real scroll position. Fast wheel/trackpad
// flicks don't queue a multi-second camera journey through intermediate scenes.
export function follow(position, _velocity, target, elapsed) {
  const delta = target - position;
  if (Math.abs(delta) < 0.001 || Math.abs(delta) > 0.8)
    return { position: target, velocity: 0 };
  const response = 1 - Math.exp(-Math.max(0, elapsed) * 30);
  // Never render more than a small fraction of a section behind native scroll.
  const gap = Math.min(0.12, Math.abs(delta) * (1 - response));
  if (gap < 0.001) return { position: target, velocity: 0 };
  const next = target - Math.sign(delta) * gap;
  return { position: next, velocity: (next - position) / Math.max(elapsed, 0.001) };
}

// Actual section offsets are measured on resize, never inside a scroll event.
export function positionAt(y, offsets) {
  if (offsets.length < 2 || y <= offsets[0]) return 0;
  for (let i = 1; i < offsets.length; i++) {
    if (y <= offsets[i]) {
      const fraction = clamp((y - offsets[i - 1]) / Math.max(1, offsets[i] - offsets[i - 1]));
      const value = i - 1 + fraction;
      return Math.abs(value - Math.round(value)) < 0.002 ? Math.round(value) : value;
    }
  }
  return offsets.length - 1;
}

// Incoming and outgoing scenes overlap until the top layer covers the frame.
export function passage(position, index) {
  const offset = position - index;
  const incoming = ramp(offset, -0.86, -0.17);
  const outgoing = ramp(offset, 0.15, 0.86);
  return {
    offset,
    incoming,
    outgoing,
    alpha: index === 0 ? 1 : incoming,
    text: ramp(offset, -0.48, -0.12) * (1 - ramp(offset, 0.12, 0.48)),
    visible: Math.abs(offset) < 0.89,
  };
}
