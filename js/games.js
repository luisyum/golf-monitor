// Reglas de los juegos: dónde va la bandera y cuántos puntos da cada golpe. Sin DOM.
import { YD } from './units.js';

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
const TEMPO = [[0.25, 10], [0.5, 6], [1, 3]];
const tier = (value, steps) => {
  const hit = steps.find(([limit]) => value < limit);
  return hit ? hit[1] : 0;
};

// shot: resultado de simulate(). F: formato de distancia en la unidad elegida.
// Devuelve { pts, msg } y, en la escalera, también el escalón siguiente en `ladder`.
export function scoreShot({ game, target, ladder }, shot, { clubMph, tempo }, F) {
  if (game === 'speed') {
    const pts = Math.round(clubMph / 10);
    return { pts, msg: 'Swing a ' + clubMph.toFixed(0) + ' mph. +' + pts + '.' };
  }
  if (game === 'tempo') {
    if (tempo == null) return { pts: 0, msg: 'El ritmo se mide con la cámara o con un video, no con Golpear.' };
    const pts = tier(Math.abs(tempo - 3), TEMPO);
    return { pts, msg: 'Ritmo ' + tempo.toFixed(1) + ':1. +' + pts + '.' };
  }
  if (game !== 'pin' && game !== 'target' && game !== 'ladder') {
    return { pts: 0, msg: 'Carry ' + F(shot.carry, 0) + '. Total ' + F(shot.total, 0) + '.' };
  }
  if (!target) return { pts: 0, msg: 'No hay bandera. Elige el juego otra vez.' };

  const d = Math.hypot(shot.land[0] + shot.roll - target[0], shot.side - target[1]) / YD;
  const away = F(d * YD, 1);
  if (game === 'pin') {
    const pts = tier(d, PIN);
    return { pts, msg: 'A ' + away + ' del hoyo. +' + pts + '.' };
  }
  if (game === 'target') {
    const pts = tier(d, RINGS);
    return { pts, msg: 'A ' + away + ' del centro. +' + pts + '.' };
  }

  const head = 'Quedó a ' + away + '. ';
  const stepText = (step) => F(ladderTarget(step)[0], 0) + '.';
  if (!(d < 3)) return { pts: 0, ladder, msg: head + 'Otra vez a ' + stepText(ladder) };
  const next = (ladder + 1) % LADDER_YARDS.length;
  const lead = next === 0 ? 'Escalera completa. Otra vez desde ' : 'Siguiente: ';
  return { pts: 10 * (ladder + 1), ladder: next, msg: head + lead + stepText(next) };
}
