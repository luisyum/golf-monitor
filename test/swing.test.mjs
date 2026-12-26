import test from 'node:test';
import assert from 'node:assert/strict';
import { SW, SH, STILL, toGray, motion, isRepeat, readSwing } from '../js/swing.js';

const opts = { dist: 2, trackBall: false, net: false, smash: 1.33 };
const frame = (t, e = 0, more = {}) => ({ ...STILL, t, e, ...more });

// Swing sintético: quietud previa, subida, bajada con cambio de sentido, impacto y calma.
function swing({ step = 6, ball = false } = {}) {
  const frames = [];
  for (let i = 0; i <= 120; i++) {
    const t = i / 60;
    let f = frame(t);
    if (t >= 0.5 && t < 1.05) f = frame(t, 0.02, { cx: 90 - (t - 0.5) * 50, cy: 80 - (t - 0.5) * 40, top: 80 - i * 0.4 });
    if (t >= 1.05 && t <= 1.35) f = frame(t, t > 1.28 && t < 1.33 ? 0.2 : 0.08, { cx: 62 + (t - 1.05) * 220, cy: 58 + (t - 1.05) * 80, top: 50 });
    if (ball && t > 1.32 && t < 1.45) f.bright = [[60 + (t - 1.32) * 80, 90 - (t - 1.32) * 20]];
    frames.push(f);
  }
  return frames;
}

test('gris: misma ponderación 3-6-1', () => {
  assert.deepEqual([...toGray([255, 255, 255, 255, 100, 50, 20, 255], new Uint8Array(2))], [255, 62]);
});

test('movimiento: centro, tope y puntos claros', () => {
  const prev = new Uint8Array(SW * SH), gray = new Uint8Array(SW * SH);
  assert.deepEqual(motion(gray, prev, 28), STILL);
  gray[10 * SW + 20] = 255;
  gray[12 * SW + 22] = 100;
  gray[50 * SW + 50] = 28;
  const m = motion(gray, prev, 28);
  assert.deepEqual([m.cx, m.cy, m.top, m.bright], [21, 11, 10, [[20, 10]]]);
  assert.equal(m.e, 2 / (SW * SH));
});

test('cuadros repetidos: solo se saltan si los avisos llegan con regularidad', () => {
  assert.equal(isRepeat({ fresh: true, last: 1000, gap: 33 }, 1010), false);
  assert.equal(isRepeat({ fresh: false, last: 1000, gap: 33 }, 1010), true);
  assert.equal(isRepeat({ fresh: false, last: 1000, gap: 250 }, 1010), false);
  assert.equal(isRepeat({ fresh: false, last: 1000, gap: 33 }, 1100), false);
  assert.equal(isRepeat({ fresh: false, last: 0, gap: Infinity }, 1100), false);
});

test('swing: sin movimiento o a medio camino no hay lectura', () => {
  assert.equal(readSwing([], 0, opts), null);
  assert.equal(readSwing(Array.from({ length: 60 }, (_, i) => frame(i / 60)), 1, opts), null);
  const partial = swing().slice(0, 70);
  assert.equal(readSwing(partial, partial.at(-1).t, opts), null);
});

test('swing: lee velocidad y ritmo del palo', () => {
  const frames = swing();
  const r = readSwing(frames, frames.at(-1).t, opts);
  assert.ok(r && r.ok, JSON.stringify(r));
  assert.ok(r.clubMph > 15 && r.clubMph < 150);
  assert.ok(r.tempo > 1 && r.tempo < 5);
  assert.deepEqual([r.ballMph, r.launch], [null, null]);
  const farther = readSwing(frames, frames.at(-1).t, { ...opts, dist: 3 });
  assert.ok(Math.abs(farther.clubMph / r.clubMph - 1.5) < 1e-9);
});

test('swing: el modo con bola ya no sigue píxeles claros sueltos', () => {
  const frames = swing({ ball: true });
  const r = readSwing(frames, frames.at(-1).t, { ...opts, trackBall: true });
  assert.equal(r.launch, null);
  assert.equal(r.ballMph, null);
});

test('swing: descarta velocidades no creíbles', () => {
  for (const step of [0.05, 80]) {
    const frames = swing({ step });
    const r = readSwing(frames, frames.at(-1).t, { ...opts, pxPerMeter: step < 1 ? 800 : 2 });
    assert.equal(r && r.ok, false);
  }
});

test('swing: un desplazamiento en una sola dirección no es un golpe', () => {
  const frames = [];
  for (let i = 0; i <= 90; i++) {
    const t = i / 60;
    const e = t > 0.5 && t < 1.1 ? 0.05 : 0;
    frames.push(frame(t, e, { cx: 20 + i, cy: 60, top: 40 }));
  }
  assert.equal(readSwing(frames, frames.at(-1).t, opts), null);
});
