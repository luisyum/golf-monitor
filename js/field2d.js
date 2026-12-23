// Dibujo plano del campo. Se usa mientras carga el campo 3D, o si no está disponible.
// getScene() devuelve { course, target }.
const HORIZON = 0.38;
const EYE = 2.2;

export function createField2d(cv, U, getScene) {
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, ratio = 0;
  let anim = 0;
  let trail = null; // { pts, n }: último vuelo y cuántos puntos se ven

  function proj(x, y, z) {
    const f = H * 1.1 / (x + 6);
    return [W / 2 + z * f, H * HORIZON + (EYE - y) * f * 0.55, f];
  }
  function tree(px, py, s, night) {
    ctx.fillStyle = night ? '#0d2a1a' : '#3b2a1a';
    ctx.fillRect(px - s * 0.06, py - s * 0.35, s * 0.12, s * 0.35);
    ctx.fillStyle = night ? '#1d4a2c' : '#2f7a35';
    ctx.beginPath();
    ctx.ellipse(px, py - s * 0.62, s * 0.32, s * 0.42, 0, 0, 7);
    ctx.fill();
  }
  function flag(x, z) {
    const [px, py, f] = proj(x, 0, z);
    const h = Math.max(10, f * 2.2);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = Math.max(1, f * 0.04);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px, py - h);
    ctx.stroke();
    ctx.fillStyle = '#8f2d28';
    ctx.beginPath();
    ctx.moveTo(px, py - h);
    ctx.lineTo(px + h * 0.45, py - h * 0.83);
    ctx.lineTo(px, py - h * 0.66);
    ctx.fill();
  }
  function ellipse(x, z, rad, fill) {
    const [px, py, f] = proj(x, 0, z);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(px, py, Math.abs(rad * f), Math.abs(rad * f * 0.22), 0, 0, 7);
    ctx.fill();
  }

  function backdrop(c) {
    const hz = H * HORIZON;
    const g = ctx.createLinearGradient(0, 0, 0, hz);
    g.addColorStop(0, c.sky[0]);
    g.addColorStop(1, c.sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, hz + 1);
    ctx.fillStyle = c.night ? '#0f2a22' : '#5c9c6a';
    ctx.beginPath();
    ctx.moveTo(0, hz);
    for (let i = 0; i <= 20; i++) ctx.lineTo(W * i / 20, hz - 12 - 14 * Math.sin(i * 1.3));
    ctx.lineTo(W, hz);
    ctx.fill();
    for (let d = 0; d < 320; d += 10) {
      const y0 = proj(d, 0, 0)[1], y1 = proj(d + 10, 0, 0)[1];
      ctx.fillStyle = c.grass[(d / 10) % 2];
      ctx.fillRect(0, y1, W, y0 - y1 + 1);
    }
    const near = proj(0, 0, 0)[1];
    ctx.fillStyle = c.grass[0];
    ctx.fillRect(0, near, W, H - near);
    if (c.water) {
      const y0 = proj(c.water[0], 0, 0)[1], y1 = proj(c.water[1], 0, 0)[1];
      ctx.fillStyle = '#1d5f96';
      ctx.fillRect(0, y1, W, y0 - y1);
    }
  }

  function objects(c, target) {
    ctx.fillStyle = '#f7f3ea';
    ctx.font = '600 13px Liberation Sans, Arial, sans-serif';
    ctx.textAlign = 'center';
    for (let d = 50; d <= 300; d += 50) {
      const [px, py] = proj(d, 0, -24);
      ctx.fillText(U.F(d, 0), px, py);
    }
    if (c.trees) {
      for (let i = 0; i < 10; i++) {
        for (const z of [-30, 32]) {
          const [px, py, f] = proj(40 + i * 26, 0, z);
          tree(px, py, f * 6, c.night);
        }
      }
    }
    if (c.bunker) ellipse(c.bunker[0], c.bunker[1], c.bunker[2], '#e8d39a');
    for (const [d, z] of target ? [target] : c.targets) {
      ellipse(d, z, 8, '#8fbf78');
      flag(d, z);
    }
    const [tx, ty] = proj(0, 0, 0);
    ctx.fillStyle = '#d9c49a';
    ctx.fillRect(tx - 50, ty - 3, 100, 6);
  }

  function flightLine({ pts, n }) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#8f2d28';
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const [px, py] = proj(pts[i][0], pts[i][1], pts[i][2]);
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.stroke();
  }

  function draw() {
    if (!W || !H) return;
    const { course, target } = getScene();
    backdrop(course);
    objects(course, target);
    if (trail) flightLine(trail);
  }

  // Mide el lienzo una sola vez por cambio de tamaño, no en cada dibujo.
  function resize() {
    W = cv.clientWidth;
    H = cv.clientHeight;
    if (!W || !H) return;
    const d = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(W * d), h = Math.round(H * d);
    if (cv.width !== w || cv.height !== h || ratio !== d) {
      ratio = d;
      cv.width = w;
      cv.height = h;
      ctx.setTransform(d, 0, 0, d, 0, 0);
    }
    draw();
  }

  function play(pts, done) {
    cancelAnimationFrame(anim);
    trail = { pts, n: pts.length };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      draw();
      done();
      return;
    }
    let i = 0;
    const step = () => {
      i += Math.max(1, pts.length / 90);
      trail.n = Math.min(pts.length, Math.floor(i));
      draw();
      if (trail.n < pts.length) anim = requestAnimationFrame(step);
      else done();
    };
    step();
  }

  return { draw, resize, play, show() { cv.style.visibility = 'visible'; resize(); } };
}
