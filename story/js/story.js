import { act, advanceDemo, chapters, startChapter, two, tracks, action, status, route } from './demo.js';
import { icon, tone } from './devices.js';
import { resize, renderScene } from './scene.js';
import { follow } from './camera.js';
import { clamp } from './geometry.js';
import * as player from './player.js';

const $ = (s) => document.querySelector(s),
  all = (s) => document.querySelectorAll(s);
const root = document.documentElement,
  menu = $('#contents'),
  stops = $('.stops');
const preference = matchMedia('(prefers-reduced-motion: reduce)');
const last = chapters.length - 1;
let reduced = preference.matches,
  current = -1;
const sets = [...all('.set')],
  states = chapters.map((_, i) => startChapter(i));
const announce = (message) => ($('#announce').textContent = message);
let flight = null;
let dest = 0,
  position = 0,
  velocity = 0,
  prev = 0,
  frame = 0,
  dirty = true;
const size = () => Math.max(1, stops.children[1].offsetTop);

for (const [i, chapter] of chapters.entries()) {
  stops.append(document.createElement('div'));
  $('.progress').insertAdjacentHTML(
    'beforeend',
    `<button data-step="${i}" aria-label="${chapter.name}" title="${chapter.name}"></button>`,
  );
  $('#contents nav').insertAdjacentHTML(
    'beforeend',
    `<button data-step="${i}"><b>${two(i + 1)}</b><span>${chapter.name}<small>${chapter.summary}</small></span></button>`,
  );
}
$('.progress').insertAdjacentHTML('beforeend', `<span><b></b> / ${two(chapters.length)}</span>`);
const music = states[4],
  edit = states[5],
  slider = $('.dial input');
const buttons = sets.map((node) => node.querySelector('.primary'));
const renderButton = (s) => {
  const button = buttons[s.chapter];
  if (!button) return;
  const [glyph, label] = action(s);
  button.innerHTML = icon(glyph) + '<span>' + label + '</span>';
  button.setAttribute('aria-disabled', String(s.phase === 'scanning'));
};
function showProgress(s) {
  const pct = Math.floor(s.progress * 100);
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
  slider.value = edit.warmth;
  $('.temp strong').textContent = 'Warmth　' + edit.warmth + '%';
  $('.dial').style.setProperty('--warm', edit.warmth + '%');
  $('.scene-image').style.filter = tone(edit.warmth / 100);
}
function refresh(s) {
  const i = s.chapter,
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
      $('.handoff p').textContent =
        phase === 'done'
          ? 'The journal is open on Android.'
          : phase === 'playing'
            ? 'Sending the link to Android…'
            : 'Send the link to your phone to keep reading.';
      break;
    case 'music':
      $('.sound').dataset.playing = String(phase === 'playing');
      $('.play-song').innerHTML = icon(action(s)[0]);
      $('.play-song').setAttribute('aria-label', action(s)[1]);
      $('.player h2').textContent = tracks[s.track];
      $('.label').style.backgroundImage = `url(assets/sleeve-${s.track}.webp)`;
      all('.songs button').forEach((b, n) => b.setAttribute('aria-pressed', String(n === s.track)));
      $('.music-error').textContent = phase === 'error' ? status(s) : '';
      break;
    case 'edit':
      $('.edit-title h2').textContent = phase === 'finished' ? 'summit.jpg' : 'One last edit.';
      $('.edit-title p').textContent =
        phase === 'finished'
          ? 'From Android to Linux, edited with the same phone.'
          : 'Use the phone as a trackpad to warm up the opening photo.';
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
  if (!flight || flight.to === i) announce(chapters[i].name + '. ' + chapters[i].summary);
}
function jump(i, instant = false) {
  // Suppress intermediate captions on a long chapter jump.
  flight = Math.abs(position - i) > 1.25 ? { from: Math.round(position), to: i } : null;
  dest = i;
  window.scrollTo({ top: stops.children[i].offsetTop, behavior: 'instant' });
  if (instant || reduced) {
    position = i;
    velocity = 0;
    activate(i);
  }
  invalidate();
}
function step(n) {
  return Math.max(0, Math.min(last, (n > 0 ? Math.floor(dest + 0.18) : Math.ceil(dest - 0.18)) + n));
}
function routeNow() {
  jump(route(location.hash), true);
}
function motion(value) {
  reduced = value;
  root.dataset.reduced = value;
  $('.motion').setAttribute('aria-pressed', value);
  if (value) jump(Math.round(dest), true);
  invalidate();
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
  button.innerHTML = `<img src="assets/sleeve-${i}.webp" alt=""/>${name}<span>0:16</span>`;
  button.onclick = () => choose(i, true);
  $('.songs').append(button);
});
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
        Object.assign(state, startChapter(n));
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
$('.chapters').onclick = () => {
  if (music.phase === 'playing') pause();
  menu.showModal();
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
$('.motion').onclick = () => motion(!reduced);
preference.onchange = (e) => motion(e.matches);
window.addEventListener('keydown', (e) => {
  if (menu.open || e.altKey || e.metaKey || e.ctrlKey || e.defaultPrevented) return;
  if (e.key === 'Escape' && current === 5 && edit.phase !== 'idle') {
    edit.phase = 'idle';
    refresh(edit);
    buttons[5].focus({ preventScroll: true });
    return;
  }
  if (e.target.matches('input')) return;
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
function readScroll() {
  const raw = clamp(scrollY / (size() * last)) * last;
  dest = Math.abs(raw - Math.round(raw)) < 0.006 ? Math.round(raw) : raw;
  if (flight && flight.to !== dest) flight = null;
  invalidate();
}
window.addEventListener('scroll', readScroll, { passive: true });
window.addEventListener('hashchange', routeNow);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && music.phase === 'playing') pause();
  prev = 0;
  invalidate();
});
function invalidate() {
  dirty = true;
  if (!frame && !document.hidden && !menu.open) frame = requestAnimationFrame(tick);
}
function tick(now) {
  frame = 0;
  if (document.hidden || menu.open) return;
  const dt = prev ? Math.min(0.4, (now - prev) / 1000) : 0;
  if (!dirty && position === dest && prev && dt < 1 / 65) {
    frame = requestAnimationFrame(tick);
    return;
  }
  dirty = false;
  prev = now;
  if (reduced) {
    position = Math.round(dest);
    velocity = 0;
  } else ({ position, velocity } = follow(position, velocity, dest, dt));
  activate(Math.round(position));
  const s = states[current],
    old = s.phase;
  const skipAnimation = reduced && (s.id === 'read' || s.id === 'pair');
  advanceDemo(s, skipAnimation ? 2 : dt);
  if (old !== s.phase) {
    refresh(s);
    announce(status(s));
  }
  if (s.phase === 'playing' && s.id !== 'music') showProgress(s);
  const hint = dest >= last - 0.18 ? 'Back to start' : dest <= 0.18 ? 'Scroll to explore' : 'Next chapter';
  if ($('.hint').textContent !== hint) $('.hint').textContent = hint;
  $('.progress button').style.setProperty('--cursor', (position * 100) / 0.76 + '%');
  if (position === dest) flight = null;
  const parallax = renderScene(position, states, dt, reduced, flight);
  const animate =
    s.phase === 'playing' ||
    s.phase === 'scanning' ||
    (!reduced && (dest !== position || current < 3 || parallax));
  if (!frame && (animate || dirty)) frame = requestAnimationFrame(tick);
  else if (!frame) prev = 0;
}
history.scrollRestoration = 'manual';
root.dataset.reduced = reduced;
$('.motion').setAttribute('aria-pressed', reduced);
states.forEach(refresh);
const observer = new ResizeObserver(() => {
  resize();
  invalidate();
});
observer.observe($('.stage'));
observer.observe($('.copy'));
window.addEventListener('resize', () => {
  resize();
  readScroll();
});
window.addEventListener(
  'pointermove',
  (e) => {
    if (!reduced && (current === 3 || current === 4) && e.pointerType !== 'touch') invalidate();
  },
  { passive: true },
);
root.addEventListener('pointerleave', invalidate);
resize();
routeNow();
