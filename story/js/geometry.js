// World coordinates use CSS pixels, +y down, +z toward the camera. Each
// backplate has its own two contact points. Angles are measured in degrees.
export function composition(design, width, height, portrait) {
  if (design === 'aurora')
    return {
      phone: { x: 0.202 * width, y: 0.598 * height, size: 0.271 * width, xRot: 22, yRot: 31, zRot: -6 },
      laptop: { x: 0.725 * width, y: 0.416 * height, size: 0.441 * width, xRot: -22, yRot: -28, zRot: -5 },
      fileWidth: 0.182 * width,
    };
  if (design === 'pocket') {
    const phoneSize = width * 0.176,
      laptopSize = width * 0.264;
    return {
      phone: {
        x: 0.163 * width,
        y: 0.749 * height - phoneSize,
        size: phoneSize,
        xRot: 1,
        yRot: 20,
        zRot: -4,
      },
      laptop: {
        x: 0.814 * width,
        y: 0.39 * height - laptopSize * 0.244,
        size: laptopSize,
        xRot: -21,
        yRot: -15,
        zRot: 0,
      },
      fileWidth: 0.084 * width,
    };
  }
  const phoneSize = Math.min(width * (portrait ? 0.216 : 0.126), height * (portrait ? 0.144 : 0.186));
  const laptopSize = Math.min(width * (portrait ? 0.385 : 0.302), height * (portrait ? 0.4 : 0.473));
  return {
    phone: {
      x: (portrait ? 0.172 : 0.253) * width,
      y: 0.696 * height - phoneSize,
      size: phoneSize,
      xRot: 0,
      yRot: 21,
      zRot: -4,
    },
    laptop: {
      x: (portrait ? 0.768 : 0.762) * width,
      y: 0.703 * height - laptopSize * 0.16,
      size: laptopSize,
      xRot: -14,
      yRot: -23,
      zRot: -2,
    },
    fileWidth: Math.min(width * (portrait ? 0.161 : 0.102), height * 0.185),
  };
}

export function clamp(n) {
  return Math.min(1, Math.max(0, n));
}
export function smooth(n) {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
}

export function transferPoint(path, t) {
  const { a, b, design, height, width } = path;
  const arch = Math.sin(Math.PI * t);
  const x = a.x + (b.x - a.x) * t;
  let y = a.y + (b.y - a.y) * t;
  if (design === 'aurora') {
    y += height * (0.048 * Math.sin(4 * Math.PI * t) - 0.051 * arch);
  } else if (design === 'glow') {
    y -= Math.min(0.103 * height, 0.14 * width) * arch;
  } else {
    // Travel down to the near end of the bridge, then follow its deck.
    const r = smooth(t / 0.24),
      s = smooth((t - 0.65) / 0.35);
    const deck = height * (0.765 - (0.63 * x) / width);
    y = (1 - s) * (a.y * (1 - r) + deck * r) + s * b.y;
  }
  return { x, y, z: width * 0.105 * arch };
}
