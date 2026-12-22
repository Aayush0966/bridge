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

const screens = {
  phone: () => document.querySelector('.phone .display'),
  laptop: () => document.querySelector('.laptop .display'),
};

export const tracks = ['Last Light', 'Monsoon', 'Daybreak'];
const music = `<div class="music">
  <div class="cover"></div>
  <div class="now"><small>Morphenium</small><b class="track"></b>
  <div class="trackline"><i></i></div><div class="transport">
    ${icon('next')}${icon('play')}${icon('next')}
  </div></div>
</div>`;
const progress = `<div class="file">
  <div class="fileIcon">${icon('wifi')}</div>
  <div class="filename"><strong></strong><small></small></div>
  <div class="meter"><i></i></div><b class="percent"></b>
</div>`;

export function mountChapter(design, chapter) {
  const phone = screens.phone(),
    desktop = screens.laptop();
  if (chapter === 2) {
    phone.innerHTML = desktop.innerHTML = music;
  } else if (chapter === 1 || design === 'pocket') {
    phone.innerHTML = desktop.innerHTML = progress;
  } else if (design === 'aurora') {
    phone.innerHTML = `<div class="thumbnail"></div>
      <div class="sheet"><strong>Share</strong><div>${icon('arch')}Bridge<b>›</b></div></div>`;
    desktop.innerHTML = `<div class="viewer"><span>summit.jpg</span><div class="thumbnail"></div></div>`;
  } else {
    phone.innerHTML = desktop.innerHTML = `<div class="photo"></div>`;
  }
  const cargo = document.querySelectorAll('.cargo');
  const forms =
    chapter === 2
      ? ['record']
      : chapter === 1
        ? ['package']
        : design === 'pocket'
          ? ['folder', 'picture', 'record']
          : ['picture'];
  cargo.forEach((el, i) => {
    const type = forms[i];
    el.hidden = !type;
    if (!type) return;
    el.className = 'cargo ' + type;
    const face = type === 'record' ? icon('note') : type === 'package' ? 'APK' : '';
    el.innerHTML = `<div>${face}</div>`;
  });
}

export function refreshDisplays({ chapter, design, phase, track, progress }) {
  if (chapter === 2) {
    for (const el of document.querySelectorAll('.music')) {
      el.querySelector('.track').textContent = tracks[track];
      el.querySelector('.cover').dataset.track = track;
      el.querySelector('.transport svg:nth-child(2) use').setAttribute(
        'href',
        phase === 'playing' ? '#pause' : '#play',
      );
    }
    return;
  }
  const reverse = chapter === 1;
  const waiting = phase === 'offline',
    done = phase === 'done';
  for (const [device, getScreen] of Object.entries(screens)) {
    const box = getScreen().querySelector('.file');
    if (!box) continue;
    const sender = (device === 'phone') !== reverse;
    const title =
      reverse && phase === 'idle'
        ? 'Ready'
        : done
          ? sender
            ? 'Sent'
            : 'Received'
          : waiting
            ? 'Wi-Fi lost'
            : phase === 'paused'
              ? 'Paused'
              : sender
                ? 'Sharing'
                : 'Receiving';
    box.querySelector('strong').textContent = title;
    box.querySelector('small').textContent = reverse ? 'Bridge.apk' : '3 items';
    const pct = Math.round(100 * progress);
    box.querySelector('.percent').textContent = pct + '%';
    box.querySelector('.meter i').style.transform = `scaleX(${progress})`;
  }
  if (!reverse && design === 'aurora') {
    screens.phone().querySelector('.sheet strong').textContent = done
      ? 'Sent to Linux'
      : phase === 'playing'
        ? 'Sharing…'
        : 'Share';
  }
}
