// Detector de golpe: estados con bola, seguimiento y motivos. Sin DOM. Se prueba en Node.
import {
  downsample, lightStats, motionThreshold, frameMotion, findRestingBall, sampleBall,
  ballPresent, brighterBlobs, trackDeparture, changedFraction
} from './vision.js';
import { readSwing, credibleClub, clubFromBall } from './swing.js';
import { DEFAULT_AIM } from './geometry.js';

export const DETECT_MS = 150;
export const DETECT_FRAMES = 4;
export const READY_STILL_S = 0.6;
export const READY_MOVE = 0.25;
export const EXIT_CLEAR_S = 0.1;
export const COVER_REMOVE_S = 0.2;
export const PHONE_MOVE = 0.5;
export const TRACK_S = 0.25;
export const TRACK_NET_S = 0.1;
export const BUFFER_S = 0.45;
export const BUFFER_MAX = 128;
export const REJECT_HOLD_S = 4;
export const COOLDOWN_S = 1.2;
export const SIZE_WARN = 0.35;

const copy = (gray) => new Uint8Array(gray);

export function createDetector(config = {}) {
  let cfg = {
    dist: 2,
    pxPerMeter: 120,
    trackBall: true,
    net: false,
    sens: 28,
    smash: 1.33,
    fps: 30,
    aim: { ...DEFAULT_AIM },
    aw: 320,
    ah: 240,
    ...config
  };

  let state = 'buscando';
  let status = 'aimSearch';
  let reason = null;
  let ball = null;
  let sample = null;
  let seenSince = 0;
  let seenFrames = 0;
  let stillSince = 0;
  let goneSince = 0;
  let coverSince = 0;
  let lastBallT = null;
  let firstGoneT = null;
  let impactT = null;
  let cooldownUntil = 0;
  let lastRejectT = -99;
  let lastReject = null;
  let swingPeakT = null;
  let sawSwing = false;
  let estimate = null;
  let ref = null;
  let prevFine = null;
  let prevMotion = null;
  let motionFrames = [];
  const fine = [];
  let lastGray = null;
  let stats = { noise: 2, contrast: 40 };
  let overlay = { ball: null, path: [], aim: cfg.aim, state };
  let fpsEma = cfg.fps;
  let lastT = null;

  function setConfig(next) {
    const changed = ['dist', 'pxPerMeter', 'trackBall', 'net', 'aw', 'ah'].some((k) => next[k] != null && next[k] !== cfg[k]);
    cfg = { ...cfg, ...next, aim: next.aim ? { ...next.aim } : cfg.aim };
    if (changed) reset('config');
  }

  function reset() {
    state = cfg.trackBall ? 'buscando' : 'sinbola';
    status = cfg.trackBall ? 'aimSearch' : 'hintClub';
    reason = null;
    ball = null;
    sample = null;
    seenSince = 0;
    seenFrames = 0;
    stillSince = 0;
    goneSince = 0;
    coverSince = 0;
    lastBallT = null;
    firstGoneT = null;
    impactT = null;
    cooldownUntil = 0;
    swingPeakT = null;
    sawSwing = false;
    estimate = null;
    ref = null;
    prevFine = null;
    prevMotion = null;
    motionFrames = [];
    fine.length = 0;
    lastGray = null;
    overlay = { ball: null, path: [], aim: cfg.aim, state };
  }

  function pushFine(frame) {
    fine.push({ t: frame.t, gray: copy(frame.gray) });
    while (fine.length > 2 && frame.t - fine[0].t > BUFFER_S) fine.shift();
    if (fine.length > BUFFER_MAX) fine.shift();
  }

  function aimPx() {
    return { x: cfg.aim.x * cfg.aw, y: cfg.aim.y * cfg.ah };
  }

  function zoneMotion(gray, prev) {
    if (!prev || !ball) return 0;
    const r = Math.max(6, ball.diam * 2.2);
    let n = 0, tot = 0;
    const x0 = Math.max(0, Math.floor(ball.cx - r)), x1 = Math.min(cfg.aw - 1, Math.ceil(ball.cx + r));
    const y0 = Math.max(0, Math.floor(ball.cy - r)), y1 = Math.min(cfg.ah - 1, Math.ceil(ball.cy + r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        tot++;
        if (Math.abs(gray[y * cfg.aw + x] - prev[y * cfg.aw + x]) > 12) n++;
      }
    }
    return tot ? n / tot : 0;
  }

  function collectPoints(now) {
    const limit = cfg.net ? TRACK_NET_S : TRACK_S;
    const points = [];
    if (!ref || !ball) return points;
    for (const f of fine) {
      if (f.t <= (impactT || 0) || f.t > (impactT || 0) + limit) continue;
      const blobs = brighterBlobs(f.gray, ref, cfg.aw, cfg.ah, {
        minDelta: Math.max(14, stats.contrast * 0.12),
        minArea: Math.max(3, Math.PI * (ball.diam * 0.25) ** 2),
        maxArea: Math.PI * (ball.diam * 1.8) ** 2
      });
      let best = null, bestScore = -Infinity;
      const origin = { x: ball.cx, y: ball.cy };
      for (const b of blobs) {
        const d = Math.hypot(b.cx - origin.x, b.cy - origin.y);
        if (d < ball.diam * 0.4) continue;
        const diam = (b.w + b.h) / 2;
        if (diam > ball.diam * 2.4) continue;
        const round = 1 - Math.min(1, Math.abs(1 - b.w / Math.max(1, b.h)));
        const size = 1 - Math.min(1, Math.abs(diam - ball.diam) / ball.diam);
        const score = d * 0.15 + round * 8 + size * 6;
        if (score > bestScore) { bestScore = score; best = b; }
      }
      if (best) points.push({ x: best.cx, y: best.cy, t: f.t, diam: (best.w + best.h) / 2, major: best.major, minor: best.minor, angle: best.angle });
    }
    return points;
  }

  function finishShot(now, tracked) {
    const swing = readSwing(motionFrames, now, {
      dist: cfg.dist, trackBall: true, net: cfg.net, smash: cfg.smash,
      pxPerMeter: cfg.pxPerMeter, aw: cfg.aw, impactT
    });
    let clubMph = swing && swing.clubMph != null ? swing.clubMph : null;
    const tempo = swing && swing.tempo != null ? swing.tempo : null;
    const ballMph = tracked.ballMph;
    const launch = tracked.launch;
    if (ballMph && (!clubMph || !credibleClub(clubMph))) clubMph = clubFromBall(ballMph, cfg.smash);
    if (!credibleClub(clubMph)) {
      if (ballMph) clubMph = clubFromBall(ballMph, cfg.smash);
      else return reject(now, 'club', tempo);
    }
    state = 'registrado';
    status = ballMph != null ? 'shotMeasured' : (launch != null ? 'shotAngle' : 'shotNoPath');
    cooldownUntil = now + COOLDOWN_S;
    const event = {
      type: 'shot',
      ok: true,
      clubMph,
      ballMph: ballMph == null ? null : ballMph,
      launch: launch == null ? null : launch,
      tempo: tempo == null ? null : tempo,
      ballEst: ballMph == null,
      launchEst: launch == null
    };
    ball = null;
    sample = null;
    return event;
  }

  function reject(now, why, tempo) {
    if (lastReject && now - lastRejectT < 0.4 && lastReject === why) return null;
    state = 'descartado';
    reason = why;
    status = why === 'practice' ? 'practice'
      : why === 'removed' ? 'ballRemoved'
      : why === 'noball' ? 'noBall'
      : why === 'club' ? 'clubBad'
      : why === 'light' ? 'lowLight'
      : why === 'small' ? 'ballSmall'
      : 'discarded';
    lastReject = why;
    lastRejectT = now;
    cooldownUntil = now + COOLDOWN_S;
    motionFrames = [];
    fine.length = 0;
    const event = { type: 'reject', reason: why, estimate: estimate, tempo };
    estimate = null;
    ball = null;
    sample = null;
    return event;
  }

  function push(frame) {
    const t = frame.t;
    const gray = frame.gray;
    cfg.aw = frame.w;
    cfg.ah = frame.h;
    if (lastT != null && t > lastT) {
      const inst = 1 / (t - lastT);
      fpsEma = fpsEma * 0.8 + inst * 0.2;
    }
    lastT = t;

    if (t < cooldownUntil) {
      prevFine = copy(gray);
      lastGray = gray;
      return { state, status, event: null, overlay, fps: fpsEma, reason };
    }

    if (state === 'registrado' || state === 'descartado') {
      state = cfg.trackBall ? 'buscando' : 'sinbola';
      status = cfg.trackBall ? 'aimSearch' : 'hintClub';
    }

    stats = lightStats(gray, prevFine, frame.w, frame.h);
    const thresh = motionThreshold(cfg.sens, stats);
    const small = downsample(gray, frame.w, frame.h);
    const motionSmall = prevMotion ? frameMotion(small.gray, prevMotion, small.w, small.h, Math.max(6, thresh * 0.55)) : { e: 0, cx: 0, cy: 0, top: small.h };
    prevMotion = small.gray;
    const motion = {
      e: motionSmall.e,
      cx: motionSmall.cx * frame.w / small.w,
      cy: motionSmall.cy * frame.h / small.h,
      top: motionSmall.top * frame.h / small.h
    };
    motionFrames.push({ t, e: motion.e, cx: motion.cx, cy: motion.cy, top: motion.top });
    motionFrames = motionFrames.filter((h) => t - h.t < 2.5);

    if (prevFine && changedFraction(gray, prevFine, frame.w, frame.h, thresh) > PHONE_MOVE) {
      reset();
      status = 'phoneMoved';
      prevFine = copy(gray);
      lastGray = gray;
      return { state, status, event: { type: 'reset', reason: 'phone' }, overlay, fps: fpsEma, reason: 'phone' };
    }

    pushFine({ t, gray });
    overlay = { ball: ball ? { x: ball.cx, y: ball.cy, diam: ball.diam } : null, path: [], aim: cfg.aim, state };

    if (!cfg.trackBall) {
      const swing = readSwing(motionFrames, t, {
        dist: cfg.dist, trackBall: false, net: cfg.net, smash: cfg.smash,
        pxPerMeter: cfg.pxPerMeter, aw: cfg.aw
      });
      prevFine = copy(gray);
      lastGray = gray;
      if (!swing) return { state: 'sinbola', status: 'hintClub', event: null, overlay, fps: fpsEma };
      if (!swing.ok) {
        return { state, status, event: reject(t, 'club', swing.tempo), overlay, fps: fpsEma };
      }
      cooldownUntil = t + COOLDOWN_S;
      motionFrames = [];
      return {
        state: 'registrado',
        status: 'shotMeasured',
        event: { type: 'shot', ok: true, clubMph: swing.clubMph, ballMph: null, launch: null, tempo: swing.tempo, ballEst: true, launchEst: true },
        overlay, fps: fpsEma
      };
    }

    if (stats.contrast < 8 && !ball && state === 'buscando') status = 'lowLight';
    if (fpsEma && fpsEma < 24 && state === 'lista') status = 'lowFps';

    if (state === 'buscando' || state === 'detectada') {
      const found = findRestingBall(gray, frame.w, frame.h, { aim: cfg.aim, pxPerMeter: cfg.pxPerMeter, dist: cfg.dist, stats });
      if (found.ball) {
        if (!ball || Math.hypot(found.ball.cx - ball.cx, found.ball.cy - ball.cy) > found.ball.diam) {
          seenSince = t;
          seenFrames = 1;
          stillSince = t;
        } else seenFrames++;
        ball = found.ball;
        sample = sampleBall(gray, frame.w, frame.h, ball);
        sample.contrast = found.ball.contrast;
        if (Math.abs(found.ball.diam - found.expected) / found.expected > SIZE_WARN) status = 'checkDist';
        else if (found.expected < 4) status = 'ballSmall';
        else status = 'aimFound';
        if (t - seenSince >= DETECT_MS / 1000 && seenFrames >= DETECT_FRAMES) {
          state = 'detectada';
          if (t - stillSince >= READY_STILL_S) {
            state = 'lista';
            status = fpsEma < 24 ? 'lowFps' : 'aimReady';
            ref = copy(gray);
          }
        }
      } else {
        seenFrames = 0;
        ball = null;
        sample = null;
        state = 'buscando';
        if (stats.contrast < 16) status = 'lowLight';
        else status = 'aimSearch';
      }
      prevFine = copy(gray);
      lastGray = gray;
      overlay.ball = ball ? { x: ball.cx, y: ball.cy, diam: ball.diam } : null;
      overlay.state = state;
      return { state, status, event: null, overlay, fps: fpsEma, ball };
    }

    // detectada ya pasó a lista; aquí lista / impacto
    const present = ballPresent(gray, frame.w, frame.h, sample, { noise: stats.noise });
    const zm = zoneMotion(gray, prevFine);
    if (present.present) {
      lastBallT = t;
      goneSince = 0;
      firstGoneT = null;
      coverSince = present.covered ? (coverSince || t) : 0;
      if (sample && Math.hypot((ball && ball.cx) - sample.cx, (ball && ball.cy) - sample.cy) <= (sample.diam * READY_MOVE)) {
        if (!stillSince) stillSince = t;
      }
      if (motion.e > 0.0035) sawSwing = true;
      // swing de práctica: hubo movimiento fuerte y la bola sigue
      if (sawSwing && motion.e < 0.01 && t - (swingPeakT || t) > 0.25 && state === 'lista') {
        const ev = reject(t, 'practice');
        prevFine = copy(gray);
        return { state, status, event: ev, overlay, fps: fpsEma };
      }
      if (motion.e > 0.03) swingPeakT = t;
      prevFine = copy(gray);
      overlay.ball = { x: sample.cx, y: sample.cy, diam: sample.diam };
      return { state, status: state === 'lista' ? (fpsEma < 24 ? 'lowFps' : 'aimReady') : 'aimFound', event: null, overlay, fps: fpsEma, ball };
    }

    // ya no está presente
    if (!firstGoneT) firstGoneT = t;
    if (!goneSince) goneSince = t;
    if (present.covered) coverSince = coverSince || t;
    if (!present.covered && (motion.e > 0.0035 || zm > 0.04)) sawSwing = true;

    if (state === 'lista' && sawSwing && !present.covered && (zm > 0.04 || motion.e > 0.0035)) {
      state = 'impacto';
      impactT = (lastBallT != null ? lastBallT : t);
      status = 'aimReady';
    }

    if (state === 'impacto') {
      const waited = t - goneSince;
      const trackFor = cfg.net ? TRACK_NET_S : TRACK_S;
      if (waited < Math.max(EXIT_CLEAR_S, trackFor)) {
        prevFine = copy(gray);
        return { state, status, event: null, overlay, fps: fpsEma };
      }
      const tracked = trackDeparture({
        points: collectPoints(t),
        origin: { x: sample.cx, y: sample.cy, diam: sample.diam },
        tLastBall: lastBallT,
        tFirstGone: firstGoneT,
        pxPerMeter: cfg.pxPerMeter,
        fps: fpsEma || cfg.fps
      });
      overlay.path = collectPoints(t);
      const swing = readSwing(motionFrames, t, {
        dist: cfg.dist, trackBall: true, net: cfg.net, smash: cfg.smash,
        pxPerMeter: cfg.pxPerMeter, aw: cfg.aw, impactT
      });
      const clubReady = !!(swing && (swing.ok || swing.reason === 'club'));
      if (!clubReady && tracked.ballMph == null && waited < 0.55) {
        prevFine = copy(gray);
        return { state, status, event: null, overlay, fps: fpsEma };
      }
      const ev = finishShot(t, tracked);
      prevFine = copy(gray);
      return { state, status, event: ev, overlay, fps: fpsEma };
    }

    // bola retirada o tapada
    if (coverSince && t - coverSince >= COVER_REMOVE_S && !sawSwing) {
      const ev = reject(t, 'removed');
      prevFine = copy(gray);
      return { state, status, event: ev, overlay, fps: fpsEma };
    }
    if (!sawSwing && t - goneSince > 0.25) {
      const ev = reject(t, 'removed');
      prevFine = copy(gray);
      return { state, status, event: ev, overlay, fps: fpsEma };
    }

    // swing sin bola lista
    if (sawSwing && t - goneSince > 0.2) {
      const swing = readSwing(motionFrames, t, {
        dist: cfg.dist, trackBall: false, smash: cfg.smash, pxPerMeter: cfg.pxPerMeter, aw: cfg.aw
      });
      if (swing && swing.ok) estimate = { clubMph: swing.clubMph, tempo: swing.tempo };
      const ev = reject(t, 'noball');
      prevFine = copy(gray);
      return { state, status, event: ev, overlay, fps: fpsEma };
    }

    prevFine = copy(gray);
    lastGray = gray;
    return { state, status, event: null, overlay, fps: fpsEma };
  }

  reset();
  return {
    push,
    reset,
    setConfig,
    get state() { return state; },
    get status() { return status; },
    get overlay() { return overlay; },
    get estimate() { return estimate; },
    get fps() { return fpsEma; },
    get ball() { return ball; }
  };
}
