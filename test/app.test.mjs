// La app completa sobre un DOM simulado: arranque, flujos, idioma, tema y datos guardados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { installDom } from '../tools/fake-dom.mjs';

const root = new URL('../', import.meta.url);
const page = readFileSync(new URL('index.html', root), 'utf8');
let boots = 0;

async function start(t, options) {
  const dom = installDom(page, options);
  t.after(dom.restore);
  await import('../js/app.js?prueba=' + (++boots));
  return dom;
}
const json = (dom, key) => JSON.parse(dom.data['gm_' + key]);
const shot = (dom, { settle = true } = {}) => {
  dom.click('#manualHit');
  if (settle) dom.run(2600);
};

test('todo id que usan los módulos existe en index.html', () => {
  const ids = new Set([...page.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  const used = readdirSync(new URL('js/', root)).flatMap((f) =>
    [...readFileSync(new URL('js/' + f, root), 'utf8').matchAll(/\bui\.([a-zA-Z]\w*)/g)].map((m) => m[1]));
  assert.ok(used.length > 80);
  for (const id of used) assert.ok(ids.has(id), id);
  assert.equal(ids.size, [...page.matchAll(/\bid="/g)].length, 'ids repetidos');
});

test('primera vez: estados vacíos claros y ningún dato inventado', async (t) => {
  const dom = await start(t);
  assert.equal(dom.$('carryNum').textContent, '—');
  assert.equal(dom.$('metrics').querySelectorAll('dd').map((d) => d.textContent).join(''), '——————');
  dom.click('[data-tab="sesion"]');
  assert.ok(dom.$('sessionEmpty').visible && !dom.$('sessionBody').visible);
  assert.equal(dom.data.gm_hist, undefined);
  dom.click('#goMeasure');
  assert.ok(dom.$('monitor').visible);
  dom.choose('stageSeg', 'profile');
  assert.ok(dom.$('plot').log.texts.includes('Sin trayectoria registrada todavía'));
});

test('golpe de prueba: números, historial con el formato de siempre y gráficas', async (t) => {
  const dom = await start(t);
  shot(dom);
  const [r] = json(dom, 'hist');
  assert.deepEqual(Object.keys(r), ['pl', 'club', 'clubMph', 'ballMph', 'launch', 'carry', 'total', 'apex', 'time', 'side',
    'sideKnown', 'tempo', 'pts', 'game', 'ballEst', 'launchEst', 'source', 'net']);
  assert.deepEqual([r.pl, r.club, r.source, r.pts], ['Jugador 1', 'Hierro 7', 'prueba', null]);
  assert.equal(dom.$('carryNum').textContent, '139');
  assert.match(dom.$('banner').textContent, /^Carry 139 yd\. Total 140 yd\.$/);
  assert.equal(json(dom, 'players')[0].shots, 1);

  for (const mode of ['profile', 'map', 'field']) dom.choose('stageSeg', mode);
  dom.$('plot').dispatchEvent({ type: 'pointerdown', clientX: 160, clientY: 120 });
  dom.click('[data-club="D"]');
  shot(dom);
  dom.click('[data-tab="sesion"]');
  assert.equal(dom.$('sessionCount').textContent, '2 golpes');
  assert.equal(dom.$('shots').children.length, 2);
  dom.choose('chartSeg', 'trend');
  assert.equal(dom.$('chart').querySelectorAll('circle').length, 2);
  dom.$('chart').dispatchEvent({ type: 'pointerdown', clientX: 5, clientY: 60 }); // el más viejo
  assert.match(dom.$('chartRead').textContent, /#1 · Hierro 7 · 139 yd/);
  dom.$('chart').dispatchEvent({ type: 'keydown', key: 'ArrowRight', preventDefault() {} });
  assert.match(dom.$('chartRead').textContent, /#2 · Driver/);

  dom.click('#clubRows [data-filter="7i"]');
  assert.equal(dom.$('shots').children.length, 1);
  dom.click('#shots [data-shot]');
  assert.ok(dom.$('monitor').visible);
  assert.match(dom.$('banner').textContent, /^Golpe de Jugador 1 · Hierro 7 · 139 yd/);
  assert.equal(json(dom, 'players')[0].shots, 2, 'volver a ver un golpe no suma');
});

test('borrar: un golpe, y todo solo si se confirma', async (t) => {
  const dom = await start(t);
  shot(dom);
  shot(dom);
  dom.click('[data-tab="sesion"]');
  dom.click('#shots [data-del="0"]');
  assert.equal(json(dom, 'hist').length, 1);
  dom.click('#clearHist');
  dom.click('[data-part="cancel"]');
  await null;
  assert.equal(json(dom, 'hist').length, 1);
  dom.click('#clearHist');
  assert.match(dom.$('confirmarTexto').textContent, /Se borrará el golpe guardado/);
  dom.click('[data-part="ok"]');
  await new Promise(setImmediate);
  assert.deepEqual(json(dom, 'hist'), []);
  assert.equal(json(dom, 'players')[0].shots, 2, 'los marcadores no cambian');
  assert.ok(dom.$('sessionEmpty').visible);
});

test('turnos: pasan al caer la bola, también con golpes seguidos', async (t) => {
  const dom = await start(t);
  dom.click('[data-tab="jugadores"]');
  assert.ok(!dom.$('nextTurn').visible);
  dom.$('pName').value = '  Ana ';
  dom.$('pForm').dispatchEvent({ type: 'submit', preventDefault() {} });
  assert.equal(dom.$('playerList').children.length, 2);
  dom.click('[data-tab="monitor"]');
  shot(dom, { settle: false });
  assert.equal(json(dom, 'players')[0].shots, 1);
  shot(dom); // Ana pega antes de que caiga la primera
  assert.deepEqual(json(dom, 'players').map((p) => p.shots), [1, 1]);
  assert.equal(json(dom, 'turn'), 0);
  dom.click('[data-tab="jugadores"]');
  dom.click('#nextTurn');
  assert.equal(json(dom, 'turn'), 1);
  dom.click('#playerList [data-turn="0"]');
  assert.equal(json(dom, 'turn'), 0);
  dom.click('#resetScores');
  dom.click('[data-part="ok"]');
  await new Promise(setImmediate);
  assert.deepEqual(json(dom, 'players').map((p) => p.shots), [0, 0]);
  dom.click('#playerList [data-del="1"]');
  assert.deepEqual(json(dom, 'players').map((p) => p.n), ['Jugador 1']);
});

test('juegos y campos: mismas reglas de antes', async (t) => {
  const dom = await start(t);
  dom.click('[data-tab="juegos"]');
  dom.click('[data-g="ladder"]');
  assert.deepEqual([json(dom, 'game'), json(dom, 'ladder'), json(dom, 'course'), json(dom, 'club')], ['ladder', 0, 'chip', 'SW']);
  assert.match(dom.$('gamePanel').textContent, /Objetivo a 10 yd.*Paso 1 de 3/);
  dom.click('[data-g="speed"]');
  assert.equal(json(dom, 'mode'), 'noball');
  dom.click('[data-g="pin"]');
  dom.click('[data-act="pin"]');
  assert.match(dom.$('banner').textContent, /^Bandera a \d+ yd\.$/);
  dom.click('[data-act="play"]');
  assert.match(dom.$('stageTag').textContent, /OBJ \d+ yd/);
  shot(dom);
  assert.equal(typeof json(dom, 'hist')[0].pts, 'number');
  dom.click('[data-tab="campos"]');
  dom.click('[data-c="indoor"]');
  assert.deepEqual([json(dom, 'course'), json(dom, 'env')], ['indoor', 'net']);
  dom.click('#toStage');
  dom.choose('envSeg', 'indoor');
  assert.equal(json(dom, 'mode'), 'noball');
  dom.choose('modeSeg', 'ball');
  assert.equal(json(dom, 'env'), 'range');
});

test('idioma: en inglés no queda español en pantalla y los datos no cambian', async (t) => {
  const dom = await start(t);
  dom.click('[data-tab="jugadores"]');
  dom.$('pName').value = '';
  dom.$('pForm').dispatchEvent({ type: 'submit', preventDefault() {} });
  dom.click('[data-tab="monitor"]');
  shot(dom);
  dom.click('#openSettings');
  dom.choose('langSeg', 'en');
  assert.equal(dom.document.documentElement.lang, 'en');
  assert.equal(dom.data.gm_lang, '"en"');
  assert.match(dom.$('banner').textContent, /^Carry 139 yd\. Total/);
  const spanish = /\b(golpe|palo|bola|cámara|campo|jugador|turno|salida|altura|tiempo|desvío|prueba|elegir|bandera|sesión|unidades|hierro)\b/i;
  for (const tab of ['monitor', 'sesion', 'juegos', 'campos', 'jugadores']) {
    dom.click(`[data-tab="${tab}"]`);
    const el = dom.$(tab);
    const said = el.textContent + ' ' + [el, ...el.walk()].map((n) => (n.getAttribute('aria-label') || '') + ' ' + (n.getAttribute('placeholder') || '')).join(' ');
    assert.doesNotMatch(said, spanish, tab);
  }
  for (const id of ['ajustes', 'ayuda', 'tabs']) assert.doesNotMatch(dom.$(id).textContent.replace('Español', ''), spanish, id);
  assert.match(dom.$('playerList').textContent, /Player 2/);
  assert.equal(json(dom, 'hist')[0].club, 'Hierro 7');
  assert.equal(json(dom, 'players')[1].n, 'Jugador 2');
});

test('tema: sigue al sistema, se puede fijar y se guarda aparte', async (t) => {
  const dom = await start(t, { dark: true });
  const theme = () => dom.document.documentElement.getAttribute('data-theme');
  const color = () => dom.document.querySelector('meta[name="theme-color"]').getAttribute('content');
  assert.deepEqual([theme(), color(), dom.data.gm_theme], ['dark', '#101c16', undefined]);
  const system = dom.media['(prefers-color-scheme: dark)'];
  system.matches = false;
  system.dispatchEvent({ type: 'change' });
  assert.equal(theme(), 'light');
  dom.choose('themeSeg', 'dark');
  assert.deepEqual([theme(), dom.data.gm_theme], ['dark', '"dark"']);
  assert.equal(dom.document.querySelector('meta[name="color-scheme"]').getAttribute('content'), 'dark');
});

test('datos de una versión anterior: se leen igual y no se reescriben al abrir', async (t) => {
  const hist = [
    { pl: 'Ana', club: 'Hierro 7', clubMph: 80, ballMph: 106.4, launch: 16, carry: 129.75, total: 130.17, apex: 18.8, time: 4.97, side: 0, sideKnown: false, tempo: 2.8, pts: 5, game: 'pin', ballEst: true, launchEst: true, source: 'camara', net: false },
    { pl: 'Ana', club: 'Palo raro', clubMph: 70, ballMph: 90, launch: 20, carry: 100, total: 104, apex: 15, time: 4, side: 0, sideKnown: false, tempo: null, pts: null, game: 'free', ballEst: true, launchEst: true, source: 'video', net: true }
  ];
  const saved = {
    gm_unit: 'm', gm_club: '"PW"', gm_mode: '"noball"', gm_env: '"net"', gm_view: '"aerial"', gm_course: '"island"', gm_game: '"target"',
    gm_dist: '3.5', gm_sens: '40', gm_mClub: '95', gm_mLaunch: '30', gm_mDir: '-4', gm_ladder: '1', gm_turn: '1',
    gm_players: '[{"n":"Ana","shots":2,"pts":5,"best":129.75},{"n":"Beto","shots":0,"pts":0,"best":0}]', gm_hist: JSON.stringify(hist)
  };
  const dom = await start(t, { saved });
  assert.deepEqual(dom.data, saved);
  assert.equal(dom.$('carryNum').textContent + dom.$('carryUnit').textContent, '130m');
  assert.match(dom.$('mastSub').textContent, /Diana de distancia.*PW.*Beto/);
  assert.equal(dom.$('trialLine').textContent, '95 mph · 30° · 4° izq.');
  assert.equal(dom.$('setupLine').textContent, 'Red · Sin bola · 3.5 m');
  assert.match(dom.$('tempo').textContent, /subida 2\.8/);
  dom.click('[data-tab="sesion"]');
  dom.click('#shots [data-shot="1"]'); // palo desconocido: se ven sus números, pero no se inventa el vuelo
  assert.match(dom.$('banner').textContent, /sin datos suficientes/);
  dom.choose('unitSeg', 'yd');
  assert.equal(dom.data.gm_unit, 'yd');
  assert.equal(dom.$('carryNum').textContent, '109');
});

test('hojas: se abren, se cierran con Listo, con atrás y arrastrando', async (t) => {
  const dom = await start(t);
  const sheet = dom.$('ayuda');
  const open = () => { dom.click('#openHelp'); dom.run(50); assert.ok(sheet.open && sheet.classList.has('in')); };
  const closed = () => { dom.run(400); assert.ok(!sheet.open); assert.equal(globalThis.history.state, null); };
  open();
  sheet.querySelector('[data-close]').click();
  closed();
  open();
  globalThis.history.back();
  closed();
  open();
  const head = sheet.querySelector('.sheet-head');
  const drag = (type, clientY, timeStamp) => head.dispatchEvent({ type, clientY, timeStamp, pointerId: 1, pointerType: 'touch' });
  drag('pointerdown', 100, 0);
  drag('pointermove', 110, 16);
  drag('pointerup', 110, 300); // un toque corto no la cierra
  dom.run(400);
  assert.ok(sheet.open);
  drag('pointerdown', 100, 0);
  drag('pointermove', 160, 40);
  drag('pointermove', 220, 80);
  drag('pointerup', 220, 85);
  closed();
});

test('campo 3D: recibe cada golpe y, si se pierde, sigue el dibujo plano sin perder el turno', async (t) => {
  const dom = await start(t);
  const calls = [];
  let done = null;
  const field = Object.fromEntries(['update', 'setView', 'setVideo', 'cover', 'rest', 'dispose'].map((k) => [k, (...a) => calls.push([k, ...a])]));
  field.shot = (sh, fn) => { calls.push(['shot', sh]); done = fn; };
  globalThis.GM3D = field;
  dispatchEvent({ type: 'gm3d' });
  dom.click('#viewBtn');
  assert.deepEqual([json(dom, 'view'), dom.$('viewTag').textContent], ['aerial', 'Desde arriba']);
  assert.ok(calls.some(([k, v]) => k === 'setView' && v === 'aerial'));
  dom.click('[data-tab="jugadores"]');
  dom.$('pForm').dispatchEvent({ type: 'submit', preventDefault() {} });
  dom.click('[data-tab="monitor"]');
  shot(dom);
  assert.equal(dom.data.gm_turn, undefined, 'el 3D todavía no avisa que cayó');
  done();
  assert.equal(json(dom, 'turn'), 1);
  shot(dom, { settle: false });
  dispatchEvent({ type: 'gm3d-lost' });
  assert.equal(json(dom, 'turn'), 0);
  assert.equal(globalThis.GM3D, null);
  assert.match(dom.$('banner').textContent, /Se perdió la vista 3D/);
  shot(dom);
  assert.equal(json(dom, 'turn'), 1);
});

test('cámara sin permiso o sin HTTPS: avisa y el botón vuelve a su estado', async (t) => {
  const dom = await start(t);
  dom.click('#camBtn');
  await new Promise(setImmediate);
  assert.match(dom.$('banner').textContent, /HTTPS/);
  assert.ok(dom.$('readout').classList.has('warn'));
  assert.equal(dom.$('camBtnText').textContent, 'Usar cámara');
  dom.choose('lensSeg', 'user');
  assert.equal(dom.data.gm_facing, '"user"');
});

test('movimiento reducido: el golpe termina al instante', async (t) => {
  const dom = await start(t, { reduce: true, languages: ['en-US'] });
  dom.click('[data-tab="jugadores"]');
  dom.$('pForm').dispatchEvent({ type: 'submit', preventDefault() {} });
  dom.click('[data-tab="monitor"]');
  shot(dom, { settle: false });
  assert.equal(json(dom, 'turn'), 1);
});
