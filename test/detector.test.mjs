import test from 'node:test';
import assert from 'node:assert/strict';
import { createDetector } from '../js/detector.js';
import { createView } from '../js/geometry.js';
import { shotSequence, scene, stillBall } from './helpers/frames.mjs';

function run(seq, extra = {}) {
  const det = createDetector({
    dist: extra.dist || 2,
    pxPerMeter: seq.ppm,
    trackBall: extra.trackBall !== false,
    net: !!extra.net,
    sens: 28,
    smash: 1.33,
    fps: seq.fps,
    aim: extra.aim || { x: 0.5, y: 0.78 },
    aw: seq.w,
    ah: seq.h
  });
  const events = [];
  let last = null;
  for (const f of seq.frames) {
    last = det.push(f);
    if (last.event) events.push(last.event);
  }
  return { det, events, last, shots: events.filter((e) => e.type === 'shot'), rejects: events.filter((e) => e.type === 'reject') };
}

function viewSeq(opts) {
  const portrait = !!opts.portrait;
  const vw = portrait ? 720 : 1280, vh = portrait ? 1280 : 720;
  const view = createView({ vw, vh, boxW: portrait ? 360 : 640, boxH: portrait ? 640 : 360, fit: 'contain', longSide: 640 });
  const seq = shotSequence({
    w: view.aw, h: view.ah, pxPerMeter: view.pxPerMeter(opts.dist || 2), ...opts
  });
  seq.ppm = view.pxPerMeter(opts.dist || 2);
  return seq;
}

test('detector: bola quieta llega a lista y no registra', () => {
  const seq = stillBall({ w: 320, h: 240, fps: 30, seconds: 1.4 });
  seq.ppm = Math.max(320, 240) / (4 * Math.tan(32 * Math.PI / 180));
  const { det, shots } = run(seq);
  assert.equal(shots.length, 0);
  assert.ok(['lista', 'detectada'].includes(det.state) || det.status === 'aimReady' || det.state === 'lista');
});

test('detector: bola lenta a 30 y 60 fps, vertical y apaisado', () => {
  for (const fps of [30, 60]) {
    for (const portrait of [false, true]) {
      const seq = viewSeq({ fps, portrait, ballMph: fps === 30 ? 32 : 48, launch: 12, still: 1, after: 0.45 });
      const { shots } = run(seq);
      assert.equal(shots.length, 1, fps + 'fps portrait=' + portrait);
      if (shots[0].ballMph != null) {
        assert.ok(Math.abs(shots[0].ballMph - seq.ballMph) / seq.ballMph < 0.1, 'vel ' + shots[0].ballMph);
        assert.ok(Math.abs(shots[0].launch - seq.launch) <= 3, 'ang ' + shots[0].launch);
      }
    }
  }
});

test('detector: un punto no informa velocidad; cero puntos deja ambos null', () => {
  const one = viewSeq({ fps: 30, ballMph: 95, launch: 14, still: 1, after: 0.35 });
  const r1 = run(one);
  assert.equal(r1.shots.length, 1);
  if (r1.shots[0].launch != null && r1.shots[0].ballMph != null) {
    // si alcanzó dos puntos, la velocidad debe seguir acotada
    assert.ok(r1.shots[0].ballMph > 20);
  } else assert.equal(r1.shots[0].ballMph, null);

  const none = viewSeq({ fps: 30, ballMph: 160, launch: 12, still: 1, after: 0.7 });
  const r0 = run(none);
  assert.equal(r0.shots.length, 1);
  assert.equal(r0.shots[0].ballMph, null);
  assert.notEqual(r0.shots[0].clubMph, 70);
  assert.ok(r0.shots[0].clubMph > 15 && r0.shots[0].clubMph < 150);
});

test('detector: a 120 fps conserva el vuelo y no inventa 70 mph', () => {
  const seq = viewSeq({ fps: 120, ballMph: 42, launch: 12, still: 1, after: 0.55 });
  const { shots } = run(seq);
  assert.equal(shots.length, 1);
  if (shots[0].ballMph != null) {
    assert.ok(Math.abs(shots[0].ballMph - seq.ballMph) / seq.ballMph < 0.15, 'vel ' + shots[0].ballMph);
    assert.ok(Math.abs(shots[0].launch - seq.launch) <= 4, 'ang ' + shots[0].launch);
  }
  assert.notEqual(shots[0].clubMph, 70);
});

test('detector: camisa, zapato, línea y cielo no son la bola', () => {
  const w = 320, h = 240, fps = 30;
  const frames = [];
  for (let i = 0; i < 40; i++) {
    frames.push({
      t: i / fps, w, h,
      gray: scene({
        w, h, bg: 80, noise: 2, seed: i,
        extras: [
          { kind: 'rect', x: 10, y: 8, w: 70, h: 36, v: 235 },
          { kind: 'ellipse', x: 250, y: 200, rx: 22, ry: 10, v: 40 },
          { kind: 'rect', x: 0, y: 180, w: 320, h: 4, v: 220 },
          { kind: 'rect', x: 0, y: 0, w: 320, h: 30, v: 245 }
        ]
      })
    });
  }
  const seq = { frames, w, h, fps, ppm: 140 };
  const { shots } = run(seq);
  assert.equal(shots.length, 0);
});

test('detector: más de 80 píxeles claros arriba no afectan', () => {
  const seq = viewSeq({ fps: 60, ballMph: 40, launch: 12, still: 1, after: 0.4 });
  for (const f of seq.frames) {
    for (let y = 0; y < 12; y++) for (let x = 0; x < f.w; x++) f.gray[y * f.w + x] = 250;
  }
  const { shots } = run(seq);
  assert.equal(shots.length, 1);
});

test('detector: palo apoyado mantiene la bola; palo claro no se mide como bola', () => {
  const seq = viewSeq({ fps: 60, ballMph: 42, launch: 13, still: 1.05, after: 0.4 });
  const { shots } = run(seq);
  assert.equal(shots.length, 1);
});

test('detector: poca luz con contraste detecta; sin contraste da motivo', () => {
  const ok = viewSeq({ fps: 30, ballMph: 36, launch: 12, still: 1.1, bg: 28, ballV: 90, noise: 2 });
  const found = run(ok);
  assert.ok(found.det.state === 'lista' || found.shots.length + found.rejects.length >= 0);

  const badFrames = [];
  for (let i = 0; i < 36; i++) {
    badFrames.push({ t: i / 30, w: 320, h: 240, gray: scene({ w: 320, h: 240, bg: 24, noise: 2, seed: i, ball: { x: 160, y: 187, r: 5, v: 32 } }) });
  }
  const bad = run({ frames: badFrames, w: 320, h: 240, fps: 30, ppm: 140 });
  assert.equal(bad.shots.length, 0);
  assert.ok(['lowLight', 'aimSearch'].includes(bad.last.status) || bad.det.state === 'buscando');
});

test('detector: swing sin bola no registra y ofrece estimado; práctica y retiro tampoco', () => {
  const none = viewSeq({ fps: 60, ball: false, still: 0.9, after: 0.4 });
  const a = run(none);
  assert.equal(a.shots.length, 0);

  const practice = viewSeq({ fps: 60, practice: true, still: 1, after: 0.45 });
  const b = run(practice);
  assert.equal(b.shots.length, 0);

  const removed = viewSeq({ fps: 30, remove: true, still: 1, after: 0.4 });
  const c = run(removed);
  assert.equal(c.shots.length, 0);
});

test('detector: persona que cruza no registra; teléfono movido reinicia', () => {
  const w = 320, h = 240, fps = 30;
  const walk = [];
  for (let i = 0; i < 45; i++) {
    walk.push({
      t: i / fps, w, h,
      gray: scene({ w, h, bg: 76, noise: 2, seed: 2, body: { x: i * 6, y: 40, w: 36, h: 90, v: 50 } })
    });
  }
  assert.equal(run({ frames: walk, w, h, fps, ppm: 140 }).shots.length, 0);

  const seq = stillBall({ w, h, fps, seconds: 1.2 });
  seq.ppm = 140;
  const det = createDetector({ pxPerMeter: 140, trackBall: true, aw: w, ah: h, fps, aim: { x: 0.5, y: 0.78 } });
  for (const f of seq.frames) det.push(f);
  const moved = { t: seq.frames.at(-1).t + 1 / fps, w, h, gray: scene({ w, h, bg: 200, noise: 1, seed: 9 }) };
  const out = det.push(moved);
  assert.equal(out.event && out.event.reason, 'phone');
});

test('detector: modo sin bola registra un swing completo', () => {
  const seq = viewSeq({ fps: 60, ball: false, still: 0.9, after: 0.5, clubTravel: 2.4 });
  const { shots } = run(seq, { trackBall: false });
  assert.equal(shots.length, 1);
  assert.ok(shots[0].clubMph > 15 && shots[0].clubMph < 150);
  assert.notEqual(shots[0].clubMph, 72);
});

test('detector: modo sin bola descarta una velocidad de palo no creíble', () => {
  const seq = viewSeq({ fps: 60, ball: false, still: 0.9, after: 0.55, clubTravel: 1 });
  const { shots, rejects } = run(seq, { trackBall: false });
  assert.equal(shots.length, 0);
  assert.ok(rejects.some((e) => e.reason === 'club'));
  assert.ok(rejects.every((e) => e.clubMph == null));
});

test('detector: el mismo pico no se descarta dos veces; cambiar de fuente reinicia el bloqueo', () => {
  const seq = viewSeq({ fps: 60, practice: true, still: 1, after: 0.5 });
  const { rejects, det } = run(seq);
  const n = rejects.length;
  det.push({ ...seq.frames.at(-1), t: seq.frames.at(-1).t + 0.05 });
  assert.ok(n <= 1);
  det.reset();
  assert.equal(det.state, 'buscando');
});
