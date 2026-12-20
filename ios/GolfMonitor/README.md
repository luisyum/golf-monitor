# Golf Monitor para iOS

App nativa en Swift 6 y SwiftUI con estética de libreta de yardas. Mantiene la misma física, catálogo de palos, campos, juegos, turnos y unidades (`yd`/`m`) que la app web refinada.

La app web de la raíz del repositorio permanece intacta.

## Abrir en Xcode

1. Abre `ios/GolfMonitor/GolfMonitor.xcodeproj`.
2. Elige un iPhone o Simulador iOS como destino.
3. Pulsa Run (o `⌘U` para correr las 31 pruebas unitarias).

Si regeneras el proyecto desde `project.yml`:

```bash
cd ios/GolfMonitor && xcodegen generate
```

## Instalar en un iPhone

1. Conecta el iPhone por cable y confía en el Mac.
2. En Xcode: Signing & Capabilities → Team con tu Apple ID.
3. En el iPhone: Ajustes → Privacidad y seguridad → Modo desarrollador, si Xcode lo pide.
4. Run y concede permiso de cámara cuando iOS lo solicite.

## Qué incluye

- **Escenario con 3 vistas**: `Campo` (calle en perspectiva con ápice y rodado), `Perfil` (elevación lateral técnica) y `Mapa` (diagrama superior del hoyo y dispersión).
- **Pipeline `AVFoundation` de alta velocidad**: selección automática de formatos de hasta 120/240 fps (720p/1080p), obturador rápido (1/1000 s) opcional para reducir desenfoque de movimiento, guía óptica de encuadre y procesamiento de cuadros fuera del hilo principal.
- **Análisis de video de la fototeca**: lectura asíncrona con barra de progreso, cancelación y limpieza de archivos temporales.
- **Integridad de lecturas**: si una velocidad de palo no es creíble (`15–150 mph`), se descarta con aviso y feedback háptico sin inventar datos. El **Golpe de prueba** está marcado explícitamente como `Simulación`.
- **Libreta de sesión**: promedio de carry, mejor golpe, mapa de dispersión, tendencia de carry, tabla de yardas por palo e historial persistente en el dispositivo.
