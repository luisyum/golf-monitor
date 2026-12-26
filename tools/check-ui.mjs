// Comprobación de navegador: layout, consola, cámara falsa, datos y service worker.
// No es dependencia de la app. Uso: node tools/check-ui.mjs
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, cpSync, rmSync } from 'node:fs';
import { extname, join } from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const root = fileURLToPath(new URL('../', import.meta.url));
const outDir = '/opt/cursor/artifacts';
mkdirSync(outDir, { recursive: true });
mkdirSync('/tmp/gm-ui', { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function serve(dir, port) {
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    let path = decodeURIComponent(url.pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = join(dir, path.replace(/^\//, ''));
    if (!file.startsWith(dir) || !existsSync(file)) { res.writeHead(404); res.end('no'); return; }
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

function ff(out, filter, fps, seconds) {
  execFileSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', `color=c=0x1c281c:s=320x240:r=${fps}:d=${seconds}`, '-vf', filter, '-pix_fmt', 'yuv420p', '-f', 'yuv4mpegpipe', out], { stdio: 'ignore' });
}
ff('/tmp/gm-ui/still-30.y4m', 'drawbox=x=157:y=184:w=7:h=7:color=white:t=fill', 30, 2.2);
ff('/tmp/gm-ui/still-60.y4m', 'drawbox=x=157:y=184:w=7:h=7:color=white:t=fill', 60, 2.2);
{
  const w = 320, h = 240, fps = 60, frames = fps * 5;
  const raw = Buffer.alloc(w * h * frames, 48);
  for (let i = 0; i < frames; i++) {
    const y = raw.subarray(i * w * h, (i + 1) * w * h);
    const t = i / fps;
    const rect = (x, yy, ww, hh, val) => {
      const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(yy));
      const x1 = Math.min(w, Math.round(x + ww)), y1 = Math.min(h, Math.round(yy + hh));
      for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) y[py * w + px] = val;
    };
    if (t < 3.15) rect(157, 184, 7, 7, 235);
    if (t >= 2.55 && t <= 3.2) {
      const u = (t - 2.55) / 0.65;
      const back = u < 0.55;
      const phase = back ? u / 0.55 : (u - 0.55) / 0.45;
      const cx = back ? 150 - phase * 70 : 80 + phase * 150;
      const cy = back ? 170 - phase * 55 : 115 + phase * 70;
      rect(cx, cy, 46, 12, 220);
    }
    if (t >= 3.15) rect(157 + 210 * (t - 3.15), 184 - 80 * (t - 3.15), 7, 7, 235);
  }
  writeFileSync('/tmp/gm-ui/leave-60.gray', raw);
  execFileSync('ffmpeg', ['-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', '320x240', '-r', '60', '-i', '/tmp/gm-ui/leave-60.gray', '-pix_fmt', 'yuv420p', '-f', 'yuv4mpegpipe', '/tmp/gm-ui/leave-60.y4m'], { stdio: 'ignore' });
}
ff('/tmp/gm-ui/pattern-30.y4m', 'drawbox=x=20:y=20:w=80:h=18:color=white:t=fill,drawbox=x=40+20*t:y=70:w=28:h=28:color=gray:t=fill', 30, 2);
ff('/tmp/gm-ui/pattern-60.y4m', 'drawbox=x=20:y=20:w=80:h=18:color=white:t=fill,drawbox=x=40+20*t:y=70:w=28:h=28:color=gray:t=fill', 60, 2);

class Cdp {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.events = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) { this.pending.get(msg.id)(msg); this.pending.delete(msg.id); }
      else this.events.push(msg);
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, (msg) => msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result));
    });
  }
}

async function withChrome(args, fn) {
  const port = 9222 + Math.floor(Math.random() * 200);
  const dir = join(tmpdir(), 'gm-chrome-' + port);
  mkdirSync(dir, { recursive: true });
  const chrome = spawn('google-chrome', [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
    '--unsafely-treat-insecure-origin-as-secure=http://127.0.0.1:8765,http://127.0.0.1:8766',
    `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`,
    ...args, 'about:blank'
  ], { stdio: 'ignore' });
  let info;
  for (let i = 0; i < 40; i++) {
    try { info = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); break; }
    catch { await new Promise((r) => setTimeout(r, 150)); }
  }
  if (!info) { chrome.kill(); throw new Error('Chrome no abrió CDP'); }
  const page = info.find((t) => t.type === 'page') || info[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  const cdp = new Cdp(ws);
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Console.enable');
  try { return await fn(cdp); }
  finally { try { ws.close(); } catch {} chrome.kill(); }
}

async function evaluate(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || ''));
  return r.result.value;
}

async function goto(cdp, url) {
  await cdp.send('Page.navigate', { url });
  for (let i = 0; i < 30; i++) {
    try {
      const ready = await evaluate(cdp, `!!(document.querySelector('#camBtn') && document.querySelector('#carryNum') && !document.documentElement.classList.contains('wait'))`);
      if (ready) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
}

const VIEWPORTS = [
  [375, 553], [375, 667], [390, 664], [390, 844], [430, 932], [768, 1024], [1280, 800]
];
const LANDSCAPE = [[844, 390], [667, 375]];

const results = { layout: [], camera: [], sw: null, errors: [] };

const server = await serve(root, 8765);
try {
  await withChrome([], async (cdp) => {
    for (const [w, h] of VIEWPORTS) {
      for (const lang of ['es', 'en']) {
        for (const theme of ['light', 'dark']) {
          await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 760 });
          await goto(cdp, 'http://127.0.0.1:8765/');
          await evaluate(cdp, `localStorage.setItem('gm_lang', ${JSON.stringify(JSON.stringify(lang))}); localStorage.setItem('gm_theme', ${JSON.stringify(JSON.stringify(theme))});`);
          await goto(cdp, 'http://127.0.0.1:8765/');
          const metrics = await evaluate(cdp, `(() => {
            const main = document.querySelector('main');
            const de = document.documentElement;
            const ids = ['camBtn','vidBtn','trialBtn','calibBtn','readout','clubs'];
            const boxes = ids.map((id) => {
              const el = document.getElementById(id);
              if (!el) return { id, ok: false, missing: true };
              const r = el.getBoundingClientRect();
              const mid = document.elementFromPoint(Math.min(innerWidth-2, Math.max(2, r.left + r.width/2)), Math.min(innerHeight-2, Math.max(2, r.top + r.height/2)));
              return { id, ok: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && mid && (el === mid || el.contains(mid)) };
            });
            return {
              docH: de.scrollHeight <= de.clientHeight + 1,
              mainH: main.scrollHeight <= main.clientHeight + 1,
              docW: de.scrollWidth <= de.clientWidth + 1,
              mainW: main.scrollWidth <= main.clientWidth + 1,
              boxes
            };
          })()`);
          const cons = cdp.events.filter((e) => e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error');
          const fail = !metrics.docH || !metrics.mainH || !metrics.docW || !metrics.mainW || metrics.boxes.some((b) => !b.ok) || cons.length;
          results.layout.push({ w, h, lang, theme, cam: false, after: false, ...metrics, console: cons.length, fail });
          if (w === 390 && h === 844 && lang === 'es' && theme === 'light') {
            const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
            writeFileSync(join(outDir, 'medir-390x844.png'), Buffer.from(shot.data, 'base64'));
          }
          cdp.events.length = 0;
        }
      }
    }

    // Tras un golpe de prueba
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await goto(cdp, 'http://127.0.0.1:8765/');
    await evaluate(cdp, `document.querySelector('#trialBtn').click()`);
    await new Promise((r) => setTimeout(r, 250));
    await evaluate(cdp, `document.querySelector('#manualHit').click()`);
    await new Promise((r) => setTimeout(r, 500));
    const after = await evaluate(cdp, `(() => {
      const main = document.querySelector('main');
      const de = document.documentElement;
      return { mainH: main.scrollHeight <= main.clientHeight + 1, docW: de.scrollWidth <= de.clientWidth + 1, carry: document.querySelector('#carryNum').textContent };
    })()`);
    results.layout.push({ w: 390, h: 844, after: true, ...after, fail: !after.mainH || !after.docW || after.carry === '—' });

    for (const [w, h] of LANDSCAPE) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true });
      await goto(cdp, 'http://127.0.0.1:8765/');
      const reach = await evaluate(cdp, `(() => {
        const main = document.querySelector('main');
        const ids = ['camBtn','vidBtn','trialBtn','calibBtn','readout'];
        return ids.map((id) => { const el = document.getElementById(id); el.scrollIntoView(); const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
      })()`);
      results.layout.push({ w, h, landscape: true, reach, fail: reach.some((x) => !x) });
    }

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await goto(cdp, 'http://127.0.0.1:8765/');
    await evaluate(cdp, `document.documentElement.style.fontSize = '200%'`);
    const big = await evaluate(cdp, `(() => {
      const ids = ['camBtn','trialBtn','calibBtn','readout'];
      return ids.map((id) => { const el = document.getElementById(id); el.scrollIntoView(); const r = el.getBoundingClientRect(); return r.width > 0; });
    })()`);
    results.layout.push({ text: '200%', reach: big, fail: big.some((x) => !x) });
  });

  // Cámara falsa
  for (const [file, fps, expectShots] of [
    ['still-30.y4m', 30, 0], ['still-60.y4m', 60, 0],
    ['pattern-30.y4m', 30, 0], ['pattern-60.y4m', 60, 0],
    ['leave-60.y4m', 60, 1]
  ]) {
    await withChrome([
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-video-capture=/tmp/gm-ui/${file}`
    ], async (cdp) => {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
      await goto(cdp, 'http://127.0.0.1:8765/');
      let on = false;
      for (let attempt = 0; attempt < 3 && !on; attempt++) {
        await evaluate(cdp, `document.querySelector('#camBtn').click()`);
        for (let i = 0; i < 40; i++) {
          on = await evaluate(cdp, `document.querySelector('#camBox').classList.contains('show')`);
          if (on) break;
          await new Promise((r) => setTimeout(r, 200));
        }
        if (!on) await evaluate(cdp, `(() => { const b=document.querySelector('#camBtn'); if (document.querySelector('#camBox').classList.contains('show')) return; })()`);
      }
      await new Promise((r) => setTimeout(r, file.startsWith('leave') ? 10000 : 3200));
      const state = await evaluate(cdp, `({
        hist: JSON.parse(localStorage.getItem('gm_hist') || '[]').length,
        banner: document.querySelector('#banner').textContent,
        status: document.querySelector('#aimStatusText').textContent,
        cam: document.querySelector('#camBox').classList.contains('show')
      })`);
      const cons = cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error'));
      const fail = !state.cam || (expectShots === 0 ? state.hist !== 0 : state.hist < 1);
      results.camera.push({ file, fps, expectShots, ...state, console: cons.length, fail: fail || cons.length > 0 });
    });
  }

  // Service worker y datos: versión anterior bajo subruta, luego la nueva.
  const oldDir = '/tmp/gm-old';
  rmSync(oldDir, { recursive: true, force: true });
  mkdirSync(oldDir, { recursive: true });
  const { execSync } = await import('node:child_process');
  execSync(`git archive 436a7d2 | tar -x -C ${oldDir}`, { cwd: root });
  const swServer = await serve(oldDir, 8766);
  try {
    await withChrome([], async (cdp) => {
      await goto(cdp, 'http://127.0.0.1:8766/');
      await evaluate(cdp, `(() => {
        localStorage.setItem('gm_unit', 'm');
        localStorage.setItem('gm_club', '"PW"');
        localStorage.setItem('gm_hist', '[]');
      })()`);
      const before = await evaluate(cdp, `({ unit: localStorage.getItem('gm_unit'), club: localStorage.getItem('gm_club'), hist: localStorage.getItem('gm_hist') })`);
      swServer.close();
      cpSync(root, oldDir, { recursive: true });
      const swServer2 = await serve(oldDir, 8766);
      await goto(cdp, 'http://127.0.0.1:8766/');
      await new Promise((r) => setTimeout(r, 9000));
      const after = await evaluate(cdp, `({
        unit: localStorage.getItem('gm_unit'),
        club: localStorage.getItem('gm_club'),
        hist: localStorage.getItem('gm_hist'),
        geom: !!document.querySelector('script[type=importmap]').textContent.includes('geometry.js')
      })`);
      const sw = await evaluate(cdp, `navigator.serviceWorker ? navigator.serviceWorker.getRegistrations().then(r => r.length) : 0`);
      results.sw = { before, after, same: before.unit === after.unit && before.club === after.club && before.hist === after.hist, sw };
      swServer2.close();
    });
  } catch (e) {
    results.sw = { error: String(e) };
    try { swServer.close(); } catch {}
  }
} finally {
  server.close();
}

writeFileSync(join(outDir, 'check-ui.json'), JSON.stringify(results, null, 2));
const layoutFail = results.layout.filter((r) => r.fail);
const camFail = results.camera.filter((r) => r.fail);
console.log(JSON.stringify({ layoutFail: layoutFail.length, camFail: camFail.length, sw: results.sw, layoutSample: results.layout.slice(0, 3), camera: results.camera }, null, 2));
if (layoutFail.length || camFail.length || (results.sw && results.sw.same === false)) process.exit(1);
console.log('check-ui ok');
