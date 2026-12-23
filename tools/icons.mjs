// Dibuja los iconos PNG con las mismas formas de icon.svg, sin herramientas externas.
// Uso, solo si cambia el icono:  node tools/icons.mjs   (y luego node tools/version.mjs)
import { crc32, deflateSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
export const ICONS = { 'icons/apple-touch-icon.png': 180, 'icons/icon-192.png': 192, 'icons/icon-512.png': 512 };

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));

function inside(points, x, y) {
  let odd = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i], [bx, by] = points[j];
    if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) odd = !odd;
  }
  return odd;
}

// Solo entiende lo que usa icon.svg: rectángulos, un círculo con borde y trazos rectos (M, H, V, l, h, z).
function shapes(svg) {
  const list = [];
  for (const [tag, name] of svg.matchAll(/<(rect|circle|path)\b[^>]*>/g)) {
    const a = attrs(tag);
    if (name === 'rect') {
      const x = +(a.x || 0), y = +(a.y || 0);
      list.push([hex(a.fill), (px, py) => px >= x && px < x + +a.width && py >= y && py < y + +a.height]);
    } else if (name === 'circle') {
      const w = +(a['stroke-width'] || 0) / 2;
      const near = (r) => (px, py) => Math.hypot(px - a.cx, py - a.cy) <= r;
      if (w) list.push([hex(a.stroke), near(+a.r + w)]);
      list.push([hex(a.fill), near(+a.r - w)]);
    } else {
      const points = [];
      let x = 0, y = 0;
      for (const [, op, rest] of a.d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
        const n = (rest.match(/-?\d+(\.\d+)?/g) || []).map(Number);
        if (op === 'M') [x, y] = n;
        else if (op === 'l') { x += n[0]; y += n[1]; }
        else if (op === 'h') x += n[0];
        else if (op === 'V') y = n[0];
        else if (op !== 'z') throw new Error('Trazo no soportado: ' + op);
        if (op !== 'z') points.push([x, y]);
      }
      if (a.fill) list.push([hex(a.fill), (px, py) => inside(points, px, py)]);
      else {
        const w = +a['stroke-width'] / 2, [[x0, y0], [, y1]] = points; // línea vertical con extremos cuadrados
        list.push([hex(a.stroke), (px, py) => Math.abs(px - x0) <= w && py >= Math.min(y0, y1) - w && py <= Math.max(y0, y1) + w]);
      }
    }
  }
  return list;
}

function chunk(type, data) {
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, data.length + 8)), data.length + 8);
  return out;
}
export function png(size, rgb) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) rgb.copy(rows, y * (size * 3 + 1) + 1, y * size * 3, (y + 1) * size * 3);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))
  ]);
}

// Píxeles RGB del icono, con 4x4 muestras por píxel para suavizar los bordes.
export function draw(size) {
  const list = shapes(readFileSync(new URL('icon.svg', root), 'utf8'));
  const rgb = Buffer.alloc(size * size * 3);
  const S = 4, k = 512 / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      for (let s = 0; s < S * S; s++) {
        const px = (x + (s % S + 0.5) / S) * k, py = (y + (Math.floor(s / S) + 0.5) / S) * k;
        const color = list.findLast(([, has]) => has(px, py))[0];
        for (let c = 0; c < 3; c++) sum[c] += color[c];
      }
      for (let c = 0; c < 3; c++) rgb[(y * size + x) * 3 + c] = Math.round(sum[c] / (S * S));
    }
  }
  return rgb;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [path, size] of Object.entries(ICONS)) {
    writeFileSync(new URL(path, root), png(size, draw(size)));
    console.log(path + ' ' + size + 'x' + size);
  }
}
