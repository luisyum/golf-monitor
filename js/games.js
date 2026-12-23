// Reglas de los juegos: dónde va la bandera y cuántos puntos da cada golpe. Sin DOM.
import { YD } from './units.js';
import { ES } from './i18n.js';

export const LADDER_YARDS = [10, 20, 30];
const ladderTarget = (step) => [LADDER_YARDS[step] * YD, 0];

export function makeTarget(game, { course, club, ladder }, rnd = Math.random) {
  if (game === 'pin') {
    const base = course.targets[Math.floor(rnd() * course.targets.length)];
    return [Math.round(base[0] * (0.85 + rnd() * 0.3)), Math.round((rnd() - 0.5) * 10)];
  }
  if (game === 'target') return [Math.round(club.launch > 25 ? 40 : 60 + rnd() * 90), 0];
  if (game === 'ladder') return ladderTarget(ladder);
  return null;
}

// Pares [límite, puntos]: gana el primer límite que el valor no alcanza.
const PIN = [[2, 10], [5, 5], [10, 2]];
const RINGS = [[2, 25], [5, 15], [9, 10], [14, 5]];
const LADDER_REACH = 3;
const TEMPO = [[0.25, 10], [0.5, 6], [1, 3]];
const tier = (value, steps) => {
  const hit = steps.find(([limit]) => value < limit);
  return hit ? hit[1] : 0;
};

// Radios (en yardas) de los anillos que se dibujan alrededor de la bandera: los mismos que dan puntos.
const limits = (steps) => steps.map(([limit]) => limit).reverse();
export const ringYards = (game) => ({ pin: limits(PIN), target: limits(RINGS), ladder: [LADDER_REACH] }[game] || []);

// shot: resultado de simulate(). F: formato de distancia en la unidad elegida. t: textos del idioma.
// Devuelve { pts, msg } y, en la escalera, también el escalón siguiente en `ladder`.
export function scoreShot({ game, target, ladder }, shot, { clubMph, tempo }, F, t = ES) {
  if (game === 'speed') {
    const pts = Math.round(clubMph / 10);
    return { pts, msg: t.sSpeed(clubMph.toFixed(0), pts) };
  }
  if (game === 'tempo') {
    if (tempo == null) return { pts: 0, msg: t.sTempoNone };
    const pts = tier(Math.abs(tempo - 3), TEMPO);
    return { pts, msg: t.sTempo(tempo.toFixed(1), pts) };
  }
  if (game !== 'pin' && game !== 'target' && game !== 'ladder') {
    return { pts: 0, msg: t.sFree(F(shot.carry, 0), F(shot.total, 0)) };
  }
  if (!target) return { pts: 0, msg: t.sNoPin };

  const d = Math.hypot(shot.land[0] + shot.roll - target[0], shot.side - target[1]) / YD;
  const away = F(d * YD, 1);
  if (game === 'pin') {
    const pts = tier(d, PIN);
    return { pts, msg: t.sPin(away, pts) };
  }
  if (game === 'target') {
    const pts = tier(d, RINGS);
    return { pts, msg: t.sTarget(away, pts) };
  }

  const stepText = (step) => F(ladderTarget(step)[0], 0);
  if (!(d < LADDER_REACH)) return { pts: 0, ladder, msg: t.sLadderMiss(away, stepText(ladder)) };
  const next = (ladder + 1) % LADDER_YARDS.length;
  const say = next === 0 ? t.sLadderDone : t.sLadderNext;
  return { pts: 10 * (ladder + 1), ladder: next, msg: say(away, stepText(next)) };
}

// Aviso al elegir un juego o mover la bandera.
export function readyText(game, target, F, t = ES) {
  const at = target ? F(target[0], 0) : '';
  if (target && game === 'pin') return t.pinReady(at);
  if (target && game === 'target') return t.targetReady(at);
  if (target && game === 'ladder') return t.ladderReady(at);
  if (game === 'speed') return t.speedReady;
  if (game === 'tempo') return t.tempoReady;
  return t.freeReady;
}
