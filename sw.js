// Guarda una copia completa y coherente de la app para usarla sin conexión.
// VERSION la escribe `node tools/version.mjs`: es la misma que llevan los ?v= de index.html.
const VERSION = '3-af9e22ba10d2';
const CACHE = 'gm-v' + VERSION;

const SCRIPTS = [
  'scene.js',
  'js/app.js',
  'js/camera.js',
  'js/catalog.js',
  'js/field2d.js',
  'js/flight.js',
  'js/games.js',
  'js/markup.js',
  'js/storage.js',
  'js/swing.js',
  'js/units.js'
];
const FILES = [
  './',
  ...SCRIPTS.map((path) => './' + path + '?v=' + VERSION),
  './manifest.webmanifest',
  './icon.svg',
  './favicon.ico'
];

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
  const old = (await caches.keys()).filter((key) => key.startsWith('gm-v') && key !== CACHE);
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

self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) => event.waitUntil(activate()));
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(respond(req, url));
});
