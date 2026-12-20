import SwiftUI

enum AppTab: Hashable {
    case measure
    case session
    case games
    case courses
    case players
}

struct RootView: View {
    @EnvironmentObject var store: SessionStore
    @EnvironmentObject var camera: CameraSession

    @State private var tab: AppTab = .measure
    @State private var showHelp = false

    private var t: L10n { store.l10n }

    var body: some View {
        VStack(spacing: 0) {
            masthead
            TabView(selection: $tab) {
                MeasureView()
                    .tabItem { Label(t.tabMeasure, systemImage: "scope") }
                    .tag(AppTab.measure)

                SessionView(onInspectOnStage: { tab = .measure })
                    .tabItem { Label(t.tabSession, systemImage: "chart.xyaxis.line") }
                    .tag(AppTab.session)

                GamesView(onStartMeasuring: { tab = .measure })
                    .tabItem { Label(t.tabGames, systemImage: "flag.fill") }
                    .tag(AppTab.games)

                CoursesView(onSelectAndMeasure: { tab = .measure })
                    .tabItem { Label(t.tabCourses, systemImage: "map") }
                    .tag(AppTab.courses)

                PlayersView()
                    .tabItem { Label(t.tabPlayers, systemImage: "person.2.fill") }
                    .tag(AppTab.players)
            }
            .tint(YardTheme.green)
        }
        .background(YardTheme.paper.ignoresSafeArea())
        .environment(\.locale, store.resolvedLanguage.locale)
        .sheet(isPresented: $showHelp) {
            HelpView()
                .environmentObject(store)
                .preferredColorScheme(store.appearance.colorScheme)
                .presentationDragIndicator(.visible)
        }
        .onChange(of: tab) { _, _ in
            Haptics.selection()
        }
        .onChange(of: store.language) { _, _ in
            camera.syncConfig()
        }
        .onAppear {
            camera.bind(store: store)
            configureTabBarAppearance()
        }
    }

    private var masthead: some View {
        HStack(alignment: .center, spacing: 6) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Golf Monitor")
                    .font(.system(size: 20, weight: .semibold, design: .serif))
                    .foregroundStyle(YardTheme.mastheadInk)
                HStack(spacing: 5) {
                    Text(t.gameName(store.game))
                        .lineLimit(1)
                    Text("·")
                        .foregroundStyle(YardTheme.mastheadSub)
                    Text(store.club.id)
                        .fontWeight(.semibold)
                    if store.players.count > 1 {
                        Text("·")
                            .foregroundStyle(YardTheme.mastheadSub)
                        Text(t.displayPlayerName(store.currentPlayer.name))
                            .lineLimit(1)
                    }
                }
                .font(.system(size: 11.5).monospacedDigit())
                .foregroundStyle(YardTheme.mastheadSub)
            }

            Spacer(minLength: 4)

            // Quick yd / m unit toggle
            HStack(spacing: 2) {
                ForEach(DistanceUnit.allCases) { unit in
                    let active = store.unit == unit
                    Button {
                        store.setUnit(unit)
                    } label: {
                        Text(unit.short)
                            .font(.system(size: 11.5, weight: .bold).monospacedDigit())
                            .frame(minWidth: 26, minHeight: 26)
                            .foregroundStyle(active ? YardTheme.mastheadBg : YardTheme.mastheadInk.opacity(0.84))
                            .background(active ? YardTheme.mastheadInk : Color.clear)
                            .clipShape(RoundedRectangle(cornerRadius: 2.5, style: .continuous))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(t.unitLabel(unit))
                }
            }
            .padding(2)
            .background(YardTheme.stage.opacity(0.55))
            .clipShape(RoundedRectangle(cornerRadius: 3.5, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 3.5, style: .continuous)
                    .stroke(YardTheme.mastheadSub.opacity(0.35), lineWidth: 0.9)
            )

            // Quick appearance selector (System / Light / Dark)
            Menu {
                ForEach(AppAppearance.allCases) { option in
                    Button {
                        store.setAppearance(option)
                    } label: {
                        if store.appearance == option {
                            Label(t.appearanceLabel(option), systemImage: "checkmark")
                        } else {
                            Label(t.appearanceLabel(option), systemImage: option.symbol)
                        }
                    }
                }
            } label: {
                Image(systemName: store.appearance.symbol)
                    .font(.system(size: 15.5, weight: .medium))
                    .foregroundStyle(YardTheme.mastheadInk)
                    .frame(width: 28, height: 30)
            }
            .accessibilityLabel(t.appearanceTitle)

            // Quick language selector (System / Español / English)
            Menu {
                ForEach(AppLanguage.allCases) { option in
                    Button {
                        store.setLanguage(option)
                    } label: {
                        if store.language == option {
                            Label(option.label(in: store.resolvedLanguage), systemImage: "checkmark")
                        } else {
                            Text(option.label(in: store.resolvedLanguage))
                        }
                    }
                }
            } label: {
                Image(systemName: "globe")
                    .font(.system(size: 15.5, weight: .medium))
                    .foregroundStyle(YardTheme.mastheadInk)
                    .frame(width: 28, height: 30)
            }
            .accessibilityLabel(t.languageTitle)

            // Field Guide sheet trigger
            Button {
                Haptics.lightTap()
                showHelp = true
            } label: {
                Image(systemName: "questionmark.circle")
                    .font(.system(size: 16.5, weight: .medium))
                    .foregroundStyle(YardTheme.mastheadInk)
                    .frame(width: 28, height: 30)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(t.helpAccessibility)
        }
        .padding(.horizontal, 14)
        .padding(.top, 6)
        .padding(.bottom, 10)
        .background(YardTheme.mastheadBg.ignoresSafeArea(edges: .top))
        .overlay(alignment: .bottom) {
            Rectangle()
                .fill(YardTheme.mastheadBorder)
                .frame(height: 1)
        }
    }

    private func configureTabBarAppearance() {
        let appearance = UITabBarAppearance()
        appearance.configureWithOpaqueBackground()
        appearance.backgroundColor = YardTheme.dynamicUIColor(light: 0xF7F3EA, dark: 0x15201B)
        appearance.shadowColor = YardTheme.dynamicUIColor(light: 0xCFC6B4, dark: 0x283A31)
        UITabBar.appearance().standardAppearance = appearance
        UITabBar.appearance().scrollEdgeAppearance = appearance
    }
}
