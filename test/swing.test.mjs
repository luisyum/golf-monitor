import test from 'node:test';
import assert from 'node:assert/strict';
import { SW, SH, STILL, toGray, motion, isRepeat, readSwing } from '../js/swing.js';

const opts = { dist: 2, trackBall: false, net: false, smash: 1.33 };
const frame = (t, e = 0, more = {}) => ({ ...STILL, t, e, ...more });

// Swing sintético a 60 cuadros por segundo: subida, bajada, impacto en t = 1.2 y calma.
function swing({ step = 6, ball = false } = {}) {
  const frames = [];
  for (let i = 0; i <= 96; i++) {
    const t = i / 60;
    let f = frame(t);
    if (t >= 0.3 && t <= 1.2) f = frame(t, 0.02, { cx: 60 - 4 * step, cy: 60, top: t < 0.95 ? 80 - i : 60 });
    if (Math.abs(t - 1.2) < 0.06) f = frame(t, i === 72 ? 0.2 : 0.1, { cx: 60 + (i - 72) * step, cy: 60, top: 60 });
    if (ball && i > 72 && i <= 76) f.bright = [[60 + (i - 72) * 16, 90 - (i - 72) * 4]];
    frames.push(f);
  }
  return frames;
}

test('gris: misma ponderación 3-6-1', () => {
  assert.deepEqual([...toGray([255, 255, 255, 255, 100, 50, 20, 255], new Uint8Array(2))], [255, 62]);
});

test('movimiento: centro, tope y puntos claros', () => {
  const prev = new Uint8Array(SW * SH), gray = new Uint8Array(SW * SH);
  assert.deepEqual(motion(gray, prev, 28), STILL); // un cuadro repetido equivale a STILL
  gray[10 * SW + 20] = 255;
  gray[12 * SW + 22] = 100;
  gray[50 * SW + 50] = 28; // en el umbral no cuenta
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
  const partial = swing().slice(0, 74);
  assert.equal(readSwing(partial, partial.at(-1).t, opts), null);
});

test('swing: lee velocidad y ritmo del palo', () => {
  const frames = swing();
  const r = readSwing(frames, frames.at(-1).t, opts);
  const mph = 6 * 60 * (4 * Math.tan(32 * Math.PI / 180)) / SW * 2.4 * 2.237;
  assert.ok(r.ok);
  assert.ok(Math.abs(r.clubMph - mph) < 1e-6);
  assert.ok(r.tempo > 2 && r.tempo < 3);
  assert.deepEqual([r.ballMph, r.launch], [null, null]);
  const farther = readSwing(frames, frames.at(-1).t, { ...opts, dist: 3 });
  assert.ok(Math.abs(farther.clubMph / r.clubMph - 1.5) < 1e-9);
});

test('swing: sigue la bola solo cuando se pide', () => {
  const frames = swing({ ball: true });
  const r = readSwing(frames, frames.at(-1).t, { ...opts, trackBall: true });
  assert.ok(Math.abs(r.launch - Math.atan2(4, 16) * 180 / Math.PI) < 1e-9);
  assert.ok(r.ballMph > 20);
  assert.equal(readSwing(frames, frames.at(-1).t, opts).launch, null);
});

test('swing: descarta velocidades no creíbles', () => {
  for (const step of [0.5, 40]) {
    const frames = swing({ step });
    assert.deepEqual(readSwing(frames, frames.at(-1).t, opts), { ok: false });
  }
});
