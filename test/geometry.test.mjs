import test from 'node:test';
import assert from 'node:assert/strict';
import { createView, clampAim, DEFAULT_AIM, BALL_DIAMETER_M } from '../js/geometry.js';

const near = (a, b, eps = 0.5) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b} (±${eps})`);

function roundTrip(view, p) {
  const s = view.toScreen(p);
  const back = view.toAnalysis(s);
  near(back.x, p.x);
  near(back.y, p.y);
}

test('geometría: vertical cover y contain, ida y vuelta', () => {
  for (const fit of ['cover', 'contain']) {
    const view = createView({ vw: 720, vh: 1280, boxW: 375, boxH: 553, fit, mirror: false, longSide: 640 });
    assert.ok(view.aw > 0 && view.ah > 0);
    assert.ok(Math.max(view.aw, view.ah) <= 640);
    const ratio = view.aw / view.ah;
    assert.ok(Math.abs(ratio - view.src.w / view.src.h) < 0.02, fit + ' escala uniforme');
    for (const p of [{ x: 0, y: 0 }, { x: view.aw / 2, y: view.ah / 2 }, { x: view.aw - 1, y: view.ah - 1 }]) roundTrip(view, p);
  }
});

test('geometría: apaisado, espejo y círculo sin deformar', () => {
  const view = createView({ vw: 1280, vh: 720, boxW: 390, boxH: 338, fit: 'cover', mirror: true, longSide: 640 });
  roundTrip(view, { x: 40, y: 50 });
  const c = { x: view.aw / 2, y: view.ah / 2 };
  const r = 20;
  const pts = [0, 90, 180, 270].map((deg) => {
    const a = deg * Math.PI / 180;
    return view.toScreen({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });
  });
  const d01 = Math.hypot(pts[0].x - c.x, pts[0].y - view.toScreen(c).y);
  const radii = pts.map((p) => Math.hypot(p.x - view.toScreen(c).x, p.y - view.toScreen(c).y));
  for (const rad of radii) near(rad, radii[0], 0.6);
  const a = view.toScreen({ x: c.x, y: c.y });
  const b = view.toScreen({ x: c.x + 30, y: c.y - 30 });
  const ang = Math.atan2(a.y - b.y, b.x - a.x) * 180 / Math.PI;
  near(Math.abs(ang), 45, 0.8);
  assert.ok(d01 > 0);
});

test('geometría: 64° van al lado largo y la bola mide lo esperado', () => {
  const land = createView({ vw: 1280, vh: 720, boxW: 640, boxH: 360, fit: 'contain', longSide: 640 });
  const port = createView({ vw: 720, vh: 1280, boxW: 360, boxH: 640, fit: 'contain', longSide: 640 });
  const ppmL = land.pxPerMeter(2);
  const ppmP = port.pxPerMeter(2);
  near(ppmL, ppmP, 1);
  const diam = BALL_DIAMETER_M * ppmL;
  assert.ok(diam > 9 && diam < 13, 'a 2 m y 640 px la bola ronda 11 px, no 2.7');
  assert.ok(land.pxPerMeter(4) < land.pxPerMeter(2));
});

test('geometría: mira por defecto y recorte', () => {
  assert.deepEqual(clampAim(null), DEFAULT_AIM);
  assert.deepEqual(clampAim({ x: 2, y: -1 }), { x: 0.92, y: 0.08 });
});
