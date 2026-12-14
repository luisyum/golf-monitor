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

  const R = new THREE.WebGLRenderer({
    antialias: !small,
    powerPreference: 'high-performance',
    alpha: false
  });
  R.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.25 : 1.6));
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

  const world = new THREE.Group();
  S.add(world);
  const fx = new THREE.Group();
  S.add(fx);

  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, emissive: 0x333333 })
  );
  ball.castShadow = true;
  fx.add(ball);

  const trailMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.95 });
  let trail = null;
  const landRing = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 0.9, 40),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: 2 })
  );
  landRing.rotation.x = -Math.PI / 2;
  landRing.visible = false;
  fx.add(landRing);

  const flags = [];

  function label(txt) {
    const t = tex((g, w, h) => {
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
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t }));
    s.scale.set(6, 3, 1);
    return s;
  }

  function flag(d, s) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 3, 8),
      new THREE.MeshStandardMaterial({ color: 0xffffff })
    );
    pole.position.y = 1.5;
    pole.castShadow = true;
    const fg = new THREE.PlaneGeometry(1.1, 0.7, 10, 4);
    fg.translate(0.55, 0, 0);
    const f = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: 0x8f2d28, side: 2 }));
    f.position.y = 2.6;
    g.add(pole, f);
    g.position.copy(P(d, 0, s));
    flags.push(f);
    return g;
  }

  function disc(r, col, y = 0.02, sx = 1) {
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(r, 48),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 })
    );
    m.rotation.x = -Math.PI / 2;
    m.scale.x = sx;
    m.position.y = y;
    m.receiveShadow = true;
    return m;
  }

  const trunkG = new THREE.CylinderGeometry(0.25, 0.35, 3, 6);
  const crownG = new THREE.IcosahedronGeometry(2.4, 1);
  let ground;
  let screen = null;
  let vtex = null;
  let view = 'field';
  let shot = null;
  let lastC = null;
  let lastKey = '';
  const camGoal = new THREE.Vector3(0, 1.7, 6);
  const lookGoal = new THREE.Vector3(0, 1, -60);
  const look = lookGoal.clone();
  cam.position.copy(camGoal);

  function build(c, target, game) {
    world.clear();
    flags.length = 0;
    const night = !!c.night;
    sky.visible = !night;
    S.background = night ? new THREE.Color(0x070d1f) : null;
    S.fog = new THREE.Fog(night ? 0x070d1f : 0xcfe3ee, 150, 700);
    const el = night ? -5 : c.id === 'island' ? 8 : 35;
    sun.position.copy(new THREE.Vector3().setFromSphericalCoords(200, THREE.MathUtils.degToRad(90 - el), Math.PI * 0.8));
    su.sunPosition.value.copy(sun.position);
    sun.intensity = night ? 0.4 : 2.2;
    hemi.intensity = night ? 0.35 : 0.9;

    const gt = grassTex(c.grass[0], c.grass[1]);
    gt.repeat.set(1, 60);
    ground = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 800),
      new THREE.MeshStandardMaterial({ map: gt, roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.z = -380;
    ground.receiveShadow = true;
    world.add(ground);

    if (c.water) {
      const w = new THREE.Mesh(
        new THREE.PlaneGeometry(400, c.water[1] - c.water[0]),
        new THREE.MeshStandardMaterial({ color: 0x2f8fd0, roughness: 0.15, metalness: 0.1 })
      );
      w.rotation.x = -Math.PI / 2;
      w.position.set(0, 0.03, -(c.water[0] + c.water[1]) / 2);
      world.add(w);
      const isl = disc(16, 0x3c9447, 0.06);
      isl.position.z = -130;
      world.add(isl);
    }
    if (c.bunker) {
      const b = disc(c.bunker[2], 0xe8d39a, 0.04, 1.6);
      b.position.copy(P(c.bunker[0], 0.04, c.bunker[1]));
      world.add(b);
    }

    const tg = target ? [target] : c.targets;
    tg.forEach(([d, s]) => {
      const big = game === 'target' && target;
      const gr = disc(big ? 14 : (d < 40 ? 5 : 9), 0x6fd06f, 0.05);
      gr.position.copy(P(d, 0.05, s));
      world.add(gr);
      if (big) {
        [[9, 0xffffff], [5, 0xffd23f], [2, 0x8f2d28]].forEach(([r, col], i) => {
          const k = disc(r, col, 0.06 + i * 0.01);
          k.position.copy(P(d, 0.06 + i * 0.01, s));
          world.add(k);
        });
      }
      world.add(flag(d, s));
    });

    const U = (window.GMU && window.GMU.u()) || 'yd';
    const k = U === 'yd' ? 0.9144 : 1;
    for (let n = 50; n <= 300; n += 50) {
      [-26, 26].forEach((s) => {
        const l = label(n + ' ' + U);
        l.position.copy(P(n * k, 1.8, s));
        world.add(l);
      });
    }

    if (c.trees) {
      const n = small ? 18 : 36;
      const tr = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: 0x4a3420 }), n);
      const cr = new THREE.InstancedMesh(
        crownG,
        new THREE.MeshStandardMaterial({ color: night ? 0x163a22 : 0x2f7a35, flatShading: true }),
        n
      );
      const o = new THREE.Object3D();
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        const d = 20 + (i >> 1) * 16;
        const s = side * (34 + (i * 7 % 11));
        const sc = 0.8 + (i * 13 % 7) / 10;
        o.position.copy(P(d, 1.5 * sc, s));
        o.scale.setScalar(sc);
        o.updateMatrix();
        tr.setMatrixAt(i, o.matrix);
        o.position.y = 4.2 * sc;
        o.updateMatrix();
        cr.setMatrixAt(i, o.matrix);
      }
      tr.castShadow = cr.castShadow = true;
      world.add(tr, cr);
    }

    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.04, 1.6),
      new THREE.MeshStandardMaterial({ color: 0x1f8a3a, roughness: 0.8 })
    );
    mat.position.y = 0.02;
    mat.receiveShadow = true;
    world.add(mat);
    const bay = new THREE.Mesh(
      new THREE.BoxGeometry(14, 0.3, 4),
      new THREE.MeshStandardMaterial({ color: 0xd9c49a })
    );
    bay.position.set(0, -0.13, 1.5);
    world.add(bay);

    if (night) {
      [-30, 30].forEach((x) => {
        const l = new THREE.SpotLight(0xffffff, 4000, 400, 0.5, 0.6);
        l.position.set(x, 25, 5);
        l.target.position.set(0, 0, -150);
        world.add(l, l.target);
      });
    }

    screen = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 9),
      new THREE.MeshBasicMaterial({ color: 0x111111, map: vtex || null })
    );
    screen.position.set(-22, 8, -40);
    screen.rotation.y = 0.45;
    screen.visible = view === 'screen';
    world.add(screen);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(16.8, 9.8, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x222222 })
    );
    frame.position.set(0, 0, -0.25);
    screen.add(frame);

    if (!shot) {
      ball.position.set(0, 0.11, 0);
      landRing.visible = false;
    }
  }

  function applyView() {
    world.visible = view !== 'ar';
    S.background = view === 'ar' && vtex ? vtex : (sky.visible ? null : S.background);
    sky.visible = view !== 'ar' && !(lastC && lastC.night);
    if (view === 'ar' && !vtex) S.background = new THREE.Color(0x10241c);
    if (screen) {
      screen.visible = view === 'screen';
      screen.material.map = vtex;
      screen.material.color.set(vtex ? 0xffffff : 0x1a1a1a);
      screen.material.needsUpdate = true;
    }
  }

  function resize() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    R.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.25 : 1.6));
    R.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }

  window.GM3D = {
    update(st, c) {
      const unit = (window.GMU && window.GMU.u()) || 'yd';
      const key = c.id + '|' + st.game + '|' + (st.target || '') + '|' + unit;
      if (key !== lastKey) {
        lastKey = key;
        lastC = c;
        build(c, st.target, st.game);
        applyView();
      }
    },
    setVideo(v) {
      if (vtex) {
        vtex.dispose();
        vtex = null;
      }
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
      shot = { sh, i: 0, frame: 0, done };
      if (trail) {
        fx.remove(trail);
        trail.geometry.dispose();
        trail = null;
      }
      landRing.visible = false;
    }
  };

  const clock = new THREE.Clock();
  const top = new THREE.PerspectiveCamera(45, 1.33, 1, 3000);
  let flatHidden = false;

  function frame() {
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;
    if (!reduce) {
      flags.forEach((f) => {
        const p = f.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i);
          p.setZ(i, Math.sin(t * 4 + x * 4) * 0.08 * x);
        }
        p.needsUpdate = true;
      });
    }
    if (shot) {
      const { sh } = shot;
      const pts = sh.pts;
      shot.i = reduce ? pts.length : Math.min(pts.length, shot.i + dt * pts.length / 3.2);
      const n = Math.max(1, Math.min(pts.length, Math.floor(shot.i) || 1));
      const cur = pts[n - 1];
      const v = P(cur[0], cur[1] + 0.11, cur[2]);
      ball.position.copy(v);
      shot.frame++;
      if (shot.frame % 2 === 0 || n >= pts.length) {
        if (trail) {
          fx.remove(trail);
          trail.geometry.dispose();
          trail = null;
        }
        const sampled = [];
        const step = Math.max(1, Math.floor(n / 70));
        for (let i = 0; i < n; i += step) sampled.push(pts[i]);
        if (sampled[sampled.length - 1] !== pts[n - 1]) sampled.push(pts[n - 1]);
        if (sampled.length > 1) {
          const curve = new THREE.CatmullRomCurve3(sampled.map((p) => P(p[0], p[1] + 0.11, p[2])));
          const radius = view === 'aerial' ? 0.7 : 0.14;
          trail = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(80, sampled.length * 2), radius, 5, false), trailMat);
          fx.add(trail);
        }
      }
      if (view !== 'ar') {
        camGoal.set(v.x + 22, Math.max(3, v.y * 0.7 + 3), v.z + 26);
        lookGoal.copy(v);
      }
      if (shot.i >= pts.length) {
        const L = P(sh.land[0] + sh.roll, 0.08, sh.side);
        ball.position.set(L.x, 0.11, L.z);
        landRing.position.copy(L);
        landRing.visible = true;
        const carry = Math.max(20, -L.z);
        lookGoal.set(L.x * 0.35, Math.min(14, carry * 0.07), -carry * 0.42);
        camGoal.set(L.x * 0.1 + 12, 7 + carry * 0.055, 18);
        const done = shot.done;
        shot = null;
        if (done) done();
      }
    }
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
    landRing.scale.setScalar((view === 'aerial' ? 3 : 1) * (reduce ? 1 : (1 + Math.sin(t * 4) * 0.15)));

    const sw = stage.clientWidth;
    const sh = stage.clientHeight;
    R.setScissorTest(false);
    R.setViewport(0, 0, sw, sh);
    R.render(S, cam);

    if (view !== 'aerial' && view !== 'ar' && sw > 0) {
      const w = Math.round(Math.min(140, sw * 0.2));
      const h = Math.round(w * 0.75);
      if (h < sh * 0.5) {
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
        R.render(S, top);
        R.setScissorTest(false);
      }
    }

    if (!flatHidden) {
      flatHidden = true;
      const flat = document.querySelector('#range');
      if (flat) flat.style.visibility = 'hidden';
    }
  }

  new ResizeObserver(resize).observe(stage);
  resize();
  R.setAnimationLoop(frame);
  document.addEventListener('visibilitychange', () => {
    R.setAnimationLoop(document.hidden ? null : frame);
  });
  R.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    R.setAnimationLoop(null);
    const flat = document.querySelector('#range');
    if (flat) flat.style.visibility = 'visible';
    window.GM3D = null;
    window.dispatchEvent(new Event('gm3d-lost'));
  }, { once: true });

  window.dispatchEvent(new Event('gm3d'));
}
