import SwiftUI

struct HelpView: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Cómo medirlo")
                    .font(.system(size: 32, weight: .semibold, design: .serif))
                setupDiagram
                Text("De lado, a 2 o 3 metros, a la altura de la cintura. La bola queda en la parte baja de la imagen.")
                    .font(.system(size: 15))
                    .foregroundStyle(YardTheme.muted)

                step(1, "De lado, con trípode o apoyo", "Es la posición que mejor lee el ángulo y las velocidades. Anota la distancia real en «Cámara a la bola». Si la cámara está más lejos de lo que dice ese número, la velocidad sale baja.")
                step(2, "Cámara frontal", "Sirve para verte: ritmo y velocidad del swing. En casa, y en modo sin bola, suele alcanzar.")
                step(3, "Con bola o sin bola", "Con bola se sigue el punto blanco justo después del impacto. Sin bola, o si no se ve, la velocidad de la bola y el ángulo salen del palo elegido. Eso queda dicho bajo los números.")
                step(4, "Hacia una red", "Elige «Hacia una red». Deja la bola y al menos un metro de vuelo a la vista, antes de la malla. Solo se leen esos primeros instantes. El resto del vuelo se calcula. El dibujo puede ser cualquiera de Campos.")
                step(5, "Interior, sin bola", "No hay bola que seguir. Se usa la velocidad del palo. El campo «Simulador interior» es solo el dibujo nocturno.")
                step(6, "Video en cámara lenta", "Un video a 120 o 240 cuadros por segundo se lee mejor que la cámara en vivo, que suele ir a 30 o 60. Súbelo con «Subir video».")
                step(7, "Qué tan fino es", "No es un radar. Es una estimación de práctica. El carry, el total, la altura y el tiempo salen de una simulación con arrastre y efecto. El desvío lateral no se mide con la cámara de lado: solo entra si lo pones en el golpe de prueba.")
                step(8, "Simulador de iOS", "El simulador no tiene cámara de golf. Usa «Golpear (prueba)», marcado como prueba / simulación. En un iPhone real la cámara mide de verdad y, si la lectura no es creíble, se descarta.")

                Text("Qué significa cada número")
                    .font(.system(size: 26, weight: .semibold, design: .serif))
                    .padding(.top, 8)
                definition("Carry", "Distancia hasta el primer bote, sin el rodado.")
                definition("Total", "Carry más un rodado estimado según el ángulo de llegada y el efecto.")
                definition("Vel. palo", "Rapidez de la cabeza del palo, en millas por hora.")
                definition("Vel. bola", "Rapidez de salida. Si la bola no se ve, se multiplica la del palo por el factor de esa cabeza.")
                definition("Ángulo", "Cuánto sube la bola al salir. Si no se ve la bola, se usa el ángulo típico del palo.")
                definition("Altura y tiempo", "El punto más alto y los segundos en el aire. Los dos son de la simulación.")
                definition("Desvío", "Izquierda o derecha. Sale en «—» cuando no se midió.")
                definition("Ritmo", "Segundos de la subida divididos por los de la bajada. 3:1 es la referencia del juego de ritmo. Solo lo da la cámara o el video.")

                Text("Supuestos del modelo")
                    .font(.system(size: 26, weight: .semibold, design: .serif))
                    .padding(.top, 8)
                Text("Si la cámara no ve la bola, estos números la completan. No son tus datos.")
                    .font(.system(size: 16))
                ForEach(Catalog.clubs) { club in
                    HStack {
                        Text(club.name)
                        Spacer()
                        Text(String(format: "%.2f", club.smash)).monospacedDigit()
                        Text("\(Int(club.launch))°").monospacedDigit().frame(width: 44, alignment: .trailing)
                        Text("\(Int(club.spin)) rpm").monospacedDigit().frame(width: 84, alignment: .trailing)
                    }
                    .font(.system(size: 14))
                    .padding(.vertical, 8)
                    .overlay(alignment: .bottom) { Rectangle().fill(YardTheme.line).frame(height: 1) }
                }
            }
            .padding(16)
            .padding(.bottom, 88)
        }
        .background(YardTheme.paper)
    }

    private var setupDiagram: some View {
        Canvas { context, size in
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(YardTheme.paper2))
            context.fill(Path(CGRect(x: 0, y: size.height - 28, width: size.width, height: 10)), with: .color(YardTheme.line))
            let ball = Path(ellipseIn: CGRect(x: 52, y: size.height - 46, width: 16, height: 16))
            context.stroke(ball, with: .color(YardTheme.ink), lineWidth: 3)
            var dash = Path()
            dash.move(to: CGPoint(x: size.width * 0.62, y: size.height * 0.42))
            dash.addLine(to: CGPoint(x: 68, y: size.height - 38))
            context.stroke(dash, with: .color(YardTheme.flag), style: StrokeStyle(lineWidth: 1.5, dash: [4, 4]))
            context.fill(Path(CGRect(x: size.width * 0.58, y: size.height * 0.28, width: 58, height: 36)), with: .color(YardTheme.green))
            context.fill(Path(CGRect(x: size.width * 0.58 + 46, y: size.height * 0.28 + 6, width: 4, height: 10)), with: .color(YardTheme.goldSoft))
        }
        .frame(height: 150)
        .overlay(Rectangle().stroke(YardTheme.line, lineWidth: 1))
    }

    private func step(_ n: Int, _ title: String, _ body: String) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Text("\(n)")
                .font(.system(size: 16, weight: .bold))
                .foregroundStyle(YardTheme.flag)
                .frame(width: 20, alignment: .leading)
            VStack(alignment: .leading, spacing: 4) {
                Text(title)
                    .font(.system(size: 18, weight: .semibold, design: .serif))
                Text(body)
                    .font(.system(size: 15))
                    .foregroundStyle(YardTheme.ink)
            }
        }
        .padding(.top, 8)
        .overlay(alignment: .top) { Rectangle().fill(YardTheme.line).frame(height: 1) }
    }

    private func definition(_ title: String, _ body: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.system(size: 16, weight: .bold))
            Text(body).font(.system(size: 15))
        }
        .padding(.vertical, 8)
        .overlay(alignment: .top) { Rectangle().fill(YardTheme.line).frame(height: 1) }
    }
}
