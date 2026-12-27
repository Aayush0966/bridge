// The presentation never invokes native APIs or contacts another device.
export function resetDemo(state) {
  state.phase = 'idle';
  state.progress = [0.46, 0, 0.26][state.chapter];
  state.track = 0;
}

export function toggleDemo(state) {
  if (state.phase === 'playing') {
    state.phase = 'paused';
    return;
  }
  if (state.phase === 'done' || (state.phase === 'idle' && state.chapter !== 2)) {
    state.progress = 0;
  }
  state.phase = 'playing';
}

export function advanceDemo(state, dt) {
  if (state.phase !== 'playing') return;
  if (state.chapter === 2) {
    state.progress += dt / 32;
    if (state.progress >= 1) nextTrack(state);
    return;
  }
  const previous = state.progress;
  state.progress = Math.min(1, previous + dt / (state.chapter === 1 ? 5 : 3.4));
  if (state.chapter === 1 && previous < 0.5 && state.progress >= 0.5) {
    state.progress = 0.5;
    state.phase = 'offline';
  } else if (state.progress === 1) state.phase = 'done';
}

export function nextTrack(state) {
  state.track = (state.track + 1) % 3;
  state.progress = 0;
}

export function actionLabel({ chapter, phase }) {
  if (phase === 'offline') return 'Reconnect & resume';
  if (phase === 'paused') return chapter === 2 ? 'Play track' : 'Resume transfer';
  if (phase === 'playing') return chapter === 2 ? 'Pause track' : 'Pause transfer';
  if (phase === 'done') return 'Replay transfer';
  return ['Play transfer', 'Try a Wi-Fi drop', 'Play track'][chapter];
}
