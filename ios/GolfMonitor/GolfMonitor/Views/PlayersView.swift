import SwiftUI

struct PlayersView: View {
    @EnvironmentObject var store: SessionStore
    @State private var newName = ""
    @State private var confirmResetScores = false

    private var t: L10n { store.l10n }

    private var currentTurnIndex: Int {
        store.players.isEmpty ? 0 : store.turn % store.players.count
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 3) {
                    YardEyebrow(text: t.playersEyebrow)
                    Text(t.playersTitle)
                        .font(YardTheme.serifTitle)
                        .foregroundStyle(YardTheme.heroNumber)
                }

                addPlayerCard
                scoreboardCard
                actionsCard
            }
            .padding(.horizontal, 14)
            .padding(.top, 14)
            .padding(.bottom, 36)
        }
        .background(YardTheme.paper)
        .alert(t.resetScoresAlertTitle, isPresented: $confirmResetScores) {
            Button(t.cancel, role: .cancel) {}
            Button(t.resetConfirmAction, role: .destructive) {
                store.resetScores()
            }
        } message: {
            Text(t.resetScoresAlertMessage)
        }
    }

    private var addPlayerCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            YardEyebrow(text: t.addPlayerEyebrow)
            HStack(spacing: 8) {
                TextField(t.playerNamePlaceholder, text: $newName)
                    .font(.system(size: 15))
                    .foregroundStyle(YardTheme.ink)
                    .padding(.horizontal, 12)
                    .frame(height: 42)
                    .background(YardTheme.paper3)
                    .clipShape(RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous)
                            .stroke(YardTheme.lineStrong, lineWidth: 1)
                    )
                    .submitLabel(.done)
                    .onSubmit(submitNewPlayer)

                Button(t.addAction) {
                    submitNewPlayer()
                }
                .buttonStyle(YardButtonStyle(role: .prominent, compact: true))
                .frame(width: 96)
                .disabled(newName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || store.players.count >= 8)
            }

            if store.players.count >= 8 {
                Text(t.maxPlayersNote)
                    .font(.system(size: 12))
                    .foregroundStyle(YardTheme.muted)
            } else if store.players.count == 1 {
                Text(t.addPlayerHint)
                    .font(.system(size: 12))
                    .foregroundStyle(YardTheme.muted)
            }
        }
        .padding(14)
        .yardCard()
    }

    private var scoreboardCard: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                YardEyebrow(text: t.scoreboardEyebrow)
                Spacer()
                Text(t.turnPrefix(store.currentPlayer.name))
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(YardTheme.green)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 11)

            HStack(spacing: 6) {
                Text(t.colPlayer)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Text(t.colShots)
                    .frame(width: 48, alignment: .trailing)
                Text(t.colBest)
                    .frame(width: 68, alignment: .trailing)
                Text(t.colPoints)
                    .frame(width: 46, alignment: .trailing)
                Spacer().frame(width: 24)
            }
            .font(.system(size: 9.5, weight: .bold))
            .tracking(0.7)
            .foregroundStyle(YardTheme.muted)
            .padding(.horizontal, 14)
            .padding(.vertical, 6)
            .background(YardTheme.paper3)

            Divider().overlay(YardTheme.line)

            ForEach(Array(store.players.enumerated()), id: \.element.id) { index, player in
                let isTurn = index == currentTurnIndex
                HStack(spacing: 6) {
                    Button {
                        store.selectTurn(index: index)
                    } label: {
                        HStack(spacing: 8) {
                            Circle()
                                .fill(isTurn ? YardTheme.green : YardTheme.lineStrong)
                                .frame(width: 8, height: 8)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(t.displayPlayerName(player.name))
                                    .font(.system(size: 15, weight: isTurn ? .bold : .medium))
                                    .foregroundStyle(YardTheme.ink)
                                    .lineLimit(1)
                                if isTurn {
                                    Text(t.activeTurnLabel)
                                        .font(.system(size: 10.5, weight: .semibold))
                                        .foregroundStyle(YardTheme.green)
                                }
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)

                    Text("\(player.shots)")
                        .font(.system(size: 14).monospacedDigit())
                        .foregroundStyle(YardTheme.muted)
                        .frame(width: 48, alignment: .trailing)

                    Text(player.bestCarry > 0 ? Units.format(player.bestCarry, unit: store.unit) : "—")
                        .font(.system(size: 13.5, weight: .semibold).monospacedDigit())
                        .foregroundStyle(YardTheme.ink)
                        .frame(width: 68, alignment: .trailing)

                    Text("\(player.points)")
                        .font(.system(size: 16, weight: .bold).monospacedDigit())
                        .foregroundStyle(YardTheme.heroNumber)
                        .frame(width: 46, alignment: .trailing)

                    if store.players.count > 1 {
                        Button {
                            store.removePlayer(at: index)
                        } label: {
                            Image(systemName: "xmark")
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(YardTheme.muted)
                                .frame(width: 24, height: 24)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(t.removePlayerAccessibility(t.displayPlayerName(player.name)))
                    } else {
                        Spacer().frame(width: 24)
                    }
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 11)
                .background(isTurn ? YardTheme.rowHighlight : Color.clear)

                if index < store.players.count - 1 {
                    Divider().overlay(YardTheme.line)
                }
            }
        }
        .yardCard(topRule: YardTheme.green)
    }

    private var actionsCard: some View {
        VStack(spacing: 8) {
            if store.players.count > 1 {
                Button {
                    store.advanceTurn()
                } label: {
                    Label(t.nextTurnAction, systemImage: "arrow.right.circle")
                }
                .buttonStyle(YardButtonStyle(prominent: false))
            }

            Button {
                confirmResetScores = true
            } label: {
                Label(t.resetScoresAction, systemImage: "arrow.counterclockwise")
            }
            .buttonStyle(YardButtonStyle(role: .destructive))
        }
    }

    private func submitNewPlayer() {
        let trimmed = newName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        store.addPlayer(name: trimmed)
        newName = ""
    }
}
