// Archivos publicados: versión, rutas relativas y service worker.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { expectedVersion, scripts, assets } from '../tools/version.mjs';
import { ICONS, draw, png } from '../tools/icons.mjs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const page = read('index.html');
const sw = read('sw.js');
const version = sw.match(/VERSION = '([^']+)'/)[1];

test('la versión está al día (si falla: node tools/version.mjs)', () => {
  assert.equal(version, expectedVersion());
  const used = new Set([...page.matchAll(/\?v=(\d[^"]*)"/g)].map((m) => m[1]));
  assert.deepEqual([...used], [version]);
});

test('todos los scripts están en el service worker y en index.html', () => {
  const files = ['scene.js', ...readdirSync(new URL('js/', root)).map((f) => 'js/' + f)].sort();
  assert.deepEqual(scripts().sort(), files);
  const map = JSON.parse(page.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  const tags = [...page.matchAll(/<script type="module" src="([^"?]+)\?v=/g)].map((m) => m[1]);
  assert.deepEqual(tags, ['js/app.js']);
  assert.ok(page.includes('import("./scene.js?v=' + version + '")'));
  for (const path of files.filter((f) => f !== 'js/app.js' && f !== 'scene.js')) {
    assert.equal(map['./' + path], './' + path + '?v=' + version);
  }
});

test('los módulos se importan con rutas relativas que existen', () => {
  for (const path of scripts().filter((p) => p.startsWith('js/'))) {
    for (const [, spec] of read(path).matchAll(/from '([^']+)'/g)) {
      assert.match(spec, /^\.\//, path);
      assert.ok(existsSync(new URL(spec, new URL(path, root))), path + ' → ' + spec);
    }
  }
  assert.doesNotMatch(page, /(?:src|href)="\//);
});

test('instalación: manifest e iconos existen, son relativos y miden lo que dicen', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.deepEqual([manifest.start_url, manifest.scope, manifest.display], ['.', '.', 'standalone']);
  const size = (path) => {
    const file = readFileSync(new URL(path, root));
    return file.readUInt32BE(16) + 'x' + file.readUInt32BE(20);
  };
  for (const icon of manifest.icons) {
    assert.doesNotMatch(icon.src, /^\/|:/);
    assert.ok(assets().includes(icon.src), icon.src);
    if (icon.type === 'image/png') assert.equal(size(icon.src), icon.sizes);
  }
  assert.equal(size(page.match(/rel="apple-touch-icon" href="([^"]+)"/)[1]), '180x180');
  for (const path of assets()) assert.ok(existsSync(new URL(path, root)), path);
});

test('instalación: los PNG son los de icon.svg (si falla: node tools/icons.mjs)', () => {
  for (const [path, size] of Object.entries(ICONS)) {
    assert.ok(readFileSync(new URL(path, root)).equals(png(size, draw(size))), path);
  }
});

test('página: deja hacer zoom con los dedos y sus iconos existen', () => {
  const viewport = page.match(/name="viewport" content="([^"]+)"/)[1];
  assert.match(viewport, /viewport-fit=cover/);
  assert.doesNotMatch(viewport, /user-scalable|maximum-scale/);
  const symbols = new Set([...page.matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]));
  const code = [page, ...scripts().map(read)].join('\n');
  const used = new Set([...code.matchAll(/#(i-[a-z]+)/g)].map((m) => m[1]));
  assert.ok(used.size > 15);
  for (const id of used) assert.ok(symbols.has(id), id);
  for (const path of ['index.html', 'manifest.webmanifest', ...scripts()]) {
    assert.doesNotMatch(read(path), /\p{Emoji_Presentation}|\uFE0F/u, path);
  }
});

test('arranque: nada bloquea el primer cuadro y los módulos no se piden en cascada', () => {
  assert.doesNotMatch(page, /<link rel="stylesheet"|<script src=/);
  const map = JSON.parse(page.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  const wanted = Object.entries(map).filter(([k]) => k !== 'three').map(([, v]) => v.slice(2));
  const asked = [...page.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(asked, wanted);
  assert.ok(page.indexOf('type="importmap"') < page.indexOf('rel="modulepreload"'), 'el importmap va antes o no se aplica');
});

test('estilos: sin barras de desplazamiento horizontal', () => {
  const css = page.match(/<style>([\s\S]*?)<\/style>/)[1];
  const rule = (selector) => css.slice(css.indexOf('\n' + selector + ' {')).match(/\{([^}]*)\}/)[1];
  assert.match(rule('html'), /overflow-x: clip/);
  assert.match(rule('body'), /overflow-x: clip/);
  assert.match(rule('.rail'), /overflow: auto hidden;.*scrollbar-width: none/);
  assert.match(rule('.rail::-webkit-scrollbar'), /display: none/);
  assert.doesNotMatch(css, /backdrop-filter|filter: *blur/);
});

// Service worker de verdad, con caché, red y origen simulados bajo una subruta.
const BASE = 'https://ejemplo.test/golf/';
function boot({ caches: initial = {}, serve }) {
  const store = new Map(Object.entries(initial).map(([k, v]) => [k, new Map(Object.entries(v))]));
  const abs = (r) => new URL(typeof r === 'string' ? r : r.url, BASE).href;
  const net = [];
  const fetch = async (r) => {
    net.push({ url: abs(r), cache: r.cache });
    const body = serve(abs(r));
    if (body == null) throw new TypeError('sin red');
    return new Response(body);
  };
  const open = async (name) => {
    if (!store.has(name)) store.set(name, new Map());
    const items = store.get(name);
    return {
      addAll: async (list) => { for (const r of list) items.set(abs(r), await (await fetch(r)).text()); },
      match: async (r) => (items.has(abs(r)) ? new Response(items.get(abs(r))) : undefined)
    };
  };
  const handlers = {};
  const self = {
    location: new URL(BASE + 'sw.js'),
    addEventListener: (type, fn) => { handlers[type] = fn; },
    skipWaiting: async () => { self.skipped = true; },
    clients: { claim: async () => { self.claimed = true; } }
  };
  vm.runInNewContext(sw, {
    self, fetch, URL,
    caches: { open, keys: async () => [...store.keys()], delete: async (k) => store.delete(k) },
    Request: class { constructor(url, init) { this.url = abs(url); this.cache = init.cache; } }
  });
  const fire = (type, extra = {}) => {
    let result;
    handlers[type]({ ...extra, waitUntil: (p) => { result = p; }, respondWith: (p) => { result = p; } });
    return result;
  };
  const get = async (path, mode = 'cors', method = 'GET') => {
    const res = await fire('fetch', { request: { url: new URL(path, BASE).href, mode, method } });
    return res && res.text();
  };
  return { store, net, self, fire, get };
}
const online = (url) => (url === BASE ? page : 'red:' + url);
const appJs = 'js/app.js?v=' + version;

test('sw: instala todo sin caché HTTP y reemplaza solo cachés de esta app', async () => {
  const app = boot({ caches: { 'gm-v2': { [BASE + 'scene.js']: 'viejo' }, 'otro-proyecto': {} }, serve: online });
  await app.fire('install');
  assert.ok(app.self.skipped);
  assert.ok(app.net.length === 1 + scripts().length + assets().length && app.net.every((r) => r.cache === 'reload'));
  assert.ok(app.net.every((r) => r.url.startsWith(BASE)));
  await app.fire('activate');
  assert.deepEqual([...app.store.keys()].sort(), ['gm-v' + version, 'otro-proyecto']);
  assert.ok(app.self.claimed);
});

test('sw: no instala si index.html es de otra versión', async () => {
  const app = boot({ serve: (url) => (url === BASE ? '<html>viejo</html>' : 'x') });
  await assert.rejects(app.fire('install'), /versiones distintas/);
  assert.ok(!app.self.skipped);
  assert.deepEqual([...app.store.keys()], []);
});

test('sw: sin conexión sirve la copia completa', async () => {
  let up = true;
  const app = boot({ serve: (url) => (up ? online(url) : null) });
  await app.fire('install');
  up = false;
  assert.equal(await app.get('./', 'navigate'), page);
  assert.equal(await app.get('index.html?x=1', 'navigate'), page);
  assert.equal(await app.get(appJs), 'red:' + BASE + appJs);
  await assert.rejects(app.get('no-existe.png')); // antes devolvía el HTML
});

test('sw: una versión publicada después no se mezcla con la guardada', async () => {
  let next = false;
  const app = boot({ serve: (url) => (next ? 'nuevo:' + url : online(url)) });
  await app.fire('install');
  next = true;
  assert.equal(await app.get('./', 'navigate'), 'nuevo:' + BASE); // la página va a la red
  assert.equal(await app.get(appJs), 'red:' + BASE + appJs); // cada versión, con sus scripts
  assert.equal(await app.get('js/app.js?v=9-x'), 'nuevo:' + BASE + 'js/app.js?v=9-x');
  assert.equal(app.store.get('gm-v' + version).get(BASE), page); // la copia sin conexión sigue coherente
});

test('sw: guarda la librería del 3D aparte y la sirve sin conexión', async () => {
  const lib = sw.match(/LIBRARY = '([^']+)'/)[1];
  const url = lib + 'build/three.module.min.js';
  assert.ok(page.includes('"three": "' + url + '"'), 'index.html y sw.js piden la misma versión');
  let up = true;
  const app = boot({ caches: { 'gm-lib-three@0.1.0': {} }, serve: (u) => (up ? online(u) : null) });
  await app.fire('install');
  await app.fire('activate');
  await app.fire('message', { data: { keep: [url, 'https://otro.test/x.js', null] } });
  const box = [...app.store.keys()].filter((k) => k.startsWith('gm-lib-'));
  assert.equal(box.length, 1);
  assert.deepEqual([...app.store.get(box[0]).keys()], [url]);
  up = false;
  assert.equal(await app.get(url), 'red:' + url);
  await assert.rejects(app.get(lib + 'otro.js'));
  await app.fire('message', { data: { keep: [lib + 'otro.js'] } }); // sin red: no pasa nada
  assert.equal(app.fire('message', { data: null }), undefined);
});

test('sw: no toca otros orígenes ni métodos', () => {
  const app = boot({ serve: online });
  assert.equal(app.fire('fetch', { request: { url: 'https://cdn.test/three.js', method: 'GET' } }), undefined);
  assert.equal(app.fire('fetch', { request: { url: BASE, method: 'POST' } }), undefined);
});
