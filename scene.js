// Campo 3D. Es independiente de js/: se comunica solo por window.GMU (unidades), window.GM3D
// y los eventos "gm3d" (listo) y "gm3d-lost" (se perdió). Si falla, la app sigue con el dibujo plano.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

const stage = document.querySelector('.stage');

try {
  boot();
} catch (err) {
  console.warn('Campo 3D no disponible', err);
  const extra = stage && stage.querySelector('canvas:not(#range)');
  if (extra) extra.remove();
}

function boot() {
  if (!stage) throw new Error('sin escenario');
  const small = matchMedia('(max-width: 800px)').matches;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const flat = document.querySelector('#range');

  const R = new THREE.WebGLRenderer({
    antialias: !small,
    powerPreference: 'high-performance',
    alpha: false
  });
  R.toneMapping = THREE.ACESFilmicToneMapping;
  R.toneMappingExposure = 0.9;
  R.shadowMap.enabled = true;
  R.shadowMap.type = THREE.PCFSoftShadowMap;
  Object.assign(R.domElement.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    display: 'block'
  });
  R.domElement.setAttribute('aria-hidden', 'true');
  stage.insertBefore(R.domElement, stage.firstChild);

  const S = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(55, 1, 0.05, 2000);
  // distancia, altura y lado (como en la simulación) → ejes de three
  const P = (d, h, s) => new THREE.Vector3(s, h, -d);

  const sky = new Sky();
  sky.scale.setScalar(4000);
  S.add(sky);
  const su = sky.material.uniforms;
  su.turbidity.value = 4;
  su.rayleigh.value = 1.2;
  su.mieCoefficient.value = 0.004;
  su.mieDirectionalG.value = 0.8;

  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x2d5a27, 0.9);
  S.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2dd, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 512 : 1024);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 400 });
  S.add(sun, sun.target);

  /* ---------- Piezas ---------- */

  function tex(draw, w = 512, h = 512) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  }

  function grassTex(a, b) {
    return tex((g, w, h) => {
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? a : b;
        g.fillRect(0, i * h / 8, w, h / 8);
      }
      const im = g.getImageData(0, 0, w, h);
      for (let i = 0; i < im.data.length; i += 4) {
        const n = (Math.random() - 0.5) * 22;
        im.data[i] += n;
        im.data[i + 1] += n;
        im.data[i + 2] += n * 0.5;
      }
      g.putImageData(im, 0, 0);
    });
  }

  function labelMaterial(txt) {
    const map = tex((g, w, h) => {
      g.fillStyle = '#ffffffee';
      g.beginPath();
      if (g.roundRect) g.roundRect(8, 8, w - 16, h - 16, 28);
      else g.rect(8, 8, w - 16, h - 16);
      g.fill();
      g.fillStyle = '#163528';
      g.font = '700 110px Liberation Sans, Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(txt, w / 2, h / 2 + 6);
    }, 512, 256);
    return new THREE.SpriteMaterial({ map });
  }

  // Geometrías que se reutilizan en todas las reconstrucciones: no se liberan.
  const trunkG = new THREE.CylinderGeometry(0.25, 0.35, 3, 6);
  const crownG = new THREE.IcosahedronGeometry(2.4, 1);
  const poleG = new THREE.CylinderGeometry(0.04, 0.04, 3, 8);
  const clothG = new THREE.PlaneGeometry(1.1, 0.7, 10, 4).translate(0.55, 0, 0);
  const shared = new Set([trunkG, crownG, poleG, clothG]);

  function flag(d, s) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(poleG, new THREE.MeshStandardMaterial({ color: 0xffffff }));
    pole.position.y = 1.5;
    pole.castShadow = true;
    const cloth = new THREE.Mesh(clothG, new THREE.MeshStandardMaterial({ color: 0x8f2d28, side: 2 }));
    cloth.position.y = 2.6;
    g.add(pole, cloth);
    g.position.copy(P(d, 0, s));
    return g;
  }

  function disc(r, col, pos, sx = 1) {
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(r, 48),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 })
    );
    m.rotation.x = -Math.PI / 2;
    m.scale.x = sx;
    m.position.copy(pos);
    m.receiveShadow = true;
    return m;
  }

  // Vacía un grupo y libera su memoria de GPU.
  function empty(group) {
    group.traverse((o) => {
      if (o.isSprite) { // la geometría de los sprites es una sola para todo three
        o.material.map.dispose();
        o.material.dispose();
      } else if (o.isMesh) {
        if (!shared.has(o.geometry)) o.geometry.dispose();
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
        if (o.isInstancedMesh) o.dispose();
      } else if (o.isLight) o.dispose();
    });
    group.clear();
  }

  /* ---------- Mundo: cada parte se rehace solo cuando cambia ---------- */

  const world = new THREE.Group();
  const scenery = new THREE.Group(); // pasto, agua, árboles y luces: por campo
  const greens = new THREE.Group(); // greens y banderas: por objetivo
  const signs = new THREE.Group(); // letreros de distancia: por unidad
  world.add(scenery, greens, signs);
  S.add(world);

  const mat = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.04, 1.6),
    new THREE.MeshStandardMaterial({ color: 0x1f8a3a, roughness: 0.8 })
  );
  mat.position.y = 0.02;
  mat.receiveShadow = true;
  const bay = new THREE.Mesh(
    new THREE.BoxGeometry(14, 0.3, 4),
    new THREE.MeshStandardMaterial({ color: 0xd9c49a })
  );
  bay.position.set(0, -0.13, 1.5);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), new THREE.MeshBasicMaterial({ color: 0x1a1a1a }));
  screen.position.set(-22, 8, -40);
  screen.rotation.y = 0.45;
  screen.visible = false;
  const bezel = new THREE.Mesh(
    new THREE.BoxGeometry(16.8, 9.8, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x222222 })
  );
  bezel.position.set(0, 0, -0.25);
  screen.add(bezel);
  world.add(mat, bay, screen);

  const fx = new THREE.Group();
  S.add(fx);
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, emissive: 0x333333 })
  );
  ball.castShadow = true;
  ball.position.y = 0.11;
  const landRing = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 0.9, 40),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: 2 })
  );
  landRing.rotation.x = -Math.PI / 2;
  landRing.visible = false;
  fx.add(ball, landRing);

  const NIGHT_BG = new THREE.Color(0x070d1f);
  const AR_BG = new THREE.Color(0x10241c);
  let night = false;
  let view = 'field';
  let vtex = null;
  let shot = null;
  let dead = false;

  function buildTrees() {
    const n = small ? 18 : 36;
    const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: 0x4a3420 }), n);
    const crowns = new THREE.InstancedMesh(
      crownG,
      new THREE.MeshStandardMaterial({ color: night ? 0x163a22 : 0x2f7a35, flatShading: true }),
      n
    );
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      const sc = 0.8 + (i * 13 % 7) / 10;
      o.position.copy(P(20 + (i >> 1) * 16, 1.5 * sc, side * (34 + (i * 7 % 11))));
      o.scale.setScalar(sc);
      o.updateMatrix();
      trunks.setMatrixAt(i, o.matrix);
      o.position.y = 4.2 * sc;
      o.updateMatrix();
      crowns.setMatrixAt(i, o.matrix);
    }
    trunks.castShadow = crowns.castShadow = true;
    scenery.add(trunks, crowns);
  }

  function buildScenery(c) {
    empty(scenery);
    night = !!c.night;
    S.fog = new THREE.Fog(night ? 0x070d1f : 0xcfe3ee, 150, 700);
    const el = night ? -5 : c.id === 'island' ? 8 : 35;
    sun.position.setFromSphericalCoords(200, THREE.MathUtils.degToRad(90 - el), Math.PI * 0.8);
    su.sunPosition.value.copy(sun.position);
    sun.intensity = night ? 0.4 : 2.2;
    hemi.intensity = night ? 0.35 : 0.9;

    const map = grassTex(c.grass[0], c.grass[1]);
    map.repeat.set(1, 60);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 800),
      new THREE.MeshStandardMaterial({ map, roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.z = -380;
    ground.receiveShadow = true;
    scenery.add(ground);

    if (c.water) {
      const w = new THREE.Mesh(
        new THREE.PlaneGeometry(400, c.water[1] - c.water[0]),
        new THREE.MeshStandardMaterial({ color: 0x2f8fd0, roughness: 0.15, metalness: 0.1 })
      );
      w.rotation.x = -Math.PI / 2;
      w.position.set(0, 0.03, -(c.water[0] + c.water[1]) / 2);
      scenery.add(w, disc(16, 0x3c9447, P(130, 0.06, 0)));
    }
    if (c.bunker) scenery.add(disc(c.bunker[2], 0xe8d39a, P(c.bunker[0], 0.04, c.bunker[1]), 1.6));
    if (c.trees) buildTrees();
    if (night) {
      for (const x of [-30, 30]) {
        const l = new THREE.SpotLight(0xffffff, 4000, 400, 0.5, 0.6);
        l.position.set(x, 25, 5);
        l.target.position.set(0, 0, -150);
        scenery.add(l, l.target);
      }
    }
  }

  function buildGreens(c, target, game) {
    empty(greens);
    const rings = game === 'target' && target;
    for (const [d, s] of target ? [target] : c.targets) {
      greens.add(disc(rings ? 14 : (d < 40 ? 5 : 9), 0x6fd06f, P(d, 0.05, s)));
      if (rings) {
        [[9, 0xffffff], [5, 0xffd23f], [2, 0x8f2d28]].forEach(([r, col], i) => {
          greens.add(disc(r, col, P(d, 0.06 + i * 0.01, s)));
        });
      }
      greens.add(flag(d, s));
    }
  }

  function buildSigns(unit) {
    empty(signs);
    const k = unit === 'yd' ? 0.9144 : 1;
    for (let n = 50; n <= 300; n += 50) {
      const material = labelMaterial(n + ' ' + unit);
      for (const s of [-26, 26]) {
        const sign = new THREE.Sprite(material);
        sign.scale.set(6, 3, 1);
        sign.position.copy(P(n * k, 1.8, s));
        signs.add(sign);
      }
    }
  }

  function applyView() {
    const ar = view === 'ar';
    world.visible = !ar;
    sky.visible = !ar && !night;
    S.background = ar ? (vtex || AR_BG) : (night ? NIGHT_BG : null);
    screen.visible = view === 'screen';
    screen.material.map = vtex;
    screen.material.color.set(vtex ? 0xffffff : 0x1a1a1a);
    screen.material.needsUpdate = true;
  }

  /* ---------- Trazo del vuelo ---------- */

  // El tubo se construye una vez por golpe y se va descubriendo con drawRange.
  const TUBE_SIDES = 5;
  const trailMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.95 });
  let trail = null;

  const trailRadius = () => (view === 'aerial' ? 0.7 : 0.14);
  function clearTrail() {
    if (!trail) return;
    fx.remove(trail.mesh);
    trail.mesh.geometry.dispose();
    trail = null;
  }
  function buildTrail(pts) {
    clearTrail();
    const k = Math.min(70, pts.length - 1);
    const knots = [];
    for (let i = 0; i <= k; i++) {
      const p = pts[Math.round(i * (pts.length - 1) / k)];
      knots.push(P(p[0], p[1] + 0.11, p[2]));
    }
    const curve = new THREE.CatmullRomCurve3(knots);
    // Avanza por tiempo de vuelo y no por longitud, para que el trazo termine donde va la bola.
    curve.getPointAt = curve.getPoint;
    curve.getTangentAt = curve.getTangent;
    const radius = trailRadius();
    const segments = k * 2;
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, TUBE_SIDES, false), trailMat);
    fx.add(mesh);
    trail = { mesh, segments, radius };
  }
  function revealTrail(pts, n) {
    if (!trail || trail.radius !== trailRadius()) buildTrail(pts);
    const seen = Math.floor(trail.segments * (n - 1) / (pts.length - 1));
    trail.mesh.geometry.setDrawRange(0, seen * TUBE_SIDES * 6);
  }

  /* ---------- Cuadro a cuadro ---------- */

  const camGoal = new THREE.Vector3(0, 1.7, 6);
  const lookGoal = new THREE.Vector3(0, 1, -60);
  const look = lookGoal.clone();
  cam.position.copy(camGoal);
  const top = new THREE.PerspectiveCamera(45, 1.33, 1, 3000);
  const clock = new THREE.Clock();
  let flatHidden = false;
  let sized = '';

  function resize() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (dead || !w || !h) return;
    const ratio = Math.min(devicePixelRatio || 1, small ? 1.25 : 1.6);
    const key = w + 'x' + h + '@' + ratio;
    if (key === sized) return;
    sized = key;
    R.setPixelRatio(ratio);
    R.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }

  function waveFlags(t) {
    const p = clothG.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      p.setZ(i, Math.sin(t * 4 + x * 4) * 0.08 * x);
    }
    p.needsUpdate = true;
  }

  function advanceShot(dt) {
    const { sh } = shot;
    const pts = sh.pts;
    shot.i = reduce ? pts.length : Math.min(pts.length, shot.i + dt * pts.length / 3.2);
    const n = Math.max(1, Math.floor(shot.i));
    const cur = pts[n - 1];
    ball.position.set(cur[2], cur[1] + 0.11, -cur[0]);
    revealTrail(pts, n);
    if (view !== 'ar') {
      const v = ball.position;
      camGoal.set(v.x + 22, Math.max(3, v.y * 0.7 + 3), v.z + 26);
      lookGoal.copy(v);
    }
    if (shot.i < pts.length) return;

    const end = P(sh.land[0] + sh.roll, 0.08, sh.side);
    ball.position.set(end.x, 0.11, end.z);
    landRing.position.copy(end);
    landRing.visible = true;
    const carry = Math.max(20, -end.z);
    lookGoal.set(end.x * 0.35, Math.min(14, carry * 0.07), -carry * 0.42);
    camGoal.set(end.x * 0.1 + 12, 7 + carry * 0.055, 18);
    const done = shot.done;
    shot = null;
    if (done) done();
  }

  function moveCamera(dt) {
    if (view === 'ar') {
      camGoal.set(0, 1.2, 4);
      lookGoal.set(0, 6, -60);
    }
    if (view === 'aerial') {
      const f = ball.position;
      camGoal.set(f.x, Math.max(70, -f.z * 0.55 + 40), f.z + 25);
      lookGoal.set(f.x, 0, f.z - 20);
    }
    cam.position.lerp(camGoal, reduce ? 1 : dt * 2.5);
    look.lerp(lookGoal, reduce ? 1 : dt * 3);
    cam.lookAt(look);
  }

  function renderMiniMap(sw, sh) {
    const w = Math.round(Math.min(140, sw * 0.2));
    const h = Math.round(w * 0.75);
    if (h >= sh * 0.5) return;
    const x = sw - w - 8;
    const y = sh - h - 8;
    const f = ball.position;
    top.position.set(f.x, Math.max(90, -f.z * 0.6 + 60), f.z - 10);
    top.lookAt(f.x, 0, f.z - 40);
    top.aspect = w / h;
    top.updateProjectionMatrix();
    R.setScissorTest(true);
    R.setScissor(x, y, w, h);
    R.setViewport(x, y, w, h);
    R.shadowMap.autoUpdate = false; // las sombras de este cuadro ya están calculadas
    R.render(S, top);
    R.shadowMap.autoUpdate = true;
    R.setScissorTest(false);
  }

  function frame() {
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;
    if (shot) advanceShot(dt); // también con la sección oculta: al caer pasa el turno
    if (dead) return;
    moveCamera(dt);

    const sw = stage.clientWidth;
    const sh = stage.clientHeight;
    if (!sw || !sh) return;
    if (!reduce && world.visible) waveFlags(t);
    landRing.scale.setScalar((view === 'aerial' ? 3 : 1) * (reduce ? 1 : (1 + Math.sin(t * 4) * 0.15)));
    R.setViewport(0, 0, sw, sh);
    R.render(S, cam);
    if (view !== 'aerial' && view !== 'ar') renderMiniMap(sw, sh);

    if (!flatHidden) {
      flatHidden = true;
      if (flat) flat.style.visibility = 'hidden';
    }
  }

  /* ---------- Contrato con la app ---------- */

  const built = { all: '', scenery: '', greens: '', signs: '' };
  const changed = (part, key) => {
    if (built[part] === key) return false;
    built[part] = key;
    return true;
  };

  function dispose() {
    if (dead) return;
    dead = true;
    R.setAnimationLoop(null);
    sizes.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    R.domElement.remove(); // si no, taparía el dibujo plano
    if (flat) flat.style.visibility = 'visible';
    window.GM3D = null;
    R.dispose();
  }
  const onVisibility = () => R.setAnimationLoop(document.hidden ? null : frame);
  const sizes = new ResizeObserver(resize);

  window.GM3D = {
    update(st, c) {
      const unit = (window.GMU && window.GMU.u()) || 'yd';
      const spot = c.id + '|' + st.game + '|' + (st.target || '');
      if (!changed('all', spot + '|' + unit)) return;
      if (changed('scenery', c.id)) buildScenery(c);
      if (changed('greens', spot)) buildGreens(c, st.target, st.game);
      if (changed('signs', unit)) buildSigns(unit);
      if (!shot) {
        ball.position.set(0, 0.11, 0);
        landRing.visible = false;
      }
      applyView();
    },
    setVideo(v) {
      if (!v && !vtex) return;
      if (vtex) vtex.dispose();
      vtex = v ? new THREE.VideoTexture(v) : null;
      if (vtex) vtex.colorSpace = THREE.SRGBColorSpace;
      applyView();
    },
    setView(v) {
      view = v;
      applyView();
    },
    resize,
    shot(sh, done) {
      shot = { sh, i: 0, done };
      clearTrail();
      landRing.visible = false;
    },
    dispose
  };

  sizes.observe(stage);
  resize();
  R.setAnimationLoop(frame);
  document.addEventListener('visibilitychange', onVisibility);
  R.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    if (dead) return;
    dispose();
    window.dispatchEvent(new Event('gm3d-lost'));
  }, { once: true });

  window.dispatchEvent(new Event('gm3d'));
}
