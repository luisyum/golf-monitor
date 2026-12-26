// Genera cuadros de píxeles sintéticos para las pruebas del detector.
// No es un archivo de pruebas: se importa desde geometry/vision/detector.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function blank({ w, h, bg = 78, noise = 3, seed = 1 }) {
  const gray = new Uint8Array(w * h);
  const rnd = mulberry32(seed);
  for (let i = 0; i < gray.length; i++) {
    const n = noise ? (rnd() - 0.5) * 2 * noise : 0;
    gray[i] = Math.max(0, Math.min(255, Math.round(bg + n)));
  }
  return gray;
}

export function clone(gray) { return new Uint8Array(gray); }

export function drawDisk(gray, w, h, cx, cy, r, value) {
  const x0 = Math.max(0, Math.floor(cx - r - 1)), x1 = Math.min(w - 1, Math.ceil(cx + r + 1));
  const y0 = Math.max(0, Math.floor(cy - r - 1)), y1 = Math.min(h - 1, Math.ceil(cy + r + 1));
  const rr = r * r;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = (x + 0.5 - cx) * (x + 0.5 - cx) + (y + 0.5 - cy) * (y + 0.5 - cy);
      if (d <= rr) gray[y * w + x] = value;
    }
  }
}

export function drawEllipse(gray, w, h, cx, cy, rx, ry, angle, value) {
  const rad = Math.max(rx, ry) + 2;
  const x0 = Math.max(0, Math.floor(cx - rad)), x1 = Math.min(w - 1, Math.ceil(cx + rad));
  const y0 = Math.max(0, Math.floor(cy - rad)), y1 = Math.min(h - 1, Math.ceil(cy + rad));
  const c = Math.cos(angle), s = Math.sin(angle);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const u = dx * c + dy * s, v = -dx * s + dy * c;
      if ((u * u) / (rx * rx) + (v * v) / (ry * ry) <= 1) gray[y * w + x] = value;
    }
  }
}

export function drawRect(gray, w, h, x, y, bw, bh, value) {
  const x0 = Math.max(0, Math.floor(x)), x1 = Math.min(w, Math.ceil(x + bw));
  const y0 = Math.max(0, Math.floor(y)), y1 = Math.min(h, Math.ceil(y + bh));
  for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) gray[yy * w + xx] = value;
}

export function addNoise(gray, noise, seed) {
  const rnd = mulberry32(seed);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = Math.max(0, Math.min(255, Math.round(gray[i] + (rnd() - 0.5) * 2 * noise)));
  }
  return gray;
}

// Escena de práctica: césped, bola y, si se pide, palo, cuerpo o distractores.
export function scene({
  w = 320, h = 240, bg = 78, noise = 3, seed = 1,
  ball = null, club = null, body = null, extras = []
} = {}) {
  const gray = blank({ w, h, bg, noise, seed });
  if (body) drawRect(gray, w, h, body.x, body.y, body.w, body.h, body.v ?? 190);
  if (club) drawEllipse(gray, w, h, club.x, club.y, club.rx, club.ry, club.angle || 0, club.v ?? 210);
  if (ball) drawDisk(gray, w, h, ball.x, ball.y, ball.r, ball.v ?? 230);
  for (const extra of extras) {
    if (extra.kind === 'rect') drawRect(gray, w, h, extra.x, extra.y, extra.w, extra.h, extra.v);
    else if (extra.kind === 'ellipse') drawEllipse(gray, w, h, extra.x, extra.y, extra.rx, extra.ry, extra.angle || 0, extra.v);
    else drawDisk(gray, w, h, extra.x, extra.y, extra.r, extra.v);
  }
  return gray;
}

const MPH_TO_MS = 0.44704;

// Secuencia: bola quieta, swing, impacto y vuelo. Coordenadas en píxeles de análisis.
export function shotSequence({
  w = 320, h = 240, fps = 60, dist = 2, pxPerMeter,
  ballMph = 70, launch = 14, smash = 1.33,
  still = 0.9, swing = 0.55, after = 0.4,
  portrait = false, aim = { x: 0.5, y: 0.78 },
  ball = true, leave = true, practice = false, remove = false,
  noise = 3, bg = 78, ballV = 232, seed = 7,
  extrasAt = null, clubTravel = 1
} = {}) {
  if (portrait) { const t = w; w = h; h = t; }
  const ppm = pxPerMeter || (Math.max(w, h) / (2 * dist * Math.tan(32 * Math.PI / 180)));
  const r = Math.max(4.5, 0.04267 * ppm / 2);
  const ax = aim.x * w, ay = aim.y * h;
  const dt = 1 / fps;
  const frames = [];
  const tImpact = still + swing;
  const speed = ballMph * MPH_TO_MS;
  const vx = Math.cos(launch * Math.PI / 180) * speed * ppm;
  const vy = -Math.sin(launch * Math.PI / 180) * speed * ppm;
  const total = tImpact + after;
  for (let t = 0, i = 0; t <= total + 1e-9; t += dt, i++) {
    const extras = extrasAt ? extrasAt(t, i) : [];
    let club = null;
    if (!remove && t >= still && t <= tImpact + 0.04) {
      const u = (t - still) / swing;
      const back = u < 0.62;
      const phase = back ? u / 0.62 : (u - 0.62) / 0.38;
      const cx = back ? ax - 18 - phase * 36 * clubTravel : ax - 54 * clubTravel + phase * 70 * clubTravel;
      const cy = back ? ay - 8 - phase * 50 * clubTravel : ay - 58 * clubTravel + phase * 52 * clubTravel;
      club = { x: cx, y: cy, rx: 28, ry: 7, angle: back ? -0.6 : 0.5, v: 200 };
    }
    let ballNow = null;
    if (ball) {
      if (remove && t >= still + 0.15) ballNow = null;
      else if (practice || !leave || t < tImpact) ballNow = { x: ax, y: ay, r, v: ballV };
      else {
        const fly = t - tImpact;
        ballNow = { x: ax + vx * fly, y: ay + vy * fly, r, v: ballV };
        if (ballNow.x < -r || ballNow.x > w + r || ballNow.y < -r || ballNow.y > h + r) ballNow = null;
      }
    }
    const hand = remove && t >= still && t < still + 0.28
      ? { kind: 'ellipse', x: ax + 4, y: ay - 2, rx: r * 2.4, ry: r * 2.1, v: 48 }
      : null;
    frames.push({
      t,
      w, h,
      gray: scene({ w, h, bg, noise, seed: seed + i, ball: ballNow, club, extras: hand ? [...extras, hand] : extras })
    });
  }
  return { frames, w, h, fps, ppm, r, ax, ay, tImpact, ballMph, launch };
}

export function stillBall({ w = 320, h = 240, fps = 30, seconds = 1.2, aim = { x: 0.5, y: 0.78 }, dist = 2 } = {}) {
  return shotSequence({ w, h, fps, dist, still: seconds, swing: 0.01, after: 0, leave: false, practice: true, aim });
}
