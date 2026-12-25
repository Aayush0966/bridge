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
          <div class="display"></div><i class="sheen"></i>${systemBar}
          <div class="gesture"></div>
        </div>
      </div>
    </div>`;
  document.querySelector('.laptop').innerHTML = `
    <div class="lid">${shell(9)}
      <div class="bezel">
        <div class="glass">
          <div class="display"></div><i class="sheen"></i>${desktopBar}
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

export function tone(amount) {
  return `sepia(${Math.abs(amount - 0.5) * 0.93}) saturate(${1.14 + amount * 0.4}) hue-rotate(${amount < 0.5 ? (amount - 0.5) * -380 : 0}deg) brightness(${0.86 + amount * 0.26})`;
}
