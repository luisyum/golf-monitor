// Vuelo de la bola: arrastre y sustentación con paso fijo, más un rodado estimado.
// Distancias en metros. Es una simulación de práctica, no una medición.
export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

const MPH_TO_MS = 0.44704;
const MASS = 0.0459;
const RADIUS = 0.02135;
const AREA = Math.PI * RADIUS * RADIUS;
const AIR = 1.2;
const DT = 0.01;
const MAX_TIME = 12;

export function simulate(ballMph, launchDeg, spin, dirDeg) {
  const v0 = Math.max(0, ballMph) * MPH_TO_MS;
  const la = launchDeg * Math.PI / 180;
  const dir = dirDeg * Math.PI / 180;
  let x = 0, y = 0, z = 0;
  let vx = v0 * Math.cos(la) * Math.cos(dir);
  let vy = v0 * Math.sin(la);
  let vz = v0 * Math.cos(la) * Math.sin(dir);
  const pts = [];
  let apex = 0, t = 0;
  const w = spin * 2 * Math.PI / 60;
  while (y >= 0 && t < MAX_TIME) {
    const v = Math.hypot(vx, vy, vz);
    if (v < 0.05) break;
    const S = RADIUS * w / v;
    const Cd = 0.19 + 0.45 * S;
    const Cl = Math.min(0.3, 1.2 * S);
    const k = 0.5 * AIR * AREA * v / MASS;
    vx += (-k * Cd * vx) * DT;
    vz += (-k * Cd * vz) * DT;
    vy += (-9.81 - k * Cd * vy + k * Cl * Math.hypot(vx, vz)) * DT;
    x += vx * DT; y += vy * DT; z += vz * DT; t += DT;
    if (y > apex) apex = y;
    if (Math.round(t * 100) % 3 === 0) pts.push([x, Math.max(0, y), z]);
  }
  if (pts.length < 2) { pts.length = 0; pts.push([0, 0, 0], [Math.max(0, x), 0, z]); }
  const carry = Math.max(0, x);
  const desc = Math.atan2(-vy, Math.hypot(vx, vz) || 1);
  const roll = Math.max(0, carry * (0.14 - desc * 0.17) * (spin < 4000 ? 1.3 : 0.6));
  const total = carry + roll;
  const side = carry > 0.4 ? z + (z / carry) * roll : z;
  return { pts, carry, total, apex, time: t, roll, side, land: [carry, z] };
}

// Efecto del palo, ajustado por el ángulo de salida.
export const spinFor = (club, launch) =>
  club.spin * (0.8 + 0.4 * Math.min(1, launch / (club.launch * 1.6 || 1)));

// Completa un golpe medido o de prueba con los supuestos del palo.
// Devuelve null si no hay una velocidad de palo usable.
export function resolveShot(m, club) {
  const manual = m.source === 'prueba';
  let clubMph = +m.clubMph;
  let launch = m.launch == null ? club.launch : +m.launch;
  let ballMph = m.ballMph == null ? null : +m.ballMph;
  let dir = 0;
  if (manual) {
    clubMph = clamp(clubMph, 20, 130);
    launch = clamp(launch, 2, 50);
    dir = clamp(+m.dir || 0, -15, 15);
  }
  if (!(clubMph > 0) || !Number.isFinite(clubMph)) return null;
  const ballEst = !(ballMph > 0);
  if (ballEst) ballMph = clubMph * club.smash;
  return {
    clubMph, ballMph, launch, dir, ballEst,
    launchEst: manual || m.launch == null,
    sideKnown: manual,
    tempo: m.tempo == null ? null : m.tempo,
    source: m.source || 'camara',
    spin: spinFor(club, launch)
  };
}
