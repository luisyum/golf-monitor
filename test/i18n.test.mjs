// Traducciones, tema y el script que los aplica antes del primer cuadro.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, readdirSync } from 'node:fs';
import { TEXTS, LANG_PREFS, resolveLang, createL10n } from '../js/i18n.js';
import { THEME_PREFS, THEME_COLORS, resolveTheme } from '../js/theme.js';
import { CLUBS, COURSES, GAMES } from '../js/catalog.js';
import { shouldDismiss } from '../js/sheet.js';
import { parse } from '../tools/fake-dom.mjs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const page = read('index.html');
const html = parse(page).find((n) => n.tag === 'html');

test('traducciones: cada texto está en los dos idiomas y con los mismos datos', () => {
  for (const [key, pair] of Object.entries(TEXTS)) {
    assert.equal(pair.length, 2, key);
    const [es, en] = pair;
    assert.equal(typeof es, typeof en, key);
    if (typeof es === 'function') {
      assert.equal(es.length, en.length, key);
      const data = Array.from({ length: es.length }, (_, i) => 70 + i);
      for (const f of pair) for (const d of data) assert.ok(f(...data).includes(String(d)), key + ': falta un dato');
    } else assert.ok(es.trim() && en.trim(), key);
  }
});

test('traducciones: index.html usa claves que existen y su texto es el español', () => {
  const es = createL10n('es');
  let seen = 0;
  for (const el of html.walk()) {
    for (const [attr, value] of [['data-t', el.textContent], ['data-t-label', el.getAttribute('aria-label')], ['data-t-ph', el.getAttribute('placeholder')]]) {
      const key = el.getAttribute(attr);
      if (key === null) continue;
      seen += 1;
      assert.equal(value, es[key], attr + ' ' + key);
    }
  }
  assert.ok(seen > 80);
});

test('traducciones: los módulos no piden claves que no existen', () => {
  const t = createL10n('es');
  for (const file of readdirSync(new URL('js/', root))) {
    const code = read('js/' + file).replace(/\/\/.*$/gm, '');
    if (file !== 'camera.js') { // ahí los textos van por say() y `t` es una pista de video
      for (const [, key] of code.matchAll(/(?<![\w.$])t\.([a-zA-Z]\w*)/g)) assert.ok(key in t, file + ': t.' + key);
    }
    for (const [, key] of code.matchAll(/\bsay\('(\w+)'/g)) assert.ok(key in t, file + ': say ' + key);
  }
});

test('traducciones: palos, campos, juegos y jugadores', () => {
  const es = createL10n('es'), en = createL10n('en');
  for (const c of CLUBS) {
    assert.equal(es.clubName(c), c.n);
    assert.equal(en.savedClub(c.n), en.clubName(c)); // el historial guarda el nombre en español
  }
  assert.equal(en.clubName(CLUBS.find((c) => c.id === '7i')), '7-Iron');
  assert.equal(en.savedClub('Palo raro'), 'Palo raro');
  for (const c of COURSES) assert.ok(en.courseName(c) && en.courseDetail(c) !== c.d, c.id);
  for (const g of GAMES) assert.ok(en.gameName(g) !== g.n && en.gameDetail(g) !== g.d && en.gameTag(g), g.id);
  assert.deepEqual(['Jugador 2', 'Jugador', 'Jugador Uno', 'Ana'].map(en.playerText), ['Player 2', 'Player', 'Jugador Uno', 'Ana']);
  assert.equal(es.playerText('Player 3'), 'Jugador 3');
});

test('puntajes: los avisos siempre dicen «pts»', () => {
  for (const lang of ['es', 'en']) {
    const t = createL10n(lang);
    for (const key of ['sSpeed', 'sTempo', 'sPin', 'sTarget']) {
      for (const pts of [0, 5]) assert.ok(t[key]('18.4 m', pts).endsWith(' +' + pts + ' pts.'), lang + ' ' + key);
    }
  }
  // Ningún texto con datos deja un «+número» suelto.
  for (const [key, pair] of Object.entries(TEXTS)) {
    for (const f of pair) {
      if (typeof f === 'function') assert.doesNotMatch(f(...Array(f.length).fill(7)), /\+7(?! pts)/, key);
    }
  }
});

test('inglés: la primera pantalla se traduce antes de los módulos, sin faltantes', () => {
  const code = page.match(/<script id="early-en">([\s\S]*?)<\/script>/)[1];
  assert.ok(page.indexOf('id="early-en"') < page.indexOf('<section id="sesion"'));
  const en = createL10n('en');
  const first = [html.querySelector('.skip'), html.querySelector('#mast'), html.querySelector('#tabs'), html.querySelector('#monitor')];
  const nodes = first.flatMap((el) => [el, ...el.walk()]);
  let hidden = true;
  const document = {
    documentElement: { lang: 'en', classList: { remove: () => { hidden = false; } } },
    querySelectorAll: () => nodes.filter((n) => n.getAttribute('data-t') || n.getAttribute('data-t-label'))
  };
  vm.runInNewContext(code, { document });
  assert.equal(hidden, false);
  for (const n of nodes) {
    const text = n.getAttribute('data-t'), label = n.getAttribute('data-t-label');
    if (text) assert.equal(n.textContent, en[text], text);
    if (label) assert.equal(n.getAttribute('aria-label'), en[label], label);
  }
});

test('idioma: preferencia, sistema y valor por defecto', () => {
  assert.equal(resolveLang('en', ['es-MX']), 'en');
  assert.equal(resolveLang('system', ['fr-FR', 'EN-us', 'es']), 'en');
  assert.equal(resolveLang('system', ['pt-BR']), 'es');
  assert.equal(resolveLang('otro'), 'es');
});

test('tema: preferencia y sistema', () => {
  assert.deepEqual([resolveTheme('system', true), resolveTheme('system', false)], ['dark', 'light']);
  assert.deepEqual([resolveTheme('light', true), resolveTheme('dark', false), resolveTheme('raro', true)], ['light', 'dark', 'dark']);
  const css = page.match(/<style>([\s\S]*?)<\/style>/)[1];
  const [light, dark] = [/:root \{([\s\S]*?)\n\}/, /:root\[data-theme="dark"\] \{([\s\S]*?)\n\}/].map((r) => css.match(r)[1]);
  assert.ok(light.includes('--mast: ' + THEME_COLORS.light) && dark.includes('--mast: ' + THEME_COLORS.dark));
});

test('antes del primer cuadro: el script de <head> decide igual que los módulos', () => {
  const code = page.match(/<script id="early">([\s\S]*?)<\/script>/)[1];
  const run = (saved, languages, dark) => {
    const out = { classes: [] };
    const meta = (name) => ({ setAttribute: (_, v) => { out[name] = v; } });
    vm.runInNewContext(code, {
      document: {
        documentElement: { setAttribute: (_, v) => { out.theme = v; }, set lang(v) { out.lang = v; }, classList: { add: (c) => out.classes.push(c), remove() {} } },
        querySelector: (s) => meta(s.includes('theme-color') ? 'color' : 'scheme')
      },
      localStorage: saved === null ? { getItem() { throw new Error('bloqueado'); } } : { getItem: (k) => (k in saved ? saved[k] : null) },
      navigator: { languages },
      matchMedia: () => ({ matches: dark }),
      setTimeout: () => {}
    });
    return out;
  };
  const values = (prefs) => [...prefs.map((p) => JSON.stringify(p)), undefined, '{roto', '7'];
  const pref = (raw) => { try { return JSON.parse(raw); } catch (e) { return 'system'; } };
  for (const dark of [true, false]) {
    for (const languages of [['en-US', 'es'], ['es-MX'], ['fr', 'en'], ['fr'], []]) {
      for (const theme of values(THEME_PREFS)) {
        for (const lang of values(LANG_PREFS)) {
          const saved = {};
          if (theme) saved.gm_theme = theme;
          if (lang) saved.gm_lang = lang;
          const got = run(saved, languages, dark);
          const wantTheme = resolveTheme(pref(theme), dark), wantLang = resolveLang(pref(lang), languages);
          assert.deepEqual([got.theme, got.color, got.scheme, got.lang], [wantTheme, THEME_COLORS[wantTheme], wantTheme, wantLang], JSON.stringify({ saved, languages, dark }));
          assert.deepEqual(got.classes, wantLang === 'en' ? ['wait'] : []);
        }
      }
    }
  }
  assert.equal(run(null, ['en'], true).theme, 'dark', 'funciona con localStorage bloqueado');
});

test('hojas: cuándo se cierran al soltar', () => {
  const height = 600;
  assert.ok(shouldDismiss({ dy: 40, velocity: 1.2, height }));
  assert.ok(shouldDismiss({ dy: 260, velocity: 0, height }));
  assert.ok(!shouldDismiss({ dy: 60, velocity: 0.1, height }));
  assert.ok(!shouldDismiss({ dy: 260, velocity: -0.8, height }), 'venía de vuelta hacia arriba');
  assert.ok(!shouldDismiss({ dy: -30, velocity: 2, height }));
});
