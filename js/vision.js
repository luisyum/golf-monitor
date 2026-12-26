// Visión sobre arreglos de grises. Sin DOM. Reutiliza búferes para no crear arreglos por cuadro.
import { BALL_DIAMETER_M } from './geometry.js';

export const MOTION_LONG = 160;
export const BALL_CONTRAST_MIN = 18;
export const BALL_CONTRAST_NOISE = 4;
export const BALL_DIAM_MIN = 0.5;
export const BALL_DIAM_MAX = 2;
export const BALL_ASPECT_MIN = 0.6;
export const BALL_ASPECT_MAX = 1.6;
export const BALL_FILL_MIN = 0.6;
export const LIGHT_MIN = 0.4;
export const LIGHT_MAX = 1;
export const THRESH_MIN = 6;
export const THRESH_MAX = 60;
export const NOISE_FACTOR = 4;

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

export function grayAt(gray, w, h, x, y) {
  const ix = clamp(x | 0, 0, w - 1);
  const iy = clamp(y | 0, 0, h - 1);
  return gray[iy * w + ix];
}

export function downsample(gray, w, h, out, longSide = MOTION_LONG) {
  const long = Math.max(w, h);
  const k = longSide / long;
  const dw = Math.max(1, Math.round(w * k));
  const dh = Math.max(1, Math.round(h * k));
  const buf = out && out.length >= dw * dh ? out : new Uint8Array(dw * dh);
  for (let y = 0; y < dh; y++) {
    const y0 = Math.floor(y / k), y1 = Math.min(h, Math.floor((y + 1) / k) || y0 + 1);
    for (let x = 0; x < dw; x++) {
      const x0 = Math.floor(x / k), x1 = Math.min(w, Math.floor((x + 1) / k) || x0 + 1);
      let s = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) {
        const row = yy * w;
        for (let xx = x0; xx < x1; xx++) { s += gray[row + xx]; n++; }
      }
      buf[y * dw + x] = n ? (s / n + 0.5) | 0 : 0;
    }
  }
  return { gray: buf, w: dw, h: dh };
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const i = clamp(Math.round((sorted.length - 1) * p), 0, sorted.length - 1);
  return sorted[i];
}

export function lightStats(gray, prev, w, h) {
  const n = w * h;
  const sample = [];
  const step = Math.max(1, Math.floor(n / 800));
  let noiseSum = 0, noiseN = 0;
  for (let i = 0; i < n; i += step) {
    sample.push(gray[i]);
    if (prev) { noiseSum += Math.abs(gray[i] - prev[i]); noiseN++; }
  }
  sample.sort((a, b) => a - b);
  const p5 = percentile(sample, 0.05);
  const p95 = percentile(sample, 0.95);
  return {
    noise: noiseN ? noiseSum / noiseN : 0,
    contrast: percentile(sample, 0.98) - percentile(sample, 0.02),
    p5,
    p95,
    mean: sample.reduce((s, v) => s + v, 0) / (sample.length || 1)
  };
}

export function motionThreshold(sens, stats) {
  const contrast = stats && stats.contrast || 0;
  const noise = stats && stats.noise || 0;
  const luz = clamp(contrast / 80, LIGHT_MIN, LIGHT_MAX);
  return clamp((sens || 28) * luz, Math.max(THRESH_MIN, NOISE_FACTOR * noise), THRESH_MAX);
}

export function frameMotion(gray, prev, w, h, threshold) {
  let n = 0, sx = 0, sy = 0, top = h, changed = 0;
  const total = w * h;
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const d = Math.abs(gray[i] - prev[i]);
      if (d <= threshold) continue;
      n++; sx += x; sy += y; changed++;
      if (y < top) top = y;
    }
  }
  return {
    e: n / total,
    cx: n ? sx / n : 0,
    cy: n ? sy / n : 0,
    top,
    changed: changed / total
  };
}

function labelBlobs(mask, w, h, gray, minArea, maxArea) {
  const seen = new Uint8Array(w * h);
  const blobs = [];
  const stack = [];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || seen[i]) continue;
    stack.length = 0;
    stack.push(i);
    seen[i] = 1;
    let area = 0, sx = 0, sy = 0, minX = w, minY = h, maxX = 0, maxY = 0, sum = 0;
    const pixels = [];
    while (stack.length) {
      const p = stack.pop();
      const x = p % w, y = (p / w) | 0;
      area++; sx += x; sy += y; sum += gray[p];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      pixels.push(p);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (!mask[q] || seen[q]) continue;
        seen[q] = 1;
        stack.push(q);
      }
    }
    if (area < minArea || (maxArea && area > maxArea)) continue;
    const cx = sx / area, cy = sy / area;
    let xx = 0, yy = 0, xy = 0;
    for (const p of pixels) {
      const dx = (p % w) - cx, dy = ((p / w) | 0) - cy;
      xx += dx * dx; yy += dy * dy; xy += dx * dy;
    }
    xx /= area; yy /= area; xy /= area;
    const disc = Math.sqrt(Math.max(0, (xx - yy) * (xx - yy) + 4 * xy * xy));
    const major = Math.sqrt(Math.max(0, 2 * (xx + yy + disc)));
    const minor = Math.sqrt(Math.max(0, 2 * (xx + yy - disc)));
    const bw = maxX - minX + 1, bh = maxY - minY + 1;
    blobs.push({
      area, cx, cy, minX, minY, maxX, maxY, w: bw, h: bh,
      fill: area / (bw * bh),
      aspect: bh ? bw / bh : 1,
      major: Math.max(major, 1),
      minor: Math.max(minor, 1),
      mean: sum / area,
      angle: Math.atan2(2 * xy, xx - yy) / 2
    });
  }
  return blobs;
}

export function findBlobs(gray, w, h, { threshold, brighter = true, minArea = 4, maxArea = 0, mask } = {}) {
  const bin = new Uint8Array(w * h);
  const cut = threshold == null ? 0 : threshold;
  for (let i = 0; i < gray.length; i++) {
    if (mask && !mask[i]) continue;
    bin[i] = brighter ? gray[i] >= cut : gray[i] <= cut;
  }
  return labelBlobs(bin, w, h, gray, minArea, maxArea);
}

function ringMean(gray, w, h, cx, cy, rInner, rOuter) {
  let s = 0, n = 0;
  const x0 = Math.max(0, Math.floor(cx - rOuter)), x1 = Math.min(w - 1, Math.ceil(cx + rOuter));
  const y0 = Math.max(0, Math.floor(cy - rOuter)), y1 = Math.min(h - 1, Math.ceil(cy + rOuter));
  const r0 = rInner * rInner, r1 = rOuter * rOuter;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (d < r0 || d > r1) continue;
      s += gray[y * w + x]; n++;
    }
  }
  return n ? s / n : 0;
}

function diskMean(gray, w, h, cx, cy, r) {
  let s = 0, n = 0;
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h - 1, Math.ceil(cy + r));
  const rr = r * r;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > rr) continue;
      s += gray[y * w + x]; n++;
    }
  }
  return n ? s / n : 0;
}

export function findRestingBall(gray, w, h, { aim, pxPerMeter, dist, noise = 0, stats } = {}) {
  const expected = Math.max(3, BALL_DIAMETER_M * (pxPerMeter || 80));
  const ax = (aim && aim.x != null ? aim.x : 0.5) * w;
  const ay = (aim && aim.y != null ? aim.y : 0.78) * h;
  const radius = Math.max(expected * 3.2, Math.min(w, h) * 0.16);
  const contrastMin = Math.max(BALL_CONTRAST_MIN, BALL_CONTRAST_NOISE * (noise || (stats && stats.noise) || 0));
  const minD = expected * BALL_DIAM_MIN;
  const maxD = expected * BALL_DIAM_MAX;
  const local = [];
  const x0 = Math.max(0, Math.floor(ax - radius)), x1 = Math.min(w - 1, Math.ceil(ax + radius));
  const y0 = Math.max(0, Math.floor(ay - radius)), y1 = Math.min(h - 1, Math.ceil(ay + radius));
  const sample = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) sample.push(gray[y * w + x]);
  sample.sort((a, b) => a - b);
  const median = percentile(sample, 0.5);
  const cut = median + Math.max(12, contrastMin * 0.65);
  const mask = new Uint8Array(w * h);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * w + x;
      if (gray[i] >= cut) mask[i] = 1;
    }
  }
  const blobs = labelBlobs(mask, w, h, gray, Math.max(3, Math.PI * (minD / 2) * (minD / 2) * 0.45), Math.PI * (maxD / 2) * (maxD / 2) * 1.8);
  let best = null;
  for (const b of blobs) {
    const diam = (b.w + b.h) / 2;
    if (diam < minD || diam > maxD) continue;
    if (b.aspect < BALL_ASPECT_MIN || b.aspect > BALL_ASPECT_MAX) continue;
    if (b.fill < BALL_FILL_MIN) continue;
    const distAim = Math.hypot(b.cx - ax, b.cy - ay);
    if (distAim > radius) continue;
    const inner = diskMean(gray, w, h, b.cx, b.cy, diam * 0.38);
    const ring = ringMean(gray, w, h, b.cx, b.cy, diam * 0.62, diam * 1.15);
    const contrast = inner - ring;
    if (contrast < contrastMin) continue;
    const shape = 1 - Math.abs(1 - b.aspect) - Math.abs(diam - expected) / expected * 0.35;
    const score = shape * 2 + contrast / 40 - distAim / radius;
    const cand = { ...b, diam, contrast, score, expected };
    local.push(cand);
    if (!best || cand.score > best.score) best = cand;
  }
  return { ball: best, candidates: local, expected, contrastMin, aim: { x: ax, y: ay } };
}

export function sampleBall(gray, w, h, ball) {
  const r = Math.max(2, (ball.diam || ball.w) * 0.45);
  return {
    mean: diskMean(gray, w, h, ball.cx, ball.cy, r),
    ring: ringMean(gray, w, h, ball.cx, ball.cy, r * 1.2, r * 2.1),
    cx: ball.cx,
    cy: ball.cy,
    diam: ball.diam || (ball.w + ball.h) / 2
  };
}

// Compara la zona exacta de la bola fijada. No vuelve a buscar manchas.
export function ballPresent(gray, w, h, sample, { noise = 0 } = {}) {
  if (!sample) return { present: false, contrast: 0, covered: false };
  const r = Math.max(2, sample.diam * 0.45);
  const mean = diskMean(gray, w, h, sample.cx, sample.cy, r);
  const ring = ringMean(gray, w, h, sample.cx, sample.cy, r * 1.2, r * 2.1);
  const contrast = mean - ring;
  const need = Math.max(BALL_CONTRAST_MIN * 0.7, BALL_CONTRAST_NOISE * noise * 0.7);
  const drop = sample.mean - mean;
  const covered = mean < sample.ring - 10 && contrast < need;
  const present = contrast >= need && drop < Math.max(28, sample.contrast ? sample.contrast * 0.7 : 28);
  return { present, contrast, covered, mean, ring };
}

export function brighterBlobs(gray, ref, w, h, { minDelta = 18, minArea = 3, maxArea = 0 } = {}) {
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) mask[i] = gray[i] - ref[i] >= minDelta ? 1 : 0;
  return labelBlobs(mask, w, h, gray, minArea, maxArea);
}

const MS_TO_MPH = 2.237;

// Sigue la bola tras el impacto. points: [{x,y,t,diam,major,minor,angle}]
export function trackDeparture({ points, origin, tLastBall, tFirstGone, pxPerMeter, fps = 30 }) {
  const out = { launch: null, ballMph: null, used: 0, reason: null };
  if (!origin || !points || !points.length) return out;
  const cleaned = [];
  for (const p of points) {
    const dx = p.x - origin.x, dy = origin.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist < Math.max(2, origin.diam * 0.35)) continue;
    cleaned.push({ ...p, dx, dy, dist });
  }
  if (!cleaned.length) return out;
  cleaned.sort((a, b) => a.t - b.t);

  const acceptShape = (p) => {
    const diam = origin.diam;
    if (p.minor && Math.abs(p.minor - diam) > diam * 0.85 && p.minor < diam * 0.45) return false;
    if (p.major && p.minor && p.major > p.minor * 1.35) {
      const dir = Math.atan2(p.dy, p.dx);
      let dAng = Math.abs(p.angle - dir);
      while (dAng > Math.PI) dAng -= Math.PI;
      dAng = Math.min(dAng, Math.PI - dAng);
      if (dAng > 0.7) return false;
    }
    return true;
  };
  const good = cleaned.filter(acceptShape);
  if (!good.length) return out;

  if (good.length === 1) {
    const p = good[0];
    const launch = Math.atan2(p.dy, Math.abs(p.dx) < 1e-6 ? 1e-6 : Math.abs(p.dx)) * 180 / Math.PI;
    if (launch >= 0 && launch <= 60) out.launch = launch;
    out.used = 1;
    return out;
  }

  const a = good[0], b = good[good.length - 1];
  let receding = true;
  for (let i = 1; i < good.length; i++) if (good[i].dist + 0.8 < good[i - 1].dist) receding = false;
  if (!receding) { out.reason = 'path'; return out; }

  const vx = b.x - a.x, vy = b.y - a.y;
  const span = Math.hypot(vx, vy) || 1;
  let maxOff = 0;
  for (const p of good) {
    const t = ((p.x - a.x) * vx + (p.y - a.y) * vy) / (span * span);
    const px = a.x + t * vx, py = a.y + t * vy;
    maxOff = Math.max(maxOff, Math.hypot(p.x - px, p.y - py));
  }
  if (maxOff > Math.max(3, origin.diam * 0.7)) { out.reason = 'path'; return out; }

  // La recta debe pasar cerca del origen de la bola.
  const t0 = ((origin.x - a.x) * vx + (origin.y - a.y) * vy) / (span * span);
  const qx = a.x + t0 * vx, qy = a.y + t0 * vy;
  if (Math.hypot(origin.x - qx, origin.y - qy) > Math.max(4, origin.diam * 1.1)) {
    out.reason = 'path';
    return out;
  }

  const dt = Math.max(1 / 240, b.t - a.t);
  const distM = Math.hypot(b.x - a.x, b.y - a.y) / Math.max(1, pxPerMeter);
  const mph = distM / dt * MS_TO_MPH;
  const launch = Math.atan2(a.y - b.y, Math.abs(b.x - a.x) < 1e-6 ? 1e-6 : Math.abs(b.x - a.x)) * 180 / Math.PI;
  if (launch >= 0 && launch <= 60) out.launch = launch;

  // Instantes de impacto extrapolado.
  const speedPx = Math.hypot(b.x - a.x, b.y - a.y) / dt;
  const back = Math.hypot(a.x - origin.x, a.y - origin.y) / Math.max(1, speedPx);
  const tImpact = a.t - back;
  const half = 0.5 / Math.max(1, fps);
  if (tLastBall != null && tFirstGone != null) {
    if (tImpact < tLastBall - half || tImpact > tFirstGone + half) {
      out.reason = 'impact-time';
      out.used = good.length;
      return out;
    }
  }
  if (mph > 20 && mph < 220) out.ballMph = mph;
  out.used = good.length;
  return out;
}

export function changedFraction(gray, prev, w, h, threshold) {
  let n = 0;
  for (let i = 0; i < gray.length; i++) if (Math.abs(gray[i] - prev[i]) > threshold) n++;
  return n / gray.length;
}
