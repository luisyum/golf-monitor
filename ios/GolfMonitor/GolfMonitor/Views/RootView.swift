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

    var body: some View {
        VStack(spacing: 0) {
            masthead
            TabView(selection: $tab) {
                MeasureView()
                    .tabItem { Label("Medir", systemImage: "scope") }
                    .tag(AppTab.measure)

                SessionView(onInspectOnStage: { tab = .measure })
                    .tabItem { Label("Sesión", systemImage: "chart.xyaxis.line") }
                    .tag(AppTab.session)

                GamesView(onStartMeasuring: { tab = .measure })
                    .tabItem { Label("Juegos", systemImage: "flag.fill") }
                    .tag(AppTab.games)

                CoursesView(onSelectAndMeasure: { tab = .measure })
                    .tabItem { Label("Campos", systemImage: "map") }
                    .tag(AppTab.courses)

                PlayersView()
                    .tabItem { Label("Turnos", systemImage: "person.2.fill") }
                    .tag(AppTab.players)
            }
            .tint(YardTheme.green)
            .environment(\.colorScheme, .light)
        }
        .background(YardTheme.paper.ignoresSafeArea())
        .sheet(isPresented: $showHelp) {
            HelpView()
                .presentationDragIndicator(.visible)
        }
        .onChange(of: tab) { _, _ in
            Haptics.selection()
        }
        .onAppear {
            camera.bind(store: store)
            configureTabBarAppearance()
        }
    }

    private var masthead: some View {
        HStack(alignment: .center, spacing: 10) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Golf Monitor")
                    .font(.system(size: 21, weight: .semibold, design: .serif))
                    .foregroundStyle(YardTheme.paper2)
                HStack(spacing: 5) {
                    Text(store.game.name)
                    Text("·")
                        .foregroundStyle(YardTheme.goldSoft)
                    Text(store.club.id)
                        .fontWeight(.semibold)
                    if store.players.count > 1 {
                        Text("·")
                            .foregroundStyle(YardTheme.goldSoft)
                        Text(store.currentPlayer.name)
                            .lineLimit(1)
                    }
                }
                .font(.system(size: 11.5).monospacedDigit())
                .foregroundStyle(YardTheme.goldSoft)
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
                            .frame(minWidth: 28, minHeight: 26)
                            .foregroundStyle(active ? YardTheme.green : YardTheme.paper2.opacity(0.84))
                            .background(active ? YardTheme.paper2 : Color.clear)
                            .clipShape(RoundedRectangle(cornerRadius: 2.5, style: .continuous))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(unit.label)
                }
            }
            .padding(2)
            .background(YardTheme.stage.opacity(0.55))
            .clipShape(RoundedRectangle(cornerRadius: 3.5, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 3.5, style: .continuous)
                    .stroke(YardTheme.goldSoft.opacity(0.35), lineWidth: 0.9)
            )

            // Help sheet trigger
            Button {
                Haptics.lightTap()
                showHelp = true
            } label: {
                Image(systemName: "questionmark.circle")
                    .font(.system(size: 18, weight: .medium))
                    .foregroundStyle(YardTheme.paper2)
                    .frame(width: 32, height: 32)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Ayuda")
        }
        .padding(.horizontal, 16)
        .padding(.top, 6)
        .padding(.bottom, 10)
        .background(YardTheme.green.ignoresSafeArea(edges: .top))
        .overlay(alignment: .bottom) {
            Rectangle()
                .fill(YardTheme.gold.opacity(0.55))
                .frame(height: 1)
        }
    }

    private func configureTabBarAppearance() {
        let appearance = UITabBarAppearance()
        appearance.configureWithOpaqueBackground()
        appearance.backgroundColor = UIColor(YardTheme.paper2)
        appearance.shadowColor = UIColor(YardTheme.line)
        UITabBar.appearance().standardAppearance = appearance
        UITabBar.appearance().scrollEdgeAppearance = appearance
    }
}
