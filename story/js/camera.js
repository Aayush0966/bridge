import { composition, lerp, smooth } from './geometry.js';

// Each pass frames the devices between two chapter poses. The phone moves
// past the lens on a different arc from the laptop. Last value is lid angle.
const passes = [
  [[0.628, 0.588, 0.179, 2, -43, 13], [0.418, 0.56, 0.408, -21, 24, -8], 31],
  [[0.317, 0.437, 0.174, 16, 42, -15], [0.607, 0.66, 0.426, -15, -22, 8], 19],
  [[0.409, 0.595, 0.179, 9, -38, 11], [0.617, 0.544, 0.388, -24, 26, -6], 29],
  [[0.568, 0.41, 0.181, 17, 44, -11], [0.407, 0.65, 0.394, -18, -30, 7], 32],
  [[0.302, 0.554, 0.193, 17, -27, -13], [0.596, 0.6, 0.423, -19, 18, -5], 20],
];
const portraits = [
  [
    [0.668, 0.66, 0.354, 5, -35, 13],
    [0.44, 0.459, 0.608, -20, 20, -8],
  ],
  [
    [0.285, 0.348, 0.292, 15, 39, -15],
    [0.556, 0.717, 0.605, -15, -21, 6],
  ],
  [
    [0.315, 0.66, 0.332, 6, -34, 10],
    [0.513, 0.434, 0.545, -21, 21, -7],
  ],
  [
    [0.666, 0.34, 0.311, 14, 42, -10],
    [0.49, 0.721, 0.54, -17, -23, 8],
  ],
  [
    [0.277, 0.59, 0.311, 15, -26, -12],
    [0.536, 0.473, 0.556, -17, 15, -3],
  ],
];
export function ramp(value, lo, hi) {
  return smooth((value - lo) / (hi - lo));
}

// Two cubic Hermite spans meet with a common tangent. Limit that tangent at
// direction changes so a device rounding a corner never runs past its marks.
function through(a, m, b, t) {
  const left = m - a,
    right = b - m;
  const v = left * right > 0 ? (2 * left * right) / (left + right) : 0;
  const u = t < 0.5 ? 2 * t : 2 * t - 1;
  return t < 0.5
    ? lerp(a, m, smooth(u)) + v * u * u * (u - 1)
    : lerp(m, b, smooth(u)) + v * u * (u - 1) * (u - 1);
}

export function cameraAt(position, frame) {
  const i = Math.min(Math.floor(position), passes.length - 1);
  const t = position - i;
  const { width: w, height: h, mobile } = frame;
  const distance = Math.min(t, 1 - t);
  const travel = ramp(distance, 0.035, 0.49);
  // At the crossing the image owns the frame. The next title may wrap to a
  // different height. Its measurement must not move the camera at the cut.
  const layout = mobile
    ? { ...frame, top: lerp(frame.top, h * 0.355, ramp(distance, 0.175, 0.44)) }
    : frame;
  const from = composition(i, layout),
    to = composition(i + 1, layout);
  const [phone, laptop] = mobile ? portraits[i] : passes[i];
  const unit = mobile ? Math.min(w * 0.96, h * 0.635) : from.unit;
  const pose = (key, mid, lead) => {
    const u = t + lead * t * (1 - t) * (1 - 2 * t);
    const [x, y, size, ...angles] = mid;
    const center = [x * w, y * h, size * unit, ...angles];
    return center.map((m, k) => through(from[key][k], m, to[key][k], u));
  };
  const lead = i % 2 === 0 ? 0.26 : -0.28;
  return {
    phone: pose('phone', phone, lead),
    laptop: pose('laptop', laptop, -lead),
    lid: lerp(24, passes[i][2], travel),
    record: from.record,
    unit: from.unit,
    travel,
    distance,
    section: i,
    fraction: t,
  };
}

// Closed-form critically damped follow. A velocity limit gives a wheel flick
// room to play, while continuous small deltas track native scrolling closely.
export function follow(position, velocity, target, elapsed) {
  const dt = Math.min(1 / 15, elapsed);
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

// Each layer follows the camera in both directions, even on a slow reversal.
export function exposure(position, flight) {
  const offset = position - Math.round(position);
  const distance = Math.abs(offset);
  // When a visitor explicitly chooses a distant chapter, do not flash each
  // intervening heading or action on the way there.
  const visible = flight
    ? 1 - ramp(Math.min(Math.abs(position - flight.from), Math.abs(position - flight.to)), 0.1, 0.28)
    : 1;
  return {
    offset,
    copy: visible * (1 - ramp(distance, 0.112, 0.266)),
    screen: 1 - ramp(distance, 0.216, 0.413),
    details: visible * (1 - ramp(distance, 0.16, 0.375)),
  };
}
