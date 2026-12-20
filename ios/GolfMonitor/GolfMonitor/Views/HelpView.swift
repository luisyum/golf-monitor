import SwiftUI

struct HelpView: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    sectionCard(
                        symbol: "camera.metering.center.weighted",
                        title: "Cómo colocar el teléfono",
                        body: "Apoya el iPhone firme de lado, a unos 2.5 m de la bola, en un trípode o bolsa estable. La app selecciona automáticamente la mayor tasa de cuadros disponible (hasta 120 o 240 fps) y puede activar obturador rápido (1/1000 s) para reducir el desenfoque del palo."
                    )

                    sectionCard(
                        symbol: "film",
                        title: "Análisis de video de la fototeca",
                        body: "También puedes grabar en cámara lenta con la app Cámara de iOS y cargarlo desde Subir video. Con el teléfono quieto y buena luz se obtiene la mejor estimación del swing y del ritmo."
                    )

                    sectionCard(
                        symbol: "waveform.path.ecg",
                        title: "Qué se mide y qué se simula",
                        body: "Con una sola cámara se estima la velocidad del palo y el ritmo (subida/bajada). Si la bola se distingue bien tras el impacto, también se estima su velocidad y el ángulo de salida. Carry, total, altura y tiempo se calculan con un modelo aerodinámico — no reemplazan un radar Doppler."
                    )

                    sectionCard(
                        symbol: "checkmark.shield",
                        title: "Integridad de cada lectura",
                        body: "Si un movimiento no produce una velocidad de palo creíble (entre 15 y 150 mph), la lectura se descarta con un aviso en pantalla en lugar de inventar números. Los valores estimados a partir del palo aparecen marcados con «est.»."
                    )

                    sectionCard(
                        symbol: "figure.golf",
                        title: "Modo de prueba (Simulación)",
                        body: "La tarjeta Golpe de prueba está identificada siempre como Simulación. Sirve para explorar la física, las tres vistas de trayectoria (Campo, Perfil y Mapa) y los juegos cuando no estás usando la cámara."
                    )
                }
                .padding(14)
            }
            .background(YardTheme.paper)
            .navigationTitle("Guía de campo")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Cerrar") {
                        dismiss()
                    }
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(YardTheme.green)
                }
            }
        }
        .preferredColorScheme(.light)
    }

    private func sectionCard(symbol: String, title: String, body: String) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: symbol)
                .font(.system(size: 16, weight: .semibold))
                .foregroundStyle(YardTheme.green)
                .frame(width: 32, height: 32)
                .background(YardTheme.paper3)
                .clipShape(RoundedRectangle(cornerRadius: 3, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 3, style: .continuous)
                        .stroke(YardTheme.line, lineWidth: 1)
                )

            VStack(alignment: .leading, spacing: 5) {
                Text(title)
                    .font(.system(size: 15.5, weight: .semibold))
                    .foregroundStyle(YardTheme.ink)
                Text(body)
                    .font(.system(size: 13.5))
                    .foregroundStyle(YardTheme.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .yardCard()
    }
}
