import { smooth } from './geometry.js';
export function ramp(value, lo, hi) {
  return smooth((value - lo) / (hi - lo));
}

// Closed-form critically damped follow. A velocity limit gives a wheel flick
// room to play, while continuous small deltas track native scrolling closely.
export function follow(position, velocity, target, elapsed) {
  // Keep the playhead moving on displays that miss a frame. Integrating
  // in short steps keeps the velocity cap consistent across refresh rates.
  const span = Math.min(0.25, elapsed);
  const steps = Math.max(1, Math.ceil(span * 30));
  let state = { position, velocity };
  for (let i = 0; i < steps; i++) state = integrate(state.position, state.velocity, target, span / steps);
  return state;
}
function integrate(position, velocity, target, dt) {
  const delta = target - position;
  if (!delta || Math.abs(delta) < 0.00012) return { position: target, velocity: 0 };
  const speed = 1.28 + Math.max(0, Math.abs(delta) - 0.65) * 1.36;
  const omega = 14;
  const x = -Math.sign(delta) * Math.min(Math.abs(delta), (2 * speed) / omega);
  const v = Math.sign(delta) * Math.min(speed, Math.max(0, Math.sign(delta) * velocity));
  const decay = Math.exp(-omega * dt),
    k = v + omega * x;
  const step = (x + dt * k) * decay - x;
  const next = position + Math.sign(delta) * Math.min(Math.abs(delta), Math.abs(step), speed * dt);
  return { position: next, velocity: (v - dt * omega * k) * decay };
}

// One scroll coordinate controls the outgoing and incoming sets. The
// incoming background covers the outgoing set before the latter unmounts.
export function passage(position, index, flight) {
  const offset = position - index;
  const incoming = ramp(offset, -0.86, -0.17);
  const outgoing = ramp(offset, 0.15, 0.86);
  const skipped =
    flight && index > Math.min(flight.from, flight.to) && index < Math.max(flight.from, flight.to);
  return {
    offset,
    incoming,
    outgoing,
    alpha: index === 0 ? 1 : incoming,
    text: skipped ? 0 : ramp(offset, -0.48, -0.12) * (1 - ramp(offset, 0.12, 0.48)),
    visible: Math.abs(offset) < 0.89,
  };
}
