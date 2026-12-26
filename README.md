# Golf Monitor

Monitor de práctica de golf que corre en el navegador del celular (PWA). Se puede agregar a la pantalla de inicio y abre sin conexión.

- **Cámara trasera o frontal** en vivo, o **video grabado** (mejor en cámara lenta, 120/240 fps).
- Mide o estima: velocidad del palo, velocidad de bola, ángulo de salida, carry, total, altura máxima, desvío, tiempo de vuelo y **ritmo** del swing. Lo que no se midió lleva la marca «est.» o sale en «—».
- **Con bola** (sigue la bola blanca) o **sin bola** (solo swing: casa, oficina, red).
- Física de vuelo con arrastre y sustentación (efecto por palo).
- **Golpe de prueba**: una simulación con números elegidos a mano, sin cámara.

## Pantallas

| Pestaña | Qué tiene |
| --- | --- |
| **Medir** | Escenario con tres dibujos del vuelo (Campo, Perfil y Mapa), lectura del golpe, palos, cámara o video, calibración y golpe de prueba |
| **Sesión** | Mapa de dispersión y tendencia de carry (se toca un punto para ver su golpe), promedios, mejor golpe, tabla por palo e historial de los últimos 40 golpes. Se puede filtrar por palo, volver a ver un vuelo o borrar un golpe |
| **Juegos** | Más cerca del hoyo, diana, escalera de chipping, reto de velocidad y ritmo 3:1 |
| **Campos** | Campo de práctica, zona de chipping, green isla y simulador interior nocturno |
| **Turnos** | Hasta 8 jugadores pasando el celular, con marcador guardado |

En **Ajustes**: apariencia (Sistema, Claro, Oscuro), idioma (Sistema, Español, English), sonido e instalación. Las unidades (yardas o metros) se cambian en el encabezado.

En pantallas anchas las pestañas pasan a una barra lateral y el contenido a dos columnas.

Las gráficas solo usan golpes guardados. Sin golpes se ve un aviso, no datos de ejemplo. El desvío lateral no se puede medir con la cámara de lado, así que esos golpes se dibujan huecos sobre el eje central.

## Usar
Publica con GitHub Pages (Settings → Pages → rama `main`, carpeta raíz) y abre la URL en el celular → «Agregar a pantalla de inicio». La cámara requiere HTTPS. Todas las rutas son relativas: funciona en la raíz o en una subcarpeta.

Las mediciones son estimaciones a partir de video; calibra con la distancia cámara–bola.

**Sin conexión:** el service worker guarda la app completa al instalarse. La librería del campo 3D (three.js) viene de jsDelivr y se guarda después de haberla cargado una vez con conexión. Mientras no esté, se usa el dibujo plano.

## Datos guardados
Todo queda en el `localStorage` del navegador; nada se envía a un servidor.

| Claves | Contenido |
| --- | --- |
| `gm_unit` | `yd` o `m`, texto plano |
| `gm_course`, `gm_game`, `gm_ladder`, `gm_club`, `gm_mode`, `gm_env`, `gm_view`, `gm_players`, `gm_turn`, `gm_hist`, `gm_dist`, `gm_sens`, `gm_mClub`, `gm_mLaunch`, `gm_mDir` | Las de siempre, en JSON y con el mismo formato |
| `gm_theme`, `gm_lang` | Nuevas: `"system"`, `"light"` o `"dark"`; `"system"`, `"es"` o `"en"` |
| `gm_stage`, `gm_facing`, `gm_sound` | Nuevas: dibujo elegido, cámara elegida y sonido |
| `gm_aim` | Nueva: posición relativa de la mira `{x,y}` |

Las claves nuevas aparecen solo cuando se cambia su ajuste. El historial guarda los palos con su nombre en español y se traducen al mostrarlos.

## Desarrollo
Sitio estático: sin paso de build ni dependencias que instalar. Usa módulos de JavaScript, así que hay que abrirlo desde un servidor (por ejemplo `python3 -m http.server`), no con doble clic en `index.html`.

| Archivo | Qué hace |
| --- | --- |
| `index.html` | Página, estilos, iconos SVG y los scripts cortos que aplican tema e idioma antes del primer cuadro |
| `js/app.js` | Estado, eventos y pantalla |
| `js/session.js` | Pantalla Sesión |
| `js/camera.js` | Cámara, video y análisis de cuadros |
| `scene.js` | Campo 3D (three.js desde CDN) |
| `js/field2d.js` | Campo plano, cuando no hay 3D |
| `js/flightview.js` | Perfil y Mapa del vuelo |
| `js/sheet.js`, `js/controls.js` | Hojas que se arrastran, avisos, controles segmentados y deslizadores |
| `js/charts.js`, `js/analytics.js` | Gráficas SVG, ejes y resúmenes de la sesión |
| `js/i18n.js`, `js/theme.js` | Textos en español e inglés; apariencia |
| `js/flight.js`, `js/swing.js`, `js/games.js`, `js/units.js`, `js/storage.js`, `js/catalog.js`, `js/markup.js` | Lógica sin DOM: vuelo, lectura del swing, juegos, unidades, datos guardados, catálogo y HTML de las listas |
| `sw.js` | Copia para usar sin conexión |
| `icons/` | Iconos PNG, generados desde `icon.svg` |
| `tools/fake-dom.mjs`, `tools/fake-three.mjs` | Navegador y three.js simulados, solo para las pruebas |

Después de cambiar cualquier archivo de la app:

```sh
node tools/version.mjs   # sella la versión en index.html y sw.js
node --test test/*.test.mjs   # pruebas; no uses el glob por defecto si hay helpers en test/helpers
node tools/check-ui.mjs       # layout, cámara falsa, datos y service worker
```

Sin el sellado, quien ya tiene la app instalada seguiría viendo los archivos anteriores; las pruebas fallan si se olvida.

- Un módulo nuevo en `js/` se agrega también a `SCRIPTS` en `sw.js` y al `importmap` y a los `modulepreload` de `index.html`.
- Un texto nuevo va en `js/i18n.js` en los dos idiomas; en `index.html` se marca con `data-t`. Si es de la primera pantalla, su inglés va también en el script `early-en` (las pruebas lo comparan).
- Si cambia `icon.svg`: `node tools/icons.mjs` antes de sellar.
- Si cambia la versión de three.js: en `index.html` y en `LIBRARY` y `LIBRARY_CACHE` de `sw.js`.

Las pruebas revisan lógica, textos, flujos y service worker sobre un navegador simulado. No revisan el aspecto ni los shaders: eso hay que verlo en un celular.
