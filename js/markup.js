// Textos y HTML de listas y tablas. Solo cadenas: el DOM lo tocan app.js y los módulos de pantalla.
// U es el objeto de createUnits() y t el de createL10n().
import { CLUBS, COURSES, GAMES } from './catalog.js';
import { LADDER_YARDS } from './games.js';
import { YD } from './units.js';
import { ES } from './i18n.js';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ENTITIES[c]);

// Los dibujos están en index.html como <symbol id="i-...">.
export const icon = (name) => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const badge = (tone, str) => `<span class="badge ${tone}">${str}</span>`;

const loftText = (c) => c.loft + '°';

/* ---------- Lectura del golpe ---------- */

export function dirText(deg, t = ES) {
  if (deg === 0) return t.straight;
  return Math.abs(deg) + '° ' + (deg > 0 ? t.right : t.left);
}

export function sideText(r, U, t = ES) {
  if (!r.sideKnown) return '—';
  if (Math.abs(U.L(r.side)) < 0.5) return t.straight;
  return U.F(Math.abs(r.side), 0) + ' ' + (r.side >= 0 ? t.right : t.left);
}

export function qualityText(r, t = ES) {
  if (r.source === 'prueba') return t.qTrial + ' ' + t.qSim;
  const via = r.source === 'video' ? t.viaVideo : t.viaCamera;
  const read = r.ballEst ? (r.launchEst ? t.qClubOnly : t.qNoBall) : (r.launchEst ? t.qNoLaunch : t.qFull);
  return (r.net ? t.qNet + ' ' : '') + read(via) + ' ' + t.qSim;
}

export const sourceText = (r, t, long = false) =>
  (r.source === 'prueba' ? (long ? t.sourceTrialLong : t.sourceTrial) : r.source === 'video' ? t.sourceVideo : t.sourceCamera);
export const sourceBadge = (r, t, long) => badge(r.source === 'prueba' ? 'gold' : 'green', sourceText(r, t, long));

// Sin golpe (r = null) salen rayas. "est." marca lo que salió del palo y no de una lectura.
export function metricsHtml(r, U, t = ES) {
  const trial = r && r.source === 'prueba';
  const cells = [
    [t.club, r && r.clubMph.toFixed(0) + ' mph'],
    [t.ball, r && r.ballMph.toFixed(0) + ' mph', r && r.ballEst],
    [t.launch, r && r.launch.toFixed(1) + '°', r && r.launchEst && !trial],
    [t.apex, r && U.F(r.apex, 0)],
    [t.time, r && r.time.toFixed(1) + ' s'],
    [t.offline, r && sideText(r, U, t)]
  ];
  return cells.map(([label, value, est]) =>
    `<div><dt>${label}${est ? ` <i>${t.est}</i>` : ''}</dt><dd>${value || '—'}</dd></div>`).join('');
}

/* ---------- Medir ---------- */

export const clubChips = (current, t = ES) => CLUBS.map((c) =>
  `<button type="button" class="chip" data-club="${c.id}" aria-pressed="${c.id === current}" aria-label="${esc(t.clubName(c))}, loft ${loftText(c)}">` +
  `<b>${c.id}</b><small>${loftText(c)}</small></button>`).join('');
export const clubLine = (c, t = ES) => esc(t.clubName(c)) + ' · ' + loftText(c);

/* ---------- Sesión ---------- */

export const filterChips = (clubs, total, current, t = ES) =>
  [{ key: '', name: t.all, count: total }, ...clubs.map((c) => ({ key: c.key, name: c.key, count: c.count }))]
    .map((c) => `<button type="button" class="chip flat" data-filter="${esc(c.key)}" aria-pressed="${c.key === current}">` +
      `<b>${esc(c.name)}</b><small>${c.count}</small></button>`).join('');

export function summaryHtml(s, U, t = ES) {
  const cells = [
    [t.avgCarry, U.F(s.avgCarry), t.total + ' ' + U.F(s.avgTotal)],
    [t.bestCarry, U.F(s.bestCarry), t.shotCount(s.count)],
    [t.avgClub, s.avgClub.toFixed(0) + ' mph', t.ball + ' ' + s.avgBall.toFixed(0) + ' mph'],
    [t.spread, s.carrySpread == null ? '—' : U.F(s.carrySpread), s.lateralSpread == null ? t.noLateral : t.lateral(U.F(s.lateralSpread))]
  ];
  return cells.map(([label, value, sub]) => `<div><dt>${label}</dt><dd>${value}<small>${sub}</small></dd></div>`).join('');
}

// Una fila por palo. La regla de abajo pone todos los palos en la misma escala:
// barra del peor al mejor carry y marca en el promedio.
export function clubRows(clubs, U, t = ES) {
  const top = Math.max(1, ...clubs.map((c) => c.bestCarry));
  const at = (m) => (m / top * 100).toFixed(1);
  return clubs.map((c) =>
    `<li><button type="button" class="clubrow" data-filter="${esc(c.key)}">` +
    `<span class="clubtag" title="${esc(t.savedClub(c.name))}">${esc(c.key)}</span>` +
    `<span>${c.count}</span><b>${U.F(c.avgCarry)}</b><span>${U.F(c.bestCarry)}</span>` +
    `<span>${c.carrySpread == null ? '—' : U.F(c.carrySpread)}</span>` +
    `<span class="rule" aria-hidden="true"><i style="left:${at(c.minCarry)}%;width:${at(c.bestCarry - c.minCarry)}%"></i>` +
    `<em style="left:${at(c.avgCarry)}%"></em></span></button></li>`).join('');
}

// Datos de un golpe en dos grupos. Los espacios duros evitan separar un número de su unidad.
const facts = (groups) => '<small class="facts">' + groups.map((items) =>
  '<span>' + items.map((s) => s.replaceAll(' ', '\u00a0')).join('\u00a0· ') + '</span>').join('') + '</small>';

// rows: [{ r, i }], donde i es la posición en el historial completo. current: el que se ve en el escenario.
export function histRows(rows, U, t = ES, current = -1) {
  const many = new Set(rows.map(({ r }) => r.pl)).size > 1;
  return rows.map(({ r, i }, k) => {
    const n = rows.length - k;
    const pts = r.pts == null ? '' : `<small class="${r.pts > 0 ? 'won' : ''}">${t.points(Math.round(r.pts))}</small>`;
    return `<li class="shot${i === current ? ' now' : ''}"><button type="button" class="shotrow" data-shot="${i}">` +
      `<span class="num">#${n}</span><span class="what"><span class="lead"><em>${esc(t.savedClub(r.club))}</em> ` +
      `<b>${U.F(r.carry, 0)}</b> <small>${U.F(r.total, 0)} ${t.totalAbbrev}</small></span>` +
      facts([[`${t.club} ${r.clubMph.toFixed(0)}`, `${t.ball} ${r.ballMph.toFixed(0)} mph`], [r.launch.toFixed(1) + '°', sideText(r, U, t)]]) +
      (many ? `<small class="who">${esc(t.playerText(r.pl))}</small>` : '') +
      `</span><span class="tags">${sourceBadge(r, t)}${pts}</span></button>` +
      `<button type="button" class="tool x" data-del="${i}" aria-label="${t.deleteShot(n)}">${icon('close')}</button></li>`;
  }).join('');
}

/* ---------- Juegos, Campos y Turnos ---------- */

const GAME_ICONS = { free: 'ball', pin: 'flag', target: 'rings', ladder: 'steps', speed: 'speed', tempo: 'tempo' };

export const gameRows = (current, t = ES) => GAMES.map((g) => {
  const on = g.id === current;
  return `<li><button type="button" class="row" data-g="${g.id}" aria-pressed="${on}">${icon(GAME_ICONS[g.id])}` +
    `<span class="rowtext"><strong>${esc(t.gameName(g))}</strong><small>${esc(t.gameDetail(g))}</small></span>` +
    badge(on ? 'green' : '', on ? t.active : t.gameTag(g)) + '</button></li>';
}).join('');

export function gamePanel({ game, target, ladder }, U, t = ES) {
  const movable = game.id === 'pin' || game.id === 'target';
  const aim = target
    ? `<p class="aim">${icon('flag')}<b>${t.targetAt(U.F(target[0], 0))}</b>` +
      (game.id === 'ladder' ? `<span>${t.ladderStep(ladder + 1, LADDER_YARDS.length)}</span>` : '') +
      (movable ? `<button type="button" class="link" data-act="pin">${t.newPin}</button>` : '') + '</p>'
    : '';
  const steps = game.id === 'ladder'
    ? '<ol class="ladder">' + LADDER_YARDS.map((yd, i) =>
      `<li class="${i === ladder ? 'on' : i < ladder ? 'done' : ''}"${i === ladder ? ' aria-current="step"' : ''}>${U.F(yd * YD, 0)}</li>`).join('') + '</ol>'
    : '';
  return `<div class="cardhead"><p class="eyebrow">${t.activeGame}</p>${badge('green', t.gameTag(game))}</div>` +
    `<h3>${esc(t.gameName(game))}</h3><p class="fine">${esc(t.gameDetail(game))}</p>${steps}${aim}` +
    `<button type="button" class="btn pri" data-act="play">${icon('scope')}${t.playInMeasure}</button>`;
}

const flagList = (c, U, t) => t.flags(c.targets.map(([d]) => U.F(d, 0)).join(' · '));

export const courseRows = (current, U, t = ES) => COURSES.map((c) => {
  const on = c.id === current;
  return `<li><button type="button" class="row course" data-c="${c.id}" aria-pressed="${on}">` +
    `<span class="plate">${courseArt(c)}</span>` +
    `<span class="rowtext"><strong>${esc(t.courseName(c))}</strong><small>${esc(t.courseDetail(c))}</small>` +
    `<small class="flags">${flagList(c, U, t)}</small></span>` +
    badge(on ? 'green' : '', on ? t.selected : t.select) + '</button></li>';
}).join('');

export const playerRows = (players, turn, U, t = ES) => players.map((p, i) => {
  const name = esc(t.playerText(p.n));
  const now = i === turn;
  return `<li class="player${now ? ' now' : ''}"><button type="button" class="who" data-turn="${i}" aria-pressed="${now}" aria-label="${now ? name + '. ' + t.upNow : t.giveTurn(name)}">` +
    `<span class="pip"></span><span class="rowtext"><strong>${name}</strong>${now ? `<small>${t.upNow}</small>` : ''}</span></button>` +
    `<span>${p.shots}</span><span>${p.shots ? U.F(p.best, 0) : '—'}</span><b>${p.pts}</b>` +
    (players.length > 1
      ? `<button type="button" class="tool x" data-del="${i}" aria-label="${t.removePlayer(name)}">${icon('close')}</button>`
      : '<span></span>') + '</li>';
}).join('');

export const modelTable = (t = ES) =>
  `<thead><tr><th>${t.club}</th><th>${t.modelSmash}</th><th>${t.launch}</th><th>${t.modelSpin}</th></tr></thead><tbody>` +
  CLUBS.map((c) => `<tr><th scope="row">${esc(t.clubName(c))}</th><td>${c.smash.toFixed(2)}</td><td>${c.launch}°</td><td>${c.spin} rpm</td></tr>`).join('') +
  '</tbody>';

/* ---------- Lámina de cada campo ---------- */

const n1 = (n) => n.toFixed(1);

// Lámina en perspectiva hecha con los datos reales del campo: banderas, agua, bunker y árboles.
export function courseArt(c) {
  const HZ = 50, H = 120;
  const reach = c.id === 'chip' ? 9 : 34;
  const y = (d) => HZ + (H - HZ) * reach / (d + reach);
  const x = (d, z) => 160 + z * (y(d) - HZ) * (c.id === 'chip' ? 0.16 : 0.055);
  const half = c.id === 'chip' ? 13 : 24;
  const id = 'sky-' + c.id;
  const far = c.id === 'chip' ? 45 : 300;
  const band = far / 12;
  const quad = (a, b, w, fill) =>
    `<path fill="${fill}" d="M${n1(x(a, -w))} ${n1(y(a))}H${n1(x(a, w))}L${n1(x(b, w))} ${n1(y(b))}H${n1(x(b, -w))}Z"/>`;
  let s = `<svg viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="${id}" x2="0" y2="1">` +
    `<stop stop-color="${c.sky[0]}"/><stop offset="1" stop-color="${c.sky[1]}"/></linearGradient></defs><rect width="320" height="${HZ + 1}" fill="url(#${id})"/>`;
  s += c.night
    ? '<path d="M0 12H320M0 24H320M0 36H320" stroke="#d7c39a" stroke-opacity=".16"/><path d="M60 0l-34 50h68zM260 0l-34 50h68z" fill="#d7c39a" fill-opacity=".12"/>'
    : '<path d="M0 50V38q26-10 58-3t66-5 60 6 70-8 66 7v15z" fill="#3f6f52" fill-opacity=".55"/><path d="M0 50v-6q40-7 82-1t92-3 146 2v8z" fill="#2b5a3d" fill-opacity=".8"/>';
  s += `<rect y="${HZ}" width="320" height="${H - HZ}" fill="${c.night ? '#133a24' : '#286634'}"/>`;
  for (let i = 11; i >= 0; i--) s += quad(i * band, (i + 1) * band, half, c.grass[i % 2]);
  if (c.water) s += quad(c.water[0], c.water[1], 400, '#2174a0') + `<path d="M0 ${n1(y(95))}H320M0 ${n1(y(75))}H320" stroke="#f7f3ea" stroke-opacity=".22"/>`;
  if (c.trees) {
    for (const d of c.id === 'chip' ? [30, 20, 12] : [230, 150, 100, 66]) {
      for (const side of [-1, 1]) {
        const px = x(d, side * (half + 8 + d * 0.28)), py = y(d), r = (py - HZ) * 0.62 + 3;
        s += `<path fill="#184226" d="M${n1(px)} ${n1(py - r * 2.1)}l${n1(r * 0.62)} ${n1(r * 1.9)}h${n1(-r * 1.24)}z"/>`;
      }
    }
  }
  if (c.bunker) s += `<ellipse cx="${n1(x(c.bunker[0], c.bunker[1]))}" cy="${n1(y(c.bunker[0]))}" rx="17" ry="4.6" fill="#e3d3a8" stroke="#b59d6d"/>`;
  for (const [d, z] of [...c.targets].reverse()) {
    const px = x(d, z), py = y(d), r = (py - HZ) * 0.5 + 4;
    s += `<ellipse cx="${n1(px)}" cy="${n1(py)}" rx="${n1(r * 1.3)}" ry="${n1(r * 0.34)}" fill="#7ccb7f"/>` +
      `<path d="M${n1(px)} ${n1(py)}v${n1(-r * 1.5)}" stroke="#f7f3ea" stroke-width="1.4"/>` +
      `<path d="M${n1(px)} ${n1(py - r * 1.5)}l${n1(r * 0.8)} ${n1(r * 0.24)}l${n1(-r * 0.8)} ${n1(r * 0.3)}z" fill="#c9463e"/>`;
  }
  return s + '</svg>';
}
