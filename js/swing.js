// Lectura del swing a partir de cuadros pequeños en gris. Sin DOM ni cámara.
import { clamp } from './flight.js';

export const SW = 160;
export const SH = 120;
export const MAX_FRAMES = 240;
const MAX_BRIGHT = 80;
const MS_TO_MPH = 2.237;

export function toGray(rgba, out) {
  for (let i = 0, j = 0; i < out.length; i++, j += 4) {
    out[i] = (rgba[j] * 3 + rgba[j + 1] * 6 + rgba[j + 2]) / 10;
  }
  return out;
}

// Compara dos cuadros: cuánto se movió (e), el centro, el punto más alto y lo claro que se movió.
export function motion(gray, prev, threshold) {
  let n = 0, sx = 0, sy = 0, top = SH;
  const bright = [];
  for (let y = 0, i = 0; y < SH; y++) {
    for (let x = 0; x < SW; x++, i++) {
      if (Math.abs(gray[i] - prev[i]) <= threshold) continue;
      n++; sx += x; sy += y;
      if (y < top) top = y;
      if (gray[i] > 215 && bright.length < MAX_BRIGHT) bright.push([x, y]);
    }
  }
  return { e: n / (SW * SH), cx: n ? sx / n : 0, cy: n ? sy / n : 0, top, bright };
}

// Lo que daría motion() con un cuadro repetido, sin tener que leer los píxeles.
export const STILL = { e: 0, cx: 0, cy: 0, top: SH, bright: [] };

// ¿Se puede dar por repetido el cuadro? Solo si el navegador viene avisando de cada cuadro
// con regularidad; si los avisos se espacian (video fuera de pantalla) se analiza todo.
export const isRepeat = ({ fresh, last, gap }, now) => !fresh && gap < 60 && now - last < 60;

function followBall(recent, peak, net, fovW) {
  const limit = peak.t + (net ? 0.1 : 0.25);
  const path = recent
    .filter((h) => h.t > peak.t && h.t < limit && h.bright.length)
    .map(({ bright: b, t }) => [
      b.reduce((s, p) => s + p[0], 0) / b.length,
      b.reduce((s, p) => s + p[1], 0) / b.length,
      t
    ]);
  const out = { launch: null, ballMph: null };
  if (path.length < 2) return out;
  const a = path[0], b = path[path.length - 1];
  const dx = Math.abs(b[0] - a[0]);
  const dy = a[1] - b[1];
  if (dx + Math.abs(dy) <= 3) return out;
  out.launch = clamp(Math.atan2(dy, dx) * 180 / Math.PI, 1, 55);
  const mph = Math.hypot(dx, dy) / Math.max(0.01, b[2] - a[2]) * fovW / SW * MS_TO_MPH;
  if (mph > 20 && mph < 220) out.ballMph = mph;
  return out;
}

// frames: [{ t, e, cx, cy, top, bright }] en orden. Devuelve null si aún no hay un swing completo,
// { ok: false } si lo hubo pero la velocidad no es creíble, o { ok: true, ... } con la lectura.
export function readSwing(frames, t, { dist, trackBall, net, smash }) {
  const recent = frames.filter((h) => t - h.t < 2.5);
  if (recent.length < 8) return null;
  const peak = recent.reduce((a, b) => (b.e > a.e ? b : a));
  const last = recent[recent.length - 1];
  if (peak.e < 0.045 || last.e > peak.e * 0.35 || t - peak.t < 0.25) return null;

  const start = recent.find((h) => h.e > 0.008 && h.t > peak.t - 2.2) || recent[0];
  const pre = recent.filter((h) => h.t >= start.t && h.t <= peak.t && h.e > 0.005);
  const topF = pre.reduce((a, b) => (b.top < a.top ? b : a), pre[0] || peak);
  const back = Math.max(0.05, topF.t - start.t);
  const down = Math.max(0.05, peak.t - topF.t);
  const tempo = Math.min(6, back / down);

  const win = recent.filter((h) => Math.abs(h.t - peak.t) < 0.12 && h.e > 0.01);
  let v = 0;
  for (let i = 1; i < win.length; i++) {
    const a = win[i - 1], b = win[i];
    v = Math.max(v, Math.hypot(b.cx - a.cx, b.cy - a.cy) / Math.max(1 / 240, b.t - a.t));
  }
  const fovW = 2 * clamp(dist || 2, 0.5, 6) * Math.tan(32 * Math.PI / 180);
  let clubMph = v * fovW / SW * 2.4 * MS_TO_MPH;
  const { launch, ballMph } = trackBall ? followBall(recent, peak, net, fovW) : { launch: null, ballMph: null };
  if (ballMph && ballMph < clubMph * 1.05) clubMph = ballMph / smash;
  if (!(clubMph > 15 && clubMph < 150)) return { ok: false };
  return { ok: true, clubMph, ballMph, launch, tempo };
}
