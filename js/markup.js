// Textos y HTML de listas, tablas y gráfica. Solo cadenas: el DOM lo toca app.js.
// U es el objeto de createUnits().
import { CLUBS, COURSES, GAMES } from './catalog.js';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ENTITIES[c]);

const METRICS = ['Vel. palo', 'Vel. bola', 'Ángulo', 'Desvío', 'Altura', 'Tiempo'];

const row = (cells) => '<tr>' + cells.map(([l, v]) => `<td data-l="${l}">${v}</td>`).join('') + '</tr>';

export const clubOptions = () => CLUBS.map((c) => `<option value="${c.id}">${esc(c.n)}</option>`).join('');

export function dirText(deg) {
  if (deg === 0) return 'Recto';
  return Math.abs(deg) + (deg > 0 ? '° der.' : '° izq.');
}

export function sideText(r, U) {
  if (!r.sideKnown) return '—';
  if (Math.abs(U.L(r.side)) < 0.5) return 'Recto';
  return U.F(Math.abs(r.side), 0) + (r.side >= 0 ? ' der.' : ' izq.');
}

export function qualityText(r) {
  const sim = 'Carry, total, altura y tiempo son una simulación, no un radar.';
  if (r.source === 'prueba') return 'Prueba manual: la velocidad de la bola sale del factor del palo. ' + sim;
  const where = r.net ? 'Con red solo se lee el inicio del vuelo. ' : '';
  const via = r.source === 'video' ? 'el video' : 'la cámara';
  if (r.ballEst && r.launchEst) return where + 'El palo se midió con ' + via + '. La bola y el ángulo salen del palo elegido. ' + sim;
  if (r.ballEst) return where + 'Palo y ángulo medidos con ' + via + '. La velocidad de la bola sale del palo elegido. ' + sim;
  if (r.launchEst) return where + 'Palo y bola medidos con ' + via + '. El ángulo sale del palo elegido. ' + sim;
  return where + 'Palo y bola medidos con ' + via + '. El desvío lateral no se midió. ' + sim;
}

// Sin golpe (r = null) salen rayas.
export function metricsHtml(r, U) {
  const cells = r ? [
    r.clubMph.toFixed(0) + ' mph',
    r.ballMph.toFixed(0) + ' mph',
    r.launch.toFixed(1) + '°',
    sideText(r, U),
    U.F(r.apex, 0),
    r.time.toFixed(1) + ' s'
  ] : METRICS.map(() => '—');
  return METRICS.map((a, i) => `<div><small>${a}</small><b>${cells[i]}</b></div>`).join('');
}

export const histRows = (hist, U) => hist.slice(0, 30).map((r) => row([
  ['Jugador', esc(r.pl)],
  ['Palo', esc(r.club)],
  ['mph palo', r.clubMph.toFixed(0)],
  ['mph bola', r.ballMph.toFixed(0)],
  ['Salida', r.launch.toFixed(1) + '°'],
  ['Carry', U.F(r.carry, 0)],
  ['Total', U.F(r.total, 0)],
  ['Puntos', r.pts == null ? '—' : String(Math.round(r.pts))]
])).join('');

export const playerRows = (players, turn, U) => players.map((p, i) => row([
  ['Jugador', (i === turn ? '<span class="now">Ahora</span> ' : '') + esc(p.n)],
  ['Golpes', String(p.shots)],
  ['Puntos', String(p.pts)],
  ['Mejor carry', p.shots ? U.F(p.best, 0) : '—'],
  ['', players.length > 1 ? `<button type="button" data-del="${i}">Quitar</button>` : '']
])).join('');

const pickButton = (cls, attr, on, before, item, go) =>
  `<button type="button" class="${cls}${on ? ' sel' : ''}" ${attr}="${item.id}" aria-pressed="${on}">${before}` +
  `<span class="rowtxt"><strong>${esc(item.n)}</strong><small>${esc(item.d)}</small></span>` +
  `<span class="go">${go}</span></button>`;

export const gameButtons = (current) => GAMES.map((g) => {
  const on = g.id === current;
  return pickButton('rowbtn plain', 'data-g', on, '', g, on ? 'Medir' : 'Elegir');
}).join('');

export const courseButtons = (current) => COURSES.map((c) => {
  const on = c.id === current;
  const swatch = `<span class="swatch s-${c.id}" aria-hidden="true"></span>`;
  return pickButton('rowbtn', 'data-c', on, swatch, c, on ? 'Ver' : 'Usar');
}).join('');

export const modelTable = () =>
  '<thead><tr><th>Palo</th><th>Bola / palo</th><th>Salida</th><th>Efecto</th></tr></thead><tbody>' +
  CLUBS.map((c) => row([
    ['Palo', esc(c.n)],
    ['Bola / palo', c.smash.toFixed(2)],
    ['Salida', c.launch + '°'],
    ['Efecto', c.spin + ' rpm']
  ])).join('') + '</tbody>';

// Gráfica de los últimos 16 carrys, del más viejo al más nuevo.
export function chart(hist, U) {
  const rows = hist.slice(0, 16).reverse();
  if (!rows.length) {
    return {
      label: 'Sin golpes todavía',
      svg: '<text x="0" y="50" fill="#3f5147" font-size="14" font-family="Liberation Sans, Arial, sans-serif">Sin golpes todavía</text>'
    };
  }
  const vals = rows.map((r) => U.L(r.carry));
  const max = Math.max(...vals, 1);
  const w = 320, h = 88, pad = 8, base = h - pad;
  const pts = vals.map((v, i) => [
    vals.length === 1 ? w / 2 : pad + i * (w - pad * 2) / (vals.length - 1),
    base - (v / max) * (h - pad * 2)
  ].map((n) => n.toFixed(1)));
  const d = pts.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join(' ');
  const [x, y] = pts[pts.length - 1];
  const stem = pts.length === 1
    ? `<line x1="${x}" y1="${base}" x2="${x}" y2="${y}" stroke="#163528" stroke-width="2"/>`
    : '';
  return {
    label: 'Carry reciente. El último es ' + U.F(rows[rows.length - 1].carry, 0),
    svg: `<line x1="8" y1="${base}" x2="${w - 8}" y2="${base}" stroke="#cfc6b4" stroke-width="1"/>` + stem +
      `<path d="${d}" fill="none" stroke="#163528" stroke-width="2"/>` +
      `<circle cx="${x}" cy="${y}" r="3.5" fill="#8f2d28"/>`
  };
}
