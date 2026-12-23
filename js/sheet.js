// Hojas que suben desde abajo y se cierran arrastrando, y avisos de confirmación. Usan <dialog>:
// el navegador se encarga del foco, de Escape y de que lo de atrás quede inactivo.
import { reducedMotion } from './field2d.js';

const LEAVE_MS = 320;

// ¿Se cierra al soltar? Con un tirón hacia abajo, o si ya bajó más de un tercio y no viene subiendo.
// dy en px, velocity en px/ms (positiva hacia abajo).
export const shouldDismiss = ({ dy, velocity, height }) =>
  dy > 0 && (velocity > 0.5 || (velocity > -0.2 && dy > height * 0.33));

function trackDrag(dialog, onDismiss) {
  let from = null, last = null, velocity = 0;
  const begin = (y, t) => { from = y; last = { y, t }; velocity = 0; dialog.classList.add('dragging'); };
  const move = (y, t) => {
    const dy = y - from;
    if (t > last.t) velocity = 0.7 * (y - last.y) / (t - last.t) + 0.3 * velocity;
    last = { y, t };
    dialog.style.transform = `translateY(${Math.max(0, dy).toFixed(1)}px)`;
  };
  const end = (t) => {
    if (from == null) return;
    const dy = last.y - from;
    if (t - last.t > 90) velocity = 0; // se detuvo antes de soltar
    from = null;
    dialog.classList.remove('dragging');
    dialog.style.transform = '';
    if (shouldDismiss({ dy, velocity, height: dialog.offsetHeight })) onDismiss();
  };

  // La cabecera se arrastra siempre, con dedo o ratón.
  const head = dialog.querySelector('.sheet-head');
  head.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    head.setPointerCapture(e.pointerId);
    begin(e.clientY, e.timeStamp);
  });
  head.addEventListener('pointermove', (e) => { if (from != null) move(e.clientY, e.timeStamp); });
  head.addEventListener('pointerup', (e) => end(e.timeStamp));
  head.addEventListener('pointercancel', (e) => end(e.timeStamp + 1000));

  // El contenido, solo si ya está arriba del todo y se tira hacia abajo; si no, se desplaza normal.
  const body = dialog.querySelector('.sheet-body');
  let touch = null;
  body.addEventListener('touchstart', (e) => {
    const usable = e.touches.length === 1 && !e.target.closest('input');
    touch = usable ? { x: e.touches[0].clientX, y: e.touches[0].clientY, decided: false } : null;
  }, { passive: true });
  body.addEventListener('touchmove', (e) => {
    if (!touch) return;
    const { clientX, clientY } = e.touches[0];
    if (!touch.decided) {
      const dx = clientX - touch.x, dy = clientY - touch.y;
      if (body.scrollTop > 0 || dy <= 0 || Math.abs(dx) > dy) { touch = null; return; }
      touch.decided = true;
      begin(clientY, e.timeStamp);
    }
    e.preventDefault();
    move(clientY, e.timeStamp);
  }, { passive: false });
  const lift = (e) => { if (touch && touch.decided) end(e.timeStamp); touch = null; };
  body.addEventListener('touchend', lift);
  body.addEventListener('touchcancel', lift);
}

// Abrir una hoja agrega un paso al historial: el gesto o botón de atrás del navegador la cierra,
// en vez de salir de la app. No hay un gesto lateral propio que compita con el de Safari.
export function createSheets(dialogs) {
  const root = document.documentElement;
  let current = null;

  function finish(dialog) {
    dialog.close();
    root.classList.remove('sheet-open');
  }
  function close(fromHistory = false) {
    const dialog = current;
    if (!dialog) return;
    current = null;
    dialog.classList.remove('in');
    if (reducedMotion()) finish(dialog);
    else setTimeout(() => { if (current !== dialog) finish(dialog); }, LEAVE_MS);
    if (!fromHistory && history.state && history.state.sheet) history.back();
  }
  function open(dialog) {
    if (current === dialog) return;
    if (!dialog.open) dialog.showModal();
    current = dialog;
    root.classList.add('sheet-open');
    dialog.querySelector('.sheet-body').scrollTop = 0;
    requestAnimationFrame(() => { if (current === dialog) dialog.classList.add('in'); });
    history.pushState({ sheet: dialog.id }, '');
  }

  for (const dialog of dialogs) {
    trackDrag(dialog, () => close());
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog || e.target.closest('[data-close]')) close(); // el fondo cuenta como <dialog>
    });
  }
  if (history.state && history.state.sheet) history.replaceState(null, ''); // recarga con una hoja abierta
  addEventListener('popstate', () => close(true));
  return { open, close };
}

// Aviso de iOS con Cancelar y una acción. Resuelve true si se confirma.
export function createConfirm(dialog) {
  const part = (name) => dialog.querySelector(`[data-part="${name}"]`);
  return ({ title, body, action, cancel }) => new Promise((resolve) => {
    part('title').textContent = title;
    part('body').textContent = body;
    part('ok').textContent = action;
    part('cancel').textContent = cancel;
    let answer = false;
    part('ok').onclick = () => { answer = true; dialog.close(); };
    part('cancel').onclick = () => dialog.close();
    dialog.onclose = () => resolve(answer);
    dialog.showModal();
  });
}
