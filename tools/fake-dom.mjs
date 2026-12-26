// DOM mínimo para arrancar la app dentro de node --test, sin navegador ni dependencias.
// No calcula estilos ni diseño: sirve para probar flujos, textos y datos, no el aspecto.
const VOID = new Set(['meta', 'link', 'input', 'br', 'img']);
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
const decode = (s) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, k) => ENT[k]);

class Emitter {
  listeners = {};
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn); }
  dispatchEvent(event) {
    event.target ||= this;
    for (let el = this; el; el = event.bubbles === false ? null : el.parentNode) {
      if (el['on' + event.type]) el['on' + event.type](event);
      for (const fn of [...(el.listeners[event.type] || [])]) fn(event);
    }
    return true;
  }
}

// Contexto 2D que no pinta: revisa que ninguna coordenada sea inválida y anota los textos.
function context(canvas) {
  const log = canvas.log = { calls: 0, texts: [] };
  const known = {
    measureText: (s) => ({ width: s.length * 6 }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} })
  };
  return new Proxy({}, {
    get: (target, key) => {
      if (key in target) return target[key];
      return (...args) => {
        log.calls += 1;
        for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`ctx.${key}(${args})`);
        if (key === 'fillText') log.texts.push(args[0]);
        return known[key] ? known[key](...args) : undefined;
      };
    },
    set: (target, key, value) => { target[key] = value; return true; }
  });
}

class Node extends Emitter {
  constructor(tag) {
    super();
    this.tag = tag;
    this.attrs = {};
    this.childNodes = [];
    this.parentNode = null;
    this.style = { setProperty(k, v) { this[k] = v; } };
    this.box = { width: 340, height: 250 };
    this.scrollTop = 0;
    this.open = false;
    this.classList = {
      has: (c) => (this.attrs.class || '').split(/\s+/).includes(c),
      contains: (c) => this.classList.has(c),
      add: (...cs) => cs.forEach((c) => { if (!this.classList.has(c)) this.attrs.class = ((this.attrs.class || '') + ' ' + c).trim(); }),
      remove: (...cs) => { this.attrs.class = (this.attrs.class || '').split(/\s+/).filter((c) => !cs.includes(c)).join(' '); },
      toggle: (c, on = !this.classList.has(c)) => { this.classList[on ? 'add' : 'remove'](c); return on; }
    };
    this.dataset = new Proxy({}, { get: (_, k) => this.attrs['data-' + String(k).replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())] });
  }
  get children() { return this.childNodes.filter((n) => n instanceof Node); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  setAttribute(k, v) { if (v === undefined) throw new Error('atributo sin valor: ' + k); this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  get id() { return this.attrs.id || ''; }
  get className() { return this.attrs.class || ''; }
  set className(v) { this.attrs.class = v; }
  get hidden() { return 'hidden' in this.attrs; }
  set hidden(v) { if (v) this.attrs.hidden = ''; else delete this.attrs.hidden; }
  get min() { return this.attrs.min; }
  get max() { return this.attrs.max; }
  get value() { return this.val ?? this.attrs.value ?? ''; }
  set value(v) { this.val = String(v); }
  get checked() { return this.on ?? 'checked' in this.attrs; }
  set checked(v) { this.on = !!v; }
  set lang(v) { this.attrs.lang = v; }
  get lang() { return this.attrs.lang; }
  get visible() { for (let n = this; n; n = n.parentNode) if (n.hidden) return false; return true; }
  get clientWidth() { return this.visible ? this.box.width : 0; }
  get clientHeight() { return this.visible ? this.box.height : 0; }
  scrollTo() {}
  get offsetHeight() { return this.clientHeight; }
  getBoundingClientRect() { return { left: 0, top: 0, bottom: this.box.height, right: this.box.width, ...this.box }; }
  get textContent() { return this.childNodes.map((n) => (typeof n === 'string' ? n : n.textContent)).join(''); }
  set textContent(v) { if (v === undefined) throw new Error('texto sin valor en ' + this.id); this.childNodes = [String(v)]; }
  get innerHTML() { return this.html || ''; }
  set innerHTML(v) {
    if (/undefined|NaN|\[object/.test(v)) throw new Error('HTML dañado en #' + this.id + ': ' + v.slice(0, 200));
    this.html = v;
    this.childNodes = parse(v);
    for (const n of this.children) n.parentNode = this;
  }
  append(...nodes) { for (const n of nodes) { n.parentNode = this; this.childNodes.push(n); } }
  insertBefore(n, ref) { n.parentNode = this; this.childNodes.splice(ref ? this.childNodes.indexOf(ref) : this.childNodes.length, 0, n); }
  get firstChild() { return this.childNodes[0] || null; }
  remove() { const p = this.parentNode; if (p) p.childNodes = p.childNodes.filter((n) => n !== this); this.parentNode = null; }
  *walk() { for (const n of this.children) { yield n; yield* n.walk(); } }
  matches(selector) { return selector.split(',').some((s) => matches(this, s.trim())); }
  closest(selector) { for (let n = this; n; n = n.parentNode) if (n.matches && n.matches(selector)) return n; return null; }
  querySelectorAll(selector) { return [...this.walk()].filter((n) => n.matches(selector)); }
  querySelector(selector) { for (const n of this.walk()) if (n.matches(selector)) return n; return null; }
  getContext() { return (this.ctx ||= context(this)); }
  click() {
    if (!this.visible) throw new Error('clic en algo oculto: ' + (this.id || this.tag));
    this.dispatchEvent({ type: 'click' });
  }
  focus() {}
  setPointerCapture() {}
  showModal() { this.open = true; }
  close() { this.open = false; this.dispatchEvent({ type: 'close', bubbles: false }); }
  play() { return Promise.resolve(); }
  pause() {}
  load() {}
}

function matches(el, selector) {
  const parts = selector.split(/\s*(>)\s*|\s+/).filter(Boolean);
  let last = parts.pop();
  for (const [, sel] of last.matchAll(/:not\(([^)]+)\)/g)) if (matches(el, sel)) return false;
  last = last.replace(/:not\([^)]+\)/g, '');
  for (const [, mark, name, attr, value] of last.matchAll(/([.#]?)([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]/g)) {
    if (attr) { if (!(attr in el.attrs) || (value !== undefined && el.attrs[attr] !== value)) return false; }
    else if (mark === '#' ? el.id !== name : mark === '.' ? !el.classList.has(name) : el.tag !== name) return false;
  }
  if (!parts.length) return true;
  if (parts[parts.length - 1] === '>') return !!el.parentNode && matches(el.parentNode, parts.slice(0, -1).join(' '));
  for (let p = el.parentNode; p; p = p.parentNode) if (p.attrs && matches(p, parts.join(' '))) return true;
  return false;
}

function parse(source) {
  const top = new Node('#root');
  let at = top;
  const raw = source.replace(/<!--[\s\S]*?-->|<!DOCTYPE[^>]*>/gi, '').replace(/(<(script|style)\b[^>]*>)[\s\S]*?(<\/\2>)/g, '$1$3');
  for (const [, end, tag, attrs, self, text] of raw.matchAll(/<(\/?)([\w-]+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g)) {
    if (text !== undefined) { at.childNodes.push(decode(text)); continue; }
    if (end) {
      if (at.tag !== tag) throw new Error(`etiqueta mal cerrada: </${tag}> dentro de <${at.tag}>`);
      at = at.parentNode;
      continue;
    }
    const el = new Node(tag);
    for (const [, k, v] of attrs.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) el.attrs[k] = decode(v || '');
    at.append(el);
    if (!self && !VOID.has(tag)) at = el;
  }
  if (at !== top) throw new Error('etiqueta sin cerrar: <' + at.tag + '>');
  return top.childNodes;
}
export { parse };

// Pone en globalThis lo que usa la app y devuelve herramientas para manejarla desde una prueba.
export function installDom(page, { saved = {}, dark = false, reduce = false, small = false, languages = ['es-MX'] } = {}) {
  const html = parse(page).find((n) => n.tag === 'html');
  const document = Object.assign(new Emitter(), {
    documentElement: html,
    hidden: false,
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    createElement: (tag) => new Node(tag)
  });
  const win = new Emitter();
  let now = 1000;
  let queue = [];
  let timers = [];
  const data = { ...saved };
  const media = {};
  const define = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  const states = [null];
  const history = {
    get state() { return states[states.length - 1]; },
    pushState(s) { states.push(s); },
    replaceState(s) { states[states.length - 1] = s; },
    back() { states.pop(); win.dispatchEvent({ type: 'popstate' }); }
  };
  const env = {
    window: globalThis, document, history,
    navigator: { languages },
    location: { protocol: 'http:' },
    localStorage: { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } },
    matchMedia: (q) => (media[q] ||= Object.assign(new Emitter(), { matches: q.includes('dark') ? dark : q.includes('reduced') ? reduce : q.includes('max-width') ? small : false })),
    requestAnimationFrame: (fn) => { queue.push(fn); return queue.length; },
    cancelAnimationFrame: () => {},
    setTimeout: (fn, ms = 0) => timers.push({ fn, at: now + ms }),
    clearTimeout: (id) => { if (timers[id - 1]) timers[id - 1].fn = null; },
    ResizeObserver: class { constructor(fn) { this.fn = fn; } observe() { this.fn(); } disconnect() {} },
    IntersectionObserver: class { observe() {} disconnect() {} },
    addEventListener: win.addEventListener.bind(win),
    dispatchEvent: win.dispatchEvent.bind(win),
    Event: class { constructor(type) { this.type = type; } },
    scrollTo: () => {}, scrollY: 0, innerHeight: 800, devicePixelRatio: 2, GM3D: null
  };
  const before = {};
  for (const [k, v] of Object.entries(env)) { before[k] = Object.getOwnPropertyDescriptor(globalThis, k); define(k, v); }
  const realNow = performance.now;
  performance.now = () => now;

  const $ = (id) => html.querySelector('#' + id);
  return {
    data, document, media, $,
    // Deja pasar el tiempo, cuadro a cuadro, con sus temporizadores.
    run(ms) {
      for (const end = now + ms; now < end;) {
        now += 16;
        const frames = queue;
        queue = [];
        for (const fn of frames) fn(now);
        for (const t of timers) if (t.fn && t.at <= now) { const { fn } = t; t.fn = null; fn(); }
      }
    },
    click(selector) {
      const el = html.querySelector(selector);
      if (!el) throw new Error('no existe ' + selector);
      el.click();
    },
    choose(segId, value) { // como tocar una opción de un control segmentado
      const input = $(segId).querySelectorAll('input').find((i) => i.value === value);
      if (!input || !input.visible) throw new Error('no se puede elegir ' + segId + ' ' + value);
      input.dispatchEvent({ type: 'change' });
    },
    restore() {
      performance.now = realNow;
      for (const [k, d] of Object.entries(before)) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
    }
  };
}
