// Datos guardados en el navegador. Las claves gm_* y su formato no deben cambiar:
// todas guardan JSON, menos gm_unit, que es texto plano ("yd" o "m").
import { clamp } from './flight.js';
import { normUnit } from './units.js';

export const MAX_PLAYERS = 8;
export const MAX_HIST = 40;
const MAX_NAME = 24;

// getArea es una función porque leer localStorage puede lanzar si el navegador lo bloquea.
export function createStore(getArea) {
  const read = (k) => { try { return getArea().getItem('gm_' + k); } catch (e) { return null; } };
  const write = (k, v) => { try { getArea().setItem('gm_' + k, v); } catch (e) {} };
  const store = {
    get(k, d) { try { return JSON.parse(read(k)) ?? d; } catch (e) { return d; } },
    set(k, v) { write(k, JSON.stringify(v)); },
    num(k, d, min, max) {
      const n = +store.get(k, d);
      return Number.isFinite(n) ? clamp(n, min, max) : d;
    },
    oneOf(k, allowed, d) {
      const v = store.get(k, d);
      return allowed.includes(v) ? v : d;
    },
    getUnit: () => normUnit(read('unit')),
    setUnit: (v) => write('unit', normUnit(v)),
    getAim() {
      const raw = store.get('aim', null);
      if (!raw || typeof raw !== 'object') return { x: 0.5, y: 0.78 };
      const x = +raw.x, y = +raw.y;
      if (!Number.isFinite(x) || !Number.isFinite(y)) return { x: 0.5, y: 0.78 };
      return { x: Math.min(0.92, Math.max(0.08, x)), y: Math.min(0.92, Math.max(0.08, y)) };
    },
    setAim(v) { store.set('aim', { x: v.x, y: v.y }); }
  };
  return store;
}

const num = (v) => { const n = +v; return Number.isFinite(n) ? n : 0; };
const numOrNull = (v) => (v == null || !Number.isFinite(+v) ? null : +v);

export const cleanName = (s) => String(s).replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
export const newPlayer = (n) => ({ n, shots: 0, pts: 0, best: 0 });

export function normPlayers(list) {
  if (!Array.isArray(list) || !list.length) return [newPlayer('Jugador 1')];
  return list.slice(0, MAX_PLAYERS).map((raw) => {
    const p = raw || {};
    return {
      n: cleanName(p.n || 'Jugador') || 'Jugador',
      shots: Math.max(0, Math.round(num(p.shots))),
      pts: Math.max(0, Math.round(num(p.pts))),
      best: Math.max(0, num(p.best))
    };
  });
}

export const normTurn = (turn, count) =>
  (Number.isInteger(turn) && turn >= 0 && turn < count ? turn : 0);

const SOURCES = ['prueba', 'video', 'camara'];

export function normHist(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((r) => r && typeof r.pl === 'string').slice(0, MAX_HIST).map((r) => ({
    pl: r.pl.slice(0, MAX_NAME),
    club: String(r.club || '').slice(0, 40),
    clubMph: num(r.clubMph),
    ballMph: num(r.ballMph),
    launch: num(r.launch),
    carry: num(r.carry),
    total: num(r.total),
    apex: num(r.apex),
    time: num(r.time),
    side: num(r.side),
    sideKnown: !!r.sideKnown,
    tempo: numOrNull(r.tempo),
    pts: numOrNull(r.pts),
    game: String(r.game || 'free'),
    ballEst: !!r.ballEst,
    launchEst: !!r.launchEst,
    source: SOURCES.includes(r.source) ? r.source : 'camara',
    net: !!r.net
  }));
}
