import SwiftUI

struct PlayersView: View {
    @EnvironmentObject private var store: SessionStore
    @State private var name = ""

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text("Turnos")
                    .font(.system(size: 32, weight: .semibold, design: .serif))
                Text("Pasen el iPhone. Cada golpe se anota al turno de ahora y, al caer la bola, pasa al siguiente.")
                    .font(.system(size: 16))
                HStack(alignment: .bottom, spacing: 8) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Nombre")
                            .font(.system(size: 13))
                            .foregroundStyle(YardTheme.muted)
                        TextField("Nombre", text: $name)
                            .textInputAutocapitalization(.words)
                            .padding(10)
                            .background(YardTheme.paper2)
                            .overlay(Rectangle().stroke(YardTheme.line, lineWidth: 1))
                    }
                    Button("Agregar jugador") {
                        store.addPlayer(named: name)
                        name = ""
                    }
                    .buttonStyle(YardButtonStyle(prominent: true))
                    .frame(width: 160)
                }
                Button("Poner puntos en cero") { store.resetScores() }
                    .buttonStyle(YardButtonStyle())
                if !store.playerMessage.isEmpty {
                    Text(store.playerMessage)
                        .font(.system(size: 14))
                        .foregroundStyle(YardTheme.muted)
                }
                ForEach(Array(store.players.enumerated()), id: \.element.id) { index, player in
                    HStack(alignment: .center, spacing: 12) {
                        VStack(alignment: .leading, spacing: 4) {
                            HStack(spacing: 6) {
                                if index == store.turn {
                                    Text("Ahora")
                                        .font(.system(size: 11, weight: .bold))
                                        .tracking(0.8)
                                        .textCase(.uppercase)
                                        .foregroundStyle(YardTheme.flag)
                                }
                                Text(player.name)
                                    .font(.system(size: 18, weight: .semibold, design: .serif))
                            }
                            Text("Golpes \(player.shots) · Puntos \(player.points) · Mejor carry \(player.shots == 0 ? "—" : Units.format(player.bestCarry, unit: store.unit))")
                                .font(.system(size: 14))
                                .foregroundStyle(YardTheme.muted)
                                .monospacedDigit()
                        }
                        Spacer()
                        if store.players.count > 1 {
                            Button("Quitar") { store.removePlayer(at: index) }
                                .buttonStyle(YardButtonStyle())
                                .frame(width: 90)
                        }
                    }
                    .padding(.vertical, 10)
                    .overlay(alignment: .bottom) { Rectangle().fill(YardTheme.line).frame(height: 1) }
                }
            }
            .padding(16)
            .padding(.bottom, 88)
        }
        .background(YardTheme.paper)
    }
}
