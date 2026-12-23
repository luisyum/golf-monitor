// scene.js de verdad sobre un three.js de mentira: prueba el flujo y la memoria, no el aspecto ni los shaders.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { installDom } from '../tools/fake-dom.mjs';
import { live, renderers } from '../tools/fake-three.mjs';
import { COURSES } from '../js/catalog.js';
import { simulate } from '../js/flight.js';

const fake = new URL('../tools/fake-three.mjs', import.meta.url).href;
registerHooks({ resolve: (spec, ctx, next) => (spec === 'three' ? { url: fake, shortCircuit: true } : next(spec, ctx)) });
const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
let boots = 0;

async function start(t, { app = false, ...options } = {}) {
  const dom = installDom(page, options);
  t.after(dom.restore);
  boots += 1;
  if (app) await import('../js/app.js?escena=' + boots);
  await import('../scene.js?escena=' + boots);
  assert.ok(globalThis.GM3D, 'el campo 3D no arrancó');
  return { dom, field: globalThis.GM3D, R: renderers.at(-1) };
}
const aim = { target: [60, 2], rings: [2, 5], apexText: 'Ápice 20 yd' };
const plain = { target: null, rings: [], apexText: '' };
const hit = simulate(110, 18, 6000, 4);

test('3D: dibuja los cuatro campos en las cuatro vistas, con y sin objetivo', async (t) => {
  const { dom, field, R } = await start(t);
  for (const course of COURSES) {
    for (const st of [plain, aim]) {
      field.update(st, course);
      for (const view of ['field', 'aerial', 'screen', 'ar']) {
        field.setView(view);
        const before = R.frames;
        dom.run(100);
        assert.ok(R.frames > before && !R.disposed, course.id + ' ' + view);
      }
    }
  }
  assert.equal(dom.$('range').style.visibility, 'hidden');
});

test('3D: la bola termina donde dice la simulación y avisa una sola vez', async (t) => {
  const { dom, field, R } = await start(t);
  field.update(aim, COURSES[0]);
  let landed = 0;
  field.shot(hit, () => { landed += 1; });
  dom.run(2000);
  assert.equal(landed, 0);
  dom.run(6000);
  assert.equal(landed, 1);
  const at = [];
  R.scene.traverse((o) => at.push(o.position));
  assert.ok(at.some((p) => Math.abs(p.x - hit.side) < 1e-6 && Math.abs(-p.z - hit.land[0] - hit.roll) < 1e-6));
});

test('3D: tapado por Perfil o Mapa no pinta, pero el golpe termina igual', async (t) => {
  const { dom, field, R } = await start(t);
  field.update(plain, COURSES[0]);
  field.cover(true);
  const before = R.frames;
  let landed = false;
  field.shot(hit, () => { landed = true; });
  dom.run(6000);
  assert.ok(landed);
  assert.equal(R.frames, before);
});

test('3D: con movimiento reducido no hay animación, y quieto deja de pintar', async (t) => {
  const { dom, field, R } = await start(t, { reduce: true });
  field.update(plain, COURSES[0]);
  let landed = false;
  field.shot(hit, () => { landed = true; });
  dom.run(40);
  assert.ok(landed);
  dom.run(2000);
  const before = R.frames;
  dom.run(1000);
  assert.equal(R.frames, before);
});

test('3D: cambiar de campo y pegar muchas veces no acumula memoria', async (t) => {
  const { dom, field } = await start(t);
  const round = () => {
    for (const course of COURSES) {
      globalThis.GMU = { u: () => (course.id === 'chip' ? 'm' : 'yd') };
      for (const st of [aim, plain]) { field.update(st, course); field.shot(hit, null); dom.run(32); }
    }
  };
  round();
  round();
  const before = live.size;
  for (let i = 0; i < 5; i++) round();
  assert.equal(live.size, before);
});

test('3D: en el celular el vuelo se pinta liviano y en reposo con toda la nitidez', async (t) => {
  const { dom, field, R } = await start(t, { small: true });
  field.update(plain, COURSES[0]);
  dom.run(3000);
  assert.equal(R.ratio, 2);
  field.shot(hit, null);
  dom.run(50);
  assert.equal(R.ratio, 1.25);
  const before = { shadows: R.shadows, live: live.size };
  dom.run(3000);
  assert.ok(R.shadows - before.shadows <= 12, 'las sombras no se rehacen en cada cuadro: ' + (R.shadows - before.shadows));
  assert.equal(live.size, before.live, 'el vuelo no crea nada');
  dom.run(8000);
  assert.equal(R.ratio, 2);
});

test('3D: el segundo golpe reutiliza los materiales del trazo', async (t) => {
  const { dom, field, R } = await start(t);
  field.update(plain, COURSES[0]);
  const inks = () => {
    const found = new Set();
    R.scene.traverse((o) => { if (o.material && o.material.uniforms && o.material.uniforms.head) found.add(o.material); });
    return found;
  };
  field.shot(hit, null);
  dom.run(100);
  const first = inks();
  field.shot(hit, null);
  dom.run(100);
  assert.ok(first.size >= 2);
  assert.deepEqual([...inks()], [...first]);
});

test('3D: si un cuadro falla, la app sigue con el dibujo plano', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { dom, R } = await start(t, { app: true });
  dom.click('#manualHit');
  dom.run(500);
  assert.ok(dom.document.querySelector('canvas.gl'));
  R.fail = true;
  dom.run(50);
  assert.ok(R.disposed);
  assert.equal(globalThis.GM3D, null);
  assert.equal(dom.document.querySelector('canvas.gl'), null);
  assert.equal(dom.$('range').style.visibility, 'visible');
  assert.match(dom.$('banner').textContent, /Se perdió la vista 3D/);
});

test('3D con la app completa: golpe, vistas, campos y volver a ver un golpe', async (t) => {
  const { dom, R } = await start(t, { app: true });
  dom.click('#manualHit');
  dom.run(5000);
  for (let i = 0; i < 4; i++) { dom.click('#viewBtn'); dom.run(100); }
  dom.click('[data-tab="campos"]');
  dom.click('[data-c="island"]');
  dom.click('#toStage');
  dom.click('[data-tab="sesion"]');
  dom.click('#shots [data-shot]');
  dom.run(5000);
  assert.ok(R.frames > 100 && !R.disposed);
});
