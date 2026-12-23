// Sella la versión en index.html y sw.js a partir del contenido de los archivos publicados.
// Uso, después de cambiar cualquier archivo de la app:  node tools/version.mjs
// La app no lo necesita para funcionar; las pruebas avisan si falta correrlo.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const STAGE = '3';
const TOKEN = /\b\d+-[0-9a-f]{12}\b/g;
const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root));

export const scripts = () =>
  [...read('sw.js').toString().match(/SCRIPTS = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

export function expectedVersion() {
  const hash = createHash('sha256');
  for (const path of ['index.html', 'sw.js']) hash.update(read(path).toString().replace(TOKEN, ''));
  for (const path of [...scripts(), 'manifest.webmanifest', 'icon.svg', 'favicon.ico']) hash.update(path).update(read(path));
  return STAGE + '-' + hash.digest('hex').slice(0, 12);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const version = expectedVersion();
  for (const path of ['index.html', 'sw.js']) {
    writeFileSync(new URL(path, root), read(path).toString().replace(TOKEN, version));
  }
  console.log('Versión ' + version);
}
