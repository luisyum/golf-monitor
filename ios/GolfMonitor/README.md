# Golf Monitor para iOS

App nativa en Swift y SwiftUI. Usa la misma física, palos, campos, juegos, turnos y unidades que la versión web refinada.

La app web de la raíz del repositorio no cambia.

## Abrir en Xcode

1. Abre `ios/GolfMonitor/GolfMonitor.xcodeproj`.
2. Elige un iPhone como destino.
3. Pulsa Run.

Si regeneras el proyecto: `cd ios/GolfMonitor && xcodegen generate`.

## Instalar en un iPhone

1. Conecta el iPhone por cable y confía en el Mac.
2. En Xcode: Signing & Capabilities → Team, con tu Apple ID.
3. En el iPhone: Ajustes → Privacidad y seguridad → Modo desarrollador, si Xcode lo pide.
4. Run. Acepta el permiso de cámara cuando la app lo pida.

## Medir

- **Cámara trasera / frontal**: lectura real con AVFoundation. Si la velocidad de palo no es creíble, el golpe se descarta.
- **Subir video**: analiza un video de la fototeca con el mismo detector.
- **Golpear (prueba)**: prueba / simulación. No usa la cámara. Sirve en el Simulador de iOS.

Las velocidades van en mph. El carry se muestra en yardas por defecto, o en metros.
