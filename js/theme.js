// Apariencia: Sistema, Claro u Oscuro. index.html repite resolveTheme() en una línea dentro de <head>
// para pintar el primer cuadro con el color correcto; las pruebas comparan las dos versiones.
export const THEME_PREFS = ['system', 'light', 'dark'];

// Color de la barra del navegador: el del encabezado en cada modo.
export const THEME_COLORS = { light: '#163528', dark: '#101c16' };

export const resolveTheme = (pref, prefersDark) =>
  (pref === 'light' || pref === 'dark' ? pref : prefersDark ? 'dark' : 'light');

export function applyTheme(doc, theme) {
  doc.documentElement.setAttribute('data-theme', theme);
  doc.querySelector('meta[name="theme-color"]').setAttribute('content', THEME_COLORS[theme]);
  doc.querySelector('meta[name="color-scheme"]').setAttribute('content', theme);
}
