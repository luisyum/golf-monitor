// Campo 3D. Es independiente de js/: se comunica solo por window.GMU (unidades), window.GM3D
// y los eventos "gm3d" (listo) y "gm3d-lost" (se perdió). Si falla, la app sigue con el dibujo plano.
import * as THREE from 'three';

const stage = document.querySelector('.stage');

try {
  boot();
} catch (err) {
  console.warn('Campo 3D no disponible', err);
  const extra = stage && stage.querySelector('canvas.gl');
  if (extra) extra.remove();
}

function boot() {
  if (!stage) throw new Error('sin escenario');
  const small = matchMedia('(max-width: 800px)').matches;
  const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const flat = document.querySelector('#range');

  // En el celular no hay suavizado por hardware: en reposo basta la densidad de píxeles y en vuelo no se nota.
  const R = new THREE.WebGLRenderer({ antialias: !small, powerPreference: 'high-performance', alpha: false });
  R.toneMapping = THREE.ACESFilmicToneMapping;
  R.toneMappingExposure = 1.05;
  R.shadowMap.enabled = true;
  R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.shadowMap.autoUpdate = false; // solo se rehacen cuando algo se mueve
  R.domElement.className = 'gl';
  R.domElement.setAttribute('aria-hidden', 'true');
  stage.insertBefore(R.domElement, stage.firstChild);

  const S = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(55, 1, 0.3, 2000);
  // distancia, altura y lado (como en la simulación) → ejes de three
  const P = (d, h, s) => new THREE.Vector3(s, h, -d);
  const clamp = THREE.MathUtils.clamp;

  const INK = 0xf7f3ea;
  const GOLD = 0xd7c39a;
  const FLAG = 0xc9463e;

  /* ---------- Luz y cielo ---------- */

  const hemi = new THREE.HemisphereLight(0xffffff, 0x3d5a34, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.06;
  Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 10, far: 420 });
  S.add(hemi, sun, sun.target);
  const sunDir = new THREE.Vector3(0, 1, 0);

  // Cielo con los mismos dos colores que la lámina del campo, un halo de sol y un grano que evita franjas.
  const skyU = {
    top: { value: new THREE.Color() },
    low: { value: new THREE.Color() },
    glow: { value: new THREE.Color() },
    sunDir: { value: sunDir }
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1500, 32, 20),
    new THREE.ShaderMaterial({
      uniforms: skyU,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `varying vec3 vDir;
        void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 low; uniform vec3 glow; uniform vec3 sunDir; varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = mix(low, top, pow(clamp(d.y * 1.9, 0.0, 1.0), 0.6));
          float s = max(dot(d, sunDir), 0.0);
          c += glow * (pow(s, 600.0) * 1.4 + pow(s, 10.0) * 0.28);
          c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0;
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`
    })
  );
  sky.renderOrder = 10; // al final: solo se pinta lo que no tapa el campo
  S.add(sky);

  /* ---------- Piezas ---------- */

  function tex(draw, w = 256, h = 256) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = Math.min(small ? 4 : 8, R.capabilities.getMaxAnisotropy());
    return t;
  }
  // Pasto: tonos base más grano fino y manchas suaves, para que no se vea plano de cerca.
  function grass(colors, grain, size) {
    const map = tex((g, w, h) => {
      colors.forEach((color, i) => {
        g.fillStyle = color;
        g.fillRect(0, i * h / colors.length, w, h / colors.length + 1);
      });
      for (let i = 0; i < 60; i++) {
        g.fillStyle = i % 2 ? 'rgba(255, 255, 210, 0.025)' : 'rgba(0, 20, 0, 0.035)';
        g.beginPath();
        g.arc(Math.random() * w, Math.random() * h, 12 + Math.random() * 26, 0, Math.PI * 2);
        g.fill();
      }
      const im = g.getImageData(0, 0, w, h);
      for (let i = 0; i < im.data.length; i += 4) {
        const n = (Math.random() - 0.5) * grain;
        im.data[i] += n;
        im.data[i + 1] += n;
        im.data[i + 2] += n * 0.5;
      }
      g.putImageData(im, 0, 0);
    });
    map.repeat.set(1 / size, 1 / size); // las formas llevan coordenadas en metros
    return map;
  }

  // Las capas pintadas sobre el suelo se separan en profundidad para que no parpadeen a lo lejos.
  // Se dibujan de arriba hacia abajo (onTop): así lo tapado no se calcula. Material mate: el brillo físico no se notaba.
  function decal(options, layer) {
    return new THREE.MeshLambertMaterial({
      polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -layer * 2, ...options
    });
  }
  const onTop = (m) => { m.renderOrder = m.material.polygonOffsetFactor; return m; };
  // Mancha de borde irregular (green, bunker) acostada en el suelo. `wild` = 0 da un círculo.
  function blot(radius, material, d, h, s, wild = 0.06, stretch = 1) {
    const shape = new THREE.Shape();
    for (let i = 0; i <= 64; i++) {
      const a = i / 64 * Math.PI * 2;
      const r = radius * (1 + wild * Math.sin(a * 3 + d) + wild * 0.7 * Math.sin(a * 5 + 1));
      const x = Math.cos(a) * r * stretch, y = Math.sin(a) * r;
      if (i) shape.lineTo(x, y); else shape.moveTo(x, y);
    }
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
    m.rotation.x = -Math.PI / 2;
    m.position.copy(P(d, h, s));
    m.receiveShadow = true;
    return onTop(m);
  }

  // Geometrías que se reutilizan en todas las reconstrucciones: no se liberan.
  const trunkG = new THREE.CylinderGeometry(0.16, 0.3, 2.4, 6).translate(0, 1.2, 0);
  const lowConeG = new THREE.ConeGeometry(2.1, 5, 9).translate(0, 4.2, 0);
  const topConeG = new THREE.ConeGeometry(1.45, 4, 9).translate(0, 7, 0);
  const crownG = new THREE.IcosahedronGeometry(2.6, small ? 1 : 2).translate(0, 4.8, 0);
  const poleG = new THREE.CylinderGeometry(0.035, 0.045, 3, 8).translate(0, 1.5, 0);
  const cupG = new THREE.CircleGeometry(0.22, 20).rotateX(-Math.PI / 2);
  const postG = new THREE.CylinderGeometry(0.08, 0.08, 1, 6).translate(0, 0.5, 0);
  const clothG = new THREE.PlaneGeometry(1.25, 0.8, 12, 4).translate(0.625, 0, 0);
  for (let i = 0, p = clothG.attributes.position; i < p.count; i++) p.setY(i, p.getY(i) * (1 - 0.42 * p.getX(i) / 1.25));
  { // copa de árbol con bultos, no una bola lisa
    const p = crownG.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i) - 4.8, z = p.getZ(i);
      const k = 1 + 0.13 * Math.sin(x * 2.3 + y * 1.7) * Math.cos(z * 2.1 - y);
      p.setXYZ(i, x * k, 4.8 + y * k * 0.92, z * k);
    }
    crownG.computeVertexNormals();
  }
  const shared = new Set([trunkG, lowConeG, topConeG, crownG, poleG, cupG, postG, clothG]);

  // Vacía un grupo y libera su memoria de GPU.
  function empty(group) {
    group.traverse((o) => {
      if (o.isLight) { o.dispose(); return; }
      if (!o.material) return;
      if (!o.isSprite && !shared.has(o.geometry)) o.geometry.dispose(); // la de los sprites es de todo three
      if (o.material.map) o.material.map.dispose();
      o.material.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
    group.clear();
  }

  // Lo que no se mueve no recalcula su posición en cada cuadro.
  const freeze = (group) => group.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; });

  /* ---------- Mundo: cada parte se rehace solo cuando cambia ---------- */

  const world = new THREE.Group();
  const scenery = new THREE.Group(); // pasto, agua, árboles y luces: por campo
  const greens = new THREE.Group(); // greens y banderas: por objetivo
  const signs = new THREE.Group(); // letreros de distancia: por unidad
  world.add(scenery, greens, signs);
  S.add(world);

  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(9, 0.3, 4.4),
    new THREE.MeshLambertMaterial({
      map: tex((g, w, h) => {
        for (let i = 0; i < 8; i++) {
          g.fillStyle = i % 2 ? '#a98a5c' : '#b3956a';
          g.fillRect(0, i * h / 8, w, h / 8);
          g.fillStyle = 'rgba(60, 40, 20, 0.55)';
          g.fillRect(0, i * h / 8, w, 2);
        }
      })
    })
  );
  deck.position.set(0, -0.13, 1.7);
  const mat = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.05, 1.8),
    new THREE.MeshLambertMaterial({ color: 0x2c7a42 })
  );
  mat.position.y = 0.03;
  const edge = new THREE.Mesh(
    new THREE.BoxGeometry(2, 0.04, 2),
    new THREE.MeshLambertMaterial({ color: 0x163528 })
  );
  edge.position.y = 0.025;
  for (const m of [deck, mat, edge]) m.receiveShadow = true;

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), new THREE.MeshBasicMaterial({ color: 0x10241c }));
  screen.position.set(-22, 8, -40);
  screen.rotation.y = 0.45;
  screen.visible = false;
  const bezel = new THREE.Mesh(
    new THREE.BoxGeometry(16.8, 9.8, 0.4),
    new THREE.MeshLambertMaterial({ color: 0x163528 })
  );
  bezel.position.z = -0.25;
  bezel.castShadow = true;
  const legG = new THREE.BoxGeometry(0.4, 5, 0.4);
  for (const x of [-6, 6]) {
    const leg = new THREE.Mesh(legG, bezel.material);
    leg.position.set(x, -7, -0.25);
    screen.add(leg);
  }
  screen.add(bezel);
  world.add(deck, edge, mat, screen);

  let night = false;
  let chip = false;
  let waterU = null;

  // Relieve fuera de la calle, y el lecho del lago. La calle y la zona de caída quedan en cero.
  function relief(c, d, s) {
    const out = THREE.MathUtils.smoothstep(Math.abs(s), chip ? 16 : 30, chip ? 60 : 90);
    let h = night ? 0 : out * (2.6 + 1.8 * Math.sin(d * 0.045 + s * 0.02) + 1.5 * Math.sin(s * 0.07 - d * 0.03));
    if (c.water) {
      const into = Math.min(d - c.water[0], c.water[1] - d);
      const wet = THREE.MathUtils.smoothstep(into, -5, 5);
      h = h * (1 - wet) - 1.6 * wet;
    }
    return h;
  }

  function buildTrees(c) {
    const n = small ? 44 : 84;
    const bark = new THREE.InstancedMesh(trunkG, new THREE.MeshLambertMaterial({ color: 0x5a432c }), n);
    const leaf = () => new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    const low = new THREE.InstancedMesh(lowConeG, leaf(), n);
    const high = new THREE.InstancedMesh(topConeG, leaf(), n);
    const round = new THREE.InstancedMesh(crownG, leaf(), n);
    const o = new THREE.Object3D();
    const tint = new THREE.Color();
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      const row = i >> 1;
      const r = (i * 137 % 97) / 97; // siempre los mismos árboles en el mismo sitio
      const d = (chip ? 8 : 18) + row * (chip ? 3.4 : 270 / (n / 2)) * 1.05;
      const s = side * ((chip ? 21 : 37) + r * (chip ? 14 : 30));
      if (c.water && d > c.water[0] - 8 && d < c.water[1] + 8) {
        for (const m of [bark, low, high, round]) m.setMatrixAt(i, none);
        continue;
      }
      const pine = (i * 7) % 5 < 3;
      o.position.copy(P(d, relief(c, d, s) - 0.1, s));
      o.rotation.y = r * 6;
      o.scale.setScalar((chip ? 0.62 : 1) * (0.85 + r * 0.7));
      o.updateMatrix();
      bark.setMatrixAt(i, o.matrix);
      low.setMatrixAt(i, pine ? o.matrix : none);
      high.setMatrixAt(i, pine ? o.matrix : none);
      round.setMatrixAt(i, pine ? none : o.matrix);
      tint.setHSL(0.36 - r * 0.07, 0.36 + r * 0.1, 0.17 + ((i * 31) % 11) / 110);
      for (const m of [low, high, round]) m.setColorAt(i, tint);
    }
    for (const m of [bark, low, high, round]) {
      m.castShadow = true;
      m.frustumCulled = false;
      scenery.add(m);
    }
  }

  // Cerros al fondo: dos siluetas, la más lejana casi del color del cielo.
  function buildHills(c) {
    const haze = new THREE.Color(c.sky[1]);
    for (const [far, tall, freq, mix] of [[760, 62, 7, 0.62], [560, 30, 11, 0.36]]) {
      const pos = [], idx = [];
      const steps = 120;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps - 0.5) * Math.PI * 1.5;
        const h = tall * (0.62 + 0.24 * Math.sin(a * freq) + 0.14 * Math.sin(a * freq * 2.7 + 1));
        pos.push(Math.sin(a) * far, -12, -Math.cos(a) * far, Math.sin(a) * far, h, -Math.cos(a) * far);
        if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      const color = new THREE.Color(0x2f5f43).lerp(haze, mix);
      scenery.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, fog: false, side: THREE.DoubleSide, toneMapped: false })));
    }
  }

  function buildWater(c) {
    const [from, to] = c.water;
    waterU = {
      t: { value: 0 },
      sunDir: { value: sunDir },
      deep: { value: new THREE.Color(0x17506f) },
      air: { value: new THREE.Color(c.sky[1]).lerp(new THREE.Color(c.sky[0]), 0.35) },
      glow: skyU.glow,
      fogC: { value: S.fog.color }
    };
    const g = new THREE.PlaneGeometry(800, to - from + 14).rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: waterU,
      vertexShader: `varying vec3 vW;
        void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float t; uniform vec3 sunDir; uniform vec3 deep; uniform vec3 air; uniform vec3 glow; uniform vec3 fogC; varying vec3 vW;
        void main() {
          vec2 p = vW.xz;
          vec3 v = cameraPosition - vW;
          float dist = length(v);
          v /= dist;
          float k = 0.06 / (1.0 + dist * 0.012);
          float a = sin(p.x * 0.5 + t) + sin(p.x * 0.23 + p.y * 0.9 - t * 1.3) + 0.6 * sin((p.x - p.y) * 1.9 + t * 2.1);
          float b = sin(p.y * 0.7 + t * 0.9) + sin(p.x * 0.8 + p.y * 0.3 + t * 1.2) + 0.6 * sin((p.x + p.y) * 1.6 - t * 1.9);
          vec3 n = normalize(vec3(a * k, 1.0, b * k));
          float f = 0.08 + 0.92 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
          vec3 c = mix(deep, air, clamp(f, 0.0, 0.86));
          c += glow * pow(max(dot(n, normalize(v + sunDir)), 0.0), 260.0) * 0.9;
          c = mix(c, fogC, smoothstep(160.0, 720.0, dist));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`
    }));
    water.position.copy(P((from + to) / 2, -0.55, 0));
    water.renderOrder = -1; // antes que el lecho, que queda tapado
    scenery.add(water);
  }

  // Calle con bordes suaves, entre dos distancias.
  function fairway(from, to, half, material) {
    const shape = new THREE.Shape();
    const wave = (d) => half + (chip ? 1.2 : 2.6) * Math.sin(d * 0.07) + 1.1 * Math.sin(d * 0.19);
    const steps = 40;
    const at = (i) => from + (to - from) * i / steps;
    shape.moveTo(-wave(from), from);
    for (let i = 1; i <= steps; i++) shape.lineTo(-wave(at(i) + 9), at(i));
    for (let i = steps; i >= 0; i--) shape.lineTo(wave(at(i)), at(i));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.02;
    m.receiveShadow = true;
    return onTop(m);
  }

  function buildScenery(c) {
    empty(scenery);
    waterU = null;
    night = !!c.night;
    chip = c.id === 'chip';
    const golden = c.id === 'island';

    const el = night ? 60 : golden ? 13 : 38;
    sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - el), Math.PI * (golden ? 0.86 : 0.42));
    skyU.top.value.set(c.sky[0]);
    skyU.low.value.set(c.sky[1]);
    skyU.glow.value.set(night ? 0x000000 : golden ? 0xffc27a : 0xfff0d0);
    sun.color.set(golden ? 0xffd2a0 : night ? 0xcfd8ff : 0xfff1dc);
    sun.intensity = night ? 0.5 : golden ? 2.6 : 2.5;
    hemi.color.set(c.sky[1]);
    hemi.intensity = night ? 0.5 : 1.15;
    S.fog = new THREE.Fog(new THREE.Color(night ? 0x0b1530 : c.sky[1]), 160, 720);

    const rough = grass(night ? ['#174a2a'] : [c.grass[1], c.grass[1]], 34, 14);
    const g = new THREE.PlaneGeometry(700, 860, small ? 36 : 84, small ? 130 : 190).rotateX(-Math.PI / 2).translate(0, 0, -380);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      p.setY(i, relief(c, -p.getZ(i), p.getX(i)));
      uv.setXY(i, p.getX(i), p.getZ(i));
    }
    g.computeVertexNormals();
    const ground = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: rough, color: 0xb4c4a8 }));
    ground.receiveShadow = true;
    scenery.add(ground);

    const mown = () => decal({ map: grass(c.grass, 18, chip ? 10 : 28) }, 1);
    const half = chip ? 13 : 23;
    if (c.water) {
      scenery.add(fairway(-10, c.water[0] - 6, half, mown()), fairway(c.water[1] + 6, 330, half, mown()));
      buildWater(c);
    } else scenery.add(fairway(-10, chip ? 90 : 330, half, mown()));

    if (c.bunker) {
      const [d, s, r] = c.bunker;
      scenery.add(
        blot(r * 1.14, decal({ color: 0xa88f5e }, 2), d, 0.03, s, 0.08, 1.5),
        blot(r, decal({ map: grass(['#e3d3a8'], 26, 4) }, 3), d - 0.2, 0.035, s, 0.08, 1.5)
      );
    }
    if (c.trees) buildTrees(c);
    if (!night) buildHills(c);
    else {
      for (const x of [-30, 30]) {
        const l = new THREE.SpotLight(0xfff0d8, 5200, 420, 0.55, 0.7);
        l.position.set(x, 25, 5);
        l.target.position.set(0, 0, -150);
        scenery.add(l, l.target);
      }
      const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(26, 0.25, 0.7), new THREE.MeshBasicMaterial({ color: 0xffe9c0, fog: true }), 12);
      const o = new THREE.Object3D();
      for (let i = 0; i < 12; i++) {
        o.position.set(0, 24, -14 - i * 24);
        o.updateMatrix();
        bars.setMatrixAt(i, o.matrix);
      }
      bars.frustumCulled = false;
      scenery.add(bars);
    }
    freeze(scenery);
  }

  function buildGreens(c, target, rings) {
    empty(greens);
    for (const [d, s] of target ? [target] : c.targets) {
      const r = target ? (chip ? 7 : 14) : d < 40 ? 4.5 : 9;
      if (c.water && d > c.water[0] && d < c.water[1]) { // la isla va debajo de su green: muro de madera y orilla
        const wall = new THREE.Mesh(
          new THREE.CylinderGeometry(18, 18.4, 1.6, 48, 1, true),
          new THREE.MeshLambertMaterial({ color: 0x7a5c3a })
        );
        wall.position.copy(P(d, -0.8, s));
        wall.receiveShadow = true;
        greens.add(wall, blot(18, decal({ color: 0x3c9447 }, 1), d, 0, s, 0));
      }
      greens.add(
        blot(r * 1.14, decal({ color: night ? 0x2f8a48 : 0x55a95e }, 4), d, 0.04, s),
        blot(r, decal({ map: grass(['#83cf83', '#7cc97d'], 12, 5) }, 5), d, 0.05, s)
      );
      rings.forEach((radius, i) => {
        const last = i === rings.length - 1;
        const w = clamp(d * 0.0022, 0.08, 0.32);
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(radius - w, radius + w, 72).rotateX(-Math.PI / 2),
          decal({ color: last ? FLAG : INK, emissive: last ? FLAG : INK, emissiveIntensity: 0.25 }, 6)
        );
        ring.position.copy(P(d, 0.06, s));
        greens.add(onTop(ring));
      });
      const flag = new THREE.Group();
      const pole = new THREE.Mesh(poleG, new THREE.MeshLambertMaterial({ color: INK }));
      const cloth = new THREE.Mesh(clothG, new THREE.MeshLambertMaterial({ color: FLAG, side: THREE.DoubleSide }));
      cloth.position.y = 2.58;
      pole.castShadow = cloth.castShadow = true;
      flag.add(pole, cloth);
      if (target || chip) { // en las banderas lejanas el hoyo no se ve
        const cup = onTop(new THREE.Mesh(cupG, decal({ color: 0x0d1e16 }, 7)));
        cup.position.y = 0.065;
        flag.add(cup);
      }
      flag.position.copy(P(d, 0, s));
      flag.scale.setScalar(clamp(0.75 + d * 0.009, 0.8, 2.6)); // de lejos se agranda para que se lea
      greens.add(flag);
    }
    freeze(greens);
  }

  // Placa de libreta de yardas: verde, filo dorado y números con serifa.
  function plate(str) {
    return tex((g, w, h) => {
      g.fillStyle = '#163528';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#d7c39a';
      g.lineWidth = 6;
      g.strokeRect(12, 12, w - 24, h - 24);
      g.fillStyle = '#f7f3ea';
      g.font = '700 118px "Iowan Old Style", Palatino, Georgia, serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(str, w / 2, h / 2 + 8, w - 60);
    }, 512, 208);
  }
  function buildSigns(unit) {
    empty(signs);
    const k = unit === 'yd' ? 0.9144 : 1;
    const step = chip ? 10 : 50;
    const sides = chip ? [-14.5] : [-27, 27];
    const count = (chip ? 4 : 6) * sides.length;
    const posts = new THREE.InstancedMesh(postG, new THREE.MeshLambertMaterial({ color: 0x5a432c }), count);
    const post = new THREE.Object3D();
    let at = 0;
    for (let n = step; n <= step * (chip ? 4 : 6); n += step) {
      const d = n * k;
      const w = chip ? 1.5 : 4.2 + d * 0.016;
      const material = new THREE.SpriteMaterial({ map: plate(n + ' ' + unit) });
      for (const s of sides) {
        const sign = new THREE.Sprite(material);
        sign.scale.set(w, w * 0.406, 1);
        sign.position.copy(P(d, w * 0.5, s));
        post.position.copy(P(d + 0.1, -0.4, s));
        post.scale.set(w / 4, w * 0.34 + 0.4, w / 4);
        post.updateMatrix();
        posts.setMatrixAt(at++, post.matrix);
        signs.add(sign);
      }
    }
    posts.frustumCulled = false;
    signs.add(posts);
    freeze(signs);
  }

  /* ---------- Bola, sombra y trazos ---------- */

  const fx = new THREE.Group();
  S.add(fx);
  const BALL_R = 0.11;
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_R, 28, 20),
    new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x3a3a36 })
  );
  const shade = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -18,
      map: tex((g, w) => {
        const soft = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
        soft.addColorStop(0, 'rgba(6, 18, 11, 0.75)');
        soft.addColorStop(0.45, 'rgba(6, 18, 11, 0.42)');
        soft.addColorStop(1, 'rgba(6, 18, 11, 0)');
        g.fillStyle = soft;
        g.fillRect(0, 0, w, w);
      }, 128, 128)
    })
  );
  const landRing = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.84, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.95, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -18 })
  );
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ sizeAttenuation: false, depthTest: false, toneMapped: false }));
  tag.scale.set(0.34, 0.0744, 1);
  tag.renderOrder = 5;
  fx.add(ball, shade, landRing, tag);

  // Cinta de grosor fijo en píxeles, siempre de frente a la cámara: se ve igual de nítida cerca y lejos.
  // Lo que queda más allá de `head` se junta en `tip`, así el trazo termina justo en la bola.
  // El material de cada trazo se conserva entre golpes: liberarlo obligaba a compilar el shader otra vez.
  const half = new THREE.Vector2(1, 1); // medio lienzo, en píxeles
  const inks = {};
  function ribbon(name, points, { color, edge: rim = color, width, alpha = 1, dash = 0, flatten = 1, order = 1 }) {
    const pos = [], next = [], info = [], idx = [];
    const n = points.length;
    points.forEach((p, i) => {
      const q = i < n - 1 ? points[i + 1] : p.clone().multiplyScalar(2).sub(points[n - 2]);
      for (const side of [-1, 1]) {
        pos.push(p.x, p.y, p.z);
        next.push(q.x, q.y, q.z);
        info.push(side, i / (n - 1));
      }
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('next', new THREE.Float32BufferAttribute(next, 3));
    g.setAttribute('info', new THREE.Float32BufferAttribute(info, 2));
    g.setIndex(idx);
    const paint = inks[name] || (inks[name] = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        res: { value: half },
        width: { value: width },
        flatten: { value: flatten },
        head: { value: 1 },
        tip: { value: new THREE.Vector3() },
        ink: { value: new THREE.Color(color) },
        rim: { value: new THREE.Color(rim) },
        alpha: { value: alpha },
        dash: { value: dash }
      },
      vertexShader: `attribute vec3 next; attribute vec2 info;
        uniform vec2 res; uniform float width; uniform float flatten; uniform float head; uniform vec3 tip;
        varying float vSide; varying float vAt;
        vec4 place(vec3 p) { p.y = mix(0.05, p.y, flatten); return projectionMatrix * modelViewMatrix * vec4(p, 1.0); }
        void main() {
          bool past = info.y > head;
          vec4 a = place(past ? tip : position);
          vec4 b = place(past ? tip + next - position : next);
          vec2 way = b.xy / b.w * res - a.xy / a.w * res;
          float len = length(way);
          way = len > 0.0001 ? way / len : vec2(1.0, 0.0);
          a.xy += vec2(-way.y, way.x) * info.x * width / res * a.w;
          vSide = info.x;
          vAt = info.y;
          gl_Position = a;
        }`,
      fragmentShader: `uniform vec3 ink; uniform vec3 rim; uniform float alpha; uniform float dash;
        varying float vSide; varying float vAt;
        void main() {
          if (dash > 0.0 && fract(vAt * dash) > 0.55) discard;
          float e = abs(vSide);
          gl_FragColor = vec4(mix(ink, rim, smoothstep(0.48, 0.66, e)), alpha * (1.0 - smoothstep(0.8, 1.0, e)));
          #include <colorspace_fragment>
        }`
    }));
    paint.uniforms.head.value = 1;
    paint.uniforms.tip.value.copy(points[n - 1]);
    const m = new THREE.Mesh(g, paint);
    m.frustumCulled = false;
    m.renderOrder = order;
    fx.add(m);
    return m;
  }

  const lines = {}; // air, ground, roll, drop
  function clearLines() {
    for (const key of Object.keys(lines)) {
      fx.remove(lines[key]);
      lines[key].geometry.dispose();
      delete lines[key];
    }
    landRing.visible = tag.visible = false;
  }
  function buildLines(sh) {
    clearLines();
    const air = [new THREE.Vector3(0, BALL_R, 0), ...sh.pts.map((p) => P(p[0], p[1] + BALL_R, p[2]))];
    lines.ground = ribbon('ground', air, { color: 0x06120b, width: 3, alpha: 0.3, flatten: 0, order: 1 });
    lines.air = ribbon('air', air, { color: INK, edge: 0x0d1e16, width: 3.6, order: 3 });
    const top = air.reduce((a, b) => (b.y > a.y ? b : a));
    if (top.y > 1) {
      lines.drop = ribbon('drop', [top, P(-top.z, 0.05, top.x)], { color: GOLD, width: 1.4, dash: 14, order: 2 });
      tag.position.copy(top);
    }
    if (sh.roll > 0.5) {
      lines.roll = ribbon('roll', [P(sh.land[0], 0.08, sh.land[1]), P(sh.land[0] + sh.roll, 0.08, sh.side)], { color: GOLD, width: 2.6, dash: 9, order: 2 });
    }
    if (lines.drop) lines.drop.visible = false;
    if (lines.roll) lines.roll.visible = false;
  }
  let tagText = '';
  function writeTag(str) {
    if (str === tagText) return;
    tagText = str;
    if (tag.material.map) tag.material.map.dispose();
    tag.material.map = str ? tex((g, w, h) => {
      g.fillStyle = 'rgba(14, 32, 24, 0.9)';
      g.font = '600 58px -apple-system, system-ui, sans-serif';
      const wide = Math.min(w, g.measureText(str).width + 48);
      g.fillRect((w - wide) / 2, 6, wide, h - 12);
      g.fillStyle = '#f7f3ea';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(str, w / 2, h / 2 + 3, w - 20);
    }, 512, 112) : null;
    tag.material.needsUpdate = true;
  }

  /* ---------- Vista ---------- */

  const NIGHT_BG = new THREE.Color(0x070d1f);
  const AR_BG = new THREE.Color(0x10241c);
  let view = 'field';
  let vtex = null;
  let fitted = '';

  function applyView() {
    const ar = view === 'ar';
    world.visible = !ar;
    sky.visible = !ar;
    S.background = ar ? (vtex || AR_BG) : NIGHT_BG;
    screen.visible = view === 'screen';
    screen.material.map = vtex;
    screen.material.color.set(vtex ? 0xffffff : 0x10241c);
    screen.material.needsUpdate = true;
    fitted = '';
    wake();
  }
  // De fondo, el video llena el escenario sin deformarse; en la pantalla del campo va completo.
  function fitVideo(w, h) {
    if (!vtex) return;
    const v = vtex.image;
    const key = [view, w, h, v.videoWidth, v.videoHeight].join();
    if (key === fitted) return;
    fitted = key;
    const wide = view === 'ar' && v.videoHeight ? v.videoWidth / v.videoHeight / (w / h) : 1;
    vtex.repeat.set(wide > 1 ? 1 / wide : 1, wide < 1 ? wide : 1);
    vtex.offset.set((1 - vtex.repeat.x) / 2, (1 - vtex.repeat.y) / 2);
  }

  /* ---------- Cuadro a cuadro ---------- */

  const AIR_S = 2.9; // lo que dura en pantalla el vuelo, sea cual sea el real
  const ROLL_S = 0.9;
  const TEE_CAM = new THREE.Vector3(0, 1.75, 6.2);
  const TEE_LOOK = new THREE.Vector3(0, 1, -60);
  const camGoal = TEE_CAM.clone();
  const lookGoal = TEE_LOOK.clone();
  const look = lookGoal.clone();
  cam.position.copy(camGoal);
  const top = new THREE.PerspectiveCamera(45, 1.33, 1, 3000);
  const clock = new THREE.Clock();
  // En movimiento se pinta con menos píxeles, que no se nota; al quedar quieto, un cuadro con toda la nitidez.
  const MOVING = small ? 1.25 : 1.6;
  const STILL = 2;
  const QUALITY = [1, 0.8, 0.62]; // fracción de MOVING; baja sola si el teléfono no alcanza
  let quality = 0;
  let sharp = false;
  let boxW = 0, boxH = 0; // tamaño del escenario; se mide solo cuando cambia
  let ambient = true; // banderas y agua en reposo; se apagan si pintarlas traba la página
  let lag = 0;
  let idled = false; // el cuadro anterior fue de reposo
  let slow = 0;
  let shot = null; // { sh, s, done }: golpe en el aire y segundos que lleva
  let dead = false;
  let covered = false;
  let onScreen = true;
  let flatHidden = false;
  let sized = '';
  let calm = 0; // segundos sin nada que mover
  let lastDraw = 0;

  const wake = () => { calm = 0; R.shadowMap.needsUpdate = true; };

  function resize() {
    boxW = stage.clientWidth;
    boxH = stage.clientHeight;
    if (fit()) wake();
  }
  // Ajusta el lienzo al tamaño y a la nitidez del momento. Devuelve true si cambió.
  function fit() {
    const w = boxW, h = boxH;
    if (dead || !w || !h) return false;
    const dpr = devicePixelRatio || 1;
    const ratio = sharp ? Math.min(dpr, STILL) : Math.min(dpr, MOVING) * QUALITY[quality];
    const key = w + 'x' + h + '@' + ratio;
    if (key === sized) return false;
    sized = key;
    R.setPixelRatio(ratio);
    R.setSize(w, h, false);
    cam.aspect = w / h;
    cam.fov = w < h * 1.2 ? 62 : 55;
    cam.updateProjectionMatrix();
    return true;
  }
  // Solo cuenta con la bola en el aire, que es cuando se nota.
  function watchSpeed(dt) {
    slow = dt > (quality ? 0.04 : 0.026) ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow < 8 || quality === QUALITY.length - 1) return;
    slow = 0;
    quality += 1;
    fit();
  }

  function waveFlags(t) {
    const p = clothG.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      p.setZ(i, (Math.sin(t * 4.2 - x * 4.5) * 0.11 + Math.sin(t * 2.3 - x * 2) * 0.05) * x);
    }
    p.needsUpdate = true;
  }

  function endPose(sh) {
    const carry = Math.max(6, sh.land[0]);
    const k = clamp(carry / 90, 0.3, 1);
    lookGoal.set(sh.side * 0.35, Math.min(14, carry * 0.07), -carry * 0.42);
    camGoal.set(sh.side * 0.1 + 12 * k, 7 * k + carry * 0.055, 18 * k);
  }
  let resting = null; // último vuelo dibujado; decide desde dónde se mira en reposo
  function restPose() {
    if (resting) { endPose(resting); return; }
    camGoal.copy(TEE_CAM);
    lookGoal.copy(TEE_LOOK);
  }
  function showLanding(sh) {
    landRing.position.copy(P(sh.land[0], 0.07, sh.land[1]));
    landRing.visible = true;
    if (lines.roll) lines.roll.visible = true;
  }
  function advanceShot(dt) {
    const { sh } = shot;
    const pts = sh.pts;
    shot.s = reduceQuery.matches ? AIR_S + ROLL_S : shot.s + dt;
    const u = Math.min(1, shot.s / AIR_S) * (pts.length - 1);
    const i = Math.floor(u);
    const a = pts[i], b = pts[Math.min(pts.length - 1, i + 1)], f = u - i;
    ball.position.set(a[2] + (b[2] - a[2]) * f, a[1] + (b[1] - a[1]) * f + BALL_R, -(a[0] + (b[0] - a[0]) * f));
    for (const line of [lines.air, lines.ground]) {
      line.material.uniforms.head.value = u >= pts.length - 1 ? 1 : (u + 1) / pts.length;
      line.material.uniforms.tip.value.copy(ball.position);
    }
    if (lines.drop && !lines.drop.visible && -ball.position.z >= -tag.position.z) lines.drop.visible = tag.visible = true;
    if (view !== 'ar') {
      const v = ball.position;
      const k = clamp(sh.carry / 110, 0.28, 1);
      camGoal.set(v.x + 20 * k, Math.max(2.2, v.y * 0.72 + 3.4 * k), v.z + 26 * k);
      lookGoal.copy(v);
    }
    if (shot.s < AIR_S) return;

    if (!landRing.visible) showLanding(sh);
    const r = 1 - (1 - Math.min(1, (shot.s - AIR_S) / ROLL_S)) ** 3;
    ball.position.copy(P(sh.land[0] + sh.roll * r, BALL_R, sh.land[1] + (sh.side - sh.land[1]) * r));
    if (lines.roll) {
      lines.roll.material.uniforms.head.value = r;
      lines.roll.material.uniforms.tip.value.copy(ball.position);
    }
    if (shot.s < AIR_S + ROLL_S) return;
    restPose();
    const { done } = shot;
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
      camGoal.set(f.x, Math.max(chip ? 26 : 70, -f.z * 0.55 + (chip ? 18 : 40)), f.z + (chip ? 10 : 25));
      lookGoal.set(f.x, 0, f.z - (chip ? 8 : 20));
    }
    const reduce = reduceQuery.matches;
    cam.position.lerp(camGoal, reduce ? 1 : 1 - Math.exp(-2.6 * dt)); // igual de suave a 60 que a 120 Hz
    look.lerp(lookGoal, reduce ? 1 : 1 - Math.exp(-3.4 * dt));
    cam.lookAt(look);
    sky.position.copy(cam.position);
    return cam.position.distanceTo(camGoal) + look.distanceTo(lookGoal) > 0.05;
  }

  // Lo que depende de dónde quedó la cámara: tamaño legible de la bola, su sombra y la luz que la sigue.
  function dress(t) {
    const away = cam.position.distanceTo(ball.position);
    const size = Math.max(1, away * 0.011 / BALL_R);
    ball.scale.setScalar(size);
    const up = ball.position.y - BALL_R;
    shade.position.set(ball.position.x, 0.06, ball.position.z);
    shade.scale.setScalar(BALL_R * size * (3 + Math.min(4, up * 0.12)));
    shade.material.opacity = 1 / (1 + up * 0.05);
    shade.visible = view !== 'ar';
    const ring = Math.max(1, cam.position.distanceTo(landRing.position) * 0.022);
    landRing.scale.setScalar(ring * (reduceQuery.matches ? 1 : 1 + Math.sin(t * 3) * 0.1));
    // La zona con sombras sigue a la bola a saltos: rehacerlas es caro. La de la bola es `shade`.
    const x = Math.round(ball.position.x / 24) * 24, z = Math.round((ball.position.z - 25) / 24) * 24;
    if (sun.target.position.x !== x || sun.target.position.z !== z) R.shadowMap.needsUpdate = true;
    sun.target.position.set(x, 0, z);
    sun.position.copy(sunDir).multiplyScalar(200).add(sun.target.position);
  }

  function renderMiniMap(sw, sh) {
    const w = Math.round(Math.min(132, sw * 0.22));
    const h = Math.round(w * 0.78);
    if (h >= sh * 0.42) return;
    const x = sw - w - 10;
    const y = 10;
    const f = ball.position;
    const high = chip ? 30 : 90;
    top.position.set(f.x, Math.max(high, -f.z * 0.6 + high * 0.66), f.z - 10);
    top.lookAt(f.x, 0, f.z - (chip ? 14 : 40));
    top.aspect = w / h;
    top.updateProjectionMatrix();
    const tagOn = tag.visible, skyOn = sky.visible;
    tag.visible = sky.visible = signs.visible = false; // desde arriba no se ven o no se leen
    half.set(w / 2, h / 2);
    R.setScissorTest(true);
    R.setScissor(x - 1, y - 1, w + 2, h + 2); // un filo dorado alrededor
    R.setViewport(x - 1, y - 1, w + 2, h + 2);
    R.setClearColor(GOLD);
    R.clear();
    R.setScissor(x, y, w, h);
    R.setViewport(x, y, w, h);
    R.render(S, top);
    R.setScissorTest(false);
    tag.visible = tagOn;
    sky.visible = skyOn;
    signs.visible = true;
  }

  function frame() {
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;
    const flying = !!shot;
    if (shot) advanceShot(dt); // también con la sección oculta: al caer pasa el turno
    if (dead || covered || !onScreen) return;
    const sw = boxW, sh = boxH;
    if (!sw || !sh) return;

    if (idled) {
      idled = false;
      lag = dt > 0.045 ? lag + 1 : Math.max(0, lag - 0.25);
      if (lag >= 4) ambient = false;
    }
    const moving = moveCamera(dt) || flying || (!!vtex && (view === 'ar' || view === 'screen'));
    if (flying) watchSpeed(dt);
    calm = moving ? 0 : calm + dt;
    const reduce = reduceQuery.matches;
    if (moving ? sharp : !sharp && calm > 0.25) {
      sharp = !moving;
      fit(); // cambiar el tamaño borra el lienzo: este mismo cuadro lo vuelve a pintar
    } else if (sharp && calm > 0.1) {
      // En reposo basta con mover las banderas y el agua a unos 24 cuadros, o nada con movimiento reducido.
      if (reduce || !ambient || t - lastDraw < 0.04) return;
      idled = true;
    }
    lastDraw = t;

    if (!reduce && world.visible) waveFlags(t);
    if (waterU && !reduce) waterU.t.value = t;
    dress(t);
    fitVideo(sw, sh);
    half.set(sw / 2, sh / 2);
    R.setViewport(0, 0, sw, sh);
    R.render(S, cam);
    if (view !== 'aerial' && view !== 'ar') renderMiniMap(sw, sh);

    if (!flatHidden) {
      flatHidden = true;
      if (flat) flat.style.visibility = 'hidden';
    }
  }
  // Si un cuadro falla, la app vuelve al dibujo plano en vez de quedarse congelada.
  function safeFrame() {
    try {
      frame();
    } catch (err) {
      console.warn('Campo 3D detenido', err);
      lose();
    }
  }

  /* ---------- Contrato con la app ---------- */

  const built = {};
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
    seen.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    R.domElement.remove(); // si no, taparía el dibujo plano
    if (flat) flat.style.visibility = 'visible';
    window.GM3D = null;
    R.dispose();
  }
  function lose() {
    if (dead) return;
    dispose();
    window.dispatchEvent(new Event('gm3d-lost'));
  }
  const onVisibility = () => R.setAnimationLoop(document.hidden ? null : safeFrame);
  const sizes = new ResizeObserver(resize);
  const seen = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    wake();
  });

  window.GM3D = {
    // st: { target, rings, apexText }; c: el campo de catalog.js
    update(st, c) {
      const unit = (window.GMU && window.GMU.u()) || 'yd';
      writeTag(st.apexText);
      if (changed('scenery', c.id)) { buildScenery(c); applyView(); }
      if (changed('greens', c.id + '|' + st.target + '|' + st.rings)) { buildGreens(c, st.target, st.rings); wake(); }
      if (changed('signs', unit + chip)) { buildSigns(unit); wake(); }
      calm = 0;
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
      if (!shot) restPose(); // cámara y vista aérea mueven el punto de vista: aquí vuelve a su sitio
      applyView();
    },
    // Tapado por Perfil o Mapa: la bola sigue su curso, pero no se gasta en pintar.
    cover(on) {
      if (covered !== on) wake();
      covered = on;
    },
    resize,
    shot(sh, done) {
      shot = { sh, s: 0, done };
      resting = sh;
      buildLines(sh);
      wake();
    },
    // Un vuelo ya terminado, o el campo listo para pegar.
    rest(sh) {
      shot = null;
      resting = sh;
      clearLines();
      if (sh) {
        buildLines(sh);
        showLanding(sh);
        if (lines.drop) lines.drop.visible = tag.visible = true;
        ball.position.copy(P(sh.land[0] + sh.roll, BALL_R, sh.side));
      } else ball.position.set(0, BALL_R + 0.055, 0);
      restPose();
      wake();
    },
    dispose
  };

  // El shader del trazo se compila ahora y no al pegar el primer golpe.
  buildLines({ pts: [[1, 2, 0], [2, 0, 0]], land: [2, 0], roll: 0, side: 0 });
  R.compile(lines.air, cam, S);

  window.GM3D.rest(null);
  sizes.observe(stage);
  seen.observe(stage);
  resize();
  R.setAnimationLoop(safeFrame);
  document.addEventListener('visibilitychange', onVisibility);
  R.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    lose();
  }, { once: true });

  window.dispatchEvent(new Event('gm3d'));
}
