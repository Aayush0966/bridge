// Center coordinates are fractions of the frame, followed by width and Euler angles.
// The origin of the laptop is its hinge. The phone rotates around its center.
const shots = [
  [
    [0.487, 0.58, 0.173, 22, 31, -6],
    [0.796, 0.455, 0.297, -22, -28, -5],
  ],
  [
    [0.469, 0.57, 0.156, 8, -22, 8],
    [0.287, 0.606, 0.425, -13, 12, -3],
  ],
  [
    [0.222, 0.623, 0.13, 13, 28, -11],
    [0.78, 0.7, 0.275, -17, -27, 4],
  ],
  [
    [0.791, 0.563, 0.184, 9, -22, 10],
    [0.564, 0.595, 0.337, -17, 20, -6],
  ],
  [
    [0.144, 0.53, 0.171, 12, 20, -9],
    [0.407, 0.555, 0.324, -19, -17, 7],
  ],
  [
    [0.455, 0.653, 0.14, 4, 13, -5],
    [0.717, 0.636, 0.43, -13, -10, 1],
  ],
];
const compact = [
  [
    [0.218, 0.601, 0.266, 22, 31, -6],
    [0.722, 0.406, 0.445, -22, -28, -5],
  ],
  [
    [0.771, 0.61, 0.24, 8, -17, 6],
    [0.376, 0.565, 0.633, -13, 10, -2],
  ],
  [
    [0.182, 0.655, 0.242, 10, 25, -8],
    [0.715, 0.46, 0.43, -17, -23, 4],
  ],
  [
    [0.77, 0.564, 0.266, 9, -20, 8],
    [0.344, 0.545, 0.539, -17, 16, -5],
  ],
  [
    [0.189, 0.469, 0.268, 12, 20, -9],
    [0.633, 0.5, 0.528, -18, -21, 6],
  ],
  [
    [0.205, 0.664, 0.225, 1, 7, -3],
    [0.569, 0.517, 0.662, -14, -6, 1],
  ],
];
export const clamp = (n) => Math.min(1, Math.max(0, n));
export const smooth = (n) => {
  const u = clamp(n);
  return u * u * (3 - 2 * u);
};
export const lerp = (a, b, t) => a + (b - a) * t;
export function composition(index, frame) {
  const { width: w, height: h, mobile, top, bottom } = frame;
  const areaH = mobile ? Math.max(1, bottom - top) : h;
  const size = mobile ? Math.min(w * 0.98, areaH * 1.31) : Math.min(w, h * 1.73);
  const space = mobile ? size * 0.76 : h;
  const y0 = mobile ? top + (areaH - space) / 2 : 0;
  const [p, l] = (mobile ? compact : shots)[index];
  const pose = ([x, y, s, ...angles]) => [
    mobile ? w / 2 + size * (x - 0.5) : x * w,
    y0 + y * space,
    s * size,
    ...angles,
  ];
  return {
    phone: pose(p),
    laptop: pose(l),
    unit: size,
    record: pose(mobile ? [0.5, 0.655, 0.384] : [0.315, 0.634, 0.235]),
  };
}
export function interpolate(a, b, t) {
  return a.map((v, i) => lerp(v, b[i], t));
}
export function transferPoint({ a, b, unit, id }, t) {
  const arc = Math.sin(t * Math.PI);
  let bend = 0;
  if (id === 'drop') bend = 0.026 * Math.sin(4 * Math.PI * t) - 0.046 * arc;
  if (id === 'read') bend = -0.111 * arc;
  if (id === 'resume') bend = 0.041 * arc;
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) + unit * bend, z: unit * 0.11 * arc };
}
