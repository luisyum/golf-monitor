// Gráficas de la sesión como SVG y escalas de los dibujos de vuelo. Sin DOM: devuelven cadenas y puntos.
// hist lleva el golpe más nuevo primero. U es createUnits() y t es createL10n().
import { summarize } from './analytics.js';

export const TREND_MAX = 20;
const PAD = { l: 14, r: 52, t: 16, b: 30 };
const f1 = (n) => n.toFixed(1);

// Paso "redondo" (1, 2 o 5 por una potencia de diez) para unas `count` divisiones.
export function niceStep(span, count) {
  const raw = Math.max(1e-6, span) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const f = raw / mag;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag;
}

// Eje que abarca de lo a hi, sin bajar de cero y con pasos enteros.
export function axis(lo, hi, { count = 4, minSpan = 20 } = {}) {
  const pad = Math.max(0, minSpan - (hi - lo)) / 2;
  const from = Math.max(0, lo - pad);
  const to = Math.max(hi + pad, from + minSpan);
  const step = Math.max(1, niceStep(to - from, count));
  const min = Math.floor(from / step) * step;
  const max = Math.ceil(to / step) * step;
  const ticks = [];
  for (let v = min; v <= max + step / 2; v += step) ticks.push(v);
  return { min, max, step, ticks };
}

// El punto más cercano al dedo. byX: solo cuenta la distancia horizontal.
export function nearest(points, x, y, { byX = false, max = Infinity } = {}) {
  let best = null, dist = max;
  for (const p of points) {
    const d = byX ? Math.abs(p.x - x) : Math.hypot(p.x - x, p.y - y);
    if (d <= dist) { best = p; dist = d; }
  }
  return best;
}

const line = (cls, x1, y1, x2, y2) =>
  `<line class="${cls}" x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"/>`;
const text = (x, y, anchor, str, cls = 'ch-t') =>
  `<text class="${cls}" x="${f1(x)}" y="${f1(y)}" text-anchor="${anchor}">${str}</text>`;
const dot = (cls, p, r) => `<circle class="${cls}" cx="${f1(p.x)}" cy="${f1(p.y)}" r="${r}"/>`;

function yGrid(ax, y, w, U) {
  return ax.ticks.map((v) =>
    line('ch-grid', PAD.l, y(v), w - PAD.r, y(v)) + text(w - 6, y(v) + 4, 'end', v + ' ' + U.u(), 'ch-t ch-gold')).join('');
}

function marks(points, sel) {
  return points.map((p, k) => {
    const latest = p.index === 0;
    const cls = latest ? 'ch-last' : p.hollow ? 'ch-dot ch-hollow' : 'ch-dot';
    return (p.index === sel ? dot('ch-sel', p, 10) : '') + dot(cls, p, latest ? 5.5 : points.length > 14 ? 3.6 : 4.2);
  }).join('');
}

// Carry de los últimos golpes, del más viejo al más nuevo.
export function trendChart(hist, { U, t, w = 340, h = 220, sel = -1 }) {
  const rows = hist.slice(0, TREND_MAX).reverse();
  if (!rows.length) return { svg: '', points: [], label: t.sessionEmptyTitle, caption: '' };
  const avg = summarize(rows).avgCarry;
  const vals = rows.map((r) => U.L(r.carry));
  const ax = axis(Math.min(...vals) * 0.92, Math.max(...vals) * 1.04);
  const base = h - PAD.b;
  const plotW = w - PAD.l - PAD.r - 16;
  const y = (v) => base - (v - ax.min) / (ax.max - ax.min) * (base - PAD.t);
  const points = vals.map((v, k) => ({
    x: PAD.l + 8 + (rows.length === 1 ? plotW / 2 : k * plotW / (rows.length - 1)),
    y: y(v),
    index: rows.length - 1 - k
  }));
  const path = points.map((p, k) => (k ? 'L' : 'M') + f1(p.x) + ' ' + f1(p.y)).join('');
  const first = points[0], last = points[points.length - 1];
  const chosen = points.find((p) => p.index === sel);
  const number = (p) => '#' + (hist.length - p.index);
  const svg = yGrid(ax, y, w, U) +
    line('ch-avg', PAD.l, y(U.L(avg)), w - PAD.r, y(U.L(avg))) +
    (chosen ? line('ch-rule', chosen.x, PAD.t, chosen.x, base) : '') +
    (points.length > 1
      ? `<path class="ch-area" d="${path}L${f1(last.x)} ${f1(base)}L${f1(first.x)} ${f1(base)}Z"/><path class="ch-line" d="${path}"/>`
      : '') +
    marks(points, sel) +
    text(first.x, h - 10, points.length > 1 ? 'start' : 'middle', number(first)) +
    (points.length > 1 ? text(last.x, h - 10, 'end', number(last)) : '') +
    (plotW > 270 && points.length > 1 ? text((first.x + last.x) / 2, h - 10, 'middle', t.shotAxis, 'ch-t ch-dim') : '');
  return {
    svg,
    points,
    label: t.trendLabel(rows.length, U.F(avg), U.F(rows[rows.length - 1].carry)),
    caption: t.trendCaption(U.F(avg), rows.length)
  };
}

// Dónde cayó cada golpe: carry hacia arriba y desvío a los lados.
// Los golpes sin desvío medido se dibujan huecos en el eje central, sin suponer un lado.
export function dispersionChart(hist, { U, t, w = 340, h = 220, sel = -1 }) {
  if (!hist.length) return { svg: '', points: [], label: t.sessionEmptyTitle, caption: '' };
  const { avgCarry, knownSides } = summarize(hist);
  const vals = hist.map((r) => U.L(r.carry));
  const ax = axis(Math.min(...vals) * 0.9, Math.max(...vals) * 1.06);
  const known = hist.filter((r) => r.sideKnown);
  const widest = Math.max(0, ...known.map((r) => Math.abs(U.L(r.side))));
  const half = axis(0, Math.max(10, widest * 1.15), { count: 2, minSpan: 10 });
  const base = h - PAD.b;
  const midX = (PAD.l + w - PAD.r) / 2;
  const halfW = (w - PAD.l - PAD.r) / 2 - 10;
  const y = (v) => base - (v - ax.min) / (ax.max - ax.min) * (base - PAD.t);
  const x = (v) => midX + v / half.max * halfW;
  const points = hist.map((r, index) => ({
    x: x(r.sideKnown ? U.L(r.side) : 0), y: y(vals[index]), index, hollow: !r.sideKnown
  })).reverse();

  let oval = '';
  if (known.length > 1) {
    const at = summarize(known);
    const side = known.reduce((a, r) => a + r.side, 0) / known.length;
    const reach = (pick, mid) => Math.max(...known.map((r) => Math.abs(pick(r) - mid)));
    const rx = Math.max(10, U.L(reach((r) => r.side, side)) / half.max * halfW + 7);
    const ry = Math.max(9, U.L(reach((r) => r.carry, at.avgCarry)) / (ax.max - ax.min) * (base - PAD.t) + 7);
    oval = `<ellipse class="ch-oval" cx="${f1(x(U.L(side)))}" cy="${f1(y(U.L(at.avgCarry)))}" rx="${f1(rx)}" ry="${f1(ry)}"/>`;
  }
  const edge = half.max + ' ' + U.u();
  const svg = yGrid(ax, y, w, U) +
    [-1, -0.5, 0.5, 1].map((k) => line('ch-grid', x(k * half.max), PAD.t, x(k * half.max), base)).join('') +
    line('ch-axis', midX, PAD.t, midX, base) +
    line('ch-avg', PAD.l, y(U.L(avgCarry)), w - PAD.r, y(U.L(avgCarry))) +
    oval + marks(points, sel) +
    text(PAD.l, h - 10, 'start', t.leftShort + ' ' + edge) +
    text(midX, h - 10, 'middle', '0') +
    text(w - PAD.r, h - 10, 'end', t.rightShort + ' ' + edge);
  return {
    svg,
    points,
    label: t.dispersionLabel(hist.length, U.F(avgCarry), knownSides),
    caption: t.avgCarry + ' ' + U.F(avgCarry)
  };
}

// Reparto subida / bajada de un swing medido, contra la marca 3:1. Sin ritmo medido no hay dibujo.
export function tempoBar(tempo, t) {
  if (tempo == null || !(tempo > 0)) return '';
  const back = tempo / (tempo + 1) * 100;
  const r = tempo.toFixed(1);
  return `<div class="tempo" role="img" aria-label="${t.tempoLabel(r)}">` +
    `<span class="tempo-back" style="width:${f1(back)}%"></span><span class="tempo-ref"></span>` +
    `<small>${t.tempoBack} ${r}</small><small>${t.tempoDown} 1</small></div>`;
}

/* ---------- Escalas de Perfil y Mapa ---------- */

const isShort = (course) => course.id === 'chip';

// Ejes del perfil en la unidad elegida: abarcan el vuelo, el rodado y la bandera.
export function profileScale({ shot, target, course }, U) {
  const far = Math.max(shot ? shot.total : 0, target ? target[0] : 0, isShort(course) ? 32 : 140);
  const high = Math.max(shot ? shot.apex * 1.25 : 0, isShort(course) ? 12 : 24);
  return { x: axis(0, U.L(far) * 1.06, { count: 5 }), y: axis(0, U.L(high), { count: 4, minSpan: 10 }) };
}

// Ejes del mapa: distancia en la unidad elegida y medio ancho en metros.
export function mapScale({ shot, target, course, hist }, U) {
  const recent = hist.slice(0, TREND_MAX);
  const far = Math.max(shot ? shot.total : 0, target ? target[0] : 0, isShort(course) ? 32 : 170, ...recent.map((r) => r.total));
  const wide = Math.max(shot ? Math.abs(shot.side) : 0, target ? Math.abs(target[1]) : 0,
    ...recent.filter((r) => r.sideKnown).map((r) => Math.abs(r.side)));
  return { y: axis(0, U.L(far) * 1.06, { count: 5 }), half: Math.max(isShort(course) ? 16 : 32, wide * 1.25) };
}
