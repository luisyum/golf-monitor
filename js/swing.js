// Lectura del swing a partir de movimiento. Sin DOM ni cámara.
import { clamp } from './flight.js';

export const SW = 160;
export const SH = 120;
export const MAX_FRAMES = 240;
export const WINDOW_S = 2.5;
export const CLUB_FACTOR = 2.4;
export const STILL_BEFORE_S = 0.4;
export const PEAK_MIN = 0.004;
export const PEAK_BASE = 4;
export const DOWN_MIN_S = 0.12;
export const DOWN_MAX_S = 0.6;
export const CLOSE_AFTER_S = 0.8;
const MS_TO_MPH = 2.237;

export function toGray(rgba, out) {
  for (let i = 0, j = 0; i < out.length; i++, j += 4) {
    out[i] = (rgba[j] * 3 + rgba[j + 1] * 6 + rgba[j + 2]) / 10;
  }
  return out;
}

export function motion(gray, prev, threshold, w = SW, h = SH) {
  let n = 0, sx = 0, sy = 0, top = h;
  const bright = [];
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      if (Math.abs(gray[i] - prev[i]) <= threshold) continue;
      n++; sx += x; sy += y;
      if (y < top) top = y;
      if (gray[i] > 215 && bright.length < 80) bright.push([x, y]);
    }
  }
  return { e: n / (w * h), cx: n ? sx / n : 0, cy: n ? sy / n : 0, top, bright };
}

export const STILL = { e: 0, cx: 0, cy: 0, top: SH, bright: [] };

export const isRepeat = ({ fresh, last, gap }, now) => !fresh && gap < 60 && now - last < 60;

function baselineMotion(recent) {
  const all = recent.map((h) => h.e).sort((a, b) => a - b);
  if (!all.length) return 0.001;
  return all[Math.floor(all.length * 0.25)] || 0;
}

function peakSpeed(recent, tCenter, scale) {
  const gate = moveGate({ e: Math.max(...recent.map((h) => h.e)) });
  const win = recent.filter((h) => Math.abs(h.t - tCenter) < 0.12 && h.e > gate);
  let v = 0;
  for (let i = 1; i < win.length; i++) {
    const a = win[i - 1], b = win[i];
    v = Math.max(v, Math.hypot(b.cx - a.cx, b.cy - a.cy) / Math.max(1 / 240, b.t - a.t));
  }
  return v / Math.max(1, scale) * CLUB_FACTOR * MS_TO_MPH;
}

function moveGate(peak) {
  return Math.max(0.002, Math.min(0.008, peak.e * 0.4));
}

function tempoOf(recent, peak) {
  const gate = moveGate(peak);
  const start = recent.find((h) => h.e > gate && h.t > peak.t - 2.2) || recent[0];
  const swing = recent.filter((h) => h.t >= start.t && h.t <= peak.t + 0.45 && h.e > gate * 0.7);
  const topF = swing.reduce((a, b) => (b.top < a.top ? b : a), swing[0] || peak);
  const after = swing.filter((h) => h.t >= topF.t);
  const impact = after[after.length - 1] || peak;
  const back = Math.max(0.05, topF.t - start.t);
  const down = Math.max(0.05, impact.t - topF.t);
  return { tempo: Math.min(6, back / down), down, impact };
}

function directionChanges(recent, peak) {
  const gate = moveGate(peak);
  const pre = recent.filter((h) => h.t <= peak.t + 0.2 && h.t >= peak.t - 1.4 && h.e > gate);
  if (pre.length < 3) return false;
  let flips = 0, last = 0;
  for (let i = 1; i < pre.length; i++) {
    const dx = pre[i].cx - pre[i - 1].cx;
    const dy = pre[i].cy - pre[i - 1].cy;
    const dir = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : Math.sign(dy);
    if (dir && last && dir !== last) flips++;
    if (dir) last = dir;
  }
  return flips >= 1;
}

function mostlyUnidirectional(recent, peak) {
  const pre = recent.filter((h) => h.t <= peak.t + 0.25 && h.t >= peak.t - 0.9 && h.e > moveGate(peak));
  if (pre.length < 4) return false;
  let sx = 0, sy = 0, path = 0;
  for (let i = 1; i < pre.length; i++) {
    const dx = pre[i].cx - pre[i - 1].cx, dy = pre[i].cy - pre[i - 1].cy;
    sx += dx; sy += dy; path += Math.hypot(dx, dy);
  }
  return path > 4 && Math.hypot(sx, sy) / path > 0.92;
}

export function readSwing(frames, t, { dist, trackBall, smash, pxPerMeter, aw, impactT, legacyPeak = false } = {}) {
  const recent = frames.filter((h) => t - h.t < WINDOW_S);
  if (recent.length < 8) return null;
  const peak = recent.reduce((a, b) => (b.e > a.e ? b : a));
  const last = recent[recent.length - 1];
  const base = baselineMotion(recent);
  const need = legacyPeak ? 0.045 : Math.max(PEAK_MIN, PEAK_BASE * base);
  if (peak.e < need) return null;
  if (t - peak.t < (legacyPeak ? 0.25 : 0.12)) return null;
  const close = legacyPeak ? 0.35 : 0.5;
  if (last.e > peak.e * close && t - peak.t < (legacyPeak ? 9 : CLOSE_AFTER_S)) return null;

  if (!legacyPeak && !trackBall) {
    const quiet = recent.filter((h) => h.t < peak.t && h.e < Math.max(0.003, base * 2.2, peak.e * 0.25));
    const quietSpan = quiet.length ? peak.t - quiet[0].t : 0;
    if (quietSpan < STILL_BEFORE_S) return null;
    if (!directionChanges(recent, peak) || mostlyUnidirectional(recent, peak)) return null;
    const { down } = tempoOf(recent, peak);
    if (down < DOWN_MIN_S || down > DOWN_MAX_S) return null;
  }

  const timed = tempoOf(recent, peak);
  const tempo = timed.tempo;
  const center = impactT != null ? impactT : (timed.impact ? timed.impact.t : peak.t);
  let clubMph;
  if (pxPerMeter) clubMph = peakSpeed(recent, center, pxPerMeter);
  else {
    const fovW = 2 * clamp(dist || 2, 0.5, 6) * Math.tan(32 * Math.PI / 180);
    clubMph = peakSpeed(recent, center, (aw || SW) / fovW);
  }

  if (!(clubMph > 15 && clubMph < 150)) return { ok: false, reason: 'club', clubMph, ballMph: null, launch: null, tempo };
  return { ok: true, clubMph, ballMph: null, launch: null, tempo };
}

export function credibleClub(clubMph) {
  return clubMph > 15 && clubMph < 150;
}

export function clubFromBall(ballMph, smash) {
  return ballMph / (smash || 1.33);
}
