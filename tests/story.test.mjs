import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { action, act, advanceDemo, chapters, resetDemo, route, status, tracks } from '../story/js/demo.js';
import { composition, interpolate, transferPoint } from '../story/js/geometry.js';
import { tone } from '../story/js/devices.js';

const start = (id) => {
  const state = { reduced: true };
  resetDemo(state, route('#' + id));
  assert.equal(state.id, id);
  return state;
};

test('all six links and previous Aurora bookmarks reach the intended chapter', () => {
  assert.deepEqual(
    chapters.map((c) => route('#' + c.id)),
    [0, 1, 2, 3, 4, 5],
  );
  assert.deepEqual(
    [1, 2, 3].map((i) => route('#aurora/' + i)),
    [0, 2, 4],
  );
  assert.equal(route('#missing'), 0);
  assert.equal(route(''), 0);
});

for (const id of ['drop', 'read']) {
  test(id + ' can pause in flight, resume, finish and replay', () => {
    const s = start(id);
    act(s);
    advanceDemo(s, 0.83);
    const p = s.progress;
    assert.ok(p > 0 && p < 1);
    act(s);
    assert.equal(action(s)[1], 'Resume');
    advanceDemo(s, 8);
    assert.equal(s.progress, p);
    act(s);
    advanceDemo(s, 6);
    assert.equal(s.phase, 'done');
    assert.equal(status(s), id === 'drop' ? 'Ready to paste on Linux' : 'Trail journal opened on Android');
    act(s);
    assert.equal(s.progress, 0);
    assert.equal(s.phase, 'playing');
  });
}

test('pairing waits for two separate confirmations after the scan', () => {
  const s = start('pair');
  act(s);
  advanceDemo(s, 0.3);
  assert.equal(s.phase, 'scanning');
  advanceDemo(s, 2);
  assert.equal(s.phase, 'verify');
  assert.match(status(s), /482 916/);
  advanceDemo(s, 25);
  assert.equal(action(s)[1], 'Confirm on phone');
  act(s);
  assert.equal(action(s)[1], 'Confirm on laptop');
  act(s);
  assert.equal(s.phase, 'done');
  act(s);
  assert.equal(s.phase, 'idle');
});

test('Wi-Fi interruption catches even a long frame and preserves progress until reconnect', () => {
  const s = start('resume');
  act(s);
  advanceDemo(s, 2.49);
  assert.ok(s.progress < 0.5);
  advanceDemo(s, 8);
  assert.equal(s.phase, 'offline');
  assert.equal(s.progress, 0.5);
  assert.equal(action(s)[1], 'Reconnect & resume');
  advanceDemo(s, 3);
  assert.equal(s.progress, 0.5);
  act(s);
  assert.match(status(s), /Resuming/);
  advanceDemo(s, 1);
  assert.equal(s.progress, 0.7);
  act(s);
  advanceDemo(s, 5);
  assert.equal(s.progress, 0.7);
  act(s);
  advanceDemo(s, 1.6);
  assert.equal(s.phase, 'done');
  assert.equal(s.progress, 1);
  act(s);
  advanceDemo(s, 2.5);
  assert.equal(s.phase, 'offline');
});

test('player uses the media clock, and leaving resets chapter state', () => {
  const s = start('music');
  for (const [i, name] of tracks.entries()) {
    s.track = i;
    assert.ok(status(s).startsWith(name));
  }
  s.phase = 'playing';
  advanceDemo(s, 17);
  assert.equal(s.progress, 0);
  assert.equal(action(s)[1], 'Pause');
  resetDemo(s, 0);
  assert.deepEqual([s.track, s.phase, s.progress, s.reduced], [0, 'idle', 0, true]);
});

test('the last photo keeps the chosen tone until restart', () => {
  const s = start('edit');
  act(s);
  assert.equal(s.phase, 'active');
  s.warmth = 72;
  const edited = tone(s.warmth / 100);
  assert.notEqual(edited, tone(0.5));
  assert.notEqual(edited, tone(0.28));
  act(s);
  assert.equal(s.phase, 'finished');
  assert.match(status(s), /72%/);
  assert.equal(tone(s.warmth / 100), edited);
  assert.equal(action(s)[1], 'Restart story');
  resetDemo(s, 0);
  assert.equal(s.warmth, 50);
});

test('every camera pose has a visible center and interpolates continuously across viewport shapes', () => {
  for (const [width, height, top] of [
    [1363, 936, 0],
    [812, 375, 0],
    [320, 568, 266],
    [390, 844, 375],
    [768, 1024, 433],
  ]) {
    const f = { width, height, top, bottom: height - 54, mobile: width / height <= 1.1 };
    const poses = chapters.map((_, i) => composition(i, f));
    for (const [i, pose] of poses.entries()) {
      for (const key of ['laptop', 'phone', 'record']) {
        const a = pose[key],
          b = poses[(i + 1) % poses.length][key];
        assert.deepEqual(interpolate(a, b, 0), a);
        for (const t of [0, 0.25, 0.5, 0.75, 1]) {
          const p = interpolate(a, b, t);
          assert.ok(p.every(Number.isFinite));
          assert.ok(p[0] > 0 && p[0] < width && p[1] > top && p[1] < f.bottom && p[2] > 0);
        }
      }
    }
  }
});

test('each transfer path begins and ends on the two screens with depth between them', () => {
  for (const id of ['drop', 'resume', 'read']) {
    const path = { id, unit: 1363, a: { x: 60, y: 450 }, b: { x: 740, y: 310 } };
    for (const t of [0, 1]) {
      const v = transferPoint(path, t),
        point = t ? path.b : path.a;
      assert.ok(Math.hypot(v.x - point.x, v.y - point.y, v.z) < 1e-8);
    }
    assert.ok(transferPoint(path, 0.5).z > 0);
  }
});

test('the tour ships every referenced asset, sleeve and audio file locally', () => {
  const root = new URL('../story/', import.meta.url);
  const assets = new Set();
  for (const file of ['index.html', 'story.css', 'devices.css']) {
    const content = readFileSync(new URL(file, root), 'utf8');
    for (const [ref] of content.matchAll(/assets\/[\w.-]+/g)) assets.add(ref);
  }
  assert.ok(assets.has('assets/summit.webp'));
  for (const i of tracks.keys()) {
    assets.add('assets/sleeve-' + i + '.webp');
    assets.add('assets/track-' + i + '.mp3');
  }
  for (const ref of assets) assert.ok(statSync(new URL(ref, root)).size > 0, ref);
});
