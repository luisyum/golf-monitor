// Resumen de la sesión a partir del historial guardado (el golpe más nuevo va primero). Sin DOM.
// Distancias en metros. Lo que no se puede calcular queda en null; nunca se completa.
import { CLUBS } from './catalog.js';
import { simulate, spinFor } from './flight.js';

const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const spread = (list) => (list.length > 1 ? Math.max(...list) - Math.min(...list) : null);

const clubOf = (r) => CLUBS.find((c) => c.n === r.club) || null;

// Clave corta del palo ("7i"). El historial guarda el nombre; uno desconocido se usa tal cual.
export const clubKey = (r) => (clubOf(r) || { id: r.club }).id;

export function summarize(hist) {
  if (!hist.length) return null;
  const col = (k) => hist.map((r) => r[k]);
  const sides = hist.filter((r) => r.sideKnown).map((r) => r.side);
  const carries = col('carry');
  return {
    count: hist.length,
    avgCarry: mean(carries),
    bestCarry: Math.max(...carries),
    minCarry: Math.min(...carries),
    avgTotal: mean(col('total')),
    avgClub: mean(col('clubMph')),
    avgBall: mean(col('ballMph')),
    carrySpread: spread(carries),
    lateralSpread: spread(sides),
    knownSides: sides.length
  };
}

// Un resumen por palo, en el orden de la bolsa. Los palos desconocidos van al final.
export function byClub(hist) {
  const groups = new Map();
  for (const r of hist) {
    const key = clubKey(r);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const place = (key) => {
    const i = CLUBS.findIndex((c) => c.id === key);
    return i < 0 ? CLUBS.length : i;
  };
  return [...groups]
    .map(([key, rows]) => ({ key, name: rows[0].club, ...summarize(rows) }))
    .sort((a, b) => place(a.key) - place(b.key) || b.avgCarry - a.avgCarry);
}

export const filterByClub = (hist, key) => (key ? hist.filter((r) => clubKey(r) === key) : hist);

// Vuelve a calcular el vuelo de un golpe guardado, con el mismo modelo que lo creó.
// La dirección inicial no se guarda, pero sale exacta de desvío / total: sin viento el vuelo es recto.
// Si el palo no se conoce o el resultado no coincide con lo guardado, devuelve null.
export function replay(r) {
  const club = clubOf(r);
  if (!club || !(r.carry > 0)) return null;
  const dir = r.total > 0.4 ? Math.atan2(r.side, r.total) * 180 / Math.PI : 0;
  const shot = simulate(r.ballMph, r.launch, spinFor(club, r.launch), dir);
  return Math.abs(shot.carry - r.carry) > 1 ? null : shot;
}
