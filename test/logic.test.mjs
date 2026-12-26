import test from 'node:test';
import assert from 'node:assert/strict';
import { YD, createUnits } from '../js/units.js';
import { CLUBS, COURSES, findClub, findCourse, findGame } from '../js/catalog.js';
import { simulate, resolveShot, spinFor } from '../js/flight.js';
import { makeTarget, scoreShot } from '../js/games.js';
import { createStore, normPlayers, normTurn, normHist, cleanName } from '../js/storage.js';
import { createL10n } from '../js/i18n.js';
import { esc, histRows, playerRows, qualityText, sideText, dirText } from '../js/markup.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const yd = createUnits('yd');
const club7 = findClub('7i');

test('unidades: yardas y metros', () => {
  assert.equal(yd.F(100 * YD), '100 yd');
  assert.equal(yd.F(YD * 2.5, 1), '2.5 yd');
  const U = createUnits('m');
  assert.equal(U.F(100), '100 m');
  U.set('yd');
  near(U.L(YD), 1);
  U.set('pies');
  assert.equal(U.u(), 'yd');
  assert.equal(createUnits(null).u(), 'yd');
});

// Valores que daba el código original (commit e59d496) para las mismas entradas.
test('vuelo: mismos resultados que la versión anterior', () => {
  const golden = [
    [[118.4, 12, 2600, 0], { carry: 144.95842083834265, total: 158.57322477763861, apex: 10.891545805449452, time: 4.06, side: 0, n: 135 }],
    [[106.4, 16, 7000, 0], { carry: 129.75011305807766, total: 130.16658828306208, apex: 18.80420083152308, time: 4.97, side: 0, n: 165 }],
    [[90, 38, 10500, -5], { carry: 86.28443100066902, total: 86.28443100066902, apex: 29.018544825540793, time: 5.35, side: -7.548909551343359, n: 178 }],
    [[150, 11, 3600, 15], { carry: 217.67695494173935, total: 222.70910799600907, apex: 24.736119916823448, time: 6.58, side: 59.67472563458616, n: 219 }]
  ];
  for (const [args, want] of golden) {
    const s = simulate(...args);
    for (const k of ['carry', 'total', 'apex', 'time', 'side']) near(s[k], want[k], 1e-6);
    assert.equal(s.pts.length, want.n);
  }
});

test('vuelo: casos límite y propiedades', () => {
  const still = simulate(0, 10, 3000, 0);
  assert.equal(still.carry, 0);
  assert.equal(still.pts.length, 2);
  assert.ok(simulate(120, 14, 3000, 0).carry > simulate(80, 14, 3000, 0).carry);
  const left = simulate(100, 16, 7000, -8), right = simulate(100, 16, 7000, 8);
  near(left.side, -right.side);
  for (const c of CLUBS) {
    const s = simulate(80 * c.smash, c.launch, spinFor(c, c.launch), 0);
    near(s.total, s.carry + s.roll);
    assert.ok(s.pts.every((p) => p[1] >= 0 && p.every(Number.isFinite)));
  }
});

test('golpe de prueba: límites y supuestos del palo', () => {
  const hit = resolveShot({ clubMph: 500, launch: 90, dir: -40, source: 'prueba' }, club7);
  assert.deepEqual([hit.clubMph, hit.launch, hit.dir], [130, 50, -15]);
  near(hit.ballMph, 130 * club7.smash);
  assert.ok(hit.ballEst && hit.launchEst && hit.sideKnown);
  assert.equal(hit.tempo, null);
  assert.equal(resolveShot({ clubMph: NaN, source: 'prueba' }, club7), null);
});

test('golpe medido: distingue lo medido de lo estimado', () => {
  const full = resolveShot({ clubMph: 80, ballMph: 110, launch: 18, tempo: 2.9, source: 'camara' }, club7);
  assert.deepEqual([full.ballMph, full.launch, full.ballEst, full.launchEst, full.sideKnown, full.dir], [110, 18, false, false, false, 0]);
  const clubOnly = resolveShot({ clubMph: 80, ballMph: null, launch: null, source: 'video' }, club7);
  assert.deepEqual([clubOnly.launch, clubOnly.ballEst, clubOnly.launchEst], [club7.launch, true, true]);
  assert.equal(resolveShot({ clubMph: 0, source: 'camara' }, club7), null);
});

const at = (yards) => ({ land: [yards * YD, 0], roll: 0, side: 0, carry: yards * YD, total: yards * YD });
const scoreAt = (game, targetYards, yards, ladder = 0) =>
  scoreShot({ game, target: [targetYards * YD, 0], ladder }, at(yards), { clubMph: 87, tempo: null }, yd.F);

test('juegos: puntos por distancia a la bandera y al centro', () => {
  const pin = [[1.9, 10], [2.1, 5], [4.9, 5], [5.1, 2], [9.9, 2], [10.1, 0]];
  for (const [off, pts] of pin) assert.equal(scoreAt('pin', 100, 100 + off).pts, pts, 'pin a ' + off);
  const rings = [[1.9, 25], [2.1, 15], [5.1, 10], [9.1, 5], [14.1, 0]];
  for (const [off, pts] of rings) assert.equal(scoreAt('target', 100, 100 - off).pts, pts, 'diana a ' + off);
  assert.equal(scoreAt('pin', 100, 104).msg, 'A 4.0 yd del hoyo. +5 pts.');
  assert.equal(scoreAt('target', 100, 104).msg, 'A 4.0 yd del centro. +15 pts.');
});

test('juegos: el rodado y el desvío cuentan', () => {
  const shot = { land: [90 * YD, 3 * YD], roll: 10 * YD, side: 4 * YD };
  assert.equal(scoreShot({ game: 'pin', target: [100 * YD, 0], ladder: 0 }, shot, {}, yd.F).msg, 'A 4.0 yd del hoyo. +5 pts.');
});

test('juegos: escalera', () => {
  assert.deepEqual(scoreAt('ladder', 10, 11, 0), { pts: 10, ladder: 1, msg: 'Quedó a 1.0 yd. Siguiente: 20 yd.' });
  assert.deepEqual(scoreAt('ladder', 20, 24, 1), { pts: 0, ladder: 1, msg: 'Quedó a 4.0 yd. Otra vez a 20 yd.' });
  assert.deepEqual(scoreAt('ladder', 30, 29, 2), { pts: 30, ladder: 0, msg: 'Quedó a 1.0 yd. Escalera completa. Otra vez desde 10 yd.' });
});

test('juegos: velocidad, ritmo, libre y sin bandera', () => {
  const play = (game, m) => scoreShot({ game, target: null, ladder: 0 }, at(150), m, yd.F);
  assert.deepEqual(play('speed', { clubMph: 87 }), { pts: 9, msg: 'Swing a 87 mph. +9 pts.' });
  for (const [tempo, pts] of [[3, 10], [3.3, 6], [2.2, 3], [4.1, 0]]) assert.equal(play('tempo', { tempo }).pts, pts);
  assert.match(play('tempo', { tempo: null }).msg, /no con el golpe de prueba/);
  assert.deepEqual(play('free', {}), { pts: 0, msg: 'Carry 150 yd. Total 150 yd.' });
  assert.equal(play('pin', {}).msg, 'No hay bandera. Elige el juego otra vez.');
});

test('juegos: posición de la bandera', () => {
  const ctx = { course: findCourse('range'), club: club7, ladder: 2 };
  assert.deepEqual(makeTarget('ladder', ctx), [30 * YD, 0]);
  assert.equal(makeTarget('free', ctx), null);
  assert.deepEqual(makeTarget('target', ctx, () => 0.5), [105, 0]);
  assert.deepEqual(makeTarget('target', { ...ctx, club: findClub('SW') }), [40, 0]);
  for (const course of COURSES) {
    for (const r of [0, 0.5, 0.999]) {
      const [d, z] = makeTarget('pin', { ...ctx, course }, () => r);
      assert.ok(d > 0 && Math.abs(z) <= 5);
    }
  }
});

const memory = (data = {}) => ({
  data,
  getItem: (k) => (k in data ? data[k] : null),
  setItem: (k, v) => { data[k] = String(v); }
});

test('guardado: claves y formato de siempre', () => {
  const area = memory({ gm_unit: 'm', gm_club: '"PW"', gm_sens: '99', gm_dist: '"x"', gm_hist: '{roto' });
  const store = createStore(() => area);
  assert.equal(store.getUnit(), 'm'); // texto plano, sin comillas
  assert.equal(store.oneOf('club', ['PW'], '7i'), 'PW');
  assert.equal(store.oneOf('club', ['D'], '7i'), '7i');
  assert.equal(store.num('sens', 28, 10, 60), 60);
  assert.equal(store.num('dist', 2, 0.5, 6), 2);
  assert.deepEqual(store.get('hist', []), []);
  store.setUnit('yd');
  store.set('turn', 2);
  store.set('view', 'aerial');
  assert.deepEqual([area.data.gm_unit, area.data.gm_turn, area.data.gm_view], ['yd', '2', '"aerial"']);
  assert.deepEqual(store.getAim(), { x: 0.5, y: 0.78 });
  store.setAim({ x: 0.4, y: 0.7 });
  assert.equal(area.data.gm_aim, '{"x":0.4,"y":0.7}');
  area.data.gm_aim = '{"x":9}';
  assert.deepEqual(store.getAim(), { x: 0.5, y: 0.78 });
});

test('guardado: funciona aunque el navegador bloquee localStorage', () => {
  const store = createStore(() => { throw new Error('bloqueado'); });
  assert.equal(store.get('club', '7i'), '7i');
  assert.equal(store.getUnit(), 'yd');
  assert.doesNotThrow(() => { store.set('club', 'D'); store.setUnit('m'); });
});

test('guardado: jugadores y turno', () => {
  assert.deepEqual(normPlayers(null), [{ n: 'Jugador 1', shots: 0, pts: 0, best: 0 }]);
  assert.deepEqual(normPlayers([{ n: '  Ana   Paz ', shots: 3.4, pts: '12', best: 140.5 }, null, { n: '', pts: -5, best: 'x' }]), [
    { n: 'Ana Paz', shots: 3, pts: 12, best: 140.5 },
    { n: 'Jugador', shots: 0, pts: 0, best: 0 },
    { n: 'Jugador', shots: 0, pts: 0, best: 0 }
  ]);
  assert.equal(normPlayers(Array(12).fill({ n: 'A' })).length, 8);
  assert.equal(cleanName('x'.repeat(40)).length, 24);
  assert.deepEqual([normTurn(1, 2), normTurn(2, 2), normTurn(-1, 2), normTurn('1', 2)], [1, 0, 0, 0]);
});

test('guardado: el historial válido no cambia y el dañado se repara', () => {
  const good = {
    pl: 'Ana', club: 'Hierro 7', clubMph: 80, ballMph: 106.4, launch: 16, carry: 129.7, total: 130.1, apex: 18.8, time: 4.97,
    side: 0, sideKnown: true, tempo: null, pts: 5, game: 'pin', ballEst: true, launchEst: true, source: 'prueba', net: false
  };
  assert.deepEqual(normHist([good]), [good]);
  assert.deepEqual(normHist(normHist([good])), [good]);
  const [fixed] = normHist([null, { pl: 7 }, { pl: 'B', carry: 'x', source: 'otro', tempo: 'z' }]);
  assert.deepEqual([fixed.pl, fixed.carry, fixed.source, fixed.tempo, fixed.game], ['B', 0, 'camara', null, 'free']);
  assert.equal(normHist(Array(60).fill(good)).length, 40);
  assert.deepEqual(normHist('texto'), []);
});

test('textos: escapan nombres y respetan la unidad', () => {
  assert.equal(esc(`<b a="1">&'`), '&lt;b a=&quot;1&quot;&gt;&amp;&#39;');
  const players = [{ n: '<img src=x>', shots: 1, pts: 2, best: 100 * YD }];
  const html = playerRows(players, 0, yd);
  assert.ok(html.includes('&lt;img src=x&gt;') && html.includes('100 yd') && !html.includes('data-del'));
  const [r] = normHist([{ pl: '<i>', carry: 100 }]);
  assert.ok(histRows([{ r, i: 0 }], createUnits('m')).includes('>100 m<'));
  assert.ok(!histRows([{ r, i: 0 }, { r: { ...r, pl: 'Ana' }, i: 1 }], yd).includes('<i>'));
});

test('historial: el detalle nunca separa un número de su unidad', () => {
  const [r] = normHist([{ pl: 'Ana', club: 'Hierro 7', clubMph: 84, ballMph: 111, launch: 17, carry: 130, side: -2 * YD, sideKnown: true }]);
  for (const [lang, want] of [['es', ['Palo 84 · Bola 111 mph', '17.0° · 2 yd izq.']], ['en', ['Club 84 · Ball 111 mph', '17.0° · 2 yd L']]]) {
    const facts = histRows([{ r, i: 0 }], yd, createL10n(lang)).match(/<small class="facts">(.*?)<\/small>/)[1];
    const lines = [...facts.matchAll(/<span>(.*?)<\/span>/g)].map((m) => m[1]);
    assert.deepEqual(lines.map((s) => s.replaceAll('\u00a0', ' ')), want);
    for (const line of lines) assert.equal(line.split(' ').length, 2, 'solo se puede partir después del punto medio');
  }
});

test('textos: desvío, dirección y calidad', () => {
  assert.equal(sideText({ sideKnown: false, side: 9 }, yd), '—');
  assert.equal(sideText({ sideKnown: true, side: 0.1 }, yd), 'Recto');
  assert.equal(sideText({ sideKnown: true, side: -5 * YD }, yd), '5 yd izq.');
  assert.deepEqual([dirText(0), dirText(4), dirText(-4)], ['Recto', '4° der.', '4° izq.']);
  assert.match(qualityText({ source: 'prueba' }), /^Prueba manual/);
  assert.match(qualityText({ source: 'video', net: true, ballEst: true, launchEst: true }), /^Con red .* con el video\. La bola y el ángulo salen del palo/);
});

test('catálogo: ids desconocidos caen en el valor por defecto', () => {
  assert.deepEqual([findClub('?').id, findCourse('?').id, findGame('?').id], ['7i', 'range', 'free']);
});
