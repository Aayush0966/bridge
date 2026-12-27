import { act, advanceDemo, features, startFeature, two, tracks, action, status, route } from './demo.js';
import { icon } from './devices.js';
import { resize, renderScene, onSceneChange } from './scene.js';
import { follow, positionAt } from './camera.js';
import { needsFrame } from './render-budget.js';
import { clamp } from './geometry.js';
import * as player from './player.js';

const $ = (s) => document.querySelector(s),
  all = (s) => document.querySelectorAll(s);
const root = document.documentElement,
  menu = $('#contents'),
  stops = $('.stops');
const preference = matchMedia('(prefers-reduced-motion: reduce)');
const last = features.length - 1;
let reduced = preference.matches,
  current = -1;
const sets = [...all('.set')],
  states = features.map((_, i) => startFeature(i));
const announce = (message) => ($('#announce').textContent = message);
let dest = 0,
  position = 0,
  velocity = 0,
  prev = 0,
  frame = 0,
  dirty = true,
  layoutDirty = true,
  scrollDirty = true;
let offsets = [];

for (const [i, feature] of features.entries()) {
  stops.append(document.createElement('div'));
  $('.progress').insertAdjacentHTML(
    'beforeend',
    `<button data-step="${i}" aria-label="${feature.name}" title="${feature.name}"></button>`,
  );
  $('#contents nav').insertAdjacentHTML(
    'beforeend',
    `<button data-step="${i}"><span>${feature.name}<small>${feature.summary}</small></span></button>`,
  );
}
$('.progress').insertAdjacentHTML('beforeend', `<span><b></b> / ${two(features.length)}</span>`);
const music = states[4],
  edit = states[5],
  slider = $('.dial input');
const buttons = sets.map((node) => node.querySelector('.primary'));
const renderButton = (s) => {
  const button = buttons[s.feature];
  if (!button) return;
  const [glyph, label] = action(s);
  button.innerHTML = icon(glyph) + '<span>' + label + '</span>';
  button.setAttribute('aria-disabled', String(s.phase === 'scanning'));
};
let progressKey;
function showProgress(s) {
  const pct = Math.floor(s.progress * 100);
  const key = s.id + ':' + s.phase + ':' + pct + ':' + Math.floor(s.progress * 128);
  if (key === progressKey) return;
  progressKey = key;
  if (s.id === 'drop') $('.status').textContent = status(s);
  if (s.id === 'resume') {
    $('.percent b').textContent = pct;
    $('.timeline span').textContent = Math.floor(s.progress * 128) + ' MB / 128 MB';
    $('.rule').style.setProperty('--part', pct + '%');
    $('.rule').setAttribute('aria-valuenow', pct);
  }
}
function updatePair(s) {
  const p = s.phase;
  $('.lock h2').textContent =
    { done: 'Paired.', verify: 'Same code?', phone: 'One more.' }[p] || 'Pair once.';
  $('.pair-instruction').textContent = {
    idle: 'Scan the invitation, then compare the codes.',
    scanning: 'Reading the invitation…',
    verify: 'Check the six digits on both devices.',
    phone: 'Now confirm the code on your laptop.',
    done: 'Android and CachyOS are linked over Wi-Fi.',
  }[p];
  $('.mobile-peer small').textContent =
    p === 'done' || p === 'phone' ? 'Confirmed' : p === 'verify' ? '482 916' : 'Waiting';
  $('.linux-peer small').textContent =
    p === 'done' ? 'Confirmed' : ['verify', 'phone'].includes(p) ? '482 916' : 'Waiting';
}
function setWarmth(value) {
  edit.warmth = Math.round(clamp(value / 100) * 100);
  if (Number(slider.value) !== edit.warmth) slider.value = edit.warmth;
  $('.temp strong').textContent = 'Warmth　' + edit.warmth + '%';
  $('.dial').style.setProperty('--warm', edit.warmth + '%');
  invalidate();
}
function refresh(s) {
  const i = s.feature,
    phase = s.phase;
  sets[i].dataset.phase = phase;
  renderButton(s);
  showProgress(s);
  switch (s.id) {
    case 'drop':
      $('.sheet strong').textContent =
        phase === 'done' ? 'Sent to Linux' : phase === 'playing' ? 'Sharing…' : 'Share';
      break;
    case 'pair':
      updatePair(s);
      break;
    case 'resume': {
      const [title, line] = {
        offline: ['Wi-Fi dropped.', 'Half the file is already on Android. Reconnect to send the rest.'],
        done: ['Transfer complete.', 'Bridge.apk is on Android. You decide whether to install it.'],
        playing: [
          s.progress >= 0.5 ? 'Resuming…' : 'Sending…',
          'Sending the update from Linux to Android over Wi-Fi.',
        ],
        paused: ['Transfer paused.', 'Resume when you’re ready. Your progress is saved.'],
      }[phase];
      $('.transfer h2').textContent = title;
      $('.transfer p').textContent = line;
      break;
    }
    case 'read':
      $('.handoff p').textContent = {
        idle: 'Send the page you’re reading on Linux straight to your Android browser.',
        playing: 'Opening the link on Android…',
        paused: 'Link paused. Resume when you’re ready.',
        done: 'The trail journal is open on Android. Keep reading on your phone.',
      }[phase];
      break;
    case 'music':
      $('.sound').dataset.playing = String(phase === 'playing');
      $('.play-song').innerHTML = icon(action(s)[0]);
      $('.play-song').setAttribute('aria-label', action(s)[1]);
      $('.player h2').textContent = tracks[s.track];
      all('.songs button').forEach((b, n) => b.setAttribute('aria-pressed', String(n === s.track)));
      $('.music-error').textContent = phase === 'error' ? status(s) : '';
      break;
    case 'edit':
      $('.edit-title h2').textContent = phase === 'finished' ? 'Photo adjusted.' : 'Edit from your phone.';
      $('.edit-title p').textContent =
        phase === 'finished'
          ? 'The photo is adjusted. Reset the preview or explore the other features.'
          : 'Use your phone as a trackpad to adjust the warmth of the first photo.';
      slider.disabled = phase !== 'active';
      $('.stop').hidden = phase !== 'active';
      setWarmth(s.warmth);
  }
  invalidate();
}
function activate(i) {
  if (current === i) return;
  if (current === 4 && music.phase === 'playing') pause();
  if (current === 5 && edit.phase === 'active') {
    edit.phase = 'idle';
    refresh(edit);
  }
  const old = states[current];
  if (old && old.id !== 'music' && old.phase === 'playing') {
    act(old);
    refresh(old);
  }
  current = i;
  root.dataset.scene = states[i].id;
  $('.progress b').textContent = two(i + 1);
  all('[data-step]').forEach((btn) => {
    if (+btn.dataset.step === i) btn.setAttribute('aria-current', 'step');
    else btn.removeAttribute('aria-current');
  });
  history.replaceState(null, '', '#' + states[i].id);
  announce(features[i].name + '. ' + features[i].summary);
  if (i === 4) loadSleeves();
}
function jump(i) {
  // A feature link should arrive immediately, even from the opposite end.
  if (layoutDirty || !offsets.length) measure();
  i = Math.max(0, Math.min(last, i));
  dest = position = i;
  velocity = 0;
  window.scrollTo({ top: offsets[i], behavior: 'auto' });
  scrollDirty = false;
  activate(i);
  invalidate();
}
function step(n) {
  return Math.max(0, Math.min(last, (n > 0 ? Math.floor(dest + 0.18) : Math.ceil(dest - 0.18)) + n));
}
function routeNow() {
  jump(route(location.hash));
}
function motion(value) {
  reduced = value;
  root.dataset.reduced = value;
  if (value) jump(Math.round(dest));
  else invalidate();
}
function play() {
  music.phase = 'playing';
  player.play(music.track, () => {
    music.phase = 'error';
    refresh(music);
    announce(status(music));
  });
  refresh(music);
}
function pause() {
  music.phase = 'paused';
  player.pause();
  refresh(music);
}
function choose(n, autoplay) {
  player.clearPlayer();
  music.track = (n + tracks.length) % tracks.length;
  if (autoplay) play();
  else {
    music.phase = 'idle';
    refresh(music);
  }
  announce(status(music));
}
player.onChange(invalidate);
player.onEnd(() => {
  if (music.phase !== 'playing') return;
  if (music.track === tracks.length - 1) pause();
  else choose(music.track + 1, true);
});
$('.play-song').onclick = () => (music.phase === 'playing' ? pause() : play());
$('.next').onclick = () => choose(music.track + 1, music.phase === 'playing');
$('.previous').onclick = () => choose(music.track - 1, music.phase === 'playing');
$('.volume-control input').oninput = (e) => player.volume(e.target.value);
$('.wave input').oninput = (e) => {
  player.seek(e.target.value / 1000);
  invalidate();
};
tracks.forEach((name, i) => {
  const button = document.createElement('button');
  button.innerHTML = `<img data-src="assets/sleeve-${i}.webp" alt="" decoding="async" />${name}`;
  button.onclick = () => choose(i, true);
  $('.songs').append(button);
});
function loadSleeves() {
  all('.songs img[data-src]').forEach((img) => {
    img.src = img.dataset.src;
    delete img.dataset.src;
  });
}
slider.oninput = (e) => setWarmth(e.target.value);
$('.stop').onclick = () => {
  setWarmth(50);
  announce(status(edit));
};
const studio = $('.studio');
let drag;
studio.onpointerdown = (e) => {
  if (edit.phase !== 'active' || e.target.closest('button,input')) return;
  studio.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, warmth: edit.warmth };
};
studio.onpointermove = (e) => {
  if (drag && studio.hasPointerCapture(e.pointerId) && edit.phase === 'active')
    setWarmth(drag.warmth + ((e.clientX - drag.x) * 160) / innerWidth);
};
studio.onlostpointercapture = () => (drag = null);
buttons.forEach((button, i) => {
  if (!button) return;
  button.onclick = () => {
    const s = states[i];
    if (s.phase === 'scanning') return;
    prev = 0;
    if (s.phase === 'finished') {
      states.forEach((state, n) => {
        Object.assign(state, startFeature(n));
        refresh(state);
      });
      player.clearPlayer();
      jump(0);
      return;
    }
    if (dest !== i) jump(i);
    act(s);
    refresh(s);
    if (s.phase === 'active') slider.focus({ preventScroll: true });
    announce(status(s) || action(s)[1]);
  };
});
$('.brand').onclick = () => jump(0);
$('.explore').onclick = () => jump(dest >= last - 0.18 ? 0 : step(1));
$('.feature-menu').onclick = () => {
  if (music.phase === 'playing') pause();
  menu.showModal();
  stopFrame();
};
menu.onclose = () => {
  prev = 0;
  invalidate();
};
menu.onclick = (e) => {
  if (e.target === menu) {
    const r = menu.getBoundingClientRect();
    if (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom)
      menu.close();
  }
};
all('[data-step]').forEach(
  (button) =>
    (button.onclick = () => {
      if (menu.open) menu.close();
      jump(+button.dataset.step);
    }),
);
preference.onchange = (e) => motion(e.matches);
window.addEventListener('keydown', (e) => {
  if (menu.open || e.altKey || e.metaKey || e.ctrlKey || e.defaultPrevented) return;
  if (e.key === 'Escape' && current === 5 && edit.phase !== 'idle') {
    edit.phase = 'idle';
    refresh(edit);
    buttons[5].focus({ preventScroll: true });
    return;
  }
  if (e.target.closest('input,textarea,select,[contenteditable]')) return;
  const keys = {
    ArrowDown: 1,
    ArrowRight: 1,
    PageDown: 1,
    ArrowUp: -1,
    ArrowLeft: -1,
    PageUp: -1,
    Home: -last,
    End: last,
  };
  if (Object.hasOwn(keys, e.key)) {
    e.preventDefault();
    jump(step(keys[e.key]));
  }
});
function measure() {
  offsets = [...stops.children].map((stop) => stop.offsetTop);
  resize();
  layoutDirty = false;
  scrollDirty = true;
}
function readScroll() {
  scrollDirty = true;
  invalidate();
}
function requestLayout() {
  layoutDirty = true;
  invalidate();
}
window.addEventListener('scroll', readScroll, { passive: true });
window.addEventListener('hashchange', routeNow);
window.addEventListener('resize', requestLayout, { passive: true });
function stopFrame() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  prev = 0;
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (music.phase === 'playing') pause();
    stopFrame();
  } else requestLayout();
});
function invalidate() {
  dirty = true;
  if (!frame && !document.hidden && !menu.open) frame = requestAnimationFrame(tick);
}
let lastCursor;
function tick(now) {
  frame = 0;
  if (document.hidden || menu.open) {
    prev = 0;
    return;
  }
  // Treat idle time as idle, so resuming an interaction cannot jump ahead.
  const dt = prev ? Math.min(0.12, (now - prev) / 1000) : 1 / 60;
  prev = now;
  dirty = false;
  if (layoutDirty) measure();
  if (scrollDirty) {
    dest = positionAt(scrollY, offsets);
    scrollDirty = false;
  }
  if (reduced) {
    position = Math.round(dest);
    velocity = 0;
  } else ({ position, velocity } = follow(position, velocity, dest, dt));
  activate(Math.round(position));
  const s = states[current], old = s.phase;
  const skipAnimation = reduced && (s.id === 'read' || s.id === 'pair');
  advanceDemo(s, skipAnimation ? 2 : dt);
  if (old !== s.phase) {
    refresh(s);
    announce(status(s));
  }
  if (s.phase === 'playing' && s.id !== 'music') showProgress(s);
  const hint = dest >= last - 0.18 ? 'Back to top' : dest <= 0.18 ? 'Explore features' : 'Next feature';
  if ($('.hint').textContent !== hint) $('.hint').textContent = hint;
  const cursor = (position * 100) / 0.76 + '%';
  if (lastCursor !== cursor) {
    $('.progress button').style.setProperty('--cursor', cursor);
    lastCursor = cursor;
  }
  const pointer = renderScene(position, states, dt, reduced, now);
  const moving = !reduced && position !== dest;
  const demo = s.phase === 'playing' || s.phase === 'scanning';
  if (needsFrame({ moving, pointer, demo, dirty, hidden:document.hidden, menuOpen:menu.open })) {
    if (!frame) frame = requestAnimationFrame(tick);
  } else if (!frame) prev = 0;
}
history.scrollRestoration = 'manual';
root.dataset.reduced = reduced;
onSceneChange(invalidate);
states.forEach(refresh);
const observer = new ResizeObserver(requestLayout);
observer.observe($('.stage'));
observer.observe($('.copy'));
document.fonts?.ready.then(requestLayout);
window.addEventListener('load', requestLayout, { once:true });
measure();
routeNow();
