// All lengths in model space. The laptop's origin is the middle of the hinge.
// A stack of bevels rounds the metal edges without a texture or a WebGL dependency.
export const icon = (name) => `<svg aria-hidden="true"><use href="#${name}"></use></svg>`;

function shell(depth) {
  const layers = Math.ceil(depth / 2.5);
  return Array.from(
    { length: layers },
    (_, n) => `<i class="bevel" style="transform:translateZ(-${depth - n * 2.5}px)"></i>`,
  ).join('');
}

const systemBar = `<div class="system"><b>10:24</b><i></i>${icon('wifi')}<span></span></div>`;
const desktopBar = `<div class="panel">
    ${icon('arch')}<strong>Hyprland</strong><b>1</b>2　 3　 4
    <i></i>${icon('wifi')}<span></span>10:24
  </div>`;

function keyboard() {
  const rows = [
    'esc F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 ⏻',
    '~ 1 2 3 4 5 6 7 8 9 0 – + ⌫',
    'tab Q W E R T Y U I O P [ ] |',
    'caps A S D F G H J K L : ’ enter',
    'shift Z X C V B N M , . / shift',
    'ctrl fn ◆ alt _ alt ctrl ← ↑ ↓ →',
  ];
  return rows
    .map(
      (row) =>
        `<div>${row
          .split(' ')
          .map(
            (key) =>
              `<span style="flex:${key === '_' ? 6 : key.length >= 4 ? 1.76 : 1}">${key === '_' ? '' : key}</span>`,
          )
          .join('')}</div>`,
    )
    .join('');
}

export function mountDevices() {
  document.querySelector('.phone').innerHTML = `
    <div class="handset">${shell(22)}
      <i class="volume"></i><i class="power"></i>
      <div class="bezel">
        <div class="glass">
          <div class="display"></div>${systemBar}
          <div class="gesture"></div>
        </div>
      </div>
    </div>`;
  document.querySelector('.laptop').innerHTML = `
    <div class="lid">${shell(9)}
      <div class="bezel">
        <div class="glass">
          <div class="display"></div>${desktopBar}
        </div>
      </div>
    </div>
    <div class="base">${shell(15)}
      <div class="aluminum">
        <div class="keyboard">${keyboard()}</div>
        <div class="touchpad"></div>
      </div>
    </div>`;
}

import { tracks } from './demo.js';
const get = (s) => document.querySelector(s);
const all = (s) => document.querySelectorAll(s);
const music = `<div class="music"><div class="cover"></div>
  <div class="now"><small>Morphenium</small><b class="track"></b>
  <div class="trackline"><i></i></div><div class="transport">
    ${icon('next')}${icon('play')}${icon('next')}
  </div></div></div>`;
const progress = `<div class="file">
  <div class="fileIcon">${icon('wifi')}</div>
  <div class="filename"><strong>Ready</strong><small>Bridge.apk</small></div>
  <div class="meter"><i></i></div><b class="percent"></b></div>`;
const journal = `<div class="journal">
  <div class="address">${icon('link')} fieldnotes.example / dusk</div>
  <div class="article"><small>FIELD NOTES　 07</small><b>Above the<br/>cloud line</b></div>
  <div class="entry">At dusk, the last patch of sun moved up the ridge.</div></div>`;
const qr = `<div class="qr"></div>`;
const badge = `<div class="verify">${icon('arch')}<small>Compare the codes</small><b>482 916</b><span>Waiting for confirmation</span></div>`;
const screens = {
  drop: [
    `<div class="thumbnail"></div><div class="sheet"><strong>Share</strong><div>${icon('arch')}Bridge<b>›</b></div></div>`,
    '<div class="viewer"><span>summit.jpg</span><div class="thumbnail"></div></div>',
  ],
  pair: [
    `<div class="pair"><div class="target">${qr}<i></i></div>Scan invitation${badge}</div>`,
    `<div class="pair"><div class="invitation">${qr}<div>Pair with<br/>CachyOS<small>Single-use invitation</small></div></div>${badge}</div>`,
  ],
  resume: [progress, progress],
  read: [
    `<div class="waiting">${icon('link')}<strong>Incoming page</strong><span>From CachyOS</span></div>${journal}`,
    journal,
  ],
  music: [music, music],
  edit: [
    `<div class="pad"><b>${icon('touch')} Trackpad</b><i></i><div class="finger"></div><span>Session off</span></div>`,
    `<div class="develop"><div class="exposure"></div><i class="cursor"></i>
  <div class="tools"><b>summit.jpg</b> Warmth<i></i><span></span></div></div>`,
  ],
};
const parcel = {
  drop: '<div></div>',
  resume:
    '<div class="parcel">' +
    ['front', 'left', 'right', 'top', 'bottom', 'back']
      .map((side) => `<i class="${side}">${side === 'front' ? 'APK' : ''}</i>`)
      .join('') +
    '</div>',
  read: journal,
  music: '<div class="vinyl"><div class="cover"></div></div>',
};

export function displayChapter(s) {
  const [phone, desktop] = screens[s.id];
  get('.phone .display').innerHTML = phone;
  get('.laptop .display').innerHTML = desktop;
  const cargo = get('.cargo');
  cargo.className = 'cargo ' + s.id;
  cargo.innerHTML = parcel[s.id] || '';
  if (!s.reduced) {
    all('.display').forEach((el) =>
      el.animate(
        [
          { opacity: 0, transform: 'translateY(18px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 370, easing: 'ease-out' },
      ),
    );
  }
}
export function refreshDisplays(s) {
  const { id, phase, track, progress } = s;
  if (id === 'music') {
    all('.track').forEach((el) => (el.textContent = tracks[track]));
    all('.cover').forEach((el) => (el.style.backgroundImage = `url(assets/sleeve-${track}.webp)`));
    all('.transport svg:nth-child(2) use').forEach((el) =>
      el.setAttribute('href', phase === 'playing' ? '#pause' : '#play'),
    );
  }
  if (id === 'drop')
    get('.sheet strong').textContent =
      phase === 'done' ? 'Sent to Linux' : phase === 'playing' ? 'Sharing…' : 'Share';
  if (id === 'pair') {
    for (const el of all('.verify')) {
      const phone = el.closest('.phone');
      const paired = phase === 'done';
      el.querySelector('small').textContent = paired ? 'Paired with' : 'Compare the codes';
      el.querySelector('b').textContent = paired ? (phone ? 'CachyOS' : 'Android') : '482 916';
      el.querySelector('span').textContent = paired
        ? 'Local Wi-Fi'
        : phase === 'phone' && phone
          ? 'Confirmed'
          : 'Waiting for confirmation';
    }
  }
  if (id === 'resume') {
    for (const el of all('.file')) {
      const sender = !!el.closest('.laptop');
      el.querySelector('strong').textContent = {
        idle: 'Ready',
        offline: 'Wi-Fi lost',
        paused: 'Paused',
        done: sender ? 'Sent' : 'Received',
        playing: sender ? 'Sending' : 'Receiving',
      }[phase];
      el.querySelector('.percent').textContent = Math.round(progress * 100) + '%';
      el.querySelector('.meter i').style.transform = `scaleX(${progress})`;
    }
  }
  if (id === 'edit') {
    get('.pad span').textContent = phase === 'active' ? 'Drag to adjust' : 'Session off';
    get('.tools span').textContent = s.warmth + '%';
    const warmth = s.warmth / 100;
    get('.develop').style.setProperty('--warm', warmth);
    get('.finger').style.left = 10 + 80 * warmth + '%';
    get('.cursor').style.left = 12 + 74 * warmth + '%';
    get('.exposure').style.filter = tone(warmth);
  }
}
export function tone(amount) {
  return `sepia(${Math.abs(amount - 0.5) * 0.93}) saturate(${1.14 + amount * 0.4}) hue-rotate(${amount < 0.5 ? (amount - 0.5) * -380 : 0}deg) brightness(${0.86 + amount * 0.26})`;
}
