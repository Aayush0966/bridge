'use strict';
const $ = (selector) => document.querySelector(selector);
const paths = {
  gear: 'M4 7h8m4 0h4M4 17h4m4 0h8M16 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0M12 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  folder: 'M3 19V5h7l2 3h9v11zM12 10v6m-3-3 3 3 3-3',
  controls: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M3 14h18m-9 0v6',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  scan: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5m3-3h10',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  close: 'M6 6l12 12M6 18 18 6',
  files: 'M3 19V5h7l2 3h9v11zM3 11h18',
  text: 'M8 5H5v16h14V5h-3M8 3h8v5H8zM9 12h6m-6 4h4',
  send: 'M3 11 21 3l-7 18-3-8zm8 2L21 3',
  bell: 'M4 17h16l-2-3V9a6 6 0 1 0-12 0v5zm6 3q2 2 4 0',
  play: 'M7 4v16l12-8z',
  pause: 'M8 5v14M16 5v14',
  prev: 'M18 5 7 12l11 7zM5 5v14',
  next: 'M6 5l11 7-11 7zM19 5v14',
  music: 'M10 17V6l10-2v11M10 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0M20 15a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  remote: 'M3 4h18v14H3zm6 17h6m-3-3v3M7 14l3-3-3-3m6 6h3',
  mic: 'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zm-4 6a7 7 0 0 0 14 0m-7 7v3',
  camera: 'M3 7h5l2-3h4l2 3h5v13H3zm13 6a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  track: 'M3 5h18v14H3zM3 14h18m-9 0v5',
  phone: 'M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1m4 17h2',
  apps: 'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',
  volume: 'M3 9h4l5-4v14l-5-4H3zm12 0q3 3 0 6m3-9q6 6 0 12',
};
const glyph = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[k] +
  '"/></svg>';
const esc = (s) =>
  String(s ?? '').replace(
    /[<>&"']/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' })[c],
  );
const fmt = (n) =>
  n >= 1048576
    ? (n / 1048576).toFixed(1) + ' MB'
    : n >= 1024
      ? Math.ceil(n / 1024) + ' KB'
      : n + ' B';
const button = (go, label, css = '', key = '') =>
  '<button data-go="' +
  go +
  '" class="' +
  css +
  '">' +
  (key ? glyph(key) : '') +
  label +
  '</button>';
const circle = (go, label, key, css = '') =>
  '<button class="round ' +
  css +
  '" aria-label="' +
  label +
  '" data-go="' +
  go +
  '">' +
  glyph(key) +
  '</button>';
const tile = (go, key, label, help) =>
  '<button class="tile" data-go="' +
  go +
  '"><span class="art">' +
  glyph(key) +
  '</span><strong>' +
  label +
  '</strong><small>' +
  help +
  '</small></button>';
const actions = (buttons) => '<div class="actions">' + buttons + '</div>';
function post(op, fields = {}) {
  const body = JSON.stringify({ op, ...fields });
  if (window.Bridge) window.Bridge.post(body);
  else if (window.webkit) window.webkit.messageHandlers.bridge.postMessage(body);
}
let state = {},
  tab = 'drop',
  chapter = 0,
  modal = '',
  noticeId = 0,
  toastTimer,
  oldStory = '',
  oldWork = '',
  oldPair = '',
  oldActivity = '',
  oldPlayer = '',
  lastOffer = '',
  apps = [],
  opening = false,
  offered = false,
  waitingForPad = false,
  privacy = false;
$('#settings').innerHTML = glyph('gear') + '<span>Settings</span>';
function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 3200);
}
const stories = [
  ['scan', 'Pair once', 'Connect securely with a single scan.'],
  ['send', 'Bridge Drop', 'Pass a file or a screenshot across Wi-Fi.'],
  ['music', 'Playback', 'Control your laptop from your phone.'],
];
function heading(tag, title, subtitle, controls = '') {
  return (
    '<div class="eyebrow">' +
    tag +
    '</div><h1>' +
    title +
    '</h1><p>' +
    subtitle +
    '</p>' +
    (controls ? actions(controls) : '')
  );
}
function story(s) {
  const target = s.phone ? 'laptop' : 'phone';
  if (s.offline)
    return heading(
      'Paused',
      'Bridge is <em>off.</em>',
      s.phone
        ? 'Restart to reconnect your devices.'
        : 'Restart the Bridge user service and reopen this window.',
      button('start', s.phone ? 'Reconnect' : 'Close', 'primary'),
    );
  if (s.code)
    return heading(
      'Verify both devices',
      'Same <em>code?</em>',
      s.phone
        ? 'Approve if your laptop shows the same six digits.'
        : 'Approve on your phone if it shows the same six digits.',
      (!s.phone ? '' : button('confirm', 'Approve', 'primary')) + button('abort', 'Cancel'),
    );
  if (s.qr)
    return heading(
      'Android · Hyprland',
      'Scan to <em>pair.</em>',
      'Open Bridge on your phone and tap Scan code. Both devices need the same Wi-Fi network.',
      button('abort', 'Cancel'),
    );
  if (s.paired) {
    const route = s.vpn ? 'Private network' : 'Wi-Fi';
    return (
      '<h1>' +
      esc(s.peer) +
      '</h1>' +
      (s.online
        ? '<p>' +
          glyph('lock') +
          'Encrypted · ' +
          route +
          (!s.phone && s.battery >= 0 ? ' · ' + s.battery + '% battery' : '') +
          '</p>'
        : '<p>' +
          (s.connecting ? 'Reconnecting…' : esc(s.problem || 'Open Bridge on both devices.')) +
          '</p>' +
          (s.phone ? actions(button('retrySheet', 'Reconnect', 'small')) : ''))
    );
  }
  if (s.connecting)
    return heading(
      'Pairing',
      'Finding <em>your laptop.</em>',
      'Checking the device identity…',
      button('abort', 'Cancel'),
    );
  const titles = [
    'Pair your <em>' + target + '.</em>',
    'Share in <em>seconds.</em>',
    'Take the <em>controls.</em>',
  ];
  const descriptions = [
    s.problem || 'Connect Android and Hyprland on the same Wi-Fi. No account or cable needed.',
    'Share from Android or pick a file on Linux. Interrupted transfers resume when you reconnect.',
    'Control Morphenium, change the volume or use your phone as a trackpad.',
  ];
  return heading(
    'Android &nbsp; / &nbsp; Hyprland',
    titles[chapter],
    esc(descriptions[chapter]),
    button(s.phone ? 'scan' : 'invite', s.phone ? 'Scan code' : 'Pair phone', 'primary', 'scan'),
  );
}
function slot(title, desc, buttons, extra = '') {
  return (
    '<div class="slot"><div><strong>' +
    esc(title) +
    '</strong><small>' +
    esc(desc) +
    '</small>' +
    extra +
    '</div>' +
    actions(buttons) +
    '</div>'
  );
}
function transfers(s) {
  let html = '';
  if (s.preparing)
    html += slot('Preparing files', 'Making a private copy for reliable delivery', '');
  if (s.attachments)
    html += slot(
      s.attachments + ' selected',
      'From Android',
      button('transfer', 'Send', 'primary small') + button('dismiss', 'Dismiss', 'small'),
    );
  if (s.shared)
    html += slot(
      'Shared text',
      s.shared,
      button('forward', 'Send to clipboard', 'primary small') +
        button('dismiss', 'Dismiss', 'small'),
    );
  if (s.phone && s.reportRequested)
    html += slot(
      'Bridge logs requested',
      'Only Bridge events and Android API version, no messages or system logs.',
      button('sendReport', 'Send logs', 'primary small') +
        button('dismissReport', 'Decline', 'small'),
    );
  if (s.text)
    html += slot(
      'From ' + s.peer,
      'Expires in two minutes',
      button('copy', 'Copy', 'primary small') +
        (/^https?:\/\//.test(s.text) ? button('open', 'Open link', 'small') : '') +
        button('clear', 'Dismiss', 'small'),
      '<p>' + esc(s.text) + '</p>',
    );
  const d = s.drops || {};
  for (const dir of ['in', 'out']) {
    const item = d[dir];
    if (!item) continue;
    const inbound = dir === 'in',
      n = inbound ? d.received : d.sent;
    const status = inbound
      ? d.verifying
        ? 'Verifying'
        : d.accepted
          ? 'Receiving'
          : 'Incoming file'
      : d.paused
        ? 'Paused'
        : !s.online
          ? 'Queued'
          : !n
            ? 'Waiting for approval'
            : 'Sending';
    const control = inbound
      ? d.verifying
        ? ''
        : (!d.accepted ? button('accept', 'Accept', 'primary small') : '') +
          button('reject', 'Decline', 'small')
      : button(d.paused ? 'resume' : 'pause', d.paused ? 'Resume' : 'Pause', 'small') +
        button('cancel', 'Cancel', 'small');
    html += slot(
      item.name,
      status + (!inbound && d.count > 1 ? ' · ' + (d.count - 1) + ' queued' : ''),
      control,
      '<small id="bytes-' +
        dir +
        '"></small><progress id="progress-' +
        dir +
        '" aria-label="' +
        status +
        '" max="' +
        Math.max(1, item.size) +
        '"></progress>',
    );
  }
  if (!s.phone && s.file) {
    html += slot(
      s.file.split('/').pop(),
      'Received on this laptop',
      (/\.(png|jpe?g|webp)$/i.test(s.file) ? button('image', 'Copy image', 'small primary') : '') +
        button('folder', 'Show received file', 'small'),
    );
  }
  if (s.streaming)
    html =
      slot(
        'Live · ' +
          ({
            mic: 'Phone microphone',
            screen: 'Screen',
            camera: 'Rear camera',
            front: 'Front camera',
          }[s.mode] || 'From Android'),
        s.mode === 'mic'
          ? s.phone || s.micReady
            ? 'Choose BridgeMicrophone in your laptop’s sound input settings'
            : 'Starting PipeWire…'
          : s.phone
            ? 'Sharing with ' + s.peer
            : 'Receiving from ' + s.peer,
        button('stop', 'Stop', 'danger small'),
      ) + html;
  return html;
}
function hasVolume(media) {
  return (
    media.volume != null &&
    String(media.volume).trim() !== '' &&
    Number.isFinite(Number(media.volume)) &&
    Number(media.volume) >= 0
  );
}
let holdVolume = 0;
function player(s) {
  if (!s.paired || (s.phone && tab !== 'remote')) return '';
  const media = s.media || {};
  if (!s.online || !(s.phone ? s.remote?.music : s.music) || !media.title) {
    if (!s.phone) return '';
    const hint = !s.online
      ? 'Connect to your laptop to control playback.'
      : !s.remote?.music
        ? 'Playback control is turned off on your laptop.'
        : 'Start a song or video on your laptop.';
    return (
      '<div class="hint">' +
      glyph('music') +
      '<div><strong>Playback</strong><small>' +
      hint +
      '</small></div></div>'
    );
  }
  return (
    '<div class="player"><div class="album">' +
    glyph('music') +
    '</div><div class="grow"><strong>' +
    esc(media.title) +
    '</strong><small>' +
    esc(media.artist || 'Laptop playback') +
    '</small></div>' +
    '<div class="tools">' +
    circle('previous', 'Previous', 'prev') +
    circle(
      'play-pause',
      media.playing ? 'Pause' : 'Play',
      media.playing ? 'pause' : 'play',
      'primary',
    ) +
    circle('next', 'Next', 'next') +
    '</div>' +
    (hasVolume(media)
      ? '<div class="line">' +
        glyph('volume') +
        '<input aria-label="Volume" id="volume" min="1" max="100" step="1" type="range"><output id="level"></output></div>'
      : '') +
    (Number(media.duration) > 0 ? '<input aria-label="Seek" id="seek" type="range">' : '') +
    '</div>'
  );
}

// Position updates must never replace an active slider, transfer action or settings form.
function updatePlayer(s) {
  const html = player(s);
  if (html !== oldPlayer && !dragging) {
    $('#playback').innerHTML = html;
    oldPlayer = html;
  }
  if (dragging) return;
  const m = s.media || {};
  if ($('#seek')) {
    $('#seek').max = Math.max(1, Math.round(Number(m.duration) / 1e6));
    $('#seek').value = Math.round(Number(m.pos) / 1e6) || 0;
  }
  if ($('#volume') && performance.now() >= holdVolume) {
    const level = Math.min(100, Math.round(Number(m.volume) * 100));
    $('#volume').value = Math.max(1, level);
    $('#level').textContent = level + '%';
  }
  for (const slider of document.querySelectorAll('.player input')) paintSlider(slider);
}
function workspace(s) {
  if (s.offline || s.qr || s.code || (s.connecting && !s.paired)) return '';
  if (!s.paired)
    return (
      '<div class="tour">' +
      stories
        .map(
          ([key, title, desc], i) =>
            '<button data-go="chapter' +
            i +
            '" class="' +
            (chapter === i ? 'active' : '') +
            '"><b>' +
            glyph(key) +
            '</b><strong>' +
            title +
            '</strong><span>' +
            desc +
            '</span></button>',
        )
        .join('') +
      '</div>'
    );
  if (tab === 'settings') return preferences(s);
  if (tab === 'drop')
    return (
      '<div class="sectionTitle"><h2>Share</h2>' +
      (!s.phone ? '<small>Or drop files anywhere in this window</small>' : '') +
      '</div>' +
      '<div class="grid">' +
      tile('choose', 'files', 'Send files', 'Photos & more') +
      tile('archive', 'folder', 'Send folder', 'Packed as a ZIP') +
      tile('sendClipboard', 'text', 'Send clipboard', 'Text or link') +
      tile('compose', 'send', 'Write text', 'Send to clipboard') +
      tile('ring', 'bell', s.phone ? 'Ring laptop' : 'Ring phone', 'Play a sound') +
      '</div>' +
      (s.phone
        ? ''
        : '<div class="sectionTitle"><h2>Phone on this laptop</h2></div><div class="grid pair">' +
          tile('mirror', 'phone', 'Phone screen', 'See and control all of it') +
          tile('apps', 'apps', 'Phone apps', 'Each one in its own window') +
          '</div>')
    );
  return (
    '<div class="sectionTitle"><h2>Controls</h2></div>' +
    tile('pad', 'track', 'Trackpad & keyboard', 'Tap, scroll or type') +
    '<div class="sectionTitle"><h3>Share live</h3></div><div class="grid live">' +
    tile('camera', 'camera', 'Rear camera', '') +
    tile('front', 'camera', 'Front camera', '') +
    tile('screen', 'remote', 'Screen', '') +
    tile('mic', 'mic', 'Phone mic', '') +
    '</div>' +
    (s.online && !s.remote?.stream
      ? '<small class="guide">Live sharing is turned off on your laptop.</small>'
      : '')
  );
}
function render(s) {
  if (s.frame) {
    if (state.streaming) {
      $('#mirror').hidden = false;
      $('#mirror').src = s.frame;
    }
    return;
  }
  if (!s.streaming) {
    $('#mirror').hidden = true;
    $('#mirror').removeAttribute('src');
  }
  if (state.online && !s.online) closeSheet();
  if (s.paired !== state.paired) {
    tab = 'drop';
    chapter = 0;
    moveScene(0);
    closeSheet();
  }
  state = s;
  delivery(s.drops, s.phone);
  const classes =
    (s.phone ? 'mobile ' : 'desktop ') +
    'view-' +
    tab +
    ' ' +
    (s.streaming ? 'streaming ' : '') +
    (s.online ? 'online ' : '') +
    (s.paired ? 'paired ' : '') +
    (s.code || s.qr ? 'pairing ' : '');
  if (document.body.className !== classes) document.body.className = classes;
  const label = s.offline
    ? 'Offline'
    : s.online
      ? 'Connected'
      : s.code || s.qr
        ? 'Pairing'
        : s.connecting
          ? 'Connecting'
          : s.paired
            ? 'Offline'
            : 'Not paired';
  if ($('#status').textContent !== label) $('#status').textContent = label;
  const title = story(s);
  $('#settings').classList.toggle('armed', Boolean(s.input));
  $('#settings span').textContent = s.input ? 'Trackpad on · Settings' : 'Settings';
  if (title !== oldStory) {
    oldStory = title;
    $('#story').innerHTML = '<div class="enter">' + title + '</div>';
  }
  const pairing = s.code
    ? '<div class="code">' + esc(s.code.slice(0, 3)) + ' ' + esc(s.code.slice(3)) + '</div>'
    : s.qr
      ? '<img alt="One-use pairing code" src="' + esc(s.qr) + '"><small></small>'
      : '';
  if (pairing !== oldPair) {
    oldPair = pairing;
    $('#pair').innerHTML = pairing;
  }
  if (s.qr && !s.code)
    $('#pair small').textContent = 'Expires in ' + s.seconds + 's · ' + s.address;
  const nav = $('nav');
  if (s.phone && s.paired) {
    if (!nav.childElementCount)
      nav.innerHTML = [
        ['drop', 'send', 'Share'],
        ['remote', 'controls', 'Controls'],
        ['settings', 'gear', 'Settings'],
      ]
        .map(
          ([key, icon, label]) =>
            '<button data-go="' + key + '"><span>' + glyph(icon) + '</span>' + label + '</button>',
        )
        .join('');
    for (const item of nav.children)
      item.setAttribute('aria-current', item.dataset.go === tab ? 'page' : 'false');
  } else if (nav.childElementCount) nav.replaceChildren();
  const activity = s.paired ? transfers(s) : '';
  if (activity !== oldActivity) {
    $('#activity').innerHTML = activity;
    oldActivity = activity;
  }
  // Keep transfer buttons mounted while the byte counter changes under a finger.
  for (const dir of ['in', 'out']) {
    const bar = $('#progress-' + dir);
    if (!bar) continue;
    const bytes = dir === 'in' ? s.drops.received : s.drops.sent;
    bar.value = bytes;
    $('#bytes-' + dir).textContent = fmt(bytes) + ' / ' + fmt(s.drops[dir].size);
  }
  const content = workspace(s);
  if (content !== oldWork) {
    $('#work').innerHTML = content;
    oldWork = content;
  }
  updatePlayer(s);
  if (modal === 'settings') {
    for (const input of document.querySelectorAll('#sheet [data-cap]')) {
      input.checked = !!s[input.dataset.cap];
    }
  }
  if (modal === 'pad' && !s.remote?.input) {
    closeSheet();
    toast('Trackpad access ended');
  }
  if (waitingForPad && s.remote?.input && modal !== 'pad') {
    waitingForPad = false;
    pad();
  }
  if (s.paired) offered = false;
  // A new laptop shows its code at once. There is nothing else to do yet.
  if (!s.phone && !s.offline && !s.paired && s.address && !s.qr && !s.code && !offered) {
    offered = true;
    post('invite');
  }
  if (s.note && s.noticeId !== noticeId) {
    toast(s.note);
    noticeId = s.noticeId;
  }
  const offer = s.drops?.in?.id || '';
  if (offer && offer !== lastOffer && !modal && tab !== 'settings')
    $('#activity').scrollIntoView({ block: 'nearest' });
  lastOffer = offer;
}
function openDrop() {
  if (!state.phone || !state.paired) return;
  closeSheet();
  select('drop');
  openSheet(
    'quick',
    'Send to ' + esc(state.peer),
    actions(
      button('choose', 'Send files', 'primary', 'files') +
        button('archive', 'Folder as ZIP', '', 'folder'),
    ),
  );
}
function openSheet(mode, title, content) {
  modal = mode;
  $('main').inert = true;
  $('#sheet').innerHTML =
    '<div class="row"><h2 id="title">' +
    title +
    '</h2>' +
    circle('back', 'Close', 'close') +
    '</div>' +
    content;
  $('#backdrop').hidden = false;
  $('#sheet').scrollTop = 0;
  $('#sheet button').focus({ preventScroll: true });
}
function closeSheet() {
  if (modal === 'link') {
    opening = false;
    post('unlink');
  }
  modal = '';
  $('main').inert = false;
  $('#backdrop').hidden = true;
  $('#sheet').replaceChildren();
}
function back() {
  if (modal) {
    closeSheet();
    return true;
  }
  if (tab !== 'drop') {
    select('drop');
    return true;
  }
  return false;
}
function select(k) {
  const changed = tab !== k;
  tab = k;
  render(state);
  if (changed && !reduced.matches)
    $('#work').animate(
      [
        { opacity: 0.5, transform: 'translateY(6px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 170, easing: 'ease-out' },
    );
  $('#scroll').scrollTop = 0;
}
function preferences(s) {
  const device =
    '<div class="device">' +
    glyph(s.phone ? 'controls' : 'remote') +
    '<div><strong>' +
    esc(s.name || 'Bridge') +
    '</strong><small>' +
    esc((s.phone ? 'Laptop address · ' : 'Address · ') + (s.address || 'Unavailable')) +
    '</small></div></div>';
  const title = s.phone && s.paired ? '<h2>Settings</h2>' : '';
  let options = title + device;
  if (s.paired) {
    if (s.phone) {
      const count = s.apps?.split(/[,\s]+/).filter(Boolean).length || 0;
      if (s.alerts)
        options +=
          '<div class="alertSetup">' +
          (s.listener
            ? button('chooseApps', 'App alerts on your laptop · ' + count, 'small')
            : button('alertsSetup', 'Show app alerts on your laptop', 'small')) +
          '</div>';
    } else if (s.input)
      options +=
        '<div class="alertSetup">' + button('disarm', 'Stop the trackpad', 'small') + '</div>';

    const caps = [
      [
        'sharing',
        'Text & links',
        'Sending text replaces the other clipboard. Links never open automatically.',
      ],
      [
        'auto',
        'Save files without asking',
        'Only from this paired device. Files never run automatically.',
      ],
      [
        'clip',
        'Shared clipboard',
        s.phone
          ? 'Allow laptop copies and the Send clipboard tile.'
          : 'Automatically send new text copies to the phone. Enable on both devices.',
      ],
      ...(s.phone
        ? [
            [
              'debug',
              'Restore wireless debugging',
              'Enable before linking to grant Bridge secure settings access over ADB. Allows wireless debugging to restart on request.',
            ],
          ]
        : [
            ['music', 'Playback control', ''],
            ['stream', 'Live camera, screen and mic', ''],
            [
              'pad',
              'Trackpad & keyboard',
              'Allow requests approved on your phone. ' + esc(s.inputStatus || ''),
            ],
            [
              'autoInput',
              'Enable input on connect',
              'Start a session when connected with Bridge open. Requires Trackpad & keyboard. Ends after five idle minutes, lock or window close.',
            ],
          ]),
      ['alerts', 'App alerts', 'Only app names. Messages stay on your phone.'],
    ];
    options +=
      '<details id="privacy"' +
      (privacy ? ' open' : '') +
      '><summary>Permissions</summary><div class="permissions">' +
      caps
        .map(
          ([key, name, detail]) =>
            '<label class="row"><span>' +
            name +
            (detail ? '<small>' + detail + '</small>' : '') +
            '</span><input type="checkbox" role="switch" data-cap="' +
            key +
            '"' +
            (s[key] ? ' checked' : '') +
            '></label>',
        )
        .join('') +
      '</div></details>';
    if (s.online && (s.phone || s.remote?.reports))
      options +=
        '<h3>Diagnostics</h3><small class="guide">Up to 48 recent Bridge events and Android API version. Your phone approves every report.</small>' +
        actions(
          s.phone
            ? button('sendReport', 'Send Bridge logs', 'small')
            : button('reportRequest', 'Request phone logs', 'small'),
        );
  } else
    options +=
      '<p>Connect both devices to the same Wi-Fi network. Open Bridge on the laptop to pair.</p>';
  return (
    options +
    actions(
      (s.phone ? button('disconnect', 'Turn off Bridge', 'small') : '') +
        (s.paired ? button('forgetSheet', 'Forget device', 'danger small') : ''),
    )
  );
}
function appRows(query) {
  const found = apps.filter((app) => app.name.toLowerCase().includes(query.trim().toLowerCase()));
  return found
    .map(
      (app) =>
        '<button class="app" data-go="launch" data-package="' +
        esc(app.package) +
        '">' +
        esc(app.name) +
        '</button>',
    )
    .join('');
}
function showApps() {
  const query = $('#find')?.value || '';
  openSheet(
    'apps',
    'Phone apps',
    apps.length
      ? '<input type="text" id="find" aria-label="Find an app" placeholder="Find an app" value="' +
          esc(query) +
          '"><div class="apps">' +
          appRows(query) +
          '</div>'
      : '<p>Reading the apps on your phone…</p>',
  );
  $('#find')?.focus({ preventScroll: true });
}
function drawCode(rows) {
  const path = rows
    .flatMap((row, y) =>
      [...row].map((dot, x) => (dot === '1' ? 'M' + x + ' ' + y + 'h1v1h-1z' : '')),
    )
    .join('');
  return (
    '<svg class="qr" role="img" aria-label="Code for Wireless debugging" viewBox="0 0 ' +
    rows.length +
    ' ' +
    rows.length +
    '" shape-rendering="crispEdges"><path d="' +
    path +
    '"/></svg>'
  );
}
function link(rows, problem) {
  openSheet(
    'link',
    'Show your phone here',
    problem
      ? '<p role="alert">' + esc(problem) + '</p>' + actions(button('link', 'Try again', 'primary'))
      : rows
        ? '<div class="scan">' +
          drawCode(rows) +
          '<ol><li>Tap the <b>Bridge notification</b> on your phone.</li>' +
          '<li>Open and turn on <b>Wireless debugging</b>.</li>' +
          '<li>Tap <b>Pair device with QR code</b> and scan this.</li></ol></div>' +
          '<small class="guide">Only needed once. Your phone opens here by itself afterwards.</small>'
        : '<p>Getting your phone ready…</p>',
  );
}
function startLink() {
  link();
  opening = true;
  post('link');
}
// Answers from the laptop's phone tools, which can take a few seconds.
function phoneResult(result) {
  if (result.op === 'code') return modal === 'link' && link(result.rows);
  opening = false;
  if (result.setup) return startLink();
  if (result.op === 'link') {
    if (modal !== 'link') return;
    if (!result.ok) return link(null, result.text);
    closeSheet();
    return wanted();
  }
  if (!result.ok) {
    if (modal === 'apps' && !apps.length) closeSheet();
    return toast(result.text || 'Could not reach the phone');
  }
  if (result.op === 'apps') {
    apps = JSON.parse(result.text);
    if (modal === 'apps') showApps();
  }
}
function onPhone(op, fields, message) {
  if (opening) return;
  opening = true;
  toast(message);
  post(op, fields);
}
const openPhone = () => onPhone('mirror', {}, 'Opening your phone…');
function openApps() {
  showApps();
  post('apps');
}
// What to continue with once the one-time setup is done.
let wanted = openPhone;
function settings() {
  if (state.phone && state.paired) return select('settings');
  openSheet('settings', 'Settings', preferences(state));
}
function pad() {
  openSheet(
    'pad',
    'Trackpad',
    '<p>Tap to click, drag to move, or scroll with two fingers.</p><div id="track">Touch here</div><input type="text" maxlength="256" id="type" aria-label="Type on your laptop" placeholder="Type on your laptop">' +
      actions(button('type', 'Send text', 'primary')),
  );
  const area = $('#track'),
    touches = new Map();
  let moved = false,
    scrolling = false,
    dx = 0,
    dy = 0,
    last = 0;
  area.onpointerdown = (e) => {
    area.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, e);
    moved = scrolling = touches.size > 1;
    dx = dy = 0;
  };
  function flush() {
    if (!moved || (!dx && !dy)) return;
    // Two fingers each report the same motion. Average their displacement for scrolling.
    const scale = scrolling ? 0.5 : 2;
    const x = Math.round(dx * scale),
      y = Math.round(dy * scale);
    if (!x && !y) return;
    post('input', { key: scrolling ? 'scroll' : 'move', x, y });
    dx -= x / scale;
    dy -= y / scale;
  }
  area.onpointermove = (e) => {
    const prev = touches.get(e.pointerId);
    if (!prev || (scrolling && touches.size < 2)) return;
    dx += e.clientX - prev.clientX;
    dy += e.clientY - prev.clientY;
    touches.set(e.pointerId, e);
    if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
    if (moved && e.timeStamp - last >= 24) {
      flush();
      last = e.timeStamp;
    }
  };
  area.onpointerup = (e) => {
    if (!touches.delete(e.pointerId)) return;
    if (!moved) post('input', { key: 'click' });
    else flush();
    dx = dy = 0;
  };
  area.onpointercancel = () => touches.clear();
}
function paintSlider(input) {
  const percent = (Number(input.value) / Number(input.max || 100)) * 100;
  input.style.setProperty('--fill', percent + '%');
}
document.addEventListener('input', (e) => {
  if (e.target.id === 'find') $('.apps').innerHTML = appRows(e.target.value);
  if (e.target.type === 'range') paintSlider(e.target);
  if (e.target.id === 'volume') $('#level').textContent = e.target.value + '%';
});
let dragging = false;
document.addEventListener('pointerdown', (e) => {
  if (e.target.type === 'range') dragging = true;
});
for (const type of ['pointerup', 'pointercancel'])
  document.addEventListener(type, () => {
    dragging = false;
  });
document.addEventListener('change', (e) => {
  const cap = e.target.dataset.cap;
  if (cap) post('grant', { cap, value: e.target.checked });
  if (e.target.type === 'range') {
    if (e.target.id === 'volume') holdVolume = performance.now() + 450;
    post('control', { key: e.target.id, value: Math.round(e.target.value) });
  }
});
document.addEventListener(
  'toggle',
  (e) => {
    if (e.target.id === 'privacy') privacy = e.target.open;
  },
  true,
);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') back();
});
document.addEventListener('click', (e) => {
  if (e.target === $('#backdrop')) return closeSheet();
  const op = e.target.closest('[data-go]')?.dataset.go;
  if (!op) return;
  if (op.startsWith('chapter')) {
    chapter = +op.slice(-1);
    moveScene(chapter);
    render(state);
    return;
  }
  if (['drop', 'remote'].includes(op)) return select(op);
  if (
    !state.online &&
    [
      'ring',
      'compose',
      'mirror',
      'apps',
      'pad',
      'mic',
      'camera',
      'front',
      'sendClipboard',
      'screen',
      'previous',
      'next',
      'play-pause',
    ].includes(op)
  )
    return toast('Connect both devices first');
  switch (op) {
    case 'settings':
      return settings();
    case 'back':
      return closeSheet();
    case 'confirm':
      return post(op, { code: state.code });
    case 'forgetSheet':
      return openSheet(
        op,
        'Forget device?',
        '<p>Remove this pairing and discard pending transfers. Also forget this device on the other screen before pairing again.</p>' +
          actions(button('forget', 'Forget device', 'danger')),
      );
    case 'forget':
      post(op);
      return closeSheet();
    case 'retrySheet':
      return openSheet(
        op,
        'Find laptop',
        '<p>Check the address in Bridge settings on Linux. Leave blank to retry the previous address.</p><input type="text" id="address" placeholder="' +
          esc(state.address) +
          '">' +
          actions(button('retry', 'Retry', 'primary')),
      );
    case 'retry':
      post(op, { address: $('#address').value.trim() });
      return closeSheet();
    case 'type':
      post('input', { key: 'type', text: $('#type').value });
      $('#type').value = '';
      return;
    case 'choose':
    case 'archive':
      closeSheet();
      return post(op);
    case 'sendReport':
    case 'reportRequest':
      post(op);
      toast(
        op === 'sendReport' ? 'Sending Bridge diagnostics' : 'Approve the report on your phone',
      );
      return;
    case 'sendClipboard':
    case 'compose':
      if (!state.sharing) {
        settings();
        toast('Text & links is turned off');
        return;
      }
      if (state.remote && !state.remote.sharing)
        return toast('Turn on Text & links in Settings on the other device');
      if (op === 'sendClipboard') return post(op);
      return openSheet(
        op,
        'Text or link',
        '<textarea aria-label="Text or link" placeholder="Paste here" maxlength="4096"></textarea>' +
          actions(button('share', 'Send to clipboard', 'primary', 'send')),
      );
    case 'share':
      if (!$('textarea').value.trim()) return toast('Enter text or a link first');
      post(op, { text: $('textarea').value });
      return closeSheet();
    case 'forward':
      if (!state.online) return toast('Connect both devices first');
      if (!state.sharing) return settings();
      if (!state.remote?.sharing) return toast('Text & links is turned off on your laptop');
      post('share', { text: state.shared });
      return;
    case 'copy':
    case 'open':
      post(op, { text: state.text });
      return;
    case 'previous':
    case 'next':
    case 'play-pause':
      return post('control', { key: op });
    case 'accept':
    case 'reject':
      return post(op, { id: state.drops.in.id });
    case 'pause':
    case 'resume':
    case 'cancel':
      return post(op, { id: state.drops.out.id });
    case 'pad':
      if (state.remote?.input) return pad();
      if (!state.remote?.pad) return toast('Trackpad is turned off on your laptop');
      waitingForPad = true;
      return post(op);
    case 'mic':
    case 'camera':
    case 'front':
    case 'screen':
      if (!state.remote?.stream) return toast('Live sharing is turned off on your laptop');
      break;
    case 'mirror':
      wanted = openPhone;
      return openPhone();
    case 'apps':
      wanted = openApps;
      return openApps();
    case 'launch': {
      const app = e.target.closest('[data-package]').dataset.package;
      wanted = () => onPhone('app', { package: app }, 'Opening on this laptop…');
      wanted();
      return closeSheet();
    }
    case 'link':
      return startLink();
    case 'disarm':
      closeSheet();
      return post('arm', { value: false });
    case 'ring':
      toast('Ring requested');
      break;
    case 'transfer':
      if (!state.paired) return toast('Pair a device first');
      break;
  }
  post(op);
});
