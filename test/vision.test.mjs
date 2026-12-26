import test from 'node:test';
import assert from 'node:assert/strict';
import { createView } from '../js/geometry.js';
import {
  downsample, lightStats, motionThreshold, findRestingBall, ballPresent, sampleBall,
  trackDeparture, MOTION_LONG
} from '../js/vision.js';
import { scene, blank } from './helpers/frames.mjs';

test('downsample: lado largo cerca de 160 y sin deformar de más', () => {
  const gray = blank({ w: 640, h: 360, bg: 90, noise: 0 });
  const d = downsample(gray, 640, 360);
  assert.equal(Math.max(d.w, d.h), MOTION_LONG);
  assert.ok(Math.abs(d.w / d.h - 640 / 360) < 0.05);
});

test('umbral: conserva el deslizador y sube con el ruido', () => {
  const quiet = lightStats(blank({ w: 80, h: 60, bg: 100, noise: 1, seed: 2 }), blank({ w: 80, h: 60, bg: 100, noise: 1, seed: 2 }), 80, 60);
  const noisy = { noise: 8, contrast: 40 };
  const t = motionThreshold(28, quiet);
  assert.ok(t >= 6 && t <= 60);
  assert.ok(motionThreshold(28, noisy) >= 32);
  assert.equal(motionThreshold(10, { noise: 0, contrast: 10 }), 6);
});

test('bola en reposo: la encuentra en la mira y no una camisa clara', () => {
  const view = createView({ vw: 640, vh: 360, boxW: 640, boxH: 360, fit: 'contain', longSide: 320 });
  const w = view.aw, h = view.ah;
  const ppm = view.pxPerMeter(2);
  const r = 0.04267 * ppm / 2;
  const aim = { x: 0.5, y: 0.78 };
  const gray = scene({
    w, h, bg: 70, noise: 2, seed: 3,
    ball: { x: aim.x * w, y: aim.y * h, r, v: 230 },
    extras: [{ kind: 'rect', x: 8, y: 8, w: 50, h: 40, v: 240 }]
  });
  const found = findRestingBall(gray, w, h, { aim, pxPerMeter: ppm, dist: 2, noise: 2 });
  assert.ok(found.ball, 'debe ver la bola');
  assert.ok(Math.hypot(found.ball.cx - aim.x * w, found.ball.cy - aim.y * h) < r * 1.5);

  const shirt = scene({
    w, h, bg: 70, noise: 2, seed: 4,
    extras: [{ kind: 'rect', x: aim.x * w - 30, y: aim.y * h - 20, w: 70, h: 50, v: 235 }]
  });
  assert.equal(findRestingBall(shirt, w, h, { aim, pxPerMeter: ppm, dist: 2, noise: 2 }).ball, null);
});

test('ballPresent: el palo apoyado no suelta la bola fijada', () => {
  const w = 240, h = 180, r = 6, cx = 120, cy = 140;
  const gray = scene({ w, h, bg: 72, noise: 1, ball: { x: cx, y: cy, r, v: 228 } });
  const sample = sampleBall(gray, w, h, { cx, cy, diam: r * 2, w: r * 2 });
  sample.contrast = 80;
  const withClub = scene({
    w, h, bg: 72, noise: 1, ball: { x: cx, y: cy, r, v: 228 },
    club: { x: cx + 14, y: cy + 2, rx: 12, ry: 3.5, angle: 0.1, v: 205 }
  });
  assert.equal(ballPresent(withClub, w, h, sample, { noise: 1 }).present, true);
  const gone = scene({ w, h, bg: 72, noise: 1 });
  assert.equal(ballPresent(gone, w, h, sample, { noise: 1 }).present, false);
});

test('trackDeparture: dos puntos miden; uno solo no da velocidad; ángulo fuera de rango es null', () => {
  const origin = { x: 100, y: 160, diam: 10 };
  const two = trackDeparture({
    points: [
      { x: 130, y: 142, t: 1.03, diam: 10, major: 10, minor: 10, angle: -0.5 },
      { x: 168, y: 118, t: 1.06, diam: 10, major: 11, minor: 10, angle: -0.5 }
    ],
    origin, tLastBall: 1.00, tFirstGone: 1.03, pxPerMeter: 90, fps: 60
  });
  assert.ok(two.ballMph > 20 && two.ballMph < 220);
  assert.ok(two.launch > 0 && two.launch < 60);

  const one = trackDeparture({
    points: [{ x: 130, y: 140, t: 1.04, diam: 10, major: 12, minor: 9, angle: -0.5 }],
    origin, tLastBall: 1, tFirstGone: 1.03, pxPerMeter: 120, fps: 30
  });
  assert.equal(one.ballMph, null);
  assert.ok(one.launch != null);

  const left = trackDeparture({
    points: [
      { x: 70, y: 142, t: 1.03, diam: 10, major: 10, minor: 10, angle: 0.5 },
      { x: 32, y: 118, t: 1.06, diam: 10, major: 11, minor: 10, angle: 0.5 }
    ],
    origin, tLastBall: 1.00, tFirstGone: 1.03, pxPerMeter: 90, fps: 60
  });
  assert.ok(left.launch > 0 && left.launch < 60, 'izq ' + left.launch);
  assert.ok(left.ballMph > 20);

  const wild = trackDeparture({
    points: [
      { x: 110, y: 158, t: 1.03, diam: 10 },
      { x: 112, y: 170, t: 1.06, diam: 10 }
    ],
    origin, tLastBall: 1, tFirstGone: 1.03, pxPerMeter: 80, fps: 30
  });
  assert.equal(wild.launch, null);
});
