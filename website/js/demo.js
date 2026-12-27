export const features = [
  ['drop', 'Bridge Drop', 'Send a screenshot to Linux'],
  ['pair', 'Pairing', 'Compare two device codes'],
  ['resume', 'File transfer', 'Recover an interrupted update'],
  ['read', 'Browser handoff', 'Take the trail journal with you'],
  ['music', 'Morphenium', 'Control music on your laptop'],
  ['edit', 'Remote input', 'Adjust the opening photo'],
].map(([id, name, summary]) => ({ id, name, summary }));
export const tracks = ['Last Light', 'Monsoon', 'Daybreak'];
export const two = (n) => String(n).padStart(2, '0');
export function route(hash) {
  const name = hash.replace(/^#/, '');
  const legacy = { 'aurora/1': 'drop', 'aurora/2': 'resume', 'aurora/3': 'music' };
  return Math.max(
    0,
    features.findIndex((c) => c.id === (legacy[name] || name)),
  );
}
export function resetDemo(state, index) {
  Object.assign(state, {
    feature: index,
    id: features[index].id,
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
  s.progress = Math.min(1, prev + dt / { drop: 3.2, resume: 5, read: 1.9 }[s.id]);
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
        ? ['replay', 'Restart preview']
        : ['touch', 'Enable trackpad'];
  if (p === 'paused') return ['play', 'Resume'];
  if (p === 'offline') return ['wifi', 'Reconnect & resume'];
  if (p === 'done') return ['replay', id === 'read' ? 'Send again' : 'Replay transfer'];
  if (p === 'playing') return ['pause', id === 'read' ? 'Pause' : 'Pause transfer'];
  return {
    drop: ['play', 'Play transfer'],
    resume: ['play', 'Send update'],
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

export function startFeature(i) {
  const s = {};
  resetDemo(s, i);
  if (s.id === 'resume') {
    act(s);
    advanceDemo(s, 2.5);
  }
  return s;
}
