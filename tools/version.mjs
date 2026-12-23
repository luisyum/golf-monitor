// Sella la versión en index.html y sw.js a partir del contenido de los archivos publicados.
// Uso, después de cambiar cualquier archivo de la app:  node tools/version.mjs
// La app no lo necesita para funcionar; las pruebas avisan si falta correrlo.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const STAGE = '4';
const TOKEN = /\b\d+-[0-9a-f]{12}\b/g;
const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root));

// Las listas de archivos se leen de sw.js, para tenerlas en un solo lugar.
const listed = (name) =>
  [...read('sw.js').toString().match(new RegExp('const ' + name + ' = \\[([^\\]]*)\\]'))[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
export const scripts = () => listed('SCRIPTS');
export const assets = () => listed('ASSETS');

export function expectedVersion() {
  const hash = createHash('sha256');
  for (const path of ['index.html', 'sw.js']) hash.update(read(path).toString().replace(TOKEN, ''));
  for (const path of [...scripts(), ...assets()]) hash.update(path).update(read(path));
  return STAGE + '-' + hash.digest('hex').slice(0, 12);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const version = expectedVersion();
  for (const path of ['index.html', 'sw.js']) {
    writeFileSync(new URL(path, root), read(path).toString().replace(TOKEN, version));
  }
  console.log('Versión ' + version);
}
