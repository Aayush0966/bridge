import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import {
  action,
  act,
  advanceDemo,
  features,
  resetDemo,
  startFeature,
  route,
  status,
  tracks,
} from '../website/js/demo.js';
import { heroPose, transferPoint } from '../website/js/geometry.js';
import { tabPose, signalPoint, archPoint, grade, drawSignal, drawTab, drawVista } from '../website/js/aurora.js';
import { passage, follow, positionAt } from '../website/js/camera.js';
import { canvasSize, lightDevice, needsFrame } from '../website/js/render-budget.js';

import { ringPoint, drawPortal } from '../website/js/portal.js';
import { altitude, drawTerrain } from '../website/js/terrain.js';

const start = (id) => {
  const state = { reduced: true };
  resetDemo(state, route('#' + id));
  assert.equal(state.id, id);
  return state;
};

test('all six links and previous Aurora bookmarks reach the intended feature', () => {
  assert.deepEqual(
    features.map((c) => route('#' + c.id)),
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

test('player uses the media clock and restarting resets its state', () => {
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
  const edited = grade(s.warmth);
  assert.equal(grade(50).alpha, 0);
  assert.ok(edited.alpha > 0);
  assert.notEqual(edited.color, grade(28).color);
  act(s);
  assert.equal(s.phase, 'finished');
  assert.match(status(s), /72%/);
  assert.deepEqual(grade(s.warmth), edited);
  assert.equal(action(s)[1], 'Restart preview');
  resetDemo(s, 0);
  assert.equal(s.warmth, 50);
});

test('the transfer feature opens interrupted and can complete without resending the first half', () => {
  const s = startFeature(route('#resume'));
  assert.equal(s.progress, 0.5);
  assert.equal(s.phase, 'offline');
  act(s);
  advanceDemo(s, 2.5);
  assert.equal(s.phase, 'done');
  assert.equal(s.progress, 1);
  const replay = startFeature(s.feature);
  assert.equal(replay.progress, 0.5);
  assert.equal(replay.phase, 'offline');
});

test('the opening photograph leaves one screen, arcs toward the viewer and lands on the other', () => {
  const path = { unit: 1363, a: { x: 60, y: 450 }, b: { x: 740, y: 310 } };
  for (const t of [0, 1]) {
    const v = transferPoint(path, t),
      point = t ? path.b : path.a;
    assert.ok(Math.hypot(v.x - point.x, v.y - point.y, v.z) < 1e-8);
  }
  assert.ok(transferPoint(path, 0.5).z > 0);
});

test('the website ships every referenced asset, sleeve and audio file locally', () => {
  const root = new URL('../website/', import.meta.url);
  const assets = new Set();
  for (const file of ['index.html', 'styles/base.css', 'styles/devices.css', 'styles/features.css']) {
    const content = readFileSync(new URL(file, root), 'utf8');
    for (const [ref] of content.matchAll(/assets\/[\w.-]+/g)) assets.add(ref);
  }
  assert.ok(assets.has('assets/summit.webp'));
  assert.ok(assets.has('assets/trail.webp'));
  for (const i of tracks.keys()) {
    assets.add('assets/sleeve-' + i + '.webp');
    assets.add('assets/track-' + i + '.mp3');
  }
  for (const ref of assets) assert.ok(statSync(new URL(ref, root)).size > 0, ref);
});

const frames = [
  [1920, 1080],
  [1363, 936],
  [768, 1024],
  [390, 844],
  [320, 568],
].map(([width, height]) => ({
  width,
  height,
  mobile: width / height <= 1.1,
  top: height * 0.455,
  bottom: height * 0.91,
}));

test('the devices belong only to the opening shot', () => {
  const text = readFileSync(new URL('../website/index.html', import.meta.url), 'utf8');
  const scenes = text.split('<section class="set ').slice(1);
  assert.equal(scenes.length, features.length);
  for (const [index, signature] of [
    'rig phone',
    'class="gate"',
    'class="terrain"',
    'class="web-tab"',
    'class="signal"',
    'class="vista"',
  ].entries())
    assert.ok(scenes[index].includes(signature), signature);
  assert.ok(scenes[0].includes('rig laptop'));
  assert.ok(scenes.slice(1).every((scene) => !scene.includes('class="rig ')));
});

test('every transition keeps a background in frame and shows at most one caption', () => {
  for (let i = 0; i < features.length - 1; i++) {
    for (let j = 0; j <= 200; j++) {
      const pos = i + j / 200;
      const visible = features.map((_, k) => passage(pos, k)).filter((v) => v.visible);
      assert.ok(visible.length > 0 && visible.length <= 2);
      assert.ok(visible.some((v) => v.alpha === 1));
      assert.ok(visible.filter((v) => v.text > 0).length <= 1);
      for (const view of visible)
        for (const n of [view.incoming, view.outgoing, view.alpha, view.text]) assert.ok(n >= 0 && n <= 1);
    }
    const atCenter = passage(i, i);
    assert.deepEqual([atCenter.incoming, atCenter.outgoing, atCenter.text], [1, 0, 1]);
    assert.equal(passage(i + 0.5, i).text, 0);
    assert.equal(passage(i + 0.5, i + 1).text, 0);
    // At the visibility cutoff, a newly visible set must be transparent
    // and a departing one must already be covered in either direction.
    assert.equal(passage(i + 0.11, i + 1).alpha, 0);
    assert.equal(passage(i + 0.89, i + 1).alpha, 1);
  }
});
test('quick navigation snaps to distant targets and never queues intermediate sections', () => {
  for (const [from,to] of [[0,5],[5,0],[1,4],[4,1]])
    assert.deepEqual(follow(from, 0, to, 1 / 60), { position:to, velocity:0 });
  const n = follow(0.2, 0, 0.7, 1 / 60);
  assert.ok(0.7 - n.position <= 0.120001);
});

test('native scroll mapping uses real section offsets, including unequal mobile stops', () => {
  const offsets = [0, 700, 1415, 2130, 2850, 3560];
  for (const [i, y] of offsets.entries()) assert.equal(positionAt(y, offsets), i);
  assert.equal(positionAt(350, offsets), 0.5);
  assert.equal(positionAt(-15, offsets), 0);
  assert.equal(positionAt(4000, offsets), 5);
});

test('render scheduling goes idle, restarts on interaction and never runs when hidden or modal', () => {
  const idle = { moving:false, pointer:false, demo:false, dirty:false, hidden:false, menuOpen:false };
  assert.equal(needsFrame(idle), false);
  for (const key of ['moving','pointer','demo','dirty']) {
    assert.equal(needsFrame({ ...idle, [key]:true }), true);
    assert.equal(needsFrame({ ...idle, [key]:true, hidden:true }), false);
    assert.equal(needsFrame({ ...idle, [key]:true, menuOpen:true }), false);
  }
});

test('canvas pixel budgets bound high resolution and mobile buffers', () => {
  for (const [w,h,dpr] of [[1920,1080,2],[3840,2160,3],[390,844,3],[768,1024,2]]) {
    for (const low of [true,false]) {
      const c = canvasSize(w,h,dpr,low);
      assert.ok(c.width > 0 && c.height > 0);
      assert.ok(c.width * c.height <= (low ? 620000 : 1200000));
    }
  }
  assert.equal(lightDevice(true, 12, 16),true);
  assert.equal(lightDevice(false, 4, 16),true);
  assert.equal(lightDevice(false, 8, 8),false);
});

test('the projected ring closes and stays finite through the scan and camera orbit', () => {
  for (const a of [-0.45, 0, 0.37, 1.4])
    for (const b of [-0.8, 0.1, 0.6]) {
      const first = ringPoint(0, 0, a, b);
      let min = Infinity,
        max = -Infinity;
      for (let i = 0; i <= 200; i++) {
        const t = (2 * Math.PI * i) / 200;
        const p = ringPoint(t, t * 3, a, b);
        assert.ok(p.every(Number.isFinite));
        min = Math.min(min, p[2]);
        max = Math.max(max, p[2]);
        if (i === 200) p.forEach((v, k) => assert.ok(Math.abs(v - first[k]) < 1e-10));
      }
      assert.ok(max - min > 0.25);
    }
});
test('terrain stays consistent when scrolling back through the summit', () => {
  const peak = altitude(0.31, 0.38);
  for (const x of [-1.65, -1, 1.4, 1.65]) assert.ok(altitude(x, 0.38) < peak * 0.5);
  for (let i = 0; i <= 100; i++) {
    const a = altitude(i * 0.033 - 1.65, i / 100);
    assert.ok(Number.isFinite(a) && a >= 0);
  }
  assert.equal(altitude(0.31, 0.38), peak);
});

test('scroll smoothing reaches fractional targets, reverses and never overshoots at different refresh rates', () => {
  for (const hz of [5, 12, 24, 60, 90, 120, 144]) {
    let state = { position: 0, velocity: 0 };
    for (const dest of [0.125, 0.55, 2.7, 5, 0.32, 0]) {
      for (let i = 0; i < hz * 4 && state.position !== dest; i++) {
        const start = state.position;
        state = follow(start, state.velocity, dest, 1 / hz);
        assert.ok(state.position >= Math.min(start, dest) && state.position <= Math.max(start, dest));
      }
      assert.equal(state.position, dest);
      assert.equal(state.velocity, 0);
    }
    const rising = follow(0.2, 0, 1, 1 / hz);
    const falling = follow(rising.position, rising.velocity, 0, 1 / hz);
    assert.ok(falling.position < rising.position);
  }
});

// Project corners independently of the DOM renderer. Sample the screen,
// phone and keyboard edges at the extremes of the pointer parallax.
const rot = (a, b, r) => {
  r *= Math.PI / 180;
  return [a * Math.cos(r) - b * Math.sin(r), a * Math.sin(r) + b * Math.cos(r)];
};
function corners([cx, cy, size, pitch, yaw, roll], lid) {
  const arr = [];
  for (const f of [-1, 1])
    for (const y0 of lid ? [-464, 0, 446] : [-308, 308])
      for (let dx of [-4, 4])
        for (let dy of [-2, 2]) {
          let [x, y, z] = [(lid ? 360 : 150) * f, y0, 0];
          if (lid) {
            [y, z] = rot(y, z, y0 > 0 ? 90 : lid);
            [z, x] = rot(z, x, yaw + dx);
            [y, z] = rot(y, z, pitch + dy);
          } else {
            [y, z] = rot(y, z, pitch + dy);
            [z, x] = rot(z, x, yaw + dx);
          }
          [x, y] = rot(x, y, roll);
          const k = size / (lid ? 720 : 300) / (1 - z / (lid ? 2250 : 1550));
          arr.push([cx + x * k, cy + y * k]);
        }
  return arr;
}

test('the opening phone and laptop both fit at the extremes of pointer parallax', () => {
  for (const frame of frames) {
    const { phone, laptop } = heroPose(frame);
    const edges = [...corners(phone), ...corners(laptop, 24)];
    assert.ok(
      edges.every(([x, y]) => x >= 0 && x <= frame.width && y >= 0 && y <= frame.height),
      frame.width + 'px',
    );
  }
});

test('the tab passes into depth and arrives as one portrait page', () => {
  const start = tabPose(0, 0, 0),
    end = tabPose(1, 0, 0);
  assert.ok(start.width > start.height && end.width < end.height);
  assert.ok(tabPose(0.5, 0, 0).scale < start.scale);
  assert.equal(end.spread, 0);
  for (let i = 0; i <= 100; i++) {
    for (const pose of [tabPose(i / 100, 0, 0), tabPose(0, i / 100, 0), tabPose(1, 0, i / 100)]) {
      assert.ok(Object.values(pose).every(Number.isFinite));
      assert.ok(pose.scale > 0 && pose.width > 0 && pose.height > 0);
    }
  }
});
test('the signal moves with audio energy and stays centered under the play button', () => {
  for (const track of tracks.keys()) {
    for (let i = 0; i <= 50; i++) {
      const v = i / 50,
        t = v * 8;
      const [x, y] = signalPoint(0.5, v, t, 1, track);
      assert.ok(Math.abs(x) + Math.abs(y) < 1e-9);
      const idle = signalPoint(0.83, v, t, 0, track);
      const active = signalPoint(0.83, v, t, 1, track);
      assert.ok(active.every(Number.isFinite));
      assert.ok(Math.abs(active[1]) >= Math.abs(idle[1]));
    }
  }
});
test('the Bridge arch meets the waterline on both sides as its strands move', () => {
  for (let i = 0; i < 80; i++) {
    const v = i / 80,
      t = i * 0.25;
    const a = archPoint(0, v, t),
      b = archPoint(1, v, t);
    assert.ok(Math.abs(a[1]) + Math.abs(b[1]) < 1e-8);
    assert.ok(a[0] > 0 && b[0] < 0);
    assert.ok(archPoint(0.5, v, t)[1] < -0.9);
  }
});

function fakeContext(width = 1280, height = 720) {
  const counts = {};
  const gradient = { addColorStop() {} };
  const canvas = { width, height };
  const ctx = new Proxy({ canvas }, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => gradient;
      return (...args) => {
        counts[key] = (counts[key] || 0) + 1;
        if (key === 'lineTo' || key === 'fillRect' || key === 'drawImage')
          assert.ok(args.slice(key === 'drawImage' ? 1 : 0).every(Number.isFinite), String(key));
      };
    },
  });
  return { ctx, counts };
}

test('individual rendering passes keep their drawing work bounded', () => {
  const view = { incoming:1, outgoing:0, text:1 };
  for (const lowDetail of [true,false]) {
    const f = { width:1280, height:720, x:0, y:0, time:1, mobile:false, reduced:false, lowDetail };
    const terrain = fakeContext();
    drawTerrain(terrain.ctx, f, view, { progress:.65 });
    assert.ok(terrain.counts.lineTo < (lowDetail ? 5000 : 10000));
    assert.ok(terrain.counts.fillRect < (lowDetail ? 6000 : 12000));
    const portal = fakeContext();
    drawPortal(portal.ctx, f, view, {phase:'scanning', progress:.7});
    assert.ok(portal.counts.lineTo < (lowDetail ? 2200 : 4200));
    const signal = fakeContext();
    drawSignal(signal.ctx, f, view, 0, new Uint8Array(128));
    assert.ok(signal.counts.lineTo < (lowDetail ? 1600 : 4300));
    const relay = fakeContext();
    drawTab(relay.ctx, f, view, {progress:.45}, {style:{}, children:Array.from({length:3}, () => ({style:{}}))});
    assert.ok(relay.counts.lineTo < (lowDetail ? 1200 : 2500));
    const vista = fakeContext(), reflection = fakeContext(512,32);
    drawVista(vista.ctx, f, view, {complete:false}, 65, reflection.ctx);
    assert.equal(vista.counts.drawImage,32);
  }
});

test('production entry and deployment point to the landing-page directory', () => {
  const html = readFileSync(new URL('../website/index.html', import.meta.url), 'utf8');
  assert.match(html, /src="js\/main\.js"/);
  assert.match(html, /href="styles\/base\.css"/);
  assert.doesNotMatch(html, /Reduce motion|Story chapters|class="motion"/);
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.equal(config.outputDirectory,'website');
  assert.ok(!config.rewrites);
});
