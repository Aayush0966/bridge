'use strict';
const $ = (selector) => document.querySelector(selector);
const paths = {
  gear: 'M4 7h8m4 0h4M4 17h4m4 0h8M16 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0M12 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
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
  n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.ceil(n / 1024) + ' KB' : n + ' B';
const button = (go, label, css = '', key = '') =>
  '<button data-go="' + go + '" class="' + css + '">' + (key ? glyph(key) : '') + label + '</button>';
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
  oldNav = '',
  lastOffer = '';
$('#settings').innerHTML = glyph('gear');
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
      'Compare the six digits with your ' + target + '. Only confirm if they match.',
      (s.confirmed
        ? '<small>Waiting for your ' + target + '…</small>'
        : button('confirm', 'Codes match', 'primary')) + button('abort', 'Cancel'),
    );
  if (s.qr)
    return heading(
      'Android · Hyprland',
      'Scan to <em>pair.</em>',
      'Open Bridge on your phone and tap Scan code. Both devices need the same Wi-Fi network.',
      button('abort', 'Cancel'),
    );
  if (s.paired) {
    const status = s.online
      ? s.vpn
        ? 'Private network'
        : 'Local connection'
      : s.connecting
        ? 'Reconnecting'
        : 'Waiting for Wi-Fi';
    return heading(
      status,
      esc(s.peer),
      s.online
        ? (s.phone
            ? s.vpn
              ? 'Via private network'
              : 'Connected over Wi-Fi'
            : s.battery >= 0
              ? 'Phone battery · ' + s.battery + '%'
              : 'Connected over Wi-Fi') + ' · Encrypted'
        : 'Keep Bridge running on both devices.' + (s.problem ? ' ' + esc(s.problem) : ''),
      !s.online && s.phone ? button('retrySheet', 'Reconnect', 'small') : '',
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
  if (s.preparing) html += slot('Preparing files', 'Making a private copy for reliable delivery', '');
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
      button('forward', 'Send', 'primary small') + button('dismiss', 'Dismiss', 'small'),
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
      status +
        ' · ' +
        fmt(n) +
        ' / ' +
        fmt(item.size) +
        (!inbound && d.count > 1 ? ' · ' + (d.count - 1) + ' queued' : ''),
      control,
      '<progress max="' + Math.max(1, item.size) + '" value="' + n + '"></progress>',
    );
  }
  if (!s.phone && s.file && tab === 'drop') {
    html += slot(
      s.file.split('/').pop(),
      'Saved to your Bridge folder',
      (/\.(png|jpe?g|webp)$/i.test(s.file) ? button('image', 'Copy image', 'small primary') : '') +
        button('folder', 'Show folder', 'small'),
    );
  }
  if (s.streaming)
    html += slot(
      'Live · ' + (s.mode || 'From Android'),
      'Stop at any time',
      button('stop', 'Stop', 'danger small'),
    );
  return html;
}
function player(s) {
  const m = s.media || {};
  const length = Number(m.duration) / 1e6 || 0;
  return (
    '<div class="player"><div class="album">' +
    glyph('music') +
    '</div><div class="grow"><strong>' +
    esc(m.title || 'Laptop playback') +
    '</strong><small>' +
    esc(m.artist || 'Enable music controls on Linux and start a player.') +
    '</small><div class="tools">' +
    circle('previous', 'Previous', 'prev') +
    circle('play-pause', m.playing ? 'Pause' : 'Play', m.playing ? 'pause' : 'play', 'primary') +
    circle('next', 'Next', 'next') +
    '</div>' +
    (length
      ? '<input aria-label="Seek" id="seek" type="range" max="' +
        length +
        '" value="' +
        (Number(m.pos) / 1e6 || 0) +
        '">'
      : '') +
    '<div class="line">' +
    glyph('volume') +
    '<input aria-label="Volume" id="volume" type="range" value="' +
    (Number(m.volume) * 100 || 0) +
    '"></div></div></div>'
  );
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
  let result = transfers(s);
  if (tab === 'music') return result + player(s);
  const ring = tile('ring', 'bell', s.phone ? 'Ring laptop' : 'Ring phone', 'Play a sound nearby');
  if (tab === 'drop')
    return (
      result +
      '<div class="grid">' +
      tile('choose', 'files', 'Send files', s.phone ? 'Choose from this device' : 'Choose or drop files here') +
      tile('compose', 'text', 'Text or link', 'Paste, type or share a URL') +
      ring +
      '</div>'
    );
  if (!s.phone)
    return (
      result +
      '<div class="grid">' +
      tile(
        'arm',
        'track',
        s.input ? 'Disable trackpad' : 'Allow trackpad',
        s.input ? 'Control is active · Tap to stop' : 'Grant input for five minutes',
      ) +
      tile('settings', 'gear', 'Device access', 'Clipboard, media and alerts') +
      tile('folder', 'files', 'Open downloads', 'View received files') +
      '</div>'
    );
  return (
    result +
    '<div class="grid">' +
    tile('pad', 'track', 'Trackpad', 'Move, tap, scroll or type') +
    tile('mic', 'mic', 'Microphone', 'Send audio to PipeWire') +
    tile('camera', 'camera', 'Camera', 'Share your camera with Linux') +
    tile('screen', 'remote', 'Mirror screen', 'Choose what to share') +
    tile('alertsSetup', 'bell', 'Notification access', 'Configure Android access') +
    tile('settings', 'gear', 'Sharing settings', 'Choose allowed apps') +
    '</div>'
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
  document.body.className =
    (s.online ? 'online ' : '') + (s.paired ? 'paired ' : '') + (s.code || s.qr ? 'pairing ' : '');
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
  $('#status').textContent = label;
  const title = story(s);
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
  if (s.qr && !s.code) $('#pair small').textContent = 'Expires in ' + s.seconds + 's · ' + s.address;
  const nav = [
    ['drop', 'send', 'Share'],
    ['music', 'music', 'Music'],
    ['remote', 'remote', 'Remote'],
  ]
    .map(([k, i, t]) => button(k, t, tab === k ? 'active' : '', i))
    .join('');
  if (nav !== oldNav) {
    $('nav').innerHTML = nav;
    oldNav = nav;
  }
  const content = workspace(s);
  if (content !== oldWork && !dragging) {
    $('#work').innerHTML = content;
    oldWork = content;
  }
  if (s.note && s.noticeId !== noticeId) {
    toast(s.note);
    noticeId = s.noticeId;
  }
  const offer = s.drops?.in?.id || '';
  if (offer && offer !== lastOffer) $('#work').scrollIntoView({ block: 'nearest' });
  lastOffer = offer;
}
function openDrop() {
  if (!state.phone || !state.paired) return;
  closeSheet();
  select('drop');
  document.querySelector('[data-go=choose]')?.click();
}
function openSheet(mode, title, content) {
  modal = mode;
  $('#sheet').innerHTML =
    '<div class="row"><h2 id="title">' +
    title +
    '</h2>' +
    circle('back', 'Close', 'close') +
    '</div>' +
    content;
  $('#backdrop').hidden = false;
  $('#sheet button').focus();
}
function closeSheet() {
  modal = '';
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
  tab = k;
  moveScene(['drop', 'music', 'remote'].indexOf(k));
  render(state);
  $('#work').scrollIntoView({ block: 'nearest' });
}
function settings() {
  const s = state;
  let options = '<p>' + esc(s.name || 'Bridge') + ' · ' + esc(s.address || 'Local Wi-Fi') + '</p>';
  if (s.paired) {
    const caps = [['sharing', 'Text and links', 'Allow explicit sharing in both directions.']];
    if (!s.phone)
      caps.push(
        ['music', 'Media controls', 'Allow control of your active Linux player.'],
        ['stream', 'Live audio and video', 'Allow the phone to stream to this laptop.'],
      );
    caps.push(['alerts', 'App alerts', 'Only selected app names. No message content.']);
    options += caps
      .map(
        ([k, n, d]) =>
          '<label class="row"><div>' +
          n +
          '<small>' +
          d +
          '</small></div><input type="checkbox" data-cap="' +
          k +
          '" ' +
          (s[k] ? 'checked' : '') +
          '></label>',
      )
      .join('');
    if (s.phone)
      options +=
        '<input type="text" id="apps" placeholder="com.example.app, com.example.mail" aria-label="App packages to allow" value="' +
        esc(s.apps) +
        '">' +
        actions(
          button('alertsSetup', 'Android access', 'small') +
            button('saveApps', 'Save list', 'small primary'),
        );
    options += actions(button('forgetSheet', 'Forget device', 'danger small'));
  }
  if (s.phone) options += actions(button('disconnect', 'Turn off Bridge', 'small'));
  if (!s.paired)
    options +=
      '<p>Use a trusted Wi-Fi network or phone hotspot. Open Bridge on the laptop to show the pairing QR code.</p>';
  openSheet('settings', 'Settings', options);
}
function pad() {
  openSheet(
    'pad',
    'Trackpad',
    '<p>Allow the trackpad on your laptop first. Tap to click, drag to move, or scroll with two fingers.</p><div id="track">Touch here</div><input type="text" maxlength="256" id="type" placeholder="Type on your laptop">' +
      actions(button('type', 'Send text', 'primary')),
  );
  const area = $('#track'),
    touches = new Map();
  let moved = false,
    dx = 0,
    dy = 0,
    last = 0;
  area.onpointerdown = (e) => {
    area.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, e);
    moved = touches.size > 1;
    dx = dy = 0;
  };
  area.onpointermove = (e) => {
    const prev = touches.get(e.pointerId);
    if (!prev) return;
    dx += e.clientX - prev.clientX;
    dy += e.clientY - prev.clientY;
    touches.set(e.pointerId, e);
    if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
    if (moved && e.timeStamp - last >= 32) {
      post('input', {
        key: touches.size > 1 ? 'scroll' : 'move',
        x: Math.round(dx * 2),
        y: Math.round(dy * 2),
      });
      dx = dy = 0;
      last = e.timeStamp;
    }
  };
  area.onpointerup = (e) => {
    touches.delete(e.pointerId);
    if (!moved) post('input', { key: 'click' });
  };
  area.onpointercancel = (e) => touches.delete(e.pointerId);
}
let dragging = false;
document.addEventListener('pointerdown', (e) => {
  if (e.target.type === 'range') dragging = true;
});
for (const type of ['pointerup', 'pointercancel'])
  document.addEventListener(type, () => {
    dragging = false;
  });
document.addEventListener('change', (e) => {
  if (e.target.dataset.cap) post('grant', { cap: e.target.dataset.cap, value: e.target.checked });
  if (e.target.type === 'range') post('control', { key: e.target.id, value: Math.round(e.target.value) });
});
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
  if (['drop', 'music', 'remote'].includes(op)) return select(op);
  if (
    !state.online &&
    [
      'ring',
      'compose',
      'pad',
      'mic',
      'camera',
      'screen',
      'arm',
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
    case 'arm':
      if (state.input) return post('arm', { value: false });
      return openSheet(
        op,
        'Allow remote input?',
        '<p>Your paired phone can move the cursor, click and type for five minutes. Close this window or tap Disable trackpad to stop.</p>' +
          actions(button('approveInput', 'Allow for 5 minutes', 'primary')),
      );
    case 'approveInput':
      post('arm', { value: true });
      return closeSheet();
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
      return openSheet(
        op,
        'Send to ' + esc(state.peer),
        '<p>Choose one or more files, or package a folder as a ZIP. Hidden files are skipped.</p>' +
          actions(
            button('pick', 'Choose files', 'primary', 'files') + button('archive', 'Folder as ZIP'),
          ),
      );
    case 'archive':
    case 'pick':
      closeSheet();
      post(op === 'pick' ? 'choose' : 'archive');
      return;
    case 'compose':
      if (!state.sharing) {
        settings();
        toast('Enable text and links, then try again');
        return;
      }
      if (state.remote && !state.remote.sharing)
        return toast('Enable text and links on the other device');
      return openSheet(
        op,
        'Text or link',
        '<textarea aria-label="Text or link" placeholder="Paste here" maxlength="4096"></textarea>' +
          actions(button('share', 'Send', 'primary', 'send')),
      );
    case 'share':
      post(op, { text: $('textarea').value });
      return closeSheet();
    case 'forward':
      if (!state.sharing || !state.online) return settings();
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
      if (!state.remote?.input) return toast('Allow the trackpad on the laptop first');
      return pad();
    case 'mic':
    case 'camera':
    case 'screen':
      if (!state.remote?.stream) return toast('Enable live audio and video in laptop settings');
      break;
    case 'saveApps':
      post('allowApps', { apps: $('#apps').value });
      return closeSheet();
    case 'ring':
      toast('Ring requested');
      break;
    case 'transfer':
      if (!state.paired) return toast('Pair a device first');
      break;
  }
  post(op);
});
