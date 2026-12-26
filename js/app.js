// Arranque de la app: estado, eventos y pantalla. Las reglas y los cálculos están en los otros módulos.
import { YD, createUnits } from './units.js';
import { CLUBS, COURSES, GAMES, DEFAULT_CLUB, findClub, findCourse, findGame } from './catalog.js';
import { simulate, resolveShot, clamp } from './flight.js';
import { makeTarget, scoreShot, readyText, ringYards } from './games.js';
import { createStore, normPlayers, normTurn, normHist, cleanName, newPlayer, MAX_PLAYERS, MAX_HIST } from './storage.js';
import { clampAim, DEFAULT_AIM } from './geometry.js';
import { replay } from './analytics.js';
import { tempoBar } from './charts.js';
import { LANG_PREFS, resolveLang, createL10n } from './i18n.js';
import { THEME_PREFS, resolveTheme, applyTheme } from './theme.js';
import * as html from './markup.js';
import { createField2d, reducedMotion } from './field2d.js';
import { createFlightView } from './flightview.js';
import { createCamera } from './camera.js';
import { createSeg, syncRange } from './controls.js';
import { createSheets, createConfirm } from './sheet.js';
import { createSession } from './session.js';

const ui = {};
for (const el of document.querySelectorAll('[id]')) ui[el.id] = el;
const screens = document.querySelectorAll('main > section');
const tabButtons = ui.tabs.querySelectorAll('button');

const VIEWS = ['field', 'aerial', 'screen', 'ar'];
const STAGES = ['field', 'profile', 'map'];
const ENVS = ['range', 'net', 'indoor'];

const store = createStore(() => localStorage);
const U = createUnits(store.getUnit());
window.GMU = U; // scene.js lo usa para los letreros de distancia

const ids = (list) => list.map((item) => item.id);
const players = normPlayers(store.get('players', null));
const hist = normHist(store.get('hist', []));
const state = {
  // Claves de siempre
  course: store.oneOf('course', ids(COURSES), 'range'),
  game: store.oneOf('game', ids(GAMES), 'free'),
  ladder: store.oneOf('ladder', [0, 1, 2], 0),
  club: store.oneOf('club', ids(CLUBS), DEFAULT_CLUB),
  mode: store.oneOf('mode', ['ball', 'noball'], 'ball'),
  env: store.oneOf('env', ENVS, 'range'),
  view: store.oneOf('view', VIEWS, 'field'),
  players,
  turn: normTurn(store.get('turn', 0), players.length),
  hist,
  // Claves nuevas de la etapa 2
  theme: store.oneOf('theme', THEME_PREFS, 'system'),
  lang: store.oneOf('lang', LANG_PREFS, 'system'),
  stage: store.oneOf('stage', STAGES, 'field'),
  facing: store.oneOf('facing', ['environment', 'user'], 'environment'),
  sound: store.oneOf('sound', [true, false], true),
  aim: store.getAim(),
  // Lo que se ve ahora
  target: null,
  rings: [], // radios en metros de los anillos que dan puntos
  rec: hist[0] || null,
  flight: hist[0] ? replay(hist[0]) : null,
  apexText: ''
};
if (state.env === 'indoor') state.mode = 'noball';

const club = () => findClub(state.club);
const course = () => findCourse(state.course);
const player = () => state.players[state.turn];
const put = (key, value) => { state[key] = value; store.set(key, value); };

/* ---------- Idioma y tema ---------- */

let t = createL10n(resolveLang(state.lang, navigator.languages));
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const paintTheme = () => applyTheme(document, resolveTheme(state.theme, darkQuery.matches));

const TEXT_ATTRS = [['data-t', null], ['data-t-label', 'aria-label'], ['data-t-ph', 'placeholder']];
function translatePage() {
  document.documentElement.lang = t.lang;
  for (const [attr, target] of TEXT_ATTRS) {
    for (const el of document.querySelectorAll(`[${attr}]`)) {
      const value = t[el.getAttribute(attr)];
      if (target) el.setAttribute(target, value);
      else el.textContent = value;
    }
  }
  document.querySelector('meta[name="description"]').setAttribute('content', t.metaDescription);
}

// El aviso se guarda como función: así se vuelve a escribir al cambiar de idioma o de unidad.
let status = { text: () => t.statusReady, warn: false };
let announced = false;
function renderStatus() {
  ui.banner.textContent = status.text();
  ui.readout.classList.toggle('warn', status.warn);
}
function banner(text, warn = false) {
  status = { text, warn };
  announced = true;
  renderStatus();
}
const say = (key, warn = false) => banner(() => t[key], warn);

/* ---------- Escenario: 3D si cargó, dibujo plano si no; Perfil y Mapa encima ---------- */

const flat = createField2d(ui.range, U, () => ({ course: course(), target: state.target, game: state.game, t }));
const plot = createFlightView(ui.plot, U, () => ({
  mode: state.stage,
  course: course(),
  target: state.target,
  game: state.game,
  shot: state.flight,
  hist: state.hist,
  current: state.hist.indexOf(state.rec),
  t
}));
let landing = null; // qué hacer cuando caiga la bola que va en el aire

function drop3d() {
  const field = window.GM3D;
  window.GM3D = null;
  try { if (field && field.dispose) field.dispose(); } catch (e) { console.warn(e); }
  flat.rest(landing ? null : state.flight);
  flat.cover(state.stage !== 'field');
  flat.show();
}
// Usa el campo 3D. Devuelve false si no está o si falló.
function with3d(use) {
  if (!window.GM3D) return false;
  try {
    use(window.GM3D);
    return true;
  } catch (e) {
    console.warn(e);
    drop3d();
    return false;
  }
}
function land() {
  const done = landing;
  landing = null;
  if (done) done();
}
function animate(shot, done) {
  landing = done;
  const shown = with3d((field) => {
    field.update(state, course());
    field.shot(shot, land);
  });
  if (!shown) flat.play(shot, land);
  plot.play();
}
// Quieto: el vuelo del golpe que se está viendo, o el campo vacío.
function restFlight() {
  with3d((field) => field.rest(state.flight));
  flat.rest(state.flight);
}

function renderStage() {
  const field = state.stage === 'field';
  ui.plot.hidden = field;
  ui.viewBtn.hidden = !field;
  ui.stagePrompt.hidden = !field || !!state.flight;
  ui.viewTag.textContent = t['view' + state.view[0].toUpperCase() + state.view.slice(1)];
  ui.stageTag.innerHTML = `<span>${html.esc(t.courseName(course()))}</span>` +
    (state.target ? `<b>${t.targetPrefix} ${U.F(state.target[0], 0)}</b>` : '');
  state.apexText = state.flight ? t.apexWord + ' ' + U.F(state.flight.apex) : '';
  const r = state.rec;
  ui.stageDesc.textContent = r
    ? t.stageShot(t.savedClub(r.club), U.F(r.carry), U.F(r.total), U.F(r.apex))
    : t.stagePrompt;
  if (with3d((f) => { f.cover(!field); f.update(state, course()); })) flat.cover(true);
  else flat.cover(!field);
  plot.draw();
}
function setStage(mode) {
  put('stage', mode);
  renderStage();
}
function setView(view) {
  put('view', view);
  viewSeg.set(view);
  renderStage();
  if (!with3d((field) => field.setView(view)) && view !== 'field') say('need3d', true);
}
// En el celular el botón queda debajo del escenario: al registrar un golpe se sube a verlo.
let viewerPick = null; // si el usuario elige una vista, se respeta
let flightBack = 0;
function showViewer(which) {
  const live = camera && camera.active();
  const cam = which === 'camera' && live;
  ui.camBox.classList.toggle('parked', !cam);
  ui.stage.hidden = false;
  ui.stage.style.visibility = cam ? 'hidden' : 'visible';
  if (cam) {
    with3d((field) => field.cover(true));
    flat.cover(true);
  } else {
    renderStage();
  }
  for (const b of ui.viewerSel.querySelectorAll('[data-view]')) {
    b.setAttribute('aria-pressed', String(b.dataset.view === which || (!cam && b.dataset.view === state.stage && which !== 'camera')));
  }
}
function revealStage() {
  viewerPick = null;
  showViewer(state.stage);
  clearTimeout(flightBack);
  flightBack = setTimeout(() => {
    if (!viewerPick && camera.active()) showViewer('camera');
  }, 2000 + (reducedMotion() ? 0 : 1800));
}

/* ---------- Sonido ---------- */

let audioCtx = null;
function thwack() {
  if (!state.sound) return;
  try {
    audioCtx = audioCtx || new AudioContext();
    const now = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = 'triangle';
    o.frequency.value = 180;
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(now + 0.1);
  } catch (e) {}
}

/* ---------- Pantalla ---------- */

function renderMast() {
  const parts = [t.gameName(findGame(state.game)), club().id];
  if (state.players.length > 1) parts.push(t.playerText(player().n));
  ui.mastSub.innerHTML = parts.map((p) => `<span>${html.esc(p)}</span>`).join('');
}
function renderReadout() {
  const r = state.rec;
  ui.carryNum.textContent = r ? U.L(r.carry).toFixed(0) : '—';
  ui.carryUnit.textContent = U.u();
  ui.totalNum.textContent = r ? U.F(r.total, 0) : '—';
  ui.readBadges.innerHTML = r
    ? `<span class="badge">${html.esc(t.savedClub(r.club))}</span>` + html.sourceBadge(r, t, true)
    : `<span class="badge">${html.esc(t.gameName(findGame(state.game)))}</span>`;
  const extra = [];
  if (r && r.pts != null) extra.push(t.points(Math.round(r.pts)));
  if (state.players.length > 1) extra.push(t.turn(html.esc(t.playerText(player().n))));
  ui.readExtra.innerHTML = extra.map((e) => `<span>${e}</span>`).join('');
  ui.metrics.innerHTML = html.metricsHtml(r, U, t);
  ui.tempo.innerHTML = r ? tempoBar(r.tempo, t) : '';
  ui.quality.textContent = r ? html.qualityText(r, t) : t.numbersEmpty;
  const est = (v, flag) => (v == null ? '—' : v) + (flag ? ' ' + t.est : '');
  ui.hudMetrics.innerHTML = r
    ? `<div><span>${t.club}</span><b>${r.clubMph.toFixed(0)}</b></div>` +
      `<div><span>${t.ball}</span><b>${est(r.ballMph.toFixed(0), r.ballEst)}</b></div>` +
      `<div><span>${t.launch}</span><b>${est(r.launch.toFixed(1) + '°', r.launchEst && r.source !== 'prueba')}</b></div>`
    : `<div><span>${t.club}</span><b>—</b></div><div><span>${t.ball}</span><b>—</b></div><div><span>${t.launch}</span><b>—</b></div>`;
}
function renderClub() {
  ui.clubLine.innerHTML = html.clubLine(club(), t);
  for (const chip of ui.clubs.querySelectorAll('[data-club]')) {
    chip.setAttribute('aria-pressed', String(chip.dataset.club === state.club));
  }
}
function renderSetup() {
  envSeg.set(state.env);
  modeSeg.set(state.mode);
  ui.envNote.textContent = t[{ range: 'envRangeNote', net: 'envNetNote', indoor: 'envIndoorNote' }[state.env]];
  ui.setupLine.textContent = [envText(state.env), modeText(state.mode), (+ui.dist.value).toFixed(1) + ' m'].join(' · ');
  ui.camHint.textContent = trackBall() ? t.hintBall : t.hintClub;
}
function renderCapture() {
  const live = camera.active();
  const video = camera.source() === 'video';
  ui.camBtnText.textContent = live ? (video ? t.stopVideo : t.stopCamera) : t.useCamera;
  ui.camBtnIcon.setAttribute('href', live ? '#i-stop' : '#i-camera');
  ui.camBtn.classList.toggle('pri', !live);
  ui.camLbl.textContent = video ? t.sourceVideo : state.facing === 'user' ? t.frontLive : t.rearLive;
  ui.camFlip.hidden = video;
}
const num = (id) => +ui[id].value;
function syncRanges() {
  syncRange(ui.mClub, ui.mClubOut, num('mClub') + ' mph');
  syncRange(ui.mLaunch, ui.mLaunchOut, num('mLaunch') + '°');
  syncRange(ui.mDir, ui.mDirOut, html.dirText(num('mDir'), t));
  syncRange(ui.sens, ui.sensOut, ui.sens.value);
  syncRange(ui.dist, ui.distOut, num('dist').toFixed(1) + ' m');
  ui.trialLine.textContent = [ui.mClubOut, ui.mLaunchOut, ui.mDirOut].map((o) => o.textContent).join(' · ');
}
function renderGames() {
  if (ui.juegos.hidden) return;
  ui.gamePanel.innerHTML = html.gamePanel({ game: findGame(state.game), target: state.target, ladder: state.ladder }, U, t);
  ui.gameList.innerHTML = html.gameRows(state.game, t);
}
function renderCourses() {
  if (!ui.campos.hidden) ui.courseList.innerHTML = html.courseRows(state.course, U, t);
}
function renderPlayers() {
  if (ui.jugadores.hidden) return;
  ui.turnNow.textContent = t.turn(t.playerText(player().n));
  ui.playerList.innerHTML = html.playerRows(state.players, state.turn, U, t);
  ui.nextTurn.hidden = state.players.length < 2;
}
// Lo que depende del turno, la unidad o el último golpe. Cada pantalla oculta se arma al entrar.
function renderAll() {
  renderMast();
  renderReadout();
  renderStage();
  session.render();
  renderGames();
  renderCourses();
  renderPlayers();
}

/* ---------- Pestañas y título que se encoge ---------- */

const TAB_TITLES = { monitor: 'tabMeasure', sesion: 'tabSession', juegos: 'tabGames', campos: 'tabCourses', jugadores: 'tabPlayers' };
const scrolls = {}; // cada pestaña recuerda por dónde iba
let tab = 'monitor';

function show(id, { top = false } = {}) {
  const smooth = reducedMotion() ? 'auto' : 'smooth';
  if (id === tab) { // tocar la pestaña activa sube al principio
    ui.contenido.scrollTop = 0;
    return;
  }
  scrolls[tab] = ui.contenido.scrollTop;
  tab = id;
  for (const s of screens) s.hidden = s.id !== id;
  for (const b of tabButtons) {
    if (b.dataset.tab === id) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  ui.mast.classList.remove('scrolled');
  ui.mastTitle.textContent = t[TAB_TITLES[id]];
  renderAll();
  ui.contenido.scrollTop = top ? 0 : scrolls[id] || 0;
}
const titles = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (e.target.closest('section').id === tab) ui.mast.classList.toggle('scrolled', !e.isIntersecting);
  }
}, { rootMargin: '-64px 0px 0px 0px' });
for (const el of document.querySelectorAll('.bigtitle')) titles.observe(el);

/* ---------- Juego y golpes ---------- */

function newTarget() {
  state.target = makeTarget(state.game, { course: course(), club: club(), ladder: state.ladder });
  state.rings = state.target ? ringYards(state.game).map((r) => r * YD) : [];
}
const announceGame = () => banner(() => readyText(state.game, state.target, U.F, t));
function nextTurn() {
  if (state.players.length > 1) put('turn', (state.turn + 1) % state.players.length);
  if (state.game === 'pin' || state.game === 'target') newTarget();
  renderAll();
}
let pendingEst = null;
function clearEstimate() {
  pendingEst = null;
  if (ui.registerEst) ui.registerEst.hidden = true;
}
function registerShot(m) {
  clearEstimate();
  land(); // si la bola anterior sigue en el aire, su turno termina antes de anotar este golpe
  const c = club();
  const hit = resolveShot(m, c);
  if (!hit) {
    say('badSpeed', true);
    return;
  }
  const shot = simulate(hit.ballMph, hit.launch, hit.spin, hit.dir);
  const before = { game: state.game, target: state.target, ladder: state.ladder };
  const { pts, ladder } = scoreShot(before, shot, hit, U.F, t);
  if (ladder != null && ladder !== state.ladder) {
    put('ladder', ladder);
    newTarget();
  }
  const p = player();
  const rec = {
    pl: p.n,
    club: c.n,
    clubMph: hit.clubMph,
    ballMph: hit.ballMph,
    launch: hit.launch,
    carry: shot.carry,
    total: shot.total,
    apex: shot.apex,
    time: shot.time,
    side: shot.side,
    sideKnown: hit.sideKnown,
    tempo: hit.tempo,
    pts: state.game === 'free' ? null : pts,
    game: state.game,
    ballEst: hit.ballEst,
    launchEst: hit.launchEst,
    source: hit.source,
    net: hit.source !== 'prueba' && state.env === 'net'
  };
  state.hist.unshift(rec);
  if (state.hist.length > MAX_HIST) state.hist.length = MAX_HIST;
  store.set('hist', state.hist);
  state.rec = rec;
  state.flight = shot;
  p.shots += 1;
  p.pts += pts;
  p.best = Math.max(p.best, shot.carry);
  store.set('players', state.players);
  banner(() => scoreShot(before, shot, hit, U.F, t).msg);
  thwack();
  renderAll();
  animate(shot, nextTurn);
  if (tab === 'monitor') revealStage();
}

// Vuelve a ver un golpe guardado. No cambia puntos ni turnos.
function inspectShot(i) {
  const r = state.hist[i];
  if (!r) return;
  land();
  state.rec = r;
  state.flight = replay(r);
  show('monitor', { top: true });
  renderAll();
  if (!state.flight) {
    restFlight();
    say('noReplay', true);
    return;
  }
  banner(() => t.inspected(t.playerText(r.pl), t.savedClub(r.club), U.F(r.carry)));
  animate(state.flight, null);
}
function setHist(list) {
  state.hist = list;
  store.set('hist', list);
  if (!list.includes(state.rec)) {
    state.rec = list[0] || null;
    state.flight = state.rec ? replay(state.rec) : null;
    restFlight();
  }
  renderAll();
}
const announceLatest = () => {
  const r = state.rec;
  banner(() => (r ? t.latestShot(t.savedClub(r.club), U.F(r.carry)) : t.statusReady));
};

/* ---------- Cámara ---------- */

const trackBall = () => state.mode === 'ball' && state.env !== 'indoor';
function setAimStatus(key, extra) {
  const raw = t[key];
  const text = typeof raw === 'function' ? raw(extra && extra.fps) : (raw || t.aimSearch);
  if (ui.aimStatusText.textContent !== text) ui.aimStatusText.textContent = text;
  ui.aimStatus.dataset.state = key === 'aimReady' ? 'lista' : key === 'aimFound' ? 'detectada' : 'buscando';
}
const camera = createCamera({
  ui,
  say,
  trackBall,
  threshold: () => num('sens'),
  dist: () => num('dist'),
  smash: () => club().smash,
  envNet: () => state.env === 'net',
  aim: () => state.aim,
  setAim: (v) => { state.aim = clampAim(v); store.setAim(state.aim); },
  sheetOpen: () => !!(ui.prueba.open || ui.calibrar.open || ui.detalle.open || ui.ajustes.open || ui.ayuda.open),
  onSwing: (m) => {
    if (ui.prueba.open || ui.calibrar.open || ui.detalle.open || ui.ajustes.open || ui.ayuda.open) return;
    registerShot(m);
    setAimStatus(m.ballMph != null ? 'shotMeasured' : (m.launch != null ? 'shotAngle' : 'shotNoPath'));
  },
  onReject: (ev) => {
    pendingEst = ev.estimate || null;
    ui.registerEst.hidden = !pendingEst;
    const key = { practice: 'practice', removed: 'ballRemoved', noball: 'noBall', club: 'clubBad', 'video-end': pendingEst ? 'noBall' : 'videoNoSwing' }[ev.reason] || 'discarded';
    setAimStatus(key);
    say(key, true);
  },
  onStatus: (key, extra) => setAimStatus(key, extra),
  onVideo: (video) => with3d((field) => field.setVideo(video)),
  onChange: () => {
    renderCapture();
    const live = camera.active();
    if (!live) clearEstimate();
    ui.viewerSel.querySelector('[data-view="camera"]').hidden = !live;
    showViewer(live && !viewerPick ? 'camera' : state.stage);
  }
});
function useFacing(facing) {
  put('facing', facing);
  lensSeg.set(facing);
  if (camera.active() && camera.source() !== 'video') camera.start(facing);
  else renderCapture();
}

/* ---------- Controles ---------- */

const envText = (v) => t[{ range: 'envRange', net: 'envNet', indoor: 'envIndoor' }[v]];
const modeText = (v) => (v === 'ball' ? t.modeBall : t.modeNoball);
const seg = (host, name, label, options, value, onChange) =>
  createSeg(host, { name, label: () => t[label], options, value, onChange });

const unitSeg = seg(ui.unitSeg, 'unit', 'unitTitle', () => [['yd', 'yd', t.unitYards], ['m', 'm', t.unitMeters]], U.u(), (v) => {
  U.set(v);
  store.setUnit(U.u());
  renderStatus();
  renderAll();
});
const stageSeg = seg(ui.stageSeg, 'stage', 'stageMode', () => [['field', t.stageField], ['profile', t.stageProfile], ['map', t.stageMap]], state.stage, setStage);
const viewSeg = seg(ui.viewSeg, 'view', 'viewTitle', () => VIEWS.map((v) => {
  const key = 'view' + v[0].toUpperCase() + v.slice(1);
  return [v, t[key + 'Short'], t[key]];
}), state.view, (v) => {
  if (state.stage !== 'field') { stageSeg.set('field'); put('stage', 'field'); }
  setView(v);
});
const envSeg = seg(ui.envSeg, 'env', 'envTitle', () => ENVS.map((v) => [v, envText(v)]), state.env, (v) => {
  put('env', v);
  put('mode', v === 'indoor' ? 'noball' : state.mode);
  renderSetup();
});
const modeSeg = seg(ui.modeSeg, 'mode', 'modeTitle', () => ['ball', 'noball'].map((v) => [v, modeText(v)]), state.mode, (v) => {
  put('mode', v);
  put('env', v === 'ball' && state.env === 'indoor' ? 'range' : state.env); // en interior no hay bola que seguir
  renderSetup();
});
const lensSeg = seg(ui.lensSeg, 'lens', 'lensTitle', () => [['environment', t.lensRear], ['user', t.lensFront]], state.facing, useFacing);
const themeSeg = seg(ui.themeSeg, 'theme', 'appearanceTitle', () => [['system', t.themeSystem], ['light', t.themeLight], ['dark', t.themeDark]], state.theme, (v) => {
  put('theme', v);
  paintTheme();
});
const langSeg = seg(ui.langSeg, 'lang', 'languageTitle', () => [['system', t.langSystem], ['es', 'Español'], ['en', 'English']], state.lang, (v) => {
  put('lang', v);
  useLanguage();
});
const segs = [unitSeg, stageSeg, viewSeg, envSeg, modeSeg, lensSeg, themeSeg, langSeg];

function setClub(id) {
  put('club', id);
  ui.mLaunch.value = club().launch;
  store.set('mLaunch', num('mLaunch'));
  syncRanges();
  renderClub();
  renderMast();
}
function restoreControls() {
  ui.dist.value = store.num('dist', 2, 0.5, 6);
  ui.sens.value = store.num('sens', 28, 10, 60);
  ui.mClub.value = store.num('mClub', 80, 20, 130);
  ui.mDir.value = store.num('mDir', 0, -15, 15);
  ui.mLaunch.value = clamp(+store.get('mLaunch', 0) || club().launch, 2, 50);
  ui.sound.checked = state.sound;
}

ui.clubs.onclick = (e) => {
  const chip = e.target.closest('[data-club]');
  if (chip) setClub(chip.dataset.club);
};
ui.viewBtn.onclick = () => setView(VIEWS[(VIEWS.indexOf(state.view) + 1) % VIEWS.length]);
ui.camBtn.onclick = () => {
  if (!camera.active()) { camera.start(state.facing); return; }
  camera.stop();
  clearEstimate();
  say('camStopped');
};
ui.camFlip.onclick = () => useFacing(state.facing === 'user' ? 'environment' : 'user');
ui.vidBtn.onclick = () => ui.file.click();
ui.file.onchange = () => {
  const f = ui.file.files && ui.file.files[0];
  ui.file.value = '';
  if (f) camera.useFile(f);
};
// Al arrastrar solo cambia el texto; se guarda una vez, al soltar.
for (const id of ['sens', 'dist', 'mClub', 'mLaunch', 'mDir']) {
  ui[id].oninput = () => { syncRanges(); if (id === 'dist') renderSetup(); };
  ui[id].onchange = () => store.set(id, num(id));
}
ui.manualHit.onclick = () => {
  sheets.close();
  registerShot({
    clubMph: num('mClub'),
    launch: num('mLaunch'),
    dir: num('mDir'),
    source: 'prueba'
  });
};
ui.trialBtn.onclick = () => sheets.open(ui.prueba);
ui.calibBtn.onclick = () => sheets.open(ui.calibrar);
ui.readout.onclick = () => sheets.open(ui.detalle);
ui.centerAim.onclick = () => camera.centerAim();
ui.registerEst.onclick = () => {
  if (!pendingEst) return;
  const est = pendingEst;
  pendingEst = null;
  ui.registerEst.hidden = true;
  registerShot({ clubMph: est.clubMph, ballMph: null, launch: null, tempo: est.tempo, source: camera.source() === 'video' ? 'video' : 'camara' });
};
ui.viewerSel.onclick = (e) => {
  const btn = e.target.closest('[data-view]');
  if (!btn) return;
  viewerPick = btn.dataset.view;
  if (btn.dataset.view !== 'camera') setStage(btn.dataset.view);
  showViewer(btn.dataset.view);
};
ui.sound.onchange = () => { put('sound', ui.sound.checked); thwack(); };

const confirm = createConfirm(ui.confirmar);
const session = createSession({
  ui,
  state,
  U,
  getT: () => t,
  onInspect: inspectShot,
  onDelete: (i) => {
    const viewed = state.hist[i] === state.rec;
    setHist(state.hist.filter((_, k) => k !== i));
    if (viewed) announceLatest();
  }
});
ui.clearHist.onclick = async () => {
  const ok = await confirm({ title: t.clearTitle, body: t.clearBody(state.hist.length), action: t.clear, cancel: t.cancel });
  if (!ok) return;
  setHist([]);
  say('historyCleared');
};
ui.goMeasure.onclick = () => show('monitor');

function selectGame(id) {
  put('game', id);
  put('ladder', 0);
  if (id === 'ladder') {
    put('course', 'chip');
    setClub('SW');
  }
  if (id === 'speed') put('mode', 'noball');
  newTarget();
  announceGame();
  renderSetup();
  renderAll();
}
ui.gameList.onclick = (e) => {
  const btn = e.target.closest('[data-g]');
  if (!btn) return;
  land();
  selectGame(btn.dataset.g);
  ui.gameList.querySelector(`[data-g="${state.game}"]`).focus({ preventScroll: true });
  // El panel del juego en curso va arriba en el celular: se sube a mostrarlo si quedó fuera.
  if (ui.gamePanel.getBoundingClientRect().top < 0) scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
};
ui.gamePanel.onclick = (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  if (btn.dataset.act === 'play') { show('monitor', { top: true }); return; }
  land();
  newTarget();
  announceGame();
  renderAll();
};
ui.courseList.onclick = (e) => {
  const btn = e.target.closest('[data-c]');
  if (!btn) return;
  land();
  put('course', btn.dataset.c);
  if (state.course === 'indoor') put('env', 'net');
  newTarget();
  banner(() => t.courseName(course()) + '. ' + t.courseDetail(course()));
  renderSetup();
  renderAll();
  ui.courseList.querySelector(`[data-c="${state.course}"]`).focus({ preventScroll: true });
};
ui.toStage.onclick = () => show('monitor', { top: true });

const playerNote = (text) => { ui.pMsg.textContent = text; };
ui.pForm.onsubmit = (e) => {
  e.preventDefault();
  if (state.players.length >= MAX_PLAYERS) {
    playerNote(t.maxPlayers);
    return;
  }
  const n = cleanName(ui.pName.value) || 'Jugador ' + (state.players.length + 1);
  state.players.push(newPlayer(n));
  ui.pName.value = '';
  store.set('players', state.players);
  renderAll();
  playerNote(t.added(t.playerText(n)));
};
ui.playerList.onclick = (e) => {
  const del = e.target.closest('[data-del]');
  const pick = e.target.closest('[data-turn]');
  if (del || pick) land();
  if (del && state.players.length > 1) {
    const i = +del.dataset.del;
    const [gone] = state.players.splice(i, 1);
    store.set('players', state.players);
    put('turn', state.turn > i ? state.turn - 1 : state.turn % state.players.length);
    renderAll();
    playerNote(t.removed(t.playerText(gone.n)));
  } else if (pick) {
    put('turn', +pick.dataset.turn);
    renderAll();
    playerNote(t.turn(t.playerText(player().n)));
  }
};
ui.nextTurn.onclick = () => {
  if (landing) land(); // el golpe en el aire ya iba a pasar el turno
  else put('turn', (state.turn + 1) % state.players.length);
  renderAll();
  playerNote(t.turn(t.playerText(player().n)));
};
ui.resetScores.onclick = async () => {
  const ok = await confirm({ title: t.resetTitle, body: t.resetBody, action: t.reset, cancel: t.cancel });
  if (!ok) return;
  for (const p of state.players) Object.assign(p, { shots: 0, pts: 0, best: 0 });
  store.set('players', state.players);
  put('turn', 0);
  renderAll();
  playerNote(t.scoresReset);
};

ui.tabs.onclick = (e) => {
  const btn = e.target.closest('[data-tab]');
  if (btn) show(btn.dataset.tab);
};
const sheets = createSheets([ui.ajustes, ui.ayuda, ui.prueba, ui.calibrar, ui.detalle]);
ui.openSettings.onclick = () => sheets.open(ui.ajustes);
ui.openHelp.onclick = () => sheets.open(ui.ayuda);

/* ---------- Instalar en la pantalla de inicio ---------- */

let installer = null; // lo entrega Chrome; Safari no tiene botón, así que ahí se explica cómo
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function renderInstall() {
  const safari = 'standalone' in navigator;
  ui.installBox.hidden = installed() || !(installer || safari);
  ui.installBtn.hidden = !installer;
  ui.installNote.textContent = installer ? t.installNote : t.installIos;
}
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installer = e;
  renderInstall();
});
addEventListener('appinstalled', () => { installer = null; renderInstall(); });
ui.installBtn.onclick = async () => {
  const ask = installer;
  installer = null; // solo se puede usar una vez
  await ask.prompt();
  renderInstall();
};

/* ---------- Campo 3D: llega después, o no llega ---------- */

// El service worker guarda la librería del 3D para usarla sin conexión; ya está bajada.
function keep3dOffline() {
  if (!navigator.serviceWorker || !performance.getEntriesByType) return;
  const urls = performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.includes('/npm/three@'));
  navigator.serviceWorker.ready.then((reg) => reg.active.postMessage({ keep: urls })).catch(() => {});
}
// Guardar la app baja todo otra vez: se hace al final, para no competir con el arranque.
function goOffline() {
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (navigator.serviceWorker && (location.protocol === 'https:' || local)) navigator.serviceWorker.register('sw.js').catch(() => {});
}
function use3d() {
  const ready = with3d((field) => {
    field.setView(state.view);
    if (camera.active()) field.setVideo(ui.vid);
    field.rest(landing ? null : state.flight);
  });
  renderStage();
  if (ready) keep3dOffline();
  goOffline();
}
addEventListener('gm3d', use3d);
addEventListener('gm3d-lost', () => {
  drop3d();
  renderStage();
  say('lost3d', true);
  land(); // la bola que iba en el aire ya no avisará que cayó
});

/* ---------- Arranque ---------- */

function useLanguage() {
  t = createL10n(resolveLang(state.lang, navigator.languages));
  translatePage();
  ui.mastTitle.textContent = t[TAB_TITLES[tab]];
  for (const s of segs) s.render();
  session.relabel();
  ui.clubs.innerHTML = html.clubChips(state.club, t);
  ui.model.innerHTML = html.modelTable(t);
  ui.pMsg.textContent = '';
  syncRanges();
  renderClub();
  renderSetup();
  renderCapture();
  renderInstall();
  renderStatus();
  renderAll();
}

paintTheme();
darkQuery.addEventListener('change', paintTheme);
addEventListener('languagechange', () => { if (state.lang === 'system') useLanguage(); });
restoreControls();
newTarget();
if (state.rec) {
  announceLatest();
  announced = false;
}
flat.rest(state.flight);
useLanguage();
document.documentElement.classList.remove('wait');
// Si el campo 3D terminó de cargar antes que este módulo, su aviso ya pasó.
if (window.GM3D) use3d();

new ResizeObserver(() => { flat.resize(); plot.draw(); }).observe(ui.viewer);
new ResizeObserver(() => session.resize()).observe(ui.chartBox);
document.addEventListener('touchstart', () => {}, { passive: true }); // Safari solo aplica :active si hay uno
setTimeout(() => {
  if (window.GM3D) return;
  goOffline();
  if (!announced) say('failed3d', true);
}, 8000);
