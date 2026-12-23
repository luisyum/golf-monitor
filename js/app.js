// Arranque de la app: estado, eventos y pantalla. Las reglas y los cálculos están en los otros módulos.
import { createUnits } from './units.js';
import { CLUBS, COURSES, GAMES, DEFAULT_CLUB, VIEW_NAMES, findClub, findCourse, findGame } from './catalog.js';
import { simulate, resolveShot, clamp } from './flight.js';
import { makeTarget, scoreShot } from './games.js';
import { createStore, normPlayers, normTurn, normHist, cleanName, newPlayer, MAX_PLAYERS, MAX_HIST } from './storage.js';
import { readSwing } from './swing.js';
import * as html from './markup.js';
import { createField2d } from './field2d.js';
import { createCamera } from './camera.js';

const ui = {};
for (const el of document.querySelectorAll('[id]')) ui[el.id] = el;
const histBody = ui.hist.tBodies[0];
const playersBody = ui.pTable.tBodies[0];
const sections = document.querySelectorAll('main > section');
const tabButtons = ui.tabs.querySelectorAll('button');

const store = createStore(() => localStorage);
const U = createUnits(store.getUnit());
window.GMU = U; // scene.js lo usa para los letreros de distancia

const ids = (list) => list.map((item) => item.id);
const players = normPlayers(store.get('players', null));
const state = {
  course: store.oneOf('course', ids(COURSES), 'range'),
  game: store.oneOf('game', ids(GAMES), 'free'),
  ladder: store.oneOf('ladder', [0, 1, 2], 0),
  players,
  turn: normTurn(store.get('turn', 0), players.length),
  hist: normHist(store.get('hist', [])),
  target: null
};
const club = () => findClub(ui.club.value);
const course = () => findCourse(state.course);

let announced = false;
function banner(text) {
  ui.banner.textContent = text;
  announced = true;
}

/* ---------- Campo: 3D si cargó, dibujo plano si no ---------- */

const flat = createField2d(ui.range, U, () => ({ course: course(), target: state.target }));
let landing = null; // qué hacer cuando caiga la bola que va en el aire

function drop3d() {
  const field = window.GM3D;
  window.GM3D = null;
  try { if (field && field.dispose) field.dispose(); } catch (e) { console.warn(e); }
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
function redraw() {
  if (!with3d((field) => field.update(state, course()))) flat.draw();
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
  if (!shown) flat.play(shot.pts, land);
}

/* ---------- Sonido ---------- */

let audioCtx = null;
function thwack() {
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

function renderStats() {
  const r = state.hist[0];
  ui.carryNum.textContent = r ? U.L(r.carry).toFixed(0) : '—';
  ui.carryUnit.textContent = U.u();
  ui.hudSub.textContent = r
    ? 'Total ' + U.F(r.total, 0) + (r.tempo ? ' · Ritmo ' + r.tempo.toFixed(1) + ':1' : '')
    : 'Total —';
  ui.metrics.innerHTML = html.metricsHtml(r, U);
  ui.quality.textContent = r ? html.qualityText(r) : 'Los números aparecen con el primer golpe.';
}
function renderHist() {
  const empty = state.hist.length === 0;
  ui.histEmpty.hidden = !empty;
  ui.histWrap.hidden = empty;
  histBody.innerHTML = html.histRows(state.hist, U);
  const { label, svg } = html.chart(state.hist, U);
  ui.chart.setAttribute('aria-label', label);
  ui.chart.innerHTML = svg;
}
// La tabla de Turnos solo se arma si se está viendo; show() la arma al entrar.
function renderPlayers() {
  ui.turnName.textContent = state.players[state.turn].n;
  if (!ui.jugadores.hidden) playersBody.innerHTML = html.playerRows(state.players, state.turn, U);
}
function refreshLabels() {
  const extra = state.target ? ' · Bandera a ' + U.F(state.target[0], 0) : '';
  ui.hudGame.textContent = findGame(state.game).n + ' · ' + course().n + extra;
  ui.viewTag.textContent = VIEW_NAMES[ui.view.value] || VIEW_NAMES.field;
  redraw();
}
function syncRanges() {
  ui.mClubOut.textContent = ui.mClub.value + ' mph';
  ui.mLaunchOut.textContent = ui.mLaunch.value + '°';
  ui.mDirOut.textContent = html.dirText(+ui.mDir.value);
  ui.sensOut.textContent = ui.sens.value;
}
const ENV_NOTES = {
  range: 'Al aire libre se puede seguir la bola si el modo es Con bola.',
  net: 'Hacia una red solo se leen los primeros instantes. El vuelo largo se calcula.',
  indoor: 'En interior no se sigue la bola. El modo queda en Sin bola y el vuelo sale del palo.'
};
const envNote = () => { ui.envNote.textContent = ENV_NOTES[ui.env.value] || ''; };

const ON_SHOW = {
  juegos: () => { ui.gameList.innerHTML = html.gameButtons(state.game); },
  campos: () => { ui.courseList.innerHTML = html.courseButtons(state.course); },
  jugadores: renderPlayers
};
function show(id) {
  sections.forEach((s) => { s.hidden = s.id !== id; });
  tabButtons.forEach((b) => {
    const on = b.dataset.t === id;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (ON_SHOW[id]) ON_SHOW[id]();
}

/* ---------- Juego y golpes ---------- */

function newTarget() {
  state.target = makeTarget(state.game, { course: course(), club: club(), ladder: state.ladder });
  refreshLabels();
}
function nextTurn() {
  if (state.players.length > 1) {
    state.turn = (state.turn + 1) % state.players.length;
    store.set('turn', state.turn);
    renderPlayers();
  }
  if (state.game === 'pin' || state.game === 'target') newTarget();
}
function registerShot(m) {
  const c = club();
  const hit = resolveShot(m, c);
  if (!hit) {
    banner('No hay una velocidad de palo válida.');
    return;
  }
  const shot = simulate(hit.ballMph, hit.launch, hit.spin, hit.dir);
  const { pts, msg, ladder } = scoreShot(state, shot, hit, U.F);
  if (ladder != null && ladder !== state.ladder) {
    state.ladder = ladder;
    store.set('ladder', ladder);
    newTarget();
  }
  const p = state.players[state.turn];
  state.hist.unshift({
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
    net: hit.source !== 'prueba' && ui.env.value === 'net'
  });
  if (state.hist.length > MAX_HIST) state.hist.length = MAX_HIST;
  store.set('hist', state.hist);
  p.shots += 1;
  p.pts += pts;
  p.best = Math.max(p.best, shot.carry);
  store.set('players', state.players);
  renderStats();
  renderHist();
  renderPlayers();
  banner(msg);
  thwack();
  animate(shot, nextTurn);
}

const camera = createCamera({
  ui,
  banner,
  threshold: () => +ui.sens.value,
  read: (frames, t) => readSwing(frames, t, {
    dist: +ui.dist.value,
    trackBall: ui.mode.value === 'ball' && ui.env.value !== 'indoor',
    net: ui.env.value === 'net',
    smash: club().smash
  }),
  onSwing: registerShot,
  onVideo: (video) => with3d((field) => field.setVideo(video))
});

/* ---------- Controles ---------- */

function setSelect(key, value) {
  ui[key].value = value;
  store.set(key, value);
}
function setClub(id) {
  setSelect('club', id);
  ui.mLaunch.value = club().launch;
  store.set('mLaunch', +ui.mLaunch.value);
  syncRanges();
}
function restoreControls() {
  const options = (el) => Array.from(el.options, (o) => o.value);
  ui.club.innerHTML = html.clubOptions();
  ui.club.value = store.oneOf('club', ids(CLUBS), DEFAULT_CLUB);
  ui.mode.value = store.oneOf('mode', options(ui.mode), 'ball');
  ui.view.value = store.oneOf('view', options(ui.view), 'field');
  ui.env.value = store.oneOf('env', options(ui.env), 'range');
  if (ui.env.value === 'indoor') ui.mode.value = 'noball';
  ui.unit.value = U.u();
  ui.dist.value = store.num('dist', 2, 0.5, 6);
  ui.sens.value = store.num('sens', 28, 10, 60);
  ui.mClub.value = store.num('mClub', 80, 20, 130);
  ui.mDir.value = store.num('mDir', 0, -15, 15);
  ui.mLaunch.value = clamp(+store.get('mLaunch', 0) || club().launch, 2, 50);
}

ui.camBack.onclick = () => camera.start('environment');
ui.camFront.onclick = () => camera.start('user');
ui.stop.onclick = () => {
  const live = camera.active();
  camera.stop();
  banner(live ? 'Cámara y video detenidos.' : 'No hay cámara ni video activos.');
};
ui.vidBtn.onclick = () => ui.file.click();
ui.file.onchange = () => {
  const f = ui.file.files && ui.file.files[0];
  ui.file.value = '';
  if (f) camera.useFile(f);
};
ui.club.onchange = () => setClub(ui.club.value);
ui.mode.onchange = () => {
  if (ui.mode.value === 'ball' && ui.env.value === 'indoor') ui.env.value = 'range';
  store.set('mode', ui.mode.value);
  store.set('env', ui.env.value);
  envNote();
};
ui.env.onchange = () => {
  if (ui.env.value === 'indoor') ui.mode.value = 'noball';
  store.set('env', ui.env.value);
  store.set('mode', ui.mode.value);
  envNote();
};
ui.unit.onchange = () => {
  U.set(ui.unit.value);
  store.setUnit(U.u());
  refreshLabels();
  renderHist();
  renderStats();
};
ui.view.onchange = () => {
  store.set('view', ui.view.value);
  refreshLabels();
  if (!with3d((field) => field.setView(ui.view.value))) {
    banner('Esa vista pide el campo 3D. Mientras tanto se ve el dibujo desde atrás.');
  }
};
ui.dist.onchange = () => {
  ui.dist.value = clamp(+ui.dist.value || 2, 0.5, 6);
  store.set('dist', +ui.dist.value);
};
// Al arrastrar solo cambia el texto; se guarda una vez, al soltar.
for (const id of ['sens', 'mClub', 'mLaunch', 'mDir']) {
  ui[id].oninput = syncRanges;
  ui[id].onchange = () => store.set(id, +ui[id].value);
}
ui.manualHit.onclick = () => registerShot({
  clubMph: +ui.mClub.value,
  launch: +ui.mLaunch.value,
  dir: +ui.mDir.value,
  source: 'prueba'
});
ui.clearHist.onclick = () => {
  if (!state.hist.length) { banner('La lista ya está vacía.'); return; }
  state.hist = [];
  store.set('hist', state.hist);
  renderHist();
  renderStats();
  banner('Lista borrada. El campo sigue mostrando el último vuelo. Los puntos de los jugadores no cambian.');
};
ui.gameList.onclick = (e) => {
  const btn = e.target.closest('[data-g]');
  if (!btn) return;
  state.game = btn.dataset.g;
  state.ladder = 0;
  store.set('game', state.game);
  store.set('ladder', 0);
  if (state.game === 'ladder') {
    state.course = 'chip';
    store.set('course', 'chip');
    setClub('SW');
  }
  if (state.game === 'speed') {
    setSelect('mode', 'noball');
    envNote();
  }
  show('monitor');
  newTarget();
  banner(findGame(state.game).d);
};
ui.courseList.onclick = (e) => {
  const btn = e.target.closest('[data-c]');
  if (!btn) return;
  state.course = btn.dataset.c;
  store.set('course', state.course);
  if (state.course === 'indoor') {
    setSelect('env', 'net');
    envNote();
  }
  show('monitor');
  newTarget();
  banner(course().n + '. ' + course().d);
};
ui.pForm.onsubmit = (e) => {
  e.preventDefault();
  if (state.players.length >= MAX_PLAYERS) {
    ui.pMsg.textContent = 'Máximo ' + MAX_PLAYERS + ' jugadores.';
    return;
  }
  const n = cleanName(ui.pName.value) || 'Jugador ' + (state.players.length + 1);
  state.players.push(newPlayer(n));
  ui.pName.value = '';
  store.set('players', state.players);
  renderPlayers();
  ui.pMsg.textContent = 'Se agregó ' + n + '.';
  ui.pName.focus();
};
ui.pTable.onclick = (e) => {
  const btn = e.target.closest('[data-del]');
  if (!btn || state.players.length < 2) return;
  const i = +btn.dataset.del;
  const [gone] = state.players.splice(i, 1);
  if (state.turn > i) state.turn -= 1;
  if (state.turn >= state.players.length) state.turn = 0;
  store.set('players', state.players);
  store.set('turn', state.turn);
  renderPlayers();
  ui.pMsg.textContent = 'Se quitó a ' + gone.n + '.';
};
ui.resetScores.onclick = () => {
  state.players.forEach((p) => { p.shots = 0; p.pts = 0; p.best = 0; });
  state.turn = 0;
  store.set('players', state.players);
  store.set('turn', 0);
  renderPlayers();
  ui.pMsg.textContent = 'Puntos en cero. La lista de golpes sigue en Medir.';
};
ui.tabs.onclick = (e) => {
  const btn = e.target.closest('[data-t]');
  if (btn) show(btn.dataset.t);
};

addEventListener('gm3d', () => {
  const ready = with3d((field) => {
    field.setView(ui.view.value);
    if (camera.active()) field.setVideo(ui.vid);
    field.update(state, course());
  });
  if (ready && ui.banner.textContent.includes('campo 3D')) banner('Campo 3D listo.');
});
addEventListener('gm3d-lost', () => {
  drop3d();
  banner('Se perdió la vista 3D. Sigue el dibujo plano.');
  land(); // la bola que iba en el aire ya no avisará que cayó
});

/* ---------- Arranque ---------- */

restoreControls();
syncRanges();
envNote();
ui.model.innerHTML = html.modelTable();
renderPlayers();
renderStats();
renderHist();
if (state.hist.length) banner('Hay golpes guardados en este navegador.');
newTarget();
new ResizeObserver(() => { if (!window.GM3D) flat.resize(); }).observe(ui.stage);
setTimeout(() => {
  if (window.GM3D || announced) return;
  banner('El campo 3D no cargó. El dibujo plano sigue activo y los números también.');
}, 8000);
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
