// Keep pixel buffers and drawing density independent of DOM text and geometry.
// The canvas effects are luminous and don't need device-pixel-ratio 3 or 4.
export function canvasSize(width, height, dpr = 1, light = false) {
  const w = Math.max(1, width), h = Math.max(1, height);
  const maxPixels = light ? 620000 : 1200000;
  const ratio = Math.min(Math.max(0.1, dpr), light ? 1 : 1.25,
    Math.sqrt(maxPixels / (w * h)), 1920 / w, 1440 / h);
  // Quantize the buffers to avoid frequent reallocations as mobile browser
  // chrome changes the height. CSS still covers the whole viewport.
  const block = 32;
  return {
    width: Math.max(block, Math.floor(w * ratio / block) * block),
    height: Math.max(block, Math.floor(h * ratio / block) * block),
  };
}
export function lightDevice(mobile, cores, memory) {
  return mobile || (cores > 0 && cores <= 4) || (memory > 0 && memory <= 4);
}
export function needsFrame({ moving, pointer, demo, dirty, hidden, menuOpen }) {
  return !hidden && !menuOpen && !!(moving || pointer || demo || dirty);
}
