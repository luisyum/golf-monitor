// Datos y dibujo de las gráficas: ejes, unidades, estados vacíos y resúmenes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { YD, createUnits } from '../js/units.js';
import { CLUBS, findClub, findCourse } from '../js/catalog.js';
import { simulate, spinFor } from '../js/flight.js';
import { summarize, byClub, filterByClub, clubKey, replay } from '../js/analytics.js';
import { TREND_MAX, niceStep, axis, nearest, trendChart, dispersionChart, tempoBar, profileScale, mapScale } from '../js/charts.js';
import { createL10n } from '../js/i18n.js';
import { parse } from '../tools/fake-dom.mjs';

const yd = createUnits('yd');
const m = createUnits('m');
const es = createL10n('es');
const en = createL10n('en');
const rec = (yards, extra = {}) => ({
  pl: 'Ana', club: 'Hierro 7', clubMph: 80, ballMph: 106, launch: 16, carry: yards * YD, total: (yards + 2) * YD,
  apex: 18, time: 5, side: 0, sideKnown: false, tempo: null, ...extra
});
const nodes = (svg) => parse('<svg>' + svg + '</svg>')[0];
const texts = (svg) => nodes(svg).querySelectorAll('text').map((n) => n.textContent);

test('ejes: pasos redondos que cubren los datos y no bajan de cero', () => {
  assert.deepEqual([[100, 4], [40, 4], [21, 4], [7, 5]].map(([s, n]) => niceStep(s, n)), [50, 10, 10, 2]);
  for (const [lo, hi] of [[0, 0], [3, 4], [139, 139], [0, 87.3], [95, 251], [10, 10.2]]) {
    const a = axis(lo, hi);
    assert.ok(a.min >= 0 && a.min <= lo && a.max >= hi && a.max > a.min, `${lo}–${hi}`);
    assert.ok(a.ticks.length >= 3 && a.ticks.length <= 8, `${lo}–${hi}: ${a.ticks}`);
    assert.ok(a.ticks.every(Number.isInteger));
    assert.equal(a.ticks.at(-1), a.max);
  }
});

test('tocar un punto: elige el más cercano', () => {
  const points = [{ x: 0, y: 0, index: 0 }, { x: 50, y: 90, index: 1 }];
  assert.equal(nearest(points, 40, 0).index, 0);
  assert.equal(nearest(points, 40, 0, { byX: true }).index, 1);
  assert.equal(nearest(points, 400, 400, { max: 30 }), null);
  assert.equal(nearest([], 1, 1), null);
});

test('sin golpes: no hay dibujo ni números, solo el aviso', () => {
  for (const chart of [trendChart, dispersionChart]) {
    assert.deepEqual(chart([], { U: yd, t: es }), { svg: '', points: [], label: es.sessionEmptyTitle, caption: '' });
  }
  assert.equal(summarize([]), null);
  assert.deepEqual(byClub([]), []);
  for (const none of [null, undefined, 0, NaN]) assert.equal(tempoBar(none, es), '');
});

test('tendencia: del más viejo al más nuevo, con la unidad en el eje', () => {
  const hist = [rec(150), rec(120), rec(135)]; // el más nuevo va primero
  const c = trendChart(hist, { U: yd, t: es, sel: 1 });
  assert.deepEqual(c.points.map((p) => p.index), [2, 1, 0]);
  assert.ok(c.points[0].x < c.points[1].x && c.points[1].x < c.points[2].x);
  assert.ok(c.points[2].y < c.points[0].y && c.points[0].y < c.points[1].y, 'más carry, más arriba');
  const said = texts(c.svg);
  assert.ok(said.includes('140 yd') && said.includes('#1') && said.includes('#3'));
  assert.equal(nodes(c.svg).querySelectorAll('.ch-sel').length, 1);
  assert.equal(nodes(c.svg).querySelectorAll('.ch-last').length, 1);
  assert.equal(c.caption, 'Prom. 135 yd · últimos 3');
  const metric = trendChart(hist, { U: m, t: en });
  assert.ok(texts(metric.svg).filter((s) => s[0] !== '#').every((s) => / m$/.test(s)));
  assert.equal(metric.caption, 'Avg 123 m · last 3');
});

test('tendencia: un solo golpe es un punto, no una línea; y se limita a los últimos', () => {
  const one = trendChart([rec(139)], { U: yd, t: es });
  assert.equal(one.points.length, 1);
  assert.ok(!one.svg.includes('<path'));
  const many = trendChart(Array.from({ length: 40 }, (_, i) => rec(100 + i)), { U: yd, t: es });
  assert.equal(many.points.length, TREND_MAX);
  assert.ok(texts(many.svg).includes('#21') && texts(many.svg).includes('#40'));
});

test('dispersión: el desvío no medido no se inventa', () => {
  const hist = [rec(150, { sideKnown: true, side: 9 }), rec(140, { side: 99 }), rec(145, { sideKnown: true, side: -9 })];
  const c = dispersionChart(hist, { U: yd, t: es });
  const by = Object.fromEntries(c.points.map((p) => [p.index, p]));
  assert.ok(by[2].x < by[1].x && by[1].x < by[0].x);
  assert.deepEqual([by[0].hollow, by[1].hollow], [false, true]);
  assert.ok(Math.abs(by[1].x - (by[0].x + by[2].x) / 2) < 1e-9, 'va en el eje central');
  assert.equal(nodes(c.svg).querySelectorAll('.ch-hollow').length, 1);
  assert.equal(nodes(c.svg).querySelectorAll('ellipse').length, 1);
  assert.match(c.label, /Con desvío medido: 2/);
  assert.ok(!dispersionChart([rec(150)], { U: yd, t: es }).svg.includes('ellipse'));
});

test('gráficas: todo queda dentro del dibujo, también con valores extremos', () => {
  const wild = [rec(0), rec(330, { sideKnown: true, side: 80 }), rec(4, { sideKnown: true, side: -80 }), rec(210)];
  for (const U of [yd, m]) {
    for (const [w, h] of [[290, 250], [1000, 350]]) {
      for (const hist of [wild, wild.slice(0, 1), wild.slice(1, 2)]) {
        for (const chart of [trendChart, dispersionChart]) {
          const { svg, points } = chart(hist, { U, t: es, w, h });
          assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
          assert.ok(points.every((p) => p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h));
        }
      }
    }
  }
});

test('resumen: promedios, mejor golpe y lo que no se puede calcular', () => {
  const s = summarize([{ ...rec(0), carry: 100, total: 104, side: 5, sideKnown: true }, { ...rec(0), carry: 120, total: 126, clubMph: 90 }]);
  assert.deepEqual([s.count, s.avgCarry, s.bestCarry, s.minCarry, s.avgTotal, s.avgClub, s.carrySpread], [2, 110, 120, 100, 115, 85, 20]);
  assert.equal(s.lateralSpread, null, 'con un solo desvío medido no hay dispersión lateral');
  assert.equal(summarize([rec(100)]).carrySpread, null);
});

test('por palo: en el orden de la bolsa, con los desconocidos al final', () => {
  const hist = [rec(40, { club: 'Palo raro' }), rec(140), rec(220, { club: 'Driver' }), rec(150)];
  assert.deepEqual(byClub(hist).map((g) => [g.key, g.count]), [['D', 1], ['7i', 2], ['Palo raro', 1]]);
  assert.equal(clubKey(hist[0]), 'Palo raro');
  assert.equal(filterByClub(hist, '7i').length, 2);
  assert.equal(filterByClub(hist, null).length, 4);
});

test('volver a ver un golpe: el mismo vuelo que se guardó, o nada', () => {
  for (const club of CLUBS) {
    for (const dir of [-12, 0, 7]) {
      const ballMph = 80 * club.smash;
      const s = simulate(ballMph, club.launch, spinFor(club, club.launch), dir);
      const saved = { club: club.n, ballMph, launch: club.launch, carry: s.carry, total: s.total, side: s.side };
      const again = replay(saved);
      for (const k of ['carry', 'total', 'apex', 'side']) assert.ok(Math.abs(again[k] - s[k]) < 1e-6, club.id + ' ' + k);
      assert.equal(replay({ ...saved, carry: s.carry + 5 }), null);
    }
  }
  assert.equal(replay(rec(100, { club: 'Palo raro' })), null);
  assert.equal(replay(rec(0)), null);
});

test('ritmo: reparto contra la referencia 3 a 1', () => {
  assert.match(tempoBar(3, es), /width:75\.0%/);
  assert.match(tempoBar(3, en), /aria-label="Tempo 3\.0 to 1/);
});

test('perfil y mapa: la escala abarca el vuelo, la bandera y los golpes anteriores', () => {
  const club = findClub('D');
  const shot = simulate(150, club.launch, spinFor(club, club.launch), 10);
  for (const U of [yd, m]) {
    for (const id of ['range', 'chip']) {
      const view = { shot, target: [260, -30], course: findCourse(id), hist: [rec(280, { sideKnown: true, side: 50 })] };
      const p = profileScale(view, U), q = mapScale(view, U);
      assert.ok(p.x.max >= U.L(260) && p.x.max >= U.L(shot.total) && p.y.max > U.L(shot.apex));
      assert.ok(q.y.max >= U.L(282 * YD) && q.half > 50);
      const empty = { shot: null, target: null, course: findCourse(id), hist: [] };
      assert.ok(profileScale(empty, U).x.max > 0 && mapScale(empty, U).half > 0);
    }
  }
});
