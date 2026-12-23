// Cámara y video: abre y cierra la fuente, analiza los cuadros y avisa cuando hay un swing.
import { SW, SH, MAX_FRAMES, STILL, toGray, motion, isRepeat } from './swing.js';

const ERRORS = {
  NotAllowedError: 'Permiso de cámara denegado. Puedes subir un video o usar Golpear.',
  NotFoundError: 'No hay una cámara usable. Sube un video o usa Golpear.',
  NotReadableError: 'La cámara está ocupada por otra aplicación.',
  OverconstrainedError: 'Esta cámara no aceptó el modo pedido. Prueba la otra.',
  SecurityError: 'El navegador bloqueó la cámara. Hace falta HTTPS.',
  AbortError: 'Se canceló la apertura de la cámara.'
};
const release = (stream) => stream.getTracks().forEach((t) => t.stop());

// ui: { vid, ov, camBox, camLbl, camBack, camFront }
// threshold(): sensibilidad. read(frames, t): resultado de readSwing().
// onSwing(lectura), onVideo(vid | null) y banner(texto) avisan a la app.
export function createCamera({ ui, threshold, read, onSwing, onVideo, banner }) {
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
    cooldown = 0; // la cámara y cada video llevan relojes distintos
    camBox.classList.remove('show', 'mirror');
    ui.camBack.setAttribute('aria-pressed', 'false');
    ui.camFront.setAttribute('aria-pressed', 'false');
  }

  function open(label) {
    ui.camLbl.textContent = label;
    camBox.classList.add('show');
    camBox.classList.toggle('mirror', facing === 'user');
    sawShot = false;
    onVideo(vid);
  }

  async function start(mode) {
    stop();
    const mine = session;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.isSecureContext) {
      banner('La cámara pide una conexión segura (HTTPS). Aquí puedes subir un video o usar Golpear.');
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
      banner(ERRORS[e && e.name] || 'No se pudo abrir la cámara. Sube un video o usa Golpear.');
      return;
    }
    if (mine !== session) return;
    ui.camBack.setAttribute('aria-pressed', String(mode === 'environment'));
    ui.camFront.setAttribute('aria-pressed', String(mode === 'user'));
    open(mode === 'user' ? 'Frontal · en vivo' : 'Trasera · en vivo');
    banner('Cámara lista. Colócate y haz el swing.');
    run();
  }

  async function useFile(file) {
    stop();
    const mine = session;
    if (file.type && file.type.indexOf('video/') !== 0) {
      banner('Ese archivo no es un video.');
      return;
    }
    blobUrl = URL.createObjectURL(file);
    vid.src = blobUrl;
    vid.muted = true;
    vid.playbackRate = 1;
    open('Video');
    banner('Analizando el video…');
    vid.onended = () => {
      pause();
      if (!sawShot) banner('Video terminado. No se vio un swing claro. Prueba más luz, más cerca, o sube la sensibilidad.');
    };
    try {
      await vid.play();
      if (mine === session) run();
    } catch (e) {
      if (mine === session) banner('No se pudo reproducir ese video.');
    }
  }

  function grab() {
    wctx.save();
    if (facing === 'user') { wctx.translate(SW, 0); wctx.scale(-1, 1); }
    wctx.drawImage(vid, 0, 0, SW, SH);
    wctx.restore();
    toGray(wctx.getImageData(0, 0, SW, SH).data, gray);
  }

  function drawOverlay(m) {
    const w = ov.clientWidth, h = ov.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (ov.width !== pw || ov.height !== ph) { ov.width = pw; ov.height = ph; }
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    octx.clearRect(0, 0, w, h);
    if (!m) return;
    if (m.e) {
      octx.fillStyle = '#f4efe4';
      octx.beginPath();
      octx.arc(m.cx * w / SW, m.cy * h / SH, 6, 0, Math.PI * 2);
      octx.fill();
    }
    octx.fillStyle = '#163528';
    octx.fillRect(0, h - 6, w, 6);
    octx.fillStyle = m.e > 0.06 ? '#8f2d28' : '#d7c39a';
    octx.fillRect(0, h - 6, Math.min(1, m.e * 6) * w, 6);
  }

  // Mide el movimiento del cuadro actual, o null si es el primero.
  function measure() {
    grab();
    const m = hasPrev ? motion(gray, prev, threshold()) : null;
    [gray, prev] = [prev, gray];
    hasPrev = true;
    drawOverlay(m);
    return m;
  }

  function analyze() {
    const t = stream ? performance.now() / 1000 : vid.currentTime;
    const repeated = hasPrev && isRepeat(beat, performance.now());
    beat.fresh = false;
    const m = repeated ? STILL : measure();
    if (!m) return;
    frames.push({ t, e: m.e, cx: m.cx, cy: m.cy, top: m.top, bright: m.bright });
    if (frames.length > MAX_FRAMES) frames.shift();
    if (cooldown > t) return;

    const swing = read(frames, t);
    if (!swing) return;
    if (!swing.ok) {
      cooldown = t + 1.2;
      banner('Lectura descartada: no se ve una velocidad de palo creíble. Ajusta la distancia de la cámara o la sensibilidad.');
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

  return { start, useFile, stop, active: () => !!(stream || blobUrl) };
}
