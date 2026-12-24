import { act, advanceDemo, chapters, resetDemo, two, tracks, action, status, route } from './demo.js';
import { displayChapter, refreshDisplays, tone } from './devices.js';
import { resizeScene, renderScene } from './scene.js';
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
const s = { reduced: preference.matches };
const announce = (message) => ($('#announce').textContent = message);
let dest = 0,
  position = 0,
  velocity = 0,
  flight = null,
  prev = 0,
  frame = 0,
  dirty = true,
  lastPct = -1;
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
const finish = document.createElement('div');
finish.className = 'final-print';
finish.setAttribute('aria-hidden', 'true');
$('.world').after(finish);
function trackpad() {
  const pad = $('.pad');
  const active = s.phase === 'active';
  $('.phone').setAttribute('aria-hidden', String(!active));
  if (!active) {
    pad.removeAttribute('tabindex');
    pad.removeAttribute('role');
    pad.onpointerdown = pad.onpointermove = pad.onkeydown = null;
    return;
  }
  pad.tabIndex = 0;
  pad.setAttribute('role', 'slider');
  pad.setAttribute('aria-label', 'Photo warmth');
  pad.setAttribute('aria-valuenow', s.warmth);
  const change = (value) => {
    s.warmth = Math.round(clamp(value / 100) * 100);
    pad.setAttribute('aria-valuenow', s.warmth);
    $('.status').textContent = status(s);
    refreshDisplays(s);
    invalidate();
  };
  const drag = (e) => change((e.offsetX / pad.clientWidth - 0.1) * 125);
  pad.onpointerdown = (e) => {
    pad.setPointerCapture(e.pointerId);
    drag(e);
  };
  pad.onpointermove = (e) => {
    if (pad.hasPointerCapture(e.pointerId)) drag(e);
  };
  pad.onkeydown = (e) => {
    const values = {
      ArrowRight: s.warmth + 5,
      ArrowLeft: s.warmth - 5,
      ArrowUp: s.warmth + 5,
      ArrowDown: s.warmth - 5,
      Home: 0,
      End: 100,
    };
    if (Object.hasOwn(values, e.key)) {
      e.preventDefault();
      change(values[e.key]);
    }
  };
}
function refresh() {
  const [glyph, label] = action(s);
  root.dataset.phase = s.phase;
  $('.demo use').setAttribute('href', '#' + glyph);
  $('.demo span').textContent = label;
  $('.demo').setAttribute('aria-disabled', String(s.phase === 'scanning'));
  $('.skip').hidden = $('.level').hidden = s.id !== 'music';
  $('.stop').hidden = s.phase !== 'active';
  $('.status').textContent = status(s);
  if (s.id === 'edit') {
    trackpad();
    finish.style.filter = tone(s.warmth / 100);
    if (s.phase === 'finished') {
      $('h1 span').textContent = 'summit.jpg';
      $('h1').setAttribute('aria-label', 'summit.jpg');
      $('h1 em').textContent = '';
      $('.description').textContent = 'From Android to Linux, edited with the same phone.';
    }
  }
  refreshDisplays(s);
  lastPct = -1;
  invalidate();
}
function show(index) {
  if (s.id === 'music') player.clearPlayer();
  $('.phone').setAttribute('aria-hidden', 'true');
  resetDemo(s, index);
  const chapter = chapters[index];
  root.dataset.scene = chapter.id;
  root.dataset.side = chapter.side;
  $('.feature').innerHTML = `<b>${two(index + 1)}</b> /　${chapter.name}`;
  $('h1 span').textContent = chapter.title[0];
  $('h1').setAttribute('aria-label', chapter.title.join(' '));
  $('h1 em').textContent = chapter.title[1];
  $('.description').textContent = chapter.description;

  $('.progress b').textContent = two(index + 1);
  all('[data-step]').forEach((btn) => {
    if (+btn.dataset.step === index) btn.setAttribute('aria-current', 'step');
    else btn.removeAttribute('aria-current');
  });
  displayChapter(s);
  refresh();
  resizeScene();
  if (!flight || flight.to === index) announce(chapter.name + '. ' + chapter.description);
  history.replaceState(null, '', '#' + chapter.id);
}

function jump(index) {
  // Native scroll owns the destination, while the same camera handles keys,
  // chapter links and wheel input. A new gesture can interrupt any move.
  flight = !s.reduced && Math.abs(index - position) > 1.25 ? { from: position, to: index } : null;
  dest = index;
  window.scrollTo({ top: stops.children[index].offsetTop, behavior: 'instant' });
  if (s.reduced) {
    position = index;
    velocity = 0;
    show(index);
  } else if (index === s.chapter && s.phase === 'finished') show(index);
  invalidate();
}
function openRoute() {
  flight = null;
  velocity = 0;
  dest = position = route(location.hash);
  window.scrollTo({ top: stops.children[dest].offsetTop, behavior: 'instant' });
  show(dest);
}
function step(direction) {
  const start = direction > 0 ? Math.floor(dest + 0.14) : Math.ceil(dest - 0.14);
  return Math.max(0, Math.min(last, start + direction));
}
function playSong() {
  s.phase = 'playing';
  player.play(s.track, () => {
    if (s.id === 'music') {
      s.phase = 'error';
      refresh();
    }
  });
}
function pauseSong() {
  player.pause();
  s.phase = 'paused';
  refresh();
}
function skip() {
  s.track = (s.track + 1) % tracks.length;
  if (s.phase === 'playing') playSong();
  else {
    player.clearPlayer();
    s.phase = 'idle';
  }
  refresh();
  announce(status(s));
}
player.onEnd(() => {
  if (s.id === 'music' && s.phase === 'playing') {
    if (s.track < tracks.length - 1) skip();
    else pauseSong();
  }
});
$('.level input').oninput = (e) => player.volume(e.target.value);
$('.skip').onclick = skip;
$('.demo').onclick = () => {
  if (s.phase === 'scanning') return;
  if (s.phase !== 'finished' && dest !== s.chapter) jump(s.chapter);
  if (s.reduced) prev = 0;
  if (s.phase === 'finished') {
    jump(0);
    return;
  }
  if (s.id === 'music') {
    if (s.phase === 'playing') pauseSong();
    else playSong();
  } else if (s.phase === 'active' && !s.reduced) {
    // Take the last frame out of the laptop and let it fill the viewport.
    const rect = $('.exposure').getBoundingClientRect();
    act(s);
    finish.animate(
      [
        {
          transform:
            'translate(' +
            rect.x +
            'px,' +
            rect.y +
            'px) scale(' +
            rect.width / innerWidth +
            ',' +
            rect.height / innerHeight +
            ')',
          opacity: 0.88,
        },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 850, easing: 'cubic-bezier(.18,.84,.25,1)' },
    );
  } else act(s);
  refresh();
  if (s.phase === 'active') $('.pad').focus({ preventScroll: true });
  announce(status(s) || action(s)[1]);
};
function stopEditing() {
  s.phase = 'idle';
  refresh();
  $('.demo').focus({ preventScroll: true });
  announce('Trackpad off');
}
$('.stop').onclick = stopEditing;
$('.brand').onclick = () => jump(0);
$('.explore').onclick = () => jump(dest >= last - 0.14 ? 0 : step(1));
$('.chapters').onclick = () => {
  if (s.phase === 'active') stopEditing();
  if (s.id === 'music' && s.phase === 'playing') pauseSong();
  menu.showModal();
};
menu.addEventListener('close', () => {
  prev = 0;
  invalidate();
});
menu.onclick = (e) => {
  if (e.target === menu) {
    const r = menu.getBoundingClientRect();
    if (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom)
      menu.close();
  }
};
all('[data-step]').forEach(
  (btn) =>
    (btn.onclick = () => {
      if (menu.open) menu.close();
      jump(+btn.dataset.step);
    }),
);
function motion(value) {
  s.reduced = value;
  if (value) flight = null;
  root.dataset.reduced = value;
  $('.motion').setAttribute('aria-pressed', value);
  invalidate();
}
$('.motion').onclick = () => motion(!s.reduced);
preference.onchange = (e) => motion(e.matches);

function invalidate() {
  dirty = true;
  if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
}
function tick(now) {
  frame = 0;
  if (document.hidden || menu.open) return;
  const dt = prev ? Math.min(0.3, (now - prev) / 1000) : 0;
  if (!dirty && position === dest && prev && dt < 1 / 65) {
    frame = requestAnimationFrame(tick);
    return;
  }
  prev = now;

  if (s.reduced) {
    position = Math.round(dest);
    velocity = 0;
  } else ({ position, velocity } = follow(position, velocity, dest, dt));
  // Keep the full-screen photograph until a viewer starts scrolling back.
  if (s.phase === 'finished' && dest < last - 0.02 && position < last - 0.02) {
    finish.getAnimations().forEach((animation) => animation.cancel());
    show(last);
  }
  if (s.phase === 'active' && Math.abs(position - last) > 0.17) stopEditing();
  if (flight && Math.abs(position - flight.to) < 0.09) flight = null;
  const index = Math.round(position);
  if (index !== s.chapter) show(index);
  const hint = dest >= last - 0.14 ? 'Back to start' : dest <= 0.14 ? 'Scroll to explore' : 'Next chapter';
  if ($('.hint').textContent !== hint) $('.hint').textContent = hint;
  const old = s.phase;
  advanceDemo(s, dt);
  if (old !== s.phase) {
    refresh();
    announce(status(s));
  }
  if (s.phase === 'scanning')
    $('.target i').style.transform = `translateY(${s.reduced ? 105 : 205 * s.progress}px)`;
  if (s.id === 'music') {
    const time = player.time();
    all('.trackline').forEach((bar) => bar.style.setProperty('--time', time));
  } else if (s.phase === 'playing' && lastPct !== Math.round(s.progress * 100)) {
    lastPct = Math.round(s.progress * 100);
    refreshDisplays(s);
    $('.status').textContent = status(s);
  }
  if (!s.reduced || dirty)
    renderScene(s, position, dt, s.id === 'music' ? player.spectrum() : null, flight);
  dirty = false;
  if (
    !frame &&
    ((!s.reduced && s.phase !== 'finished') ||
      s.phase === 'playing' ||
      s.phase === 'scanning' ||
      (!s.reduced && position !== dest))
  )
    frame = requestAnimationFrame(tick);
}
window.addEventListener('keydown', (e) => {
  if (menu.open || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || e.target.matches('input'))
    return;
  if (e.key === 'Escape' && s.phase === 'active') {
    stopEditing();
    return;
  }
  if (e.key === 'Escape' && s.phase === 'finished') {
    show(last);
    return;
  }
  const pages = {
    ArrowDown: 1,
    ArrowRight: 1,
    PageDown: 1,
    ArrowUp: -1,
    ArrowLeft: -1,
    PageUp: -1,
    Home: -last,
    End: last,
  };
  if (Object.hasOwn(pages, e.key)) {
    e.preventDefault();
    jump(step(pages[e.key]));
  }
});
window.addEventListener(
  'scroll',
  () => {
    const raw = clamp(scrollY / (size() * last)) * last;
    dest = Math.abs(raw - Math.round(raw)) < 0.006 ? Math.round(raw) : raw;
    if (!s.reduced && Math.abs(dest - position) > 1.25) {
      flight = { from: flight?.from ?? position, to: dest };
    } else if (flight && Math.abs(dest - flight.to) > 0.006) {
      // The user has taken over mid-move. Restore nearby content instead of
      // forcing a trip to the chapter originally selected.
      flight = null;
    }
    invalidate();
  },
  { passive: true },
);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && s.phase === 'active') stopEditing();
  if (document.hidden && s.id === 'music' && s.phase === 'playing') pauseSong();
  prev = 0;
  invalidate();
});
const observer = new ResizeObserver(() => {
  resizeScene();
  invalidate();
});
observer.observe($('.world'));
observer.observe($('.copy'));
history.scrollRestoration = 'manual';
window.addEventListener('hashchange', openRoute);
motion(s.reduced);
openRoute();
