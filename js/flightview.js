// Perfil (elevación lateral) y Mapa (vista superior con la dispersión), como en la app de iOS.
// getScene() devuelve { mode, course, target, game, shot, hist, current, t }. Tocar el dibujo muestra el valor de ese punto.
import { mapScale, profileScale, nearest, TREND_MAX } from './charts.js';
import { ringYards } from './games.js';
import { fitCanvas, pill, reducedMotion } from './field2d.js';
import { YD } from './units.js';
import { sideText } from './markup.js';

const INK = '#f7f3ea';
const GOLD = '#d7c39a';
const FLAG = '#c9463e';
const ink = (a) => `rgba(247, 243, 234, ${a})`;
const gold = (a) => `rgba(215, 195, 154, ${a})`;
const FONT = '-apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", sans-serif';
const PLAY_MS = 1050;

export function createFlightView(cv, U, getScene) {
  const ctx = cv.getContext('2d');
  let W = 0, H = 0;
  let progress = 1;
  let anim = 0;
  let probe = null; // dónde está el dedo
  let hits = []; // golpes del mapa que se pueden tocar
  let fade = 0;

  const label = (str, x, y, align, color = ink(0.8)) => {
    ctx.font = '500 11px ' + FONT;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  };
  function path(points, color, width, dash = []) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.setLineDash(dash);
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function oval(x, y, rx, ry, fill, stroke, width = 1) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }
  const visible = (shot) => shot.pts.slice(0, Math.max(2, Math.ceil(shot.pts.length * progress)));

  function drawProfile({ shot, target, course, t }) {
    const box = { l: 40, r: W - 20, t: 62, b: H - 30 };
    const { x: ax, y: ay } = profileScale({ shot, target, course }, U);
    const px = (u) => box.l + u / ax.max * (box.r - box.l);
    const py = (u) => box.b - u / ay.max * (box.b - box.t);
    const at = (d, up) => [px(U.L(d)), py(U.L(up))];

    for (const v of ay.ticks) {
      path([[box.l, py(v)], [box.r, py(v)]], v ? ink(0.12) : gold(0.7), v ? 1 : 1.4);
      if (v) label(String(v), box.l - 8, py(v), 'right', gold(0.95));
    }
    for (const v of ax.ticks) {
      path([[px(v), box.t], [px(v), box.b]], ink(0.1), 1);
      label(v === ax.max ? v + ' ' + U.u() : String(v), Math.min(px(v), W - 22), H - 14, 'center');
    }
    if (target) {
      const [x, y] = at(target[0], 0);
      path([[x, y], [x, y - 28]], INK, 1.5);
      ctx.fillStyle = FLAG;
      ctx.beginPath();
      ctx.moveTo(x, y - 28); ctx.lineTo(x + 13, y - 22.5); ctx.lineTo(x, y - 17);
      ctx.fill();
    }
    if (!shot) {
      label(t.profileEmpty, (box.l + box.r) / 2, (box.t + box.b) / 2, 'center', gold(0.95));
      return;
    }

    // La distancia es sobre el suelo, así el perfil es fiel también con desvío.
    const seen = visible(shot);
    const curve = [at(0, 0), ...seen.map((p) => at(p[0], p[1]))];
    const last = curve[curve.length - 1];
    const area = ctx.createLinearGradient(0, box.t, 0, box.b);
    area.addColorStop(0, gold(0.3));
    area.addColorStop(1, gold(0.02));
    ctx.fillStyle = area;
    ctx.beginPath();
    curve.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineTo(last[0], box.b);
    ctx.fill();
    path(curve, INK, 2.6);

    const top = seen.reduce((a, b) => (b[1] > a[1] ? b : a));
    if (progress > 0.65) {
      const [x, y] = at(top[0], top[1]);
      path([[x, y], [x, box.b]], gold(0.7), 1, [3, 3]);
      oval(x, y, 3.2, 3.2, GOLD);
      if (!probe) pill(ctx, t.apexWord + ' ' + U.F(shot.apex), x, Math.max(box.t + 2, y - 16), W);
    }
    if (progress < 1) {
      oval(last[0], last[1], 4.2, 4.2, INK);
      return;
    }
    const carry = at(shot.carry, 0), total = at(shot.total, 0);
    if (shot.roll > 0.5) {
      path([carry, total], GOLD, 2.4, [3, 3]);
      oval(total[0], total[1], 3.6, 3.6, GOLD);
    }
    oval(carry[0], carry[1], 4.4, 4.4, INK);
    if (!probe) {
      pill(ctx, t.carry + ' ' + U.F(shot.carry), carry[0] + (carry[0] < W - 110 ? 58 : -58), box.b - 15, W);
      return;
    }
    const near = nearest(shot.pts.map((p) => ({ p, x: px(U.L(p[0])), y: py(U.L(p[1])) })), probe.x, probe.y, { byX: true });
    path([[near.x, box.t], [near.x, box.b]], GOLD, 1);
    oval(near.x, near.y, 5, 5, FLAG, INK, 1.6);
    pill(ctx, U.F(near.p[0]) + ' · ' + U.F(near.p[1]) + ' ' + t.heightWord, near.x, box.t - 2, W);
  }

  function drawMap({ shot, target, course, game, hist, current, t }) {
    const box = { t: 58, b: H - 34 };
    const { y: ay, half } = mapScale({ shot, target, course, hist }, U);
    const perY = (box.b - box.t) / ay.max; // píxeles por unidad
    const perX = Math.min(perY * U.L(1) * 2.4, W * 0.36 / half); // píxeles por metro hacia los lados: ampliado para leer el desvío
    const at = (d, side) => [W / 2 + side * perX, box.b - U.L(d) * perY];
    const far = ay.max / U.L(1);
    const fair = course.id === 'chip' ? 12 : 20;

    ctx.fillStyle = 'rgba(30, 75, 53, 0.8)';
    const [fx, fy] = at(far, -fair);
    ctx.fillRect(fx, fy, fair * 2 * perX, box.b - fy);
    ctx.strokeStyle = gold(0.28);
    ctx.lineWidth = 1;
    ctx.strokeRect(fx, fy, fair * 2 * perX, box.b - fy);
    if (course.water) {
      const [, y0] = at(Math.min(far, course.water[1]), 0), [, y1] = at(course.water[0], 0);
      ctx.fillStyle = 'rgba(28, 98, 140, 0.75)';
      ctx.fillRect(14, y0, W - 64, y1 - y0);
    }
    if (course.bunker) {
      const [x, y] = at(course.bunker[0], course.bunker[1]);
      const r = Math.max(5, course.bunker[2] * perX);
      oval(x, y, r, r * 0.7, 'rgba(217, 198, 152, 0.9)');
    }
    for (const v of ay.ticks) {
      if (!v) continue;
      const y = box.b - v * perY;
      path([[14, y], [W - 50, y]], ink(0.16), 1);
      label(v + ' ' + U.u(), W - 8, y, 'right', gold(0.95));
    }
    path([at(0, 0), at(far, 0)], ink(0.26), 1, [4, 4]);

    for (const [d, side] of target ? [target] : course.targets) {
      const [x, y] = at(d, side);
      const r = Math.max(6, (target ? (course.id === 'chip' ? 5.5 : 10) : course.id === 'chip' ? 4 : 8) * perX);
      oval(x, y, r, r * 0.72, 'rgba(76, 166, 87, 0.8)');
      if (target) for (const ring of ringYards(game)) oval(x, y, Math.max(3, ring * YD * perX), Math.max(3, U.L(ring * YD) * perY), null, ink(0.5));
      oval(x, y, 2.8, 2.8, FLAG);
    }

    hits = hist.slice(0, TREND_MAX).map((r, i) => {
      const [x, y] = at(r.carry, r.sideKnown ? r.side : 0);
      return { x, y, r, i };
    });
    for (const h of hits) {
      if (h.i === current && shot) continue;
      oval(h.x, h.y, 3.4, 3.4, h.r.sideKnown ? gold(0.8) : null, gold(0.8), 1.2);
    }
    const tee = at(0, 0);
    oval(tee[0], tee[1], 3.6, 3.6, INK);

    if (shot) {
      const line = [tee, ...visible(shot).map((p) => at(p[0], p[2]))];
      path(line, 'rgba(13, 30, 22, 0.6)', 4.6);
      path(line, INK, 2.4);
      if (progress < 1) {
        const [x, y] = line[line.length - 1];
        oval(x, y, 4.2, 4.2, INK);
      } else {
        const carry = at(shot.carry, shot.land[1]), total = at(shot.total, shot.side);
        if (shot.roll > 0.5) {
          path([carry, total], GOLD, 1.8, [3, 3]);
          oval(total[0], total[1], 3.2, 3.2, GOLD);
        }
        oval(carry[0], carry[1], 4.8, 4.8, FLAG, INK, 1.5);
      }
    }
    const rec = hist[current];
    const count = t.shotCount(hits.length);
    const note = !rec ? t.mapEmpty : rec.sideKnown ? t.mapOffline(sideText(rec, U, t), count) : t.mapNoOffline(count);
    label(note, 14, H - 15, 'left', ink(0.88));

    const hit = probe && nearest(hits, probe.x, probe.y, { max: 32 });
    if (hit) {
      oval(hit.x, hit.y, 9, 9, null, INK, 1.6);
      const side = sideText(hit.r, U, t);
      pill(ctx, t.savedClub(hit.r.club) + ' · ' + U.F(hit.r.carry) + (side === '—' ? '' : ' · ' + side), hit.x, Math.max(box.t, hit.y - 22), W);
    }
  }

  function draw() {
    const scene = getScene();
    const size = scene.mode === 'field' ? null : fitCanvas(cv, ctx);
    if (!size) return;
    W = size.w; H = size.h;
    ctx.fillStyle = '#10241c';
    ctx.fillRect(0, 0, W, H);
    if (scene.mode === 'profile') drawProfile(scene);
    else drawMap(scene);
  }

  function play() {
    cancelAnimationFrame(anim);
    probe = null;
    if (reducedMotion() || getScene().mode === 'field') {
      progress = 1;
      draw();
      return;
    }
    const start = performance.now();
    const step = (now) => {
      const k = Math.min(1, Math.max(0, now - start) / PLAY_MS);
      progress = 1 - (1 - k) ** 2;
      draw();
      if (k < 1) anim = requestAnimationFrame(step);
    };
    step(start);
  }

  const touch = (e) => {
    clearTimeout(fade);
    const box = cv.getBoundingClientRect();
    probe = { x: e.clientX - box.left, y: e.clientY - box.top };
    if (progress === 1) draw();
  };
  cv.addEventListener('pointerdown', touch);
  cv.addEventListener('pointermove', touch);
  // Con el dedo, el valor se queda un momento después de levantarlo.
  cv.addEventListener('pointerleave', (e) => {
    clearTimeout(fade);
    fade = setTimeout(() => { if (probe) { probe = null; draw(); } }, e.pointerType === 'mouse' ? 0 : 3500);
  });

  return { draw, play };
}
