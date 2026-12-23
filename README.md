# Golf Monitor

Launch monitor de golf que corre en el navegador del celular (PWA, sin instalar nada).

- **Cámara trasera o frontal** en vivo, o **video grabado** (mejor en cámara lenta 120/240 fps).
- Mide/estima: velocidad del palo, velocidad de bola, ángulo de salida, carry, total, altura máxima, desvío, tiempo de vuelo y **ritmo (tempo)** del swing.
- **Con pelota** (rastreo de la bola blanca) o **sin pelota** (solo swing: casa, oficina, red).
- Física de vuelo con arrastre y sustentación (spin por palo).
- **Campos**: driving range, zona de chipping, green isla, simulador interior nocturno.
- **Juegos**: más cerca del hoyo, diana, escalera de chipping, reto de velocidad, ritmo 3:1.
- **Multijugador** por turnos (pasar el celular), con marcador guardado.

## Usar
Publica con GitHub Pages (Settings → Pages → rama `main`, carpeta raíz) y abre la URL en el celular → "Agregar a pantalla de inicio". La cámara requiere HTTPS.

Las mediciones son estimaciones a partir de video a 30–60 fps; calibra con la distancia cámara–bola.

## Desarrollo
Sitio estático: sin paso de build ni dependencias que instalar. Usa módulos de JavaScript, así que hay que abrirlo desde un servidor (por ejemplo `python3 -m http.server`), no con doble clic en `index.html`.

| Archivo | Qué hace |
| --- | --- |
| `index.html` | Página y estilos |
| `js/app.js` | Estado, eventos y pantalla |
| `js/camera.js` | Cámara, video y análisis de cuadros |
| `js/field2d.js` | Dibujo plano, cuando no hay 3D |
| `scene.js` | Campo 3D (three.js desde CDN) |
| `js/flight.js`, `js/swing.js`, `js/games.js`, `js/units.js`, `js/storage.js`, `js/catalog.js`, `js/markup.js` | Lógica sin DOM: vuelo, lectura del swing, juegos, unidades, datos guardados, catálogo y textos |
| `sw.js` | Copia para usar sin conexión |

Después de cambiar cualquier archivo de la app:

```sh
node tools/version.mjs   # sella la versión en index.html y sw.js
node --test              # pruebas (Node 24)
```

Sin el sellado, quien ya tiene la app instalada seguiría viendo los scripts anteriores; las pruebas fallan si se olvida. Un módulo nuevo en `js/` se agrega también a `SCRIPTS` en `sw.js` y al `importmap` de `index.html`.
