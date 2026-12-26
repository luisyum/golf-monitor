// Cámara y video: abre la fuente, analiza cada cuadro con la misma geometría de la pantalla
// y avisa estados, descartes y golpes.
import { createView, clampAim, DEFAULT_AIM, ANALYSIS_LONG, ANALYSIS_LONG_SLOW } from './geometry.js';
import { createDetector } from './detector.js';
import { toGray } from './swing.js';
import { findRestingBall } from './vision.js';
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

export function createCamera({
  ui, threshold, trackBall, dist, smash, envNet, aim, setAim,
  onSwing, onReject, onStatus, onVideo, onChange, say, sheetOpen
}) {
  const { vid, ov, camBox } = ui;
  const octx = ov.getContext('2d');
  const work = document.createElement('canvas');
  const wctx = work.getContext('2d', { willReadFrequently: true });

  let gray = new Uint8Array(8);
  let view = null;
  let detector = createDetector();
  let stream = null;
  let blobUrl = null;
  let facing = '';
  let session = 0;
  let running = false;
  let loop = 0;
  let watchId = 0;
  let meter = 0;
  let lastMedia = -1;
  let lastPresented = 0;
  let skipped = 0;
  let analyzed = 0;
  let slowAvg = 0;
  let longSide = ANALYSIS_LONG;
  let clock = 'now';
  let videoAim = null;
  let needTap = false;
  let pausedForTap = false;
  let halfTried = false;
  let lastStatus = '';
  let rejectUntil = 0;
  let videoSettled = false;
  let trace = [];
  const beat = { fresh: true, last: 0, gap: Infinity };

  const currentAim = () => (blobUrl && videoAim ? videoAim : (aim ? aim() : DEFAULT_AIM));

  function pause() {
    running = false;
    cancelAnimationFrame(loop);
    loop = 0;
    if (watchId && vid.cancelVideoFrameCallback) vid.cancelVideoFrameCallback(watchId);
    watchId = 0;
  }
  function run() {
    if (running) return;
    running = true;
    Object.assign(beat, { fresh: true, last: 0, gap: Infinity, meta: null });
    const tick = (now) => {
      if (!running) return;
      loop = requestAnimationFrame(tick);
      if (vid.readyState >= 2) analyze(now / 1000, null);
    };
    if (vid.requestVideoFrameCallback) {
      const onFrame = (now, meta) => {
        if (!running) return;
        beat.gap = now - beat.last;
        beat.last = now;
        beat.fresh = true;
        beat.meta = meta || {};
        watchId = vid.requestVideoFrameCallback(onFrame);
        analyze(now / 1000, meta);
      };
      watchId = vid.requestVideoFrameCallback(onFrame);
    } else tick(performance.now());
  }

  function boxSize() {
    return {
      boxW: camBox.clientWidth || ov.clientWidth || 0,
      boxH: camBox.clientHeight || ov.clientHeight || 0
    };
  }

  function rebuildView() {
    const { boxW, boxH } = boxSize();
    if (!boxW || !boxH) return;
    const vw = vid.videoWidth || boxW;
    const vh = vid.videoHeight || boxH;
    const fit = blobUrl ? 'contain' : 'cover';
    view = createView({
      vw, vh, boxW, boxH, fit, mirror: facing === 'user', longSide
    });
    if (work.width !== view.aw || work.height !== view.ah) {
      work.width = view.aw;
      work.height = view.ah;
      gray = new Uint8Array(view.aw * view.ah);
    }
    detector.setConfig({
      dist: dist(),
      pxPerMeter: view.pxPerMeter(dist()),
      trackBall: trackBall(),
      net: envNet(),
      sens: threshold(),
      smash: smash(),
      aim: currentAim(),
      aw: view.aw,
      ah: view.ah
    });
  }

  function resetAnalysis() {
    detector.reset();
    lastMedia = -1;
    lastPresented = 0;
    skipped = 0;
    analyzed = 0;
    slowAvg = 0;
    trace = [];
    lastStatus = '';
    rebuildView();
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
    videoAim = null;
    needTap = false;
    pausedForTap = false;
    halfTried = false;
    videoSettled = false;
    detector.reset();
    camBox.classList.remove('show', 'mirror', 'contain');
    onChange();
  }

  function open() {
    camBox.classList.add('show');
    camBox.classList.toggle('mirror', facing === 'user');
    camBox.classList.toggle('contain', !!blobUrl);
    onVideo(vid);
    onChange();
    rebuildView();
  }

  async function start(mode) {
    stop();
    const mine = session;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.isSecureContext) {
      say('camInsecure', true);
      return;
    }
    const tryOpen = (video) => {
      const pending = navigator.mediaDevices.getUserMedia({ video, audio: false });
      pending.then((opened) => {
        if (mine !== session) release(opened);
      }, () => {});
      return pending;
    };
    try {
      let opened;
      try {
        opened = await tryOpen({ facingMode: mode, frameRate: { ideal: 60 }, width: { ideal: 1280 }, height: { ideal: 720 } });
      } catch (e) {
        if (mine !== session) return;
        if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError' || e.name === 'NotFoundError')) throw e;
        try {
          opened = await tryOpen({ facingMode: mode });
        } catch (e2) {
          if (mine !== session) return;
          if (e2 && (e2.name === 'NotAllowedError' || e2.name === 'SecurityError' || e2.name === 'NotFoundError')) throw e2;
          opened = await tryOpen(true);
        }
      }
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

  function placeVideoAim() {
    if (!view) rebuildView();
    grab();
    const found = findRestingBall(gray, view.aw, view.ah, {
      aim: { x: 0.5, y: 0.78 },
      pxPerMeter: view.pxPerMeter(dist()),
      dist: dist()
    });
    const lower = findRestingBall(gray, view.aw, view.ah, {
      aim: { x: 0.5, y: 0.72 },
      pxPerMeter: view.pxPerMeter(dist()),
      dist: dist()
    });
    const ball = (found.candidates.length === 1 && found.ball) || (lower.candidates.length === 1 && lower.ball);
    if (ball) {
      videoAim = clampAim({ x: ball.cx / view.aw, y: ball.cy / view.ah });
      needTap = false;
      detector.setConfig({ aim: videoAim });
    } else {
      needTap = true;
      pausedForTap = true;
      vid.pause();
      say('tapBall', true);
      onStatus && onStatus('tapBall');
    }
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
      if (needTap || videoSettled) return;
      say('videoNoSwing', true);
    };
    try {
      await vid.play();
      if (mine !== session) return;
      placeVideoAim();
      if (!pausedForTap) run();
    } catch (e) {
      if (mine !== session) return;
      stop();
      say('videoFailed', true);
    }
  }

  function grab() {
    if (!view) rebuildView();
    const { src, aw, ah } = view;
    wctx.save();
    if (facing === 'user') {
      wctx.translate(aw, 0);
      wctx.scale(-1, 1);
      wctx.drawImage(vid, vid.videoWidth - src.x - src.w, src.y, src.w, src.h, 0, 0, aw, ah);
    } else {
      wctx.drawImage(vid, src.x, src.y, src.w, src.h, 0, 0, aw, ah);
    }
    wctx.restore();
    toGray(wctx.getImageData(0, 0, aw, ah).data, gray);
  }

  function frameTime(now, meta) {
    if (blobUrl) {
      clock = 'mediaTime';
      return vid.currentTime;
    }
    if (meta && Number.isFinite(meta.captureTime)) { clock = 'captureTime'; return meta.captureTime / 1000; }
    if (meta && Number.isFinite(meta.mediaTime) && meta.mediaTime !== lastMedia) { clock = 'mediaTime'; return meta.mediaTime; }
    clock = 'now';
    return now;
  }

  function line(points, color, width, dash = []) {
    octx.strokeStyle = color;
    octx.lineWidth = width;
    octx.setLineDash(dash);
    octx.beginPath();
    points.forEach((p, i) => (i ? octx.lineTo(p.x, p.y) : octx.moveTo(p.x, p.y)));
    octx.stroke();
  }

  function drawOverlay(out, now) {
    const size = fitCanvas(ov, octx);
    if (!size || !view) return;
    const { w, h } = size;
    octx.clearRect(0, 0, w, h);
    const m = 12, arm = 18;
    for (const [x, y, dx, dy] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) {
      line([{ x, y: y + arm * dy }, { x, y }, { x: x + arm * dx, y }], GOLD + '0.8)', 1.4);
    }
    const aimP = view.toScreen({ x: currentAim().x * view.aw, y: currentAim().y * view.ah });
    const st = out && out.state;
    octx.setLineDash(st === 'buscando' || st === 'sinbola' ? [5, 5] : []);
    octx.strokeStyle = GOLD + '0.95)';
    octx.lineWidth = st === 'lista' ? 2.2 : 1.5;
    octx.beginPath();
    octx.arc(aimP.x, aimP.y, trackBall() ? 16 : 22, 0, Math.PI * 2);
    octx.stroke();
    if (st === 'lista' || st === 'detectada') {
      line([{ x: aimP.x - 5, y: aimP.y }, { x: aimP.x + 5, y: aimP.y }], GOLD + '1)', 1.2);
      line([{ x: aimP.x, y: aimP.y - 5 }, { x: aimP.x, y: aimP.y + 5 }], GOLD + '1)', 1.2);
    }
    if (st === 'lista') {
      octx.fillStyle = GOLD + '1)';
      octx.beginPath();
      octx.arc(aimP.x + 12, aimP.y - 12, 3, 0, Math.PI * 2);
      octx.fill();
    }
    octx.setLineDash([]);
    if (out && out.ball) {
      const b = view.toScreen({ x: out.ball.x, y: out.ball.y });
      octx.strokeStyle = INK + '0.9)';
      octx.beginPath();
      octx.arc(b.x, b.y, Math.max(6, out.ball.diam * view.boxW / view.aw / 2), 0, Math.PI * 2);
      octx.stroke();
    }
    if (out && out.overlay && out.overlay.path) {
      const pts = out.overlay.path.map((p) => view.toScreen(p));
      if (pts.length > 1) line(pts, INK + '0.85)', 2);
    }
    const recent = trace.filter((f) => now - f.t < TRACE_SECONDS);
    for (let i = 1; i < recent.length; i++) {
      const k = i / recent.length;
      line([recent[i - 1].p, recent[i].p], INK + (0.15 + 0.75 * k).toFixed(2) + ')', 1 + 4 * k);
    }
    octx.fillStyle = 'rgba(16, 36, 28, 0.8)';
    octx.fillRect(0, h - 5, w, 5);
    octx.fillStyle = meter > 0.35 ? '#c9463e' : '#d7c39a';
    octx.fillRect(0, h - 5, meter * w, 5);
  }

  function emitStatus(key, extra) {
    if (performance.now() / 1000 < rejectUntil && lastStatus && lastStatus !== key) return;
    if (key === lastStatus) return;
    lastStatus = key;
    onStatus && onStatus(key, extra);
  }

  function analyze(now, meta) {
    if (pausedForTap || (sheetOpen && sheetOpen())) return;
    if (vid.readyState < 2) return;
    const { boxW, boxH } = boxSize();
    if (!boxW || !boxH) return;
    if (!view || view.vw !== vid.videoWidth || view.vh !== vid.videoHeight ||
        view.boxW !== boxW || view.boxH !== boxH) {
      resetAnalysis();
      if (!view) return;
    }
    const presented = meta && meta.presentedFrames;
    if (presented && lastPresented && presented > lastPresented + 1) skipped += presented - lastPresented - 1;
    if (presented) lastPresented = presented;
    if (blobUrl && skipped >= 3 && !halfTried && vid.playbackRate === 1) {
      halfTried = true;
      vid.playbackRate = 0.5;
    }
    const t = frameTime(now, meta);
    if (!blobUrl && !vid.requestVideoFrameCallback && t === lastMedia) return;
    if (t === lastMedia) return;
    lastMedia = t;

    const t0 = performance.now();
    grab();
    detector.setConfig({
      dist: dist(), pxPerMeter: view.pxPerMeter(dist()), trackBall: trackBall(),
      net: envNet(), sens: threshold(), smash: smash(), aim: currentAim()
    });
    const out = detector.push({ t, gray, w: view.aw, h: view.ah });
    const dt = performance.now() - t0;
    analyzed++;
    slowAvg = slowAvg * 0.9 + dt * 0.1;
    if (analyzed > 20 && slowAvg > 10 && longSide !== ANALYSIS_LONG_SLOW) {
      longSide = ANALYSIS_LONG_SLOW;
      resetAnalysis();
    }
    meter = Math.max(Math.min(1, (out.overlay && out.ball ? 0.2 : 0) + 0.1), meter * 0.86);
    if (out.ball) trace.push({ t, p: view.toScreen({ x: out.ball.x, y: out.ball.y }) });
    drawOverlay(out, t);

    if (out.fps && out.fps < 24) emitStatus('lowFps', { fps: Math.round(out.fps) });
    else emitStatus(out.status, { fps: Math.round(out.fps || 0) });

    if (!out.event) return;
    if (out.event.type === 'reject' || out.event.type === 'reset') {
      detector.reset();
      rejectUntil = performance.now() / 1000 + 4;
      if (out.event.type === 'reject') {
        videoSettled = true;
        onReject && onReject({ ...out.event, source: stream ? 'camara' : 'video' });
      }
      return;
    }
    if (out.event.type === 'shot') {
      videoSettled = true;
      onSwing({
        ...out.event,
        source: stream ? 'camara' : 'video'
      });
    }
  }

  function moveAim(nx, ny, persist) {
    const next = clampAim({ x: nx, y: ny });
    if (blobUrl) videoAim = next;
    else if (setAim) setAim(next);
    detector.reset();
    detector.setConfig({ aim: next });
    if (persist && blobUrl && pausedForTap) {
      needTap = false;
      pausedForTap = false;
      vid.play().then(() => run()).catch(() => {});
    }
  }

  ov.addEventListener('pointerdown', (e) => {
    if (!view) rebuildView();
    const rect = ov.getBoundingClientRect();
    const p = view.toAnalysis({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    moveAim(p.x / view.aw, p.y / view.ah, true);
  });
  camBox.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 0.04 : 0.02;
    const a = currentAim();
    if (e.key === 'ArrowLeft') moveAim(a.x - step, a.y, false);
    else if (e.key === 'ArrowRight') moveAim(a.x + step, a.y, false);
    else if (e.key === 'ArrowUp') moveAim(a.x, a.y - step, false);
    else if (e.key === 'ArrowDown') moveAim(a.x, a.y + step, false);
    else return;
    e.preventDefault();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else if (camBox.classList.contains('show') && !vid.ended && !pausedForTap) run();
  });

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      if (!camBox.classList.contains('show')) return;
      const { boxW, boxH } = boxSize();
      if (!boxW || !boxH) return;
      resetAnalysis();
    }).observe(camBox);
  }

  return {
    start,
    useFile,
    stop,
    reset: resetAnalysis,
    centerAim: () => moveAim(DEFAULT_AIM.x, DEFAULT_AIM.y, false),
    active: () => !!(stream || blobUrl),
    source: () => (blobUrl ? 'video' : facing),
    estimate: () => detector.estimate
  };
}
