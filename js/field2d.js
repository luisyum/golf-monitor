// Dibujo plano del campo en perspectiva. Se usa mientras carga el campo 3D, o si no está disponible.
// getScene() devuelve { course, target, game, t }.
import { ringYards } from './games.js';
import { YD } from './units.js';

const INK = '#f7f3ea';
const GOLD = '#d7c39a';
const FLAG = '#c9463e';
const FONT = '-apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", sans-serif';
const HORIZON = 0.36;
const CAM = { side: 3.2, up: 4.6, back: 14 };
const FLIGHT_MS = 1700;
const ROLL_MS = 500;

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Ajusta un lienzo a su tamaño en pantalla con la densidad real de píxeles (hasta `most`).
// Devuelve null si está oculto.
export function fitCanvas(cv, ctx, most = 3) {
  const w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return null;
  const dpr = Math.min(devicePixelRatio || 1, most);
  const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { w, h, dpr };
}

// Etiqueta corta sobre fondo oscuro, siempre dentro del lienzo.
export function pill(ctx, str, x, y, W) {
  ctx.font = '600 11.5px ' + FONT;
  const w = ctx.measureText(str).width + 14;
  const cx = Math.min(W - w / 2 - 6, Math.max(w / 2 + 6, x));
  ctx.fillStyle = 'rgba(14, 32, 24, 0.88)';
  ctx.fillRect(cx - w / 2, y - 10, w, 20);
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, cx, y + 0.5);
}

export function createField2d(cv, U, getScene) {
  const ctx = cv.getContext('2d');
  const base = document.createElement('canvas'); // el campo sin la bola: se pinta solo cuando cambia
  const bctx = base.getContext('2d');
  let g = ctx; // dónde se está dibujando
  let W = 0, H = 0, dpr = 1;
  let baseKey = '';
  let anim = 0;
  let flight = null; // { shot, air, roll }: último vuelo y cuánto se ve, de 0 a 1
  let covered = false;

  function proj(d, up, side) {
    const depth = Math.max(1.5, d + CAM.back);
    return [
      W / 2 + (side - CAM.side) / depth * W * 0.78,
      H * HORIZON + (CAM.up - up) / depth * H * (1 - HORIZON) * 2.57,
      W * 0.78 / depth
    ];
  }
  function quad(a, b, half, fill) {
    const p = [proj(a, 0, -half), proj(a, 0, half), proj(b, 0, half), proj(b, 0, -half)];
    g.fillStyle = fill;
    g.beginPath();
    p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.fill();
  }
  function oval(d, side, radius, fill, stroke) {
    const [x, y, f] = proj(d, 0, side);
    const rx = Math.max(3, radius * f);
    g.beginPath();
    g.ellipse(x, y, rx, Math.max(1.2, rx * 0.3), 0, 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); }
  }
  function gradient(y0, y1, a, b) {
    const fill = g.createLinearGradient(0, y0, 0, y1);
    fill.addColorStop(0, a);
    fill.addColorStop(1, b);
    return fill;
  }

  function sky(c) {
    const hz = H * HORIZON;
    g.fillStyle = gradient(0, hz, c.sky[0], c.sky[1]);
    g.fillRect(0, 0, W, hz + 1);
    if (c.night) {
      g.strokeStyle = 'rgba(215, 195, 154, 0.12)';
      g.lineWidth = 1;
      g.beginPath();
      for (let i = 1; i < 5; i++) { g.moveTo(0, hz * i / 5); g.lineTo(W, hz * i / 5); }
      g.stroke();
      return;
    }
    // Dos líneas de cerros: la lejana, más clara, da profundidad.
    for (const [tall, wave, fill] of [[0.2, 0.9, 'rgba(92, 132, 112, 0.55)'], [0.11, 1.7, 'rgba(43, 90, 61, 0.85)']]) {
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(0, hz + 1);
      for (let i = 0; i <= 32; i++) {
        g.lineTo(W * i / 32, hz - hz * tall * (0.6 + 0.4 * Math.sin(i * 0.42 * wave + tall * 30)));
      }
      g.lineTo(W, hz + 1);
      g.fill();
    }
  }

  function ground(c) {
    const hz = H * HORIZON;
    const chip = c.id === 'chip';
    g.fillStyle = gradient(hz, H, c.night ? '#0f2f1d' : '#3a7a45', c.night ? '#123822' : '#24602f');
    g.fillRect(0, hz, W, H - hz);
    const band = chip ? 5 : 14;
    const far = chip ? 90 : 330;
    for (let d = far - band, i = Math.round(far / band); d >= -12; d -= band, i--) quad(d, d + band, chip ? 13 : 22, c.grass[Math.abs(i) % 2]);
    if (c.water) {
      const y0 = proj(c.water[1], 0, 0)[1], y1 = proj(c.water[0], 0, 0)[1];
      g.fillStyle = gradient(y0, y1, '#4d93b4', '#195c84');
      g.fillRect(0, y0, W, y1 - y0);
      g.strokeStyle = 'rgba(247, 243, 234, 0.2)';
      g.lineWidth = 1;
      g.beginPath();
      for (let d = c.water[0] + 6, i = 0; d < c.water[1]; d += 9, i++) {
        const y = proj(d, 0, 0)[1];
        for (let x = (i * 47) % 60; x < W; x += 74) { g.moveTo(x, y); g.lineTo(x + 26, y); }
      }
      g.stroke();
    }
    if (c.bunker) {
      oval(c.bunker[0], c.bunker[1], c.bunker[2] * 1.12, '#b59d6d');
      oval(c.bunker[0] - 0.25, c.bunker[1], c.bunker[2], '#e3d3a8');
    }
  }

  function trees(c) {
    const chip = c.id === 'chip';
    for (const [k, d] of [220, 190, 165, 140, 118, 96, 78, 60, 44].entries()) {
      for (const side of [-1, 1]) {
        const at = side * ((chip ? 18 : 29) + (k * 5 + (side > 0 ? 2 : 0)) % 7);
        const [x, y, f] = proj(d, 0, at);
        const h = f * (7 + (k * 3 + side) % 3);
        g.fillStyle = 'rgba(0, 0, 0, 0.18)';
        g.beginPath();
        g.ellipse(x + h * 0.22, y, h * 0.42, h * 0.07, 0, 0, Math.PI * 2);
        g.fill();
        for (const [edge, fill] of [[-1, '#1f5a33'], [1, '#143b22']]) { // lado con sol y lado en sombra
          g.fillStyle = fill;
          g.beginPath();
          g.moveTo(x, y - h);
          g.lineTo(x + edge * h * 0.3, y - h * 0.12);
          g.lineTo(x, y - h * 0.12);
          g.fill();
        }
      }
    }
  }

  function distances(c) {
    const marks = c.id === 'chip' ? [10, 20, 30, 40] : [50, 100, 150, 200, 250, 300];
    const half = c.id === 'chip' ? 12.5 : 21;
    let last = H + 40;
    for (const mark of marks) {
      const d = mark / U.L(1);
      const [x0, y] = proj(d, 0, -half);
      const [x1] = proj(d, 0, half);
      g.strokeStyle = 'rgba(247, 243, 234, 0.3)';
      g.lineWidth = 1;
      g.setLineDash([4, 4]);
      g.beginPath();
      g.moveTo(x0, y);
      g.lineTo(x1, y);
      g.stroke();
      g.setLineDash([]);
      if (last - y < 13) continue;
      last = y;
      g.font = '600 11px ' + FONT;
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      const str = mark + ' ' + U.u();
      const x = Math.min(W - 46, x1 + 6);
      g.fillStyle = 'rgba(13, 30, 22, 0.55)';
      g.fillText(str, x + 1, y + 1);
      g.fillStyle = INK;
      g.fillText(str, x, y);
    }
  }

  function pins(c, target, game) {
    for (const [d, side] of target ? [target] : [...c.targets].reverse()) {
      const [x, y, f] = proj(d, 0, side);
      const radius = target ? (c.id === 'chip' ? 5.5 : 9.5) : c.id === 'chip' ? 4 : 6.8;
      oval(d, side, radius * 1.15, '#4aa255');
      oval(d, side, radius, '#7ccb7f');
      if (target) ringYards(game).forEach((r, i, all) => oval(d, side, r * YD, null, i === all.length - 1 ? FLAG : 'rgba(247, 243, 234, 0.8)'));
      const h = Math.max(13, Math.min(34, f * 5));
      g.strokeStyle = INK;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, y - h);
      g.stroke();
      g.fillStyle = FLAG;
      g.beginPath();
      g.moveTo(x, y - h);
      g.lineTo(x + h * 0.5, y - h * 0.84);
      g.lineTo(x, y - h * 0.64);
      g.fill();
    }
  }

  // Un solo trazo por los puntos dados, con un borde oscuro que lo separa del pasto.
  function stroke(points, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }
  function disc(x, y, r, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cuánto se baja un vuelo muy alto para que quepa bajo los controles del escenario.
  function lift(pts) {
    const room = H * HORIZON - Math.min(74, H * 0.25);
    return pts.reduce((k, [d, up]) => {
      const depth = Math.max(1.5, d + CAM.back);
      return up > 0 ? Math.min(k, (room * depth / (H * (1 - HORIZON) * 2.57) + CAM.up) / up) : k;
    }, 1);
  }

  function drawFlight({ shot, air, roll }) {
    const { pts } = shot;
    const k = lift(pts);
    const inAir = (p) => proj(p[0], p[1] * k, p[2]);
    const end = air * (pts.length - 1);
    const seen = [[0, 0, 0], ...pts.slice(0, Math.floor(end) + 1)];
    const next = pts[Math.ceil(end)];
    if (next) seen.push(pts[Math.floor(end)].map((v, i) => v + (next[i] - v) * (end % 1))); // entre dos puntos, sin saltos
    const path = seen.map(inAir);
    stroke(seen.map((p) => proj(p[0], 0, p[2])), 'rgba(0, 0, 0, 0.34)', 2.4);
    stroke(path, 'rgba(13, 30, 22, 0.62)', 5);
    stroke(path, INK, 2.6);

    const top = seen.reduce((a, b) => (b[1] > a[1] ? b : a));
    if (air > 0.7 && shot.apex > 1) {
      const a = inAir(top), below = proj(top[0], 0, top[2]);
      ctx.setLineDash([3, 3]);
      stroke([a, below], GOLD, 1);
      ctx.setLineDash([]);
      disc(a[0], a[1], 3, GOLD);
      pill(ctx, getScene().t.apexWord + ' ' + U.F(shot.apex), a[0] + (a[0] > W * 0.55 ? -64 : 64), Math.max(64, a[1]), W); // al lado, para no tapar la bandera
    }
    if (air < 1) {
      const [x, y] = path[path.length - 1];
      const s = proj(seen[seen.length - 1][0], 0, seen[seen.length - 1][2]);
      disc(s[0], s[1], 3, 'rgba(0, 0, 0, 0.35)');
      disc(x, y, 7, 'rgba(215, 195, 154, 0.35)');
      disc(x, y, 4, INK);
      return;
    }
    const land = proj(shot.land[0], 0, shot.land[1]);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(land[0], land[1], 8, 3.4, 0, 0, Math.PI * 2);
    ctx.stroke();
    const rest = proj(shot.land[0] + shot.roll * roll, 0, shot.land[1] + (shot.side - shot.land[1]) * roll);
    if (shot.roll > 0.5) {
      ctx.setLineDash([3, 3]);
      stroke([land, rest], GOLD, 1.8);
      ctx.setLineDash([]);
    }
    disc(rest[0], rest[1], 4, INK);
  }

  function paintBase({ course: c, target, game }) {
    const key = [c.id, target, game, U.u(), W, H, dpr].join('|');
    if (key === baseKey) return;
    baseKey = key;
    base.width = cv.width;
    base.height = cv.height;
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    g = bctx;
    sky(c);
    ground(c);
    if (c.trees) trees(c);
    distances(c);
    pins(c, target, game);
    const [x, y] = proj(0, 0, 0);
    g.fillStyle = 'rgba(247, 243, 234, 0.3)';
    g.beginPath();
    g.ellipse(x, y, 17, 4, 0, 0, Math.PI * 2);
    g.fill();
    g = ctx;
  }

  function draw() {
    if (!W || !H || covered) return;
    paintBase(getScene());
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (flight) drawFlight(flight);
    else {
      const [x, y] = proj(0, 0, 0);
      disc(x, y, 4, INK);
    }
  }

  // Mide el lienzo una sola vez por cambio de tamaño, no en cada dibujo.
  function resize() {
    const size = fitCanvas(cv, ctx, 2); // se repinta entero en cada cuadro del vuelo
    if (!size) return;
    W = size.w; H = size.h; dpr = size.dpr;
    draw();
  }

  // done() se llama una vez, cuando la bola se detiene.
  function play(shot, done) {
    cancelAnimationFrame(anim);
    if (reducedMotion()) {
      flight = { shot, air: 1, roll: 1 };
      draw();
      done();
      return;
    }
    const start = performance.now();
    flight = { shot, air: 0, roll: 0 };
    const step = (now) => {
      const ms = Math.max(0, now - start);
      flight.air = Math.min(1, ms / FLIGHT_MS);
      const r = Math.min(1, Math.max(0, ms - FLIGHT_MS) / ROLL_MS);
      flight.roll = 1 - (1 - r) ** 3;
      draw();
      if (r < 1) anim = requestAnimationFrame(step);
      else done();
    };
    step(start);
  }

  return {
    draw,
    resize,
    play,
    // Muestra un vuelo ya terminado, o ninguno.
    rest(shot) {
      cancelAnimationFrame(anim);
      flight = shot && { shot, air: 1, roll: 1 };
      draw();
    },
    // Tapado por Perfil o Mapa: la animación sigue su curso, pero no se pinta.
    cover(on) { covered = on; draw(); },
    show() { cv.style.visibility = 'visible'; resize(); }
  };
}
