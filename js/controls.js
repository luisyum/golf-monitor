// Controles con el comportamiento de iOS, hechos sobre elementos nativos del navegador.

// Control segmentado: botones de opción de verdad (se mueven con las flechas) y un fondo que se desliza.
// label() y options() son funciones para poder rehacer los textos al cambiar de idioma.
export function createSeg(host, { name, label, options, value, onChange }) {
  let current = value;
  const place = () => {
    const i = options().findIndex(([v]) => v === current);
    host.style.setProperty('--i', String(Math.max(0, i)));
    for (const input of host.querySelectorAll('input')) input.checked = input.value === current;
  };
  function render() {
    const list = options();
    host.setAttribute('role', 'radiogroup');
    host.setAttribute('aria-label', label());
    host.style.setProperty('--n', String(list.length));
    host.innerHTML = '<span class="thumb" aria-hidden="true"></span>' + list.map(([v, text, long]) =>
      `<label><input type="radio" name="${name}" value="${v}"${long ? ` aria-label="${long}"` : ''}><span>${text}</span></label>`).join('');
    place();
  }
  host.addEventListener('change', (e) => {
    current = e.target.value;
    place();
    onChange(current);
  });
  render();
  return { render, get: () => current, set(v) { current = v; place(); } };
}

// Pinta la parte recorrida del deslizador y dice el valor a los lectores de pantalla.
export function syncRange(input, output, text) {
  const min = +input.min, max = +input.max;
  input.style.setProperty('--p', ((+input.value - min) / (max - min) * 100).toFixed(1) + '%');
  input.setAttribute('aria-valuetext', text);
  output.textContent = text;
}
