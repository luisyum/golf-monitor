// Cámara y video: abre y cierra la fuente, analiza los cuadros y avisa cuando hay un swing.
import { SW, SH, MAX_FRAMES, STILL, toGray, motion, isRepeat } from './swing.js';
import { fitCanvas } from './field2d.js';

const ERRORS = {
  NotAllowedError: 'camDenied',
  NotFoundError: 'camMissing',
  NotReadableError: 'camBusy',
  OverconstrainedError: 'camMode',
  SecurityError: 'camBlocked',
  AbortError: 'camAborted'
};
const INK = 'rgba(247, 243, 234, ';
const GOLD = 'rgba(215, 195, 154, ';
const TRACE_SECONDS = 0.45;
const release = (stream) => stream.getTracks().forEach((t) => t.stop());

// ui: { vid, ov, camBox }
// threshold(): sensibilidad. read(frames, t): resultado de readSwing(). trackBall(): si se sigue la bola.
// onSwing(lectura), onVideo(vid | null) y onChange() avisan a la app; say(clave, aviso) muestra un texto.
export function createCamera({ ui, threshold, trackBall, read, onSwing, onVideo, onChange, say }) {
  const { vid, ov, camBox } = ui;
  const octx = ov.getContext('2d');
  const work = document.createElement('canvas');
  work.width = SW;
  work.height = SH;
  const wctx = work.getContext('2d', { willReadFrequently: true });

  let gray = new Uint8Array(SW * SH);
  let prev = new Uint8Array(SW * SH);
  let hasPrev = false;
  let frames = [];
  let cooldown = 0;
  let sawShot = false;

  let stream = null;
  let blobUrl = null;
  let facing = '';
  let session = 0; // cambia en cada stop(): lo que venga de una apertura anterior se descarta
  let running = false;
  let loop = 0;
  let watchId = 0;
  let meter = 0; // medidor de movimiento, suavizado
  const beat = { fresh: true, last: 0, gap: Infinity };

  function watchFrames() {
    if (!vid.requestVideoFrameCallback) return;
    watchId = vid.requestVideoFrameCallback((now) => {
      beat.gap = now - beat.last;
      beat.last = now;
      beat.fresh = true;
      watchFrames();
    });
  }
  function pause() {
    running = false;
    cancelAnimationFrame(loop);
    if (vid.cancelVideoFrameCallback) vid.cancelVideoFrameCallback(watchId);
  }
  function run() {
    if (running) return;
    running = true;
    Object.assign(beat, { fresh: true, last: 0, gap: Infinity });
    watchFrames();
    const tick = () => {
      if (!running) return;
      loop = requestAnimationFrame(tick);
      if (vid.readyState >= 2) analyze();
    };
    tick();
  }

  function stop() {
    session += 1;
    pause();
    onVideo(null);
    if (stream) release(stream);
    stream = null;
    vid.onended = null;
    vid.pause();
    vid.srcObject = null;
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = null;
    vid.removeAttribute('src');
    try { vid.load(); } catch (e) {}
    facing = '';
    hasPrev = false;
    frames = [];
    meter = 0;
    cooldown = 0; // la cámara y cada video llevan relojes distintos
    camBox.classList.remove('show', 'mirror');
    onChange();
  }

  function open() {
    camBox.classList.add('show');
    camBox.classList.toggle('mirror', facing === 'user');
    sawShot = false;
    onVideo(vid);
    onChange();
  }

  async function start(mode) {
    stop();
    const mine = session;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.isSecureContext) {
      say('camInsecure', true);
      return;
    }
    try {
      const opened = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, frameRate: { ideal: 60 }, width: { ideal: 1280 } },
        audio: false
      });
      if (mine !== session) { release(opened); return; }
      stream = opened;
      facing = mode;
      vid.srcObject = stream;
      await vid.play();
    } catch (e) {
      if (mine !== session) return;
      stop();
      say(ERRORS[e && e.name] || 'camFailed', true);
      return;
    }
    if (mine !== session) return;
    open();
    say('camReady');
    run();
  }

  async function useFile(file) {
    stop();
    const mine = session;
    if (file.type && file.type.indexOf('video/') !== 0) {
      say('videoWrong', true);
      return;
    }
    blobUrl = URL.createObjectURL(file);
    vid.src = blobUrl;
    vid.muted = true;
    vid.playbackRate = 1;
    open();
    say('videoAnalyzing');
    vid.onended = () => {
      pause();
      if (!sawShot) say('videoNoSwing', true);
    };
    try {
      await vid.play();
      if (mine === session) run();
    } catch (e) {
      if (mine !== session) return;
      stop();
      say('videoFailed', true);
    }
  }

  function grab() {
    wctx.save();
    if (facing === 'user') { wctx.translate(SW, 0); wctx.scale(-1, 1); }
    wctx.drawImage(vid, 0, 0, SW, SH);
    wctx.restore();
    toGray(wctx.getImageData(0, 0, SW, SH).data, gray);
  }

  /* ---------- Guía óptica sobre la imagen ---------- */

  function line(points, color, width, dash = []) {
    octx.strokeStyle = color;
    octx.lineWidth = width;
    octx.setLineDash(dash);
    octx.beginPath();
    points.forEach(([x, y], i) => (i ? octx.lineTo(x, y) : octx.moveTo(x, y)));
    octx.stroke();
  }
  function guide(w, h) {
    const m = 12, arm = 18;
    for (const [x, y, dx, dy] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) {
      line([[x, y + arm * dy], [x, y], [x + arm * dx, y]], GOLD + '0.8)', 1.4);
    }
    const ground = h * 0.78, mid = w / 2;
    line([[m + 8, ground], [w - m - 8, ground]], INK + '0.5)', 1, [5, 5]);
    line([[mid, h * 0.24], [mid, ground - 24]], INK + '0.3)', 1, [3, 4]);
    octx.setLineDash([]);
    octx.strokeStyle = GOLD + '0.95)';
    octx.lineWidth = 1.5;
    octx.beginPath();
    octx.arc(mid, ground, trackBall() ? 15 : 22, 0, Math.PI * 2);
    octx.stroke();
    line([[mid - 5, ground], [mid + 5, ground]], GOLD + '1)', 1.2);
    line([[mid, ground - 5], [mid, ground + 5]], GOLD + '1)', 1.2);
  }
  // Del cuadro analizado (SW x SH) a la pantalla, donde el video llena la caja y se recorta.
  function placer(w, h) {
    const vw = vid.videoWidth || w, vh = vid.videoHeight || h;
    const k = Math.max(w / vw, h / vh);
    return (f) => [w / 2 + (f.cx / SW - 0.5) * vw * k, h / 2 + (f.cy / SH - 0.5) * vh * k];
  }
  // Por dónde pasó el centro del movimiento en el último instante: así se ve el arco del swing.
  function trace(w, h, now) {
    const recent = frames.filter((f) => now - f.t < TRACE_SECONDS && f.e > 0.004);
    const place = placer(w, h);
    octx.lineCap = 'round';
    for (let i = 1; i < recent.length; i++) {
      const a = recent[i - 1], b = recent[i], k = i / recent.length;
      line([place(a), place(b)], INK + (0.15 + 0.75 * k).toFixed(2) + ')', 1 + 4 * k);
    }
    const tip = recent[recent.length - 1];
    if (!tip) return;
    octx.fillStyle = '#c9463e';
    octx.beginPath();
    octx.arc(...place(tip), 5, 0, Math.PI * 2);
    octx.fill();
  }
  function drawOverlay(m, now) {
    const size = fitCanvas(ov, octx);
    if (!size) return;
    const { w, h } = size;
    octx.clearRect(0, 0, w, h);
    guide(w, h);
    if (!m) return;
    trace(w, h, now);
    const level = Math.min(1, m.e * 6);
    meter = Math.max(level, meter * 0.86);
    octx.fillStyle = 'rgba(16, 36, 28, 0.8)';
    octx.fillRect(0, h - 5, w, 5);
    octx.fillStyle = m.e > 0.06 ? '#c9463e' : '#d7c39a';
    octx.fillRect(0, h - 5, meter * w, 5);
  }

  // Mide el movimiento del cuadro actual, o null si es el primero.
  function measure(now) {
    grab();
    const m = hasPrev ? motion(gray, prev, threshold()) : null;
    [gray, prev] = [prev, gray];
    hasPrev = true;
    drawOverlay(m, now);
    return m;
  }

  function analyze() {
    const t = stream ? performance.now() / 1000 : vid.currentTime;
    const repeated = hasPrev && isRepeat(beat, performance.now());
    beat.fresh = false;
    const m = repeated ? STILL : measure(t);
    if (!m) return;
    frames.push({ t, e: m.e, cx: m.cx, cy: m.cy, top: m.top, bright: m.bright });
    if (frames.length > MAX_FRAMES) frames.shift();
    if (cooldown > t) return;

    const swing = read(frames, t);
    if (!swing) return;
    if (!swing.ok) {
      cooldown = t + 1.2;
      say('discarded', true);
      return;
    }
    cooldown = t + 2.2;
    frames = [];
    sawShot = true;
    onSwing({ ...swing, source: stream ? 'camara' : 'video' });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else if (camBox.classList.contains('show') && !vid.ended) run();
  });

  return {
    start,
    useFile,
    stop,
    active: () => !!(stream || blobUrl),
    source: () => (blobUrl ? 'video' : facing)
  };
}
