// The browser plays short local previews. The analyser is optional.
const audio = new Audio();
audio.preload = 'none';
audio.volume = 0.32;
let context,
  analyser,
  bins,
  current = -1,
  request = 0;

export function volume(value) {
  audio.volume = value / 100;
}
export function pause() {
  request++;
  audio.pause();
}
export function clearPlayer() {
  pause();
  current = -1;
}
export async function play(track, onError) {
  const serial = ++request;
  if (track !== current) {
    audio.src = `assets/track-${track}.mp3`;
    current = track;
  }
  if (!context && window.AudioContext) {
    try {
      context = new AudioContext();
      analyser = context.createAnalyser();
      analyser.fftSize = 256;
      bins = new Uint8Array(analyser.frequencyBinCount);
      context.createMediaElementSource(audio).connect(analyser).connect(context.destination);
    } catch {
      analyser = null;
    }
  }
  try {
    if (context?.state === 'suspended') await context.resume();
    if (serial === request) await audio.play();
  } catch {
    if (serial === request) onError();
  }
}
export function spectrum() {
  if (!analyser || audio.paused) return null;
  analyser.getByteFrequencyData(bins);
  return bins;
}
export function time() {
  return current >= 0 && audio.duration ? audio.currentTime / audio.duration : 0;
}
export function onChange(callback) {
  for (const event of ['loadedmetadata', 'durationchange', 'seeked', 'pause', 'playing'])
    audio.addEventListener(event, callback);
}
export function onEnd(callback) {
  audio.addEventListener('ended', callback);
}

export function seek(ratio) {
  if (current >= 0 && Number.isFinite(audio.duration)) audio.currentTime = ratio * audio.duration;
}
export function length() {
  return current >= 0 && Number.isFinite(audio.duration) ? audio.duration : 16;
}
export function unloaded() {
  return current < 0;
}
