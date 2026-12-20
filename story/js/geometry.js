export const clamp = (n) => Math.min(1, Math.max(0, n));
export const smooth = (n) => {
  const u = clamp(n);
  return u * u * (3 - 2 * u);
};
export const lerp = (a, b, t) => a + (b - a) * t;

export function heroPose({ width: w, height: h, mobile, top, bottom }) {
  const areaH = mobile ? Math.max(1, bottom - top) : h;
  const size = mobile ? Math.min(w * 0.98, areaH * 1.31) : Math.min(w, h * 1.73);
  const space = mobile ? size * 0.76 : h;
  const y0 = mobile ? top + (areaH - space) / 2 : 0;
  const pose = ([x, y, s, ...angles]) => [
    mobile ? w / 2 + size * (x - 0.5) : x * w,
    y0 + y * space,
    s * size,
    ...angles,
  ];
  return {
    phone: pose(mobile ? [0.218, 0.601, 0.266, 22, 31, -6] : [0.487, 0.58, 0.173, 22, 31, -6]),
    laptop: pose(mobile ? [0.722, 0.406, 0.445, -22, -28, -5] : [0.796, 0.455, 0.297, -22, -28, -5]),
    unit: size,
  };
}
export function transferPoint({ a, b, unit }, t) {
  const arc = Math.sin(Math.PI * t);
  const bend = 0.026 * Math.sin(4 * Math.PI * t) - 0.046 * arc;
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) + unit * bend, z: unit * 0.11 * arc };
}
