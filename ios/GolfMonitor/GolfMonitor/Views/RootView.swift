import SwiftUI

enum AppTab: Hashable {
    case medir, juegos, campos, turnos, ayuda
}

struct RootView: View {
    @EnvironmentObject private var store: SessionStore
    @State private var tab: AppTab = .medir

    var body: some View {
        TabView(selection: $tab) {
            MeasureView()
                .safeAreaInset(edge: .top, spacing: 0) { header }
                .tabItem { Label("Medir", systemImage: "camera.viewfinder") }
                .tag(AppTab.medir)
            GamesView { tab = .medir }
                .safeAreaInset(edge: .top, spacing: 0) { header }
                .tabItem { Label("Juegos", systemImage: "flag") }
                .tag(AppTab.juegos)
            CoursesView { tab = .medir }
                .safeAreaInset(edge: .top, spacing: 0) { header }
                .tabItem { Label("Campos", systemImage: "map") }
                .tag(AppTab.campos)
            PlayersView()
                .safeAreaInset(edge: .top, spacing: 0) { header }
                .tabItem { Label("Turnos", systemImage: "person.2") }
                .tag(AppTab.turnos)
            HelpView()
                .safeAreaInset(edge: .top, spacing: 0) { header }
                .tabItem { Label("Ayuda", systemImage: "questionmark.circle") }
                .tag(AppTab.ayuda)
        }
        .tint(YardTheme.green)
        .toolbarBackground(YardTheme.paper2, for: .tabBar)
        .toolbarBackground(.visible, for: .tabBar)
        .background(YardTheme.paper.ignoresSafeArea())
    }

    private var header: some View {
        HStack(alignment: .bottom) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Práctica")
                    .font(.system(size: 11, weight: .semibold))
                    .tracking(1.6)
                    .textCase(.uppercase)
                    .foregroundStyle(YardTheme.goldSoft)
                Text("Golf Monitor")
                    .font(.system(size: 28, weight: .semibold, design: .serif))
                    .foregroundStyle(YardTheme.paper2)
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 2) {
                Text("Turno")
                    .font(.system(size: 11, weight: .semibold))
                    .tracking(1.4)
                    .textCase(.uppercase)
                    .foregroundStyle(YardTheme.goldSoft)
                Text(store.currentPlayer.name)
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(YardTheme.paper2)
                    .lineLimit(1)
            }
        }
        .padding(.horizontal, 16)
        .padding(.top, 8)
        .padding(.bottom, 10)
        .background(YardTheme.green.ignoresSafeArea(edges: .top))
        .overlay(alignment: .bottom) {
            Rectangle().fill(YardTheme.gold).frame(height: 3)
        }
    }
}
