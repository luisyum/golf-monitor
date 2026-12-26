// Guarda una copia completa y coherente de la app para usarla sin conexión.
// VERSION la escribe `node tools/version.mjs`: es la misma que llevan los ?v= de index.html.
const VERSION = '4-abc51a9b2067';
const CACHE = 'gm-v' + VERSION;

const SCRIPTS = [
  'scene.js',
  'js/analytics.js',
  'js/app.js',
  'js/camera.js',
  'js/catalog.js',
  'js/charts.js',
  'js/controls.js',
  'js/detector.js',
  'js/field2d.js',
  'js/geometry.js',
  'js/flight.js',
  'js/flightview.js',
  'js/games.js',
  'js/i18n.js',
  'js/markup.js',
  'js/session.js',
  'js/sheet.js',
  'js/storage.js',
  'js/swing.js',
  'js/theme.js',
  'js/units.js',
  'js/vision.js'
];
const ASSETS = ['manifest.webmanifest', 'icon.svg', 'favicon.ico', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png'];
const FILES = [
  './',
  ...SCRIPTS.map((path) => './' + path + '?v=' + VERSION),
  ...ASSETS.map((path) => './' + path)
];

// La librería del campo 3D vive en otro servidor, con la versión en la ruta: nunca cambia.
// Se guarda aparte cuando la página avisa que ya la bajó; si no está, se usa el dibujo plano.
const LIBRARY = 'https://cdn.jsdelivr.net/npm/three@0.171.0/';
const LIBRARY_CACHE = 'gm-lib-three@0.171.0';

// Baja todo sin pasar por la caché HTTP. Si el servidor todavía entrega un index.html
// de otra versión, la instalación falla y el navegador la reintenta después.
async function install() {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' })));
  const page = await (await cache.match('./')).text();
  if (!page.includes('?v=' + VERSION)) {
    await caches.delete(CACHE);
    throw new Error('index.html y sw.js son de versiones distintas');
  }
  await self.skipWaiting();
}

// Solo borra cachés de esta app: en GitHub Pages el origen se comparte con otros proyectos.
async function activate() {
  const old = (await caches.keys()).filter((key) =>
    (key.startsWith('gm-v') && key !== CACHE) || (key.startsWith('gm-lib-') && key !== LIBRARY_CACHE));
  await Promise.all(old.map((key) => caches.delete(key)));
  await self.clients.claim();
}

// Los scripts con ?v= no cambian nunca: primero la copia guardada, así no se mezclan versiones.
// Lo demás va primero a la red. La copia solo se escribe al instalar.
async function respond(req, url) {
  const cache = await caches.open(CACHE);
  if (url.searchParams.has('v')) return (await cache.match(req)) || fetch(req);
  try {
    return await fetch(req);
  } catch (err) {
    const saved = await cache.match(req.mode === 'navigate' ? './' : req);
    if (saved) return saved;
    throw err;
  }
}

async function keepLibrary(urls) {
  const cache = await caches.open(LIBRARY_CACHE);
  for (const url of urls) {
    if (String(url).startsWith(LIBRARY) && !(await cache.match(url))) await cache.addAll([url]);
  }
}
async function respondLibrary(req) {
  const cache = await caches.open(LIBRARY_CACHE);
  return (await cache.match(req.url)) || fetch(req);
}

self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) => event.waitUntil(activate()));
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.url.startsWith(LIBRARY)) { event.respondWith(respondLibrary(req)); return; }
  if (url.origin !== self.location.origin) return;
  event.respondWith(respond(req, url));
});
self.addEventListener('message', (event) => {
  const urls = event.data && event.data.keep;
  if (Array.isArray(urls)) event.waitUntil(keepLibrary(urls).catch(() => {})); // sin espacio o sin red: otra vez será
});
