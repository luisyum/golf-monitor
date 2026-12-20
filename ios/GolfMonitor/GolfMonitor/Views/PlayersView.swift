import SwiftUI

struct PlayersView: View {
    @EnvironmentObject var store: SessionStore
    @State private var newName = ""
    @State private var confirmReset = false
    @FocusState private var nameFieldFocused: Bool

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 3) {
                    YardEyebrow(text: "Partida local")
                    Text("Jugadores y turnos")
                        .font(YardTheme.serifTitle)
                        .foregroundStyle(YardTheme.green)
                }

                // Active turn banner
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            YardEyebrow(text: "Turno actual")
                            Text(store.currentPlayer.name)
                                .font(.system(size: 20, weight: .semibold, design: .serif))
                                .foregroundStyle(YardTheme.green)
                        }
                        Spacer()
                        YardBadge(text: store.game.name, tone: .neutral)
                    }

                    if store.players.count > 1 {
                        Button {
                            store.advanceTurn()
                        } label: {
                            Label("Pasar al siguiente turno", systemImage: "arrow.right.circle")
                        }
                        .buttonStyle(YardButtonStyle(prominent: false, compact: true))
                    } else {
                        Text("Agrega otro jugador abajo para alternar turnos automáticamente en cada golpe.")
                            .font(.system(size: 12.5))
                            .foregroundStyle(YardTheme.muted)
                    }
                }
                .padding(14)
                .yardCard(topRule: YardTheme.green)

                // Add player form
                VStack(alignment: .leading, spacing: 8) {
                    YardEyebrow(text: "Agregar jugador (máx. 8)")
                    HStack(spacing: 8) {
                        TextField("Nombre del jugador", text: $newName)
                            .focused($nameFieldFocused)
                            .textFieldStyle(.plain)
                            .padding(.horizontal, 12)
                            .frame(minHeight: 42)
                            .background(YardTheme.paper3)
                            .clipShape(RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous)
                                    .stroke(YardTheme.lineStrong, lineWidth: 1)
                            )
                            .onSubmit(submitNewPlayer)

                        Button {
                            submitNewPlayer()
                        } label: {
                            Label("Agregar", systemImage: "plus")
                        }
                        .buttonStyle(YardButtonStyle(prominent: true, compact: false))
                        .frame(width: 112)
                        .disabled(newName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || store.players.count >= 8)
                    }
                }
                .padding(14)
                .yardCard()

                // Scoreboard table
                VStack(alignment: .leading, spacing: 0) {
                    HStack {
                        YardEyebrow(text: "Marcador")
                        Spacer()
                        Text("Unidades en \(store.unit.label.lowercased())")
                            .font(.system(size: 11))
                            .foregroundStyle(YardTheme.muted)
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)

                    HStack(spacing: 6) {
                        Text("JUGADOR")
                            .frame(maxWidth: .infinity, alignment: .leading)
                        Text("TIROS")
                            .frame(width: 44, alignment: .trailing)
                        Text("MEJOR")
                            .frame(width: 66, alignment: .trailing)
                        Text("PTS")
                            .frame(width: 42, alignment: .trailing)
                        if store.players.count > 1 {
                            Spacer().frame(width: 28)
                        }
                    }
                    .font(.system(size: 9.5, weight: .bold))
                    .tracking(0.7)
                    .foregroundStyle(YardTheme.muted)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 6)
                    .background(YardTheme.paper3)

                    Divider().overlay(YardTheme.line)

                    ForEach(Array(store.players.enumerated()), id: \.element.id) { index, player in
                        let active = store.turn % max(1, store.players.count) == index
                        HStack(spacing: 6) {
                            HStack(spacing: 7) {
                                Circle()
                                    .fill(active ? YardTheme.green : Color.clear)
                                    .overlay(Circle().stroke(active ? YardTheme.green : YardTheme.lineStrong, lineWidth: 1))
                                    .frame(width: 8, height: 8)
                                Text(player.name)
                                    .font(.system(size: 14.5, weight: active ? .bold : .medium))
                                    .foregroundStyle(YardTheme.ink)
                                    .lineLimit(1)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)

                            Text("\(player.shots)")
                                .font(.system(size: 13.5, weight: .medium).monospacedDigit())
                                .foregroundStyle(YardTheme.muted)
                                .frame(width: 44, alignment: .trailing)

                            Text(player.bestCarry > 0 ? Units.format(player.bestCarry, unit: store.unit) : "—")
                                .font(.system(size: 13.5, weight: .semibold).monospacedDigit())
                                .foregroundStyle(YardTheme.ink)
                                .frame(width: 66, alignment: .trailing)

                            Text("\(player.points)")
                                .font(.system(size: 14.5, weight: .bold).monospacedDigit())
                                .foregroundStyle(YardTheme.green)
                                .frame(width: 42, alignment: .trailing)

                            if store.players.count > 1 {
                                Button {
                                    store.removePlayer(at: index)
                                } label: {
                                    Image(systemName: "xmark")
                                        .font(.system(size: 11, weight: .semibold))
                                        .foregroundStyle(YardTheme.muted)
                                        .frame(width: 28, height: 28)
                                }
                                .buttonStyle(.plain)
                                .accessibilityLabel("Quitar a \(player.name)")
                            }
                        }
                        .padding(.horizontal, 14)
                        .padding(.vertical, 10)
                        .background(active ? YardTheme.goldSoft.opacity(0.18) : Color.clear)

                        if index < store.players.count - 1 {
                            Divider().overlay(YardTheme.line)
                        }
                    }
                }
                .yardCard()

                Button {
                    confirmReset = true
                } label: {
                    Label("Reiniciar marcadores", systemImage: "arrow.counterclockwise")
                }
                .buttonStyle(YardButtonStyle(role: .destructive))
            }
            .padding(.horizontal, 14)
            .padding(.top, 14)
            .padding(.bottom, 28)
        }
        .background(YardTheme.paper)
        .alert("¿Reiniciar los marcadores?", isPresented: $confirmReset) {
            Button("Cancelar", role: .cancel) {}
            Button("Reiniciar", role: .destructive) {
                store.resetScores()
            }
        } message: {
            Text("Los golpes, puntos y mejores carries de los jugadores volverán a cero.")
        }
    }

    private func submitNewPlayer() {
        let trimmed = newName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        store.addPlayer(name: trimmed)
        newName = ""
        nameFieldFocused = false
    }
}
