// Pantalla Sesión: resumen, gráficas que se pueden tocar, tabla por palo e historial.
import { summarize, byClub, filterByClub } from './analytics.js';
import { trendChart, dispersionChart, nearest } from './charts.js';
import { createSeg } from './controls.js';
import * as html from './markup.js';

// state.hist es el historial y state.rec el golpe que se ve en el escenario. getT() da los textos.
// onInspect(i), onDelete(i): i es la posición en el historial completo.
export function createSession({ ui, state, U, getT, onInspect, onDelete }) {
  let filter = '';
  let chosen = null; // golpe elegido en la gráfica
  let shown = []; // golpes que pasan el filtro
  let points = [];

  const kind = createSeg(ui.chartSeg, {
    name: 'chart',
    label: () => getT().chartKind,
    options: () => [['dispersion', getT().dispersionTab], ['trend', getT().trendTab]],
    value: 'dispersion',
    onChange: () => renderChart()
  });

  function renderChart() {
    const t = getT();
    const trend = kind.get() === 'trend';
    const sel = shown.indexOf(chosen);
    const w = ui.chart.clientWidth || 340, h = ui.chart.clientHeight || 240;
    const out = (trend ? trendChart : dispersionChart)(shown, { U, t, w, h, sel });
    points = out.points;
    ui.chart.setAttribute('viewBox', `0 0 ${w} ${h}`);
    ui.chart.setAttribute('aria-label', out.label);
    ui.chart.innerHTML = out.svg;
    ui.chartTitle.textContent = trend ? t.trendChart : t.dispersionChart;
    ui.chartNote.hidden = trend || shown.every((r) => r.sideKnown);
    const picked = sel >= 0 && points.some((p) => p.index === sel);
    if (!picked) {
      ui.chartRead.innerHTML = `<span><b>${out.caption}</b><small>${t.tapPoint}</small></span>`;
      return;
    }
    const side = html.sideText(chosen, U, t);
    ui.chartRead.innerHTML = `<span><b>#${shown.length - sel} · ${html.esc(t.savedClub(chosen.club))} · ${U.F(chosen.carry)}</b>` +
      `<small>${t.total} ${U.F(chosen.total)} · ${t.offline} ${side}</small></span>` +
      `<button type="button" class="btn slim" data-shot="${state.hist.indexOf(chosen)}">${t.seeFlight}</button>`;
  }

  function render() {
    if (ui.sesion.hidden) return; // show() la arma al entrar
    const t = getT();
    const { hist } = state;
    const empty = hist.length === 0;
    ui.sessionEmpty.hidden = !empty;
    ui.sessionBody.hidden = empty;
    ui.sessionCount.textContent = empty ? '' : t.shotCount(hist.length);
    if (empty) { filter = ''; chosen = null; return; }

    const clubs = byClub(hist);
    if (!clubs.some((c) => c.key === filter)) filter = '';
    shown = filterByClub(hist, filter);
    if (!shown.includes(chosen)) chosen = null;
    ui.filters.hidden = clubs.length < 2;
    ui.filters.innerHTML = html.filterChips(clubs, hist.length, filter, t);
    ui.summary.innerHTML = html.summaryHtml(summarize(shown), U, t);
    ui.clubCard.hidden = !!filter;
    ui.clubRows.innerHTML = html.clubRows(clubs, U, t);
    ui.histTitle.textContent = filter ? t.historyOf(filter) : t.history;
    ui.shots.innerHTML = html.histRows(shown.map((r) => ({ r, i: hist.indexOf(r) })), U, t, hist.indexOf(state.rec));
    renderChart();
  }

  function pick(index) {
    const next = shown[index];
    if (!next || next === chosen) return;
    chosen = next;
    renderChart();
  }
  const touch = (e) => {
    if (e.type === 'pointermove' && e.pointerType === 'mouse' && !e.buttons) return;
    const box = ui.chart.getBoundingClientRect();
    const p = nearest(points, e.clientX - box.left, e.clientY - box.top, { byX: kind.get() === 'trend' });
    if (p) pick(p.index);
  };
  ui.chart.addEventListener('pointerdown', touch);
  ui.chart.addEventListener('pointermove', touch);
  ui.chart.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; // a la izquierda quedan los más viejos
    if (!step) return;
    e.preventDefault();
    const now = shown.indexOf(chosen);
    pick(now < 0 ? 0 : Math.min(points.length - 1, Math.max(0, now + step)));
  });

  const onFilter = (e) => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    filter = btn.dataset.filter;
    render();
  };
  ui.filters.addEventListener('click', onFilter);
  ui.clubRows.addEventListener('click', onFilter);
  const onShot = (e) => {
    const del = e.target.closest('[data-del]');
    if (del) { onDelete(+del.dataset.del); return; }
    const btn = e.target.closest('[data-shot]');
    if (btn) onInspect(+btn.dataset.shot);
  };
  ui.shots.addEventListener('click', onShot);
  ui.chartRead.addEventListener('click', onShot);

  return {
    render,
    resize: () => { if (!ui.sesion.hidden && shown.length) renderChart(); },
    relabel: () => kind.render()
  };
}
