// Unidades de distancia. Por dentro todo está en metros; aquí solo se convierte para mostrar.
export const YD = 0.9144;

export const normUnit = (value) => (value === 'm' ? 'm' : 'yd');

export function createUnits(initial) {
  let unit = normUnit(initial);
  const L = (m) => (unit === 'yd' ? m / YD : m);
  const u = () => unit;
  const F = (m, d = 0) => L(m).toFixed(d) + ' ' + unit;
  return { L, u, F, set(value) { unit = normUnit(value); } };
}
