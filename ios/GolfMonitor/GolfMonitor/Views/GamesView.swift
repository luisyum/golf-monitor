import SwiftUI

struct GamesView: View {
    @EnvironmentObject var store: SessionStore
    let onStartMeasuring: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 3) {
                    YardEyebrow(text: "Modos de práctica")
                    Text("Juegos y retos")
                        .font(YardTheme.serifTitle)
                        .foregroundStyle(YardTheme.green)
                }

                activeGameSummaryCard

                VStack(spacing: 10) {
                    ForEach(Catalog.games) { game in
                        let selected = store.gameId == game.id
                        Button {
                            store.selectGame(game.id)
                        } label: {
                            HStack(alignment: .top, spacing: 12) {
                                Image(systemName: game.symbol)
                                    .font(.system(size: 17, weight: .semibold))
                                    .foregroundStyle(selected ? YardTheme.paper2 : YardTheme.green)
                                    .frame(width: 36, height: 36)
                                    .background(selected ? YardTheme.green : YardTheme.paper3)
                                    .clipShape(RoundedRectangle(cornerRadius: 3, style: .continuous))
                                    .overlay(
                                        RoundedRectangle(cornerRadius: 3, style: .continuous)
                                            .stroke(selected ? YardTheme.green : YardTheme.line, lineWidth: 1)
                                    )

                                VStack(alignment: .leading, spacing: 5) {
                                    HStack(alignment: .center, spacing: 6) {
                                        Text(game.name)
                                            .font(.system(size: 15.5, weight: .semibold))
                                            .foregroundStyle(YardTheme.ink)
                                        Spacer()
                                        YardBadge(
                                            text: selected ? "Activo" : game.scoringTag,
                                            tone: selected ? .green : .neutral
                                        )
                                    }

                                    Text(game.detail)
                                        .font(.system(size: 13))
                                        .foregroundStyle(YardTheme.muted)
                                        .multilineTextAlignment(.leading)
                                        .fixedSize(horizontal: false, vertical: true)
                                }
                            }
                            .padding(13)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(selected ? YardTheme.paper2 : YardTheme.paper2.opacity(0.9))
                            .overlay(alignment: .leading) {
                                if selected {
                                    Rectangle()
                                        .fill(YardTheme.green)
                                        .frame(width: 3.5)
                                }
                            }
                            .clipShape(RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous)
                                    .stroke(selected ? YardTheme.green : YardTheme.line, lineWidth: selected ? 1.4 : 1)
                            )
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .padding(.horizontal, 14)
            .padding(.top, 14)
            .padding(.bottom, 28)
        }
        .background(YardTheme.paper)
    }

    private var activeGameSummaryCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    YardEyebrow(text: "Juego en curso")
                    Text(store.game.name)
                        .font(.system(size: 18, weight: .semibold, design: .serif))
                        .foregroundStyle(YardTheme.ink)
                }
                Spacer()
                if let target = store.activeTarget {
                    VStack(alignment: .trailing, spacing: 1) {
                        YardEyebrow(text: "Objetivo")
                        Text(Units.format(target.distanceMeters, unit: store.unit))
                            .font(.system(size: 19, weight: .bold, design: .serif).monospacedDigit())
                            .foregroundStyle(YardTheme.green)
                    }
                }
            }

            if store.gameId == "ladder" {
                HStack(spacing: 6) {
                    ForEach(0..<3, id: \.self) { step in
                        let yards = [10.0, 20.0, 30.0][step]
                        let isCurrent = store.ladder == step
                        let isDone = step < store.ladder
                        HStack(spacing: 4) {
                            Image(systemName: isDone ? "checkmark.circle.fill" : (isCurrent ? "flag.fill" : "circle"))
                                .font(.system(size: 11, weight: .semibold))
                            Text(Units.format(yards * Catalog.yard, unit: store.unit))
                                .font(.system(size: 12, weight: .semibold).monospacedDigit())
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 6)
                        .foregroundStyle(isCurrent ? YardTheme.paper2 : (isDone ? YardTheme.green : YardTheme.muted))
                        .background(isCurrent ? YardTheme.green : YardTheme.paper3)
                        .clipShape(RoundedRectangle(cornerRadius: 3, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 3, style: .continuous)
                                .stroke(isCurrent ? YardTheme.green : YardTheme.line, lineWidth: 1)
                        )
                    }
                }
            }

            HStack(spacing: 8) {
                Button {
                    Haptics.lightTap()
                    onStartMeasuring()
                } label: {
                    Label("Ir a Medir", systemImage: "scope")
                }
                .buttonStyle(YardButtonStyle(prominent: true, compact: true))

                if store.gameId == "pin" || store.gameId == "target" {
                    Button {
                        store.randomizeTarget()
                    } label: {
                        Label("Nueva bandera", systemImage: "arrow.clockwise")
                    }
                    .buttonStyle(YardButtonStyle(prominent: false, compact: true))
                }
            }
        }
        .padding(14)
        .yardCard(topRule: YardTheme.green)
    }
}
