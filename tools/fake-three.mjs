// three.js de mentira: lo justo para ejecutar scene.js en node --test. No dibuja ni compila shaders.
// Lleva la cuenta de lo que se crea y se libera, y revisa en cada cuadro que no haya posiciones inválidas.
export const live = new Set(); // geometrías, materiales y texturas sin liberar
export const renderers = [];

export const [ACESFilmicToneMapping, PCFSoftShadowMap, BackSide, DoubleSide, SRGBColorSpace, RepeatWrapping] = [4, 2, 1, 2, 'srgb', 1000];
export const MathUtils = {
  clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
  degToRad: (d) => d * Math.PI / 180,
  smoothstep: (x, a, b) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); }
};

export class Vector2 {
  constructor(x = 0, y = 0) { this.set(x, y); }
  set(x, y) { this.x = x; this.y = y; return this; }
}
export class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  setScalar(v) { return this.set(v, v, v); }
  copy(v) { return this.set(v.x, v.y, v.z); }
  clone() { return new Vector3(this.x, this.y, this.z); }
  add(v) { return this.set(this.x + v.x, this.y + v.y, this.z + v.z); }
  sub(v) { return this.set(this.x - v.x, this.y - v.y, this.z - v.z); }
  multiplyScalar(k) { return this.set(this.x * k, this.y * k, this.z * k); }
  lerp(v, k) { return this.set(this.x + (v.x - this.x) * k, this.y + (v.y - this.y) * k, this.z + (v.z - this.z) * k); }
  distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
  setFromSphericalCoords(r, phi, theta) {
    return this.set(r * Math.sin(phi) * Math.sin(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.cos(theta));
  }
}
export class Color {
  constructor(v = 0xffffff) { this.set(v); }
  set(v) {
    if (v === undefined || Number.isNaN(v)) throw new Error('color inválido');
    this.v = v instanceof Color ? v.v : v;
    return this;
  }
  lerp() { return this; }
  setHSL(...hsl) { if (!hsl.every(Number.isFinite)) throw new Error('color inválido'); return this; }
}
export class Matrix4 { makeScale() { return this; } }

class Resource {
  constructor() { live.add(this); }
  dispose() { live.delete(this); }
}
export class Float32BufferAttribute {
  constructor(list, size) {
    if (!list.every(Number.isFinite)) throw new Error('vértice inválido');
    this.a = list;
    this.count = list.length / size;
    this.size = size;
  }
  getX(i) { return this.a[i * this.size]; }
  getY(i) { return this.a[i * this.size + 1]; }
  getZ(i) { return this.a[i * this.size + 2]; }
  put(i, k, v) { if (!Number.isFinite(v)) throw new Error('vértice inválido'); this.a[i * this.size + k] = v; }
  setY(i, v) { this.put(i, 1, v); }
  setZ(i, v) { this.put(i, 2, v); }
  setXY(i, x, y) { this.put(i, 0, x); this.put(i, 1, y); }
  setXYZ(i, x, y, z) { this.setXY(i, x, y); this.put(i, 2, z); }
}
export class BufferGeometry extends Resource {
  attributes = {};
  setAttribute(name, value) { this.attributes[name] = value; return this; }
  setIndex(list) {
    if (!list.every((i) => i >= 0 && i < this.attributes.position.count)) throw new Error('índice fuera de rango');
    return this;
  }
  rotateX() { return this; }
  translate() { return this; }
  computeVertexNormals() {}
}
class Solid extends BufferGeometry { // las formas hechas llevan unos pocos vértices de muestra
  constructor(...args) {
    super();
    if (!args.every((v) => typeof v !== 'number' || Number.isFinite(v))) throw new Error('medida inválida');
    this.setAttribute('position', new Float32BufferAttribute([0.1, 4, 0.2, 1, 5, -1, 1.2, 0.3, -90], 3));
    this.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 1, 1], 2));
  }
}
export {
  Solid as SphereGeometry, Solid as ShapeGeometry, Solid as CylinderGeometry, Solid as ConeGeometry, Solid as IcosahedronGeometry,
  Solid as CircleGeometry, Solid as PlaneGeometry, Solid as BoxGeometry, Solid as RingGeometry
};
export class Shape {
  moveTo(x, y) { if (!Number.isFinite(x + y)) throw new Error('trazo inválido'); }
  lineTo(x, y) { this.moveTo(x, y); }
}

class Material extends Resource {
  constructor(options = {}) {
    super();
    for (const [k, v] of Object.entries(options)) if (v === undefined) throw new Error('material: ' + k);
    Object.assign(this, options, { color: new Color(options.color) });
  }
}
export { Material as ShaderMaterial, Material as MeshLambertMaterial, Material as MeshBasicMaterial, Material as SpriteMaterial };
class Texture extends Resource {
  constructor(image) { super(); this.image = image; this.repeat = new Vector2(1, 1); this.offset = new Vector2(); }
}
export { Texture as CanvasTexture, Texture as VideoTexture };

export class Object3D {
  constructor() {
    Object.assign(this, { children: [], visible: true, matrix: new Matrix4(), position: new Vector3(), rotation: new Vector3(), scale: new Vector3(1, 1, 1) });
  }
  add(...items) {
    for (const o of items) {
      if (!(o instanceof Object3D)) throw new Error('add: no es un objeto');
      this.children.push(o);
    }
    return this;
  }
  remove(o) { this.children = this.children.filter((c) => c !== o); }
  clear() { this.children = []; }
  traverse(fn) { fn(this); for (const c of [...this.children]) c.traverse(fn); }
  updateMatrix() {}
  lookAt() {}
}
export { Object3D as Group, Object3D as Scene };
export class Mesh extends Object3D {
  constructor(geometry, material) {
    super();
    if (!(geometry instanceof BufferGeometry) || !(material instanceof Material)) throw new Error('malla incompleta');
    Object.assign(this, { geometry, material });
  }
}
export class InstancedMesh extends Mesh {
  isInstancedMesh = true;
  constructor(geometry, material, count) { super(geometry, material); this.count = count; }
  setMatrixAt(i, m) { if (i >= this.count || !m) throw new Error('copia fuera de rango'); }
  setColorAt() {}
  dispose() {}
}
export class Sprite extends Object3D {
  isSprite = true;
  constructor(material) { super(); this.material = material; this.geometry = null; }
}
class Light extends Object3D {
  isLight = true;
  constructor(color, intensity) {
    super();
    Object.assign(this, { color: new Color(color), intensity, target: new Object3D(), shadow: { mapSize: new Vector3(), camera: {} } });
  }
  dispose() {}
}
export { Light as HemisphereLight, Light as DirectionalLight, Light as SpotLight };
export class Fog { constructor(color) { this.color = new Color(color); } }
export class PerspectiveCamera extends Object3D { updateProjectionMatrix() {} }
export class Clock {
  last = performance.now();
  elapsedTime = 0;
  getDelta() {
    const now = performance.now(), dt = (now - this.last) / 1000;
    this.last = now;
    this.elapsedTime += dt;
    return dt;
  }
}

export class WebGLRenderer {
  constructor() {
    Object.assign(this, { domElement: document.createElement('canvas'), shadowMap: {}, capabilities: { getMaxAnisotropy: () => 8 }, frames: 0, shadows: 0, fail: false });
    renderers.push(this);
  }
  setAnimationLoop(fn) {
    this.loop = fn;
    if (fn && !this.ticking) this.tick();
  }
  tick() {
    this.ticking = !!this.loop;
    if (this.ticking) requestAnimationFrame(() => { if (this.loop) this.loop(); this.tick(); });
  }
  setPixelRatio(v) { this.ratio = v; }
  setSize(w, h) { this.size = [w, h]; }
  setViewport(...box) { if (!box.every(Number.isFinite)) throw new Error('vista inválida'); }
  setScissor(...box) { this.setViewport(...box); }
  setScissorTest() {}
  setClearColor() {}
  clear() {}
  render(scene, camera) {
    if (this.fail) throw new Error('la tarjeta gráfica falló');
    this.frames += 1;
    if (this.shadowMap.needsUpdate) { this.shadows += 1; this.shadowMap.needsUpdate = false; }
    this.scene = scene;
    for (const root of [scene, camera]) {
      root.traverse((o) => {
        const { position: p, scale: s } = o;
        if (![p.x, p.y, p.z, s.x, s.y, s.z].every(Number.isFinite)) throw new Error('posición inválida');
        if (o.material && !live.has(o.material)) throw new Error('usa un material ya liberado');
        if (o.geometry && !live.has(o.geometry)) throw new Error('usa una geometría ya liberada');
      });
    }
  }
  compile(object, camera, scene) { if (!object || !camera || !scene) throw new Error('compile incompleto'); }
  dispose() { this.disposed = true; }
}
