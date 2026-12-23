// Each interaction lives in the browser. No device identifiers or files are read.
export const chapters = [
  {
    id: 'drop',
    name: 'Bridge Drop',
    side: 'left',
    title: ['Copy here.', 'Paste there.'],
    summary: 'Send a screenshot to Linux',
    description: 'Share a screenshot from Android and paste it on your Linux laptop over Wi-Fi.',
  },
  {
    id: 'pair',
    name: 'Pairing',
    side: 'right',
    title: ['Pair them', 'once.'],
    summary: 'Check both screens',
    description:
      'Scan the invitation on your laptop, then check that both screens show the same six digits.',
  },
  {
    id: 'resume',
    name: 'File transfer',
    side: 'top',
    title: ['Wi-Fi drops.', 'Files wait.'],
    summary: 'Resume a build at 50%',
    description: 'Send a Bridge update to Android. Halfway through, the connection drops.',
  },
  {
    id: 'read',
    name: 'Browser handoff',
    side: 'left',
    title: ['Take this', 'page along.'],
    summary: 'Send a field journal to Android',
    description: 'Send the trail journal to your phone so you can finish reading on the way out.',
  },
  {
    id: 'music',
    name: 'Morphenium',
    side: 'right',
    title: ['Change', 'the track.'],
    summary: 'Play three original tracks',
    description: 'Play a song on your laptop. Skip to the next track or turn it down from your phone.',
  },
  {
    id: 'edit',
    name: 'Remote input',
    side: 'left',
    title: ['One last', 'edit.'],
    summary: 'Use the phone as a trackpad',
    description:
      'Turn your phone into a trackpad. Drag across it to adjust the warmth of the opening photo.',
  },
];
export const tracks = ['Last Light', 'Monsoon', 'Daybreak'];
export const two = (n) => String(n).padStart(2, '0');
export function route(hash) {
  const name = hash.replace(/^#/, '');
  const legacy = { 'aurora/1': 'drop', 'aurora/2': 'resume', 'aurora/3': 'music' };
  return Math.max(
    0,
    chapters.findIndex((c) => c.id === (legacy[name] || name)),
  );
}
export function resetDemo(state, index) {
  Object.assign(state, {
    chapter: index,
    id: chapters[index].id,
    progress: 0,
    phase: 'idle',
    warmth: 50,
    track: 0,
  });
}
export function act(s) {
  const { id, phase } = s;
  if (id === 'pair') {
    s.phase = { verify: 'phone', phone: 'done', done: 'idle' }[phase] || 'scanning';
    s.progress = 0;
  } else if (id === 'edit') {
    s.phase = phase === 'idle' ? 'active' : phase === 'active' ? 'finished' : 'idle';
  } else if (id !== 'music') {
    if (phase === 'done' || phase === 'idle') s.progress = 0;
    s.phase = phase === 'playing' ? 'paused' : 'playing';
  }
}
export function advanceDemo(s, dt) {
  if (s.phase === 'scanning') {
    s.progress = Math.min(1, s.progress + dt / 1.65);
    if (s.progress === 1) s.phase = 'verify';
    return;
  }
  if (s.phase !== 'playing' || s.id === 'music') return;
  const prev = s.progress;
  s.progress = Math.min(1, prev + dt / { drop: 3.2, resume: 5, read: 2.7 }[s.id]);
  if (s.id === 'resume' && prev < 0.5 && s.progress >= 0.5) {
    s.progress = 0.5;
    s.phase = 'offline';
  } else if (s.progress >= 1) s.phase = 'done';
}
export function action(s) {
  const { phase: p, id } = s;
  if (id === 'pair')
    return {
      idle: ['scan', 'Simulate scan'],
      scanning: ['scan', 'Scanning…'],
      verify: ['check', 'Confirm on phone'],
      phone: ['check', 'Confirm on laptop'],
      done: ['replay', 'Pair again'],
    }[p];
  if (id === 'music') return p === 'playing' ? ['pause', 'Pause'] : ['play', 'Play track'];
  if (id === 'edit')
    return p === 'active'
      ? ['expand', 'View photo']
      : p === 'finished'
        ? ['replay', 'Restart story']
        : ['touch', 'Enable trackpad'];
  if (p === 'paused') return ['play', 'Resume'];
  if (p === 'offline') return ['wifi', 'Reconnect & resume'];
  if (p === 'done') return ['replay', id === 'read' ? 'Send again' : 'Replay transfer'];
  if (p === 'playing') return ['pause', id === 'read' ? 'Pause' : 'Pause transfer'];
  return {
    drop: ['play', 'Play transfer'],
    resume: ['play', 'Try a Wi-Fi drop'],
    read: ['link', 'Send to phone'],
  }[id];
}
export function status(s) {
  const { id, progress, phase, track, warmth } = s;
  if (id === 'pair')
    return (
      {
        verify: 'Compare 482 916 on both screens',
        phone: 'Phone confirmed · Check the laptop',
        done: 'Android and CachyOS paired locally',
      }[phase] || ''
    );
  if (id === 'music')
    return phase === 'error'
      ? 'Audio unavailable. Try another track.'
      : tracks[track] + ' · ' + two(track + 1) + ' / 03';
  if (id === 'edit')
    return phase === 'active'
      ? 'Warmth ' + warmth + '% · Drag or use the arrow keys'
      : phase === 'finished'
        ? 'Final photo · Warmth ' + warmth + '%'
        : '';
  if (phase === 'idle') return '';
  if (phase === 'offline') return 'Wi-Fi lost · 50% saved';
  if (phase === 'done')
    return {
      drop: 'Ready to paste on Linux',
      resume: 'Bridge.apk received on Android',
      read: 'Trail journal opened on Android',
    }[id];
  return (
    (phase === 'paused'
      ? 'Paused'
      : id === 'drop'
        ? 'To Linux'
        : id === 'resume' && progress >= 0.5
          ? 'Resuming'
          : 'To Android') +
    ' · ' +
    Math.round(progress * 100) +
    '%'
  );
}
