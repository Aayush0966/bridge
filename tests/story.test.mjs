import test from 'node:test';
import assert from 'node:assert/strict';
import { actionLabel, advanceDemo, nextTrack, resetDemo, toggleDemo } from '../story/js/demo.js';
import { composition, transferPoint } from '../story/js/geometry.js';

function demo(chapter) {
  const state = { chapter };
  resetDemo(state);
  toggleDemo(state);
  return state;
}

test('the transfer can be paused, resumed and replayed', () => {
  const state = demo(0);
  assert.equal(state.progress, 0);
  advanceDemo(state, 1.7);
  toggleDemo(state);
  advanceDemo(state, 8);
  assert.equal(state.progress, 0.5);
  assert.equal(actionLabel(state), 'Resume transfer');
  toggleDemo(state);
  advanceDemo(state, 2);
  assert.equal(state.phase, 'done');
  assert.equal(state.progress, 1);
  toggleDemo(state);
  assert.equal(state.progress, 0);
});

test('the Wi-Fi drop stops at the checkpoint even across a slow frame', () => {
  const state = demo(1);
  advanceDemo(state, 2.45);
  advanceDemo(state, 0.24);
  assert.equal(state.phase, 'offline');
  assert.equal(state.progress, 0.5);
  assert.equal(actionLabel(state), 'Reconnect & resume');
  advanceDemo(state, 60);
  assert.equal(state.progress, 0.5);
  toggleDemo(state);
  advanceDemo(state, 0.5);
  assert.equal(state.progress, 0.6);
  advanceDemo(state, 2.01);
  assert.equal(state.phase, 'done');
});

test('playback, next track and pause share one playhead', () => {
  const state = demo(2);
  nextTrack(state);
  assert.equal(state.track, 1);
  assert.equal(state.progress, 0);
  advanceDemo(state, 16);
  toggleDemo(state);
  advanceDemo(state, 60);
  assert.equal(state.progress, 0.5);
  toggleDemo(state);
  advanceDemo(state, 16);
  assert.equal(state.track, 2);
  nextTrack(state);
  assert.equal(state.track, 0);
});

for (const design of ['aurora', 'pocket', 'glow']) {
  test(design + ' connects both emitters and keeps the path in frame', () => {
    const sizes =
      design === 'glow'
        ? [
            [1440, 900],
            [320, 568],
            [412, 891],
          ]
        : design === 'pocket'
          ? [
              [980, 700],
              [360, 257],
            ]
          : [
              [1050, 840],
              [380, 304],
            ];
    for (const [width, height] of sizes) {
      const { phone: a, laptop: b } = composition(design, width, height, height > width);
      const path = { a, b, width, height, design };
      const near = transferPoint(path, 0),
        far = transferPoint(path, 1);
      assert.equal(near.x, a.x);
      assert.equal(near.y, a.y);
      assert.ok(Math.abs(far.x - b.x) < 1e-6);
      assert.ok(Math.abs(far.y - b.y) < 1e-6);
      for (let n = 0; n <= 100; n++) {
        const { x, y, z } = transferPoint(path, n / 100);
        assert.ok(x > 0 && x < width && y > 0 && y < height && z >= 0);
      }
    }
  });
}
