import SwiftUI

struct GamesView: View {
    @EnvironmentObject var store: SessionStore
    let onStartMeasuring: () -> Void

    private let ladderStepsYards: [Double] = [10, 20, 30]
    private var t: L10n { store.l10n }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 3) {
                    YardEyebrow(text: t.gamesEyebrow)
                    Text(t.gamesTitle)
                        .font(YardTheme.serifTitle)
                        .foregroundStyle(YardTheme.heroNumber)
                }

                activeGameBanner

                VStack(spacing: 10) {
                    ForEach(Catalog.games) { game in
                        gameRow(game)
                    }
                }
            }
            .padding(.horizontal, 14)
            .padding(.top, 14)
            .padding(.bottom, 36)
        }
        .background(YardTheme.paper)
    }

    private var activeGameBanner: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                YardEyebrow(text: t.activeGameEyebrow)
                Spacer()
                YardBadge(text: t.gameScoringTag(store.game), tone: .green)
            }

            Text(t.gameName(store.game))
                .font(.system(size: 19, weight: .semibold, design: .serif))
                .foregroundStyle(YardTheme.heroNumber)

            Text(t.gameDetail(store.game))
                .font(.system(size: 13))
                .foregroundStyle(YardTheme.muted)

            if let target = store.activeTarget {
                HStack(spacing: 8) {
                    Image(systemName: "flag.fill")
                        .font(.system(size: 12))
                        .foregroundStyle(YardTheme.flag)
                    Text(t.currentTargetText(Units.format(target.distanceMeters, unit: store.unit)))
                        .font(.system(size: 13, weight: .semibold).monospacedDigit())
                        .foregroundStyle(YardTheme.ink)
                    Spacer()
                    if store.gameId == "ladder" {
                        Text(t.ladderStepText(store.ladder + 1, total: ladderStepsYards.count))
                            .font(.system(size: 12, weight: .semibold).monospacedDigit())
                            .foregroundStyle(YardTheme.gold)
                    } else if store.gameId == "pin" || store.gameId == "target" {
                        Button(t.newPinAction) {
                            store.randomizeTarget()
                        }
                        .font(.system(size: 12, weight: .bold))
                        .foregroundStyle(YardTheme.green)
                    }
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 7)
                .background(YardTheme.paper3)
                .clipShape(RoundedRectangle(cornerRadius: 3, style: .continuous))
            }

            Button {
                Haptics.lightTap()
                onStartMeasuring()
            } label: {
                Label(t.playInMeasure, systemImage: "scope")
            }
            .buttonStyle(YardButtonStyle(prominent: true))
        }
        .padding(14)
        .yardCard(topRule: YardTheme.green)
    }

    private func gameRow(_ game: GameMode) -> some View {
        let selected = game.id == store.gameId
        return Button {
            store.selectGame(game.id)
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                HStack(alignment: .center, spacing: 8) {
                    Text(t.gameName(game))
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(YardTheme.ink)
                    Spacer()
                    YardBadge(
                        text: selected ? t.activeBadge : t.gameScoringTag(game),
                        tone: selected ? .green : .neutral
                    )
                }

                Text(t.gameDetail(game))
                    .font(.system(size: 13))
                    .foregroundStyle(YardTheme.muted)
                    .multilineTextAlignment(.leading)

                if game.id == "ladder" && selected {
                    HStack(spacing: 4) {
                        ForEach(Array(ladderStepsYards.enumerated()), id: \.offset) { idx, yd in
                            let current = idx == store.ladder
                            let done = idx < store.ladder
                            Text(Units.format(yd * Catalog.yard, unit: store.unit))
                                .font(.system(size: 11, weight: .bold).monospacedDigit())
                                .frame(maxWidth: .infinity, minHeight: 24)
                                .foregroundStyle(current ? YardTheme.onAction : (done ? YardTheme.green : YardTheme.muted))
                                .background(current ? YardTheme.actionBg : (done ? YardTheme.goldTint : YardTheme.paper3))
                                .clipShape(RoundedRectangle(cornerRadius: 2.5, style: .continuous))
                        }
                    }
                    .padding(.top, 4)
                }
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .yardCard(
                selected: selected,
                topRule: selected ? YardTheme.green : nil
            )
        }
        .buttonStyle(.plain)
    }
}
