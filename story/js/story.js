import { mountChapter, refreshDisplays, tracks } from './devices.js';
import { resizeScene, renderScene } from './scene.js';
import { resetDemo, toggleDemo, advanceDemo, nextTrack, actionLabel } from './demo.js';

const $ = (s) => document.querySelector(s);
const all = (s) => document.querySelectorAll(s);
const root = document.documentElement;
const designs = ['aurora', 'pocket', 'glow'];
const titles = {
  aurora: [
    ['Copy here.', 'Paste there.'],
    ['Wi-Fi drops.', 'Files wait.'],
    ['Your phone.', 'Your remote.'],
  ],
  pocket: [
    ['Send it', 'over'],
    ['Keep', 'going'],
    ['Press', 'play'],
  ],
  glow: [
    ['Across', 'screens.'],
    ['Halfway', 'there.'],
    ['In', 'sync.'],
  ],
};
const features = ['Bridge Drop', 'Resume a transfer', 'Morphenium'];
const lead = {
  aurora: 'Send a screenshot from Android to your Linux laptop over Wi-Fi.',
  pocket: 'Share files between Android and Linux over local Wi-Fi.',
  glow: 'Share moments between Android and Linux over Wi-Fi.',
};
const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
const steps = $('.stops');
const menu = $('#contents');
const state = { design: 'aurora', chapter: 0, reduced: reduceQuery.matches };
let scroll = 0,
  previousTime = 0,
  lastValue = -1,
  frame = 0,
  dirty = true;

function route() {
  const [theme, num] = location.hash.slice(1).split('/');
  return {
    design: designs.includes(theme) ? theme : 'aurora',
    chapter: ['1', '2', '3'].indexOf(num) > 0 ? Number(num) - 1 : 0,
  };
}
function address() {
  history.replaceState(null, '', '#' + state.design + '/' + (state.chapter + 1));
}
function jump(n, instant = false) {
  window.scrollTo({
    top: steps.children[n].offsetTop,
    behavior: instant || state.reduced ? 'instant' : 'smooth',
  });
}
function statusMessage() {
  const { chapter, phase, progress, track } = state;
  if (phase === 'idle') return '';
  if (chapter === 2) return tracks[track] + (phase === 'playing' ? ' · Playing on Linux' : ' · Paused');
  if (phase === 'offline') return 'Wi-Fi lost · 50% saved';
  if (phase === 'done')
    return chapter === 0
      ? state.design === 'pocket'
        ? '3 items received on Linux'
        : 'Ready to paste on Linux'
      : 'Bridge.apk received on Android';
  const percent = Math.round(progress * 100);
  if (phase === 'paused') return 'Paused · ' + percent + '%';
  return (
    (chapter === 0 ? 'To Linux' : progress > 0.5 ? 'Resuming on Android' : 'To Android') +
    ' · ' +
    percent +
    '%'
  );
}
function syncActions() {
  root.dataset.phase = state.phase;
  $('.demo span').textContent = actionLabel(state);
  const glyph = state.phase === 'playing' ? 'pause' : state.phase === 'done' ? 'replay' : 'play';
  $('.demo use').setAttribute('href', '#' + glyph);
  $('.skip').hidden = state.chapter !== 2;
  const status = $('.status');
  status.setAttribute('aria-live', state.phase === 'playing' && state.chapter !== 2 ? 'off' : 'polite');
  status.textContent = statusMessage();
  refreshDisplays(state);
  lastValue = -1;
  invalidate();
}

function renderChapter(transition) {
  const { chapter, design } = state;
  root.dataset.chapter = chapter;
  const number = '0' + (chapter + 1);
  all('.number,.progress b').forEach((node) => (node.textContent = number));
  all('.feature').forEach((node) => (node.textContent = features[chapter]));
  all('[data-step]').forEach((node) => {
    if (+node.dataset.step === chapter) node.setAttribute('aria-current', 'step');
    else node.removeAttribute('aria-current');
  });
  const [title, emphasis] = titles[design][chapter];
  $('h1 span').textContent = title;
  $('h1 em').textContent = emphasis;
  $('.description').textContent = [
    lead[design],
    'Send an APK to Android. Resume the transfer when Wi-Fi returns.',
    'Control Morphenium on Linux from Android. Try the silent demo.',
  ][chapter];
  $('.hint').textContent =
    chapter === 2 ? 'Back to start' : chapter === 1 ? 'Next chapter' : 'Scroll to explore';
  $('#announcement').textContent = features[chapter] + '. ' + $('.description').textContent;
  if (transition && !state.reduced) {
    for (const node of all('.copy,.controls')) {
      node.animate(
        [
          { opacity: 0, transform: 'translateY(15px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: 420, easing: 'cubic-bezier(.21,.84,.25,1)' },
      );
    }
  }
  mountChapter(design, chapter);
  if (transition && !state.reduced) {
    all('.display').forEach((screen) =>
      screen.animate(
        [
          { opacity: 0, transform: 'translateY(7%)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: 480, easing: 'cubic-bezier(.2,.7,.25,1)' },
      ),
    );
  }
  syncActions();
}

function setDesign(design, transition = true) {
  // A completed transfer no longer has an object in flight. Restore the
  // opening pose when comparing the next design, keeping live demos intact.
  if (state.phase === 'done' && design !== state.design) resetDemo(state);
  state.design = design;
  root.dataset.design = design;
  $('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--paper').trim();
  all('[data-theme]').forEach((btn) => btn.setAttribute('aria-pressed', btn.dataset.theme === design));
  renderChapter(transition);
  resizeScene(design);
  if (transition && !state.reduced) {
    $('.world').animate([{ opacity: 0.28 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' });
  }
  address();
}
function motion(value) {
  state.reduced = value;
  root.dataset.reduced = value;
  $('.motion').setAttribute('aria-pressed', value);
  invalidate();
}

function syncScroll() {
  scroll = Math.max(0, Math.min(2, scrollY / Math.max(1, steps.children[1].offsetTop)));
  const chapter = Math.round(scroll);
  if (chapter !== state.chapter) {
    state.chapter = chapter;
    resetDemo(state);
    renderChapter(true);
    address();
  }
  invalidate();
}

function invalidate() {
  dirty = true;
  if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
}
function tick(now) {
  frame = 0;
  if (document.hidden || menu.open) return;
  const dt = previousTime ? Math.min(0.4, (now - previousTime) / 1000) : 0;
  if (!dirty && dt < 1 / 65 && !state.reduced) {
    frame = requestAnimationFrame(tick);
    return;
  }
  previousTime = now;
  const { phase, track } = state;
  advanceDemo(state, dt);
  if (state.phase !== phase || state.track !== track) syncActions();
  const value = Math.round(100 * state.progress);
  if (lastValue !== value) {
    lastValue = value;
    if (state.chapter === 2) {
      all('.trackline').forEach((line) => line.style.setProperty('--time', state.progress));
    } else {
      refreshDisplays(state);
      $('.status').textContent = statusMessage();
    }
  }
  if (!state.reduced || dirty) renderScene(state, scroll, dt);
  dirty = false;
  if ((!state.reduced || state.phase === 'playing') && !frame) frame = requestAnimationFrame(tick);
}

$('.demo').addEventListener('click', () => {
  toggleDemo(state);
  syncActions();
});
$('.skip').addEventListener('click', () => {
  nextTrack(state);
  state.phase = 'playing';
  syncActions();
});
$('.brand').addEventListener('click', () => jump(0));
$('.explore').addEventListener('click', () => jump((state.chapter + 1) % 3));
all('[data-theme]').forEach((node) =>
  node.addEventListener('click', () => {
    if (state.design !== node.dataset.theme) setDesign(node.dataset.theme);
  }),
);
$('.chapters').addEventListener('click', () => menu.showModal());
menu.addEventListener('click', (event) => {
  if (event.target !== menu) return;
  const rect = menu.getBoundingClientRect();
  if (
    event.clientX < rect.left ||
    event.clientY < rect.top ||
    event.clientX > rect.right ||
    event.clientY > rect.bottom
  )
    menu.close();
});
menu.addEventListener('close', () => {
  previousTime = 0;
  invalidate();
});
all('[data-step]').forEach((btn) =>
  btn.addEventListener('click', () => {
    if (menu.open) menu.close();
    jump(Number(btn.dataset.step));
  }),
);
$('.motion').addEventListener('click', () => motion(!state.reduced));
reduceQuery.addEventListener('change', (event) => motion(event.matches));
window.addEventListener('keydown', (event) => {
  if (menu.open || event.altKey || event.ctrlKey || event.metaKey) return;
  const pages = {
    ArrowDown: 1,
    ArrowRight: 1,
    PageDown: 1,
    ArrowUp: -1,
    ArrowLeft: -1,
    PageUp: -1,
    Home: -2,
    End: 2,
  };
  if (Object.hasOwn(pages, event.key)) {
    event.preventDefault();
    jump(Math.max(0, Math.min(2, state.chapter + pages[event.key])));
  }
  if (/^[123]$/.test(event.key) && !event.repeat) setDesign(designs[+event.key - 1]);
});
window.addEventListener('scroll', syncScroll, { passive: true });
document.addEventListener('visibilitychange', () => {
  previousTime = 0;
  invalidate();
});
new ResizeObserver(() => {
  resizeScene(state.design);
  invalidate();
}).observe($('.world'));

history.scrollRestoration = 'manual';
function openRoute() {
  const target = route();
  state.chapter = scroll = target.chapter;
  resetDemo(state);
  setDesign(target.design, false);
  jump(state.chapter, true);
}
window.addEventListener('hashchange', openRoute);
motion(state.reduced);
openRoute();
