import SwiftUI

struct GamesView: View {
    @EnvironmentObject private var store: SessionStore
    var onPicked: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                Text("Juegos")
                    .font(.system(size: 32, weight: .semibold, design: .serif))
                Text("Elige uno. El golpe se anota en Medir, con la cámara o con el golpe de prueba. Los puntos son de quien tiene el turno.")
                    .font(.system(size: 16))
                    .foregroundStyle(YardTheme.ink)
                    .padding(.bottom, 8)
                ForEach(Catalog.games) { game in
                    Button {
                        store.selectGame(game.id)
                        onPicked()
                    } label: {
                        HStack(alignment: .center, spacing: 12) {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(game.name)
                                    .font(.system(size: 20, weight: .semibold, design: .serif))
                                    .foregroundStyle(YardTheme.ink)
                                Text(game.detail)
                                    .font(.system(size: 14))
                                    .foregroundStyle(YardTheme.muted)
                                    .multilineTextAlignment(.leading)
                            }
                            Spacer()
                            Text(store.gameId == game.id ? "Medir" : "Elegir")
                                .font(.system(size: 16, weight: .bold))
                                .foregroundStyle(YardTheme.green)
                        }
                        .padding(.vertical, 12)
                        .padding(.horizontal, 8)
                        .background(store.gameId == game.id ? YardTheme.paper2 : Color.clear)
                        .overlay(alignment: .leading) {
                            Rectangle()
                                .fill(store.gameId == game.id ? YardTheme.flag : Color.clear)
                                .frame(width: 3)
                        }
                        .overlay(alignment: .bottom) {
                            Rectangle().fill(YardTheme.line).frame(height: 1)
                        }
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(16)
            .padding(.bottom, 88)
        }
        .background(YardTheme.paper)
    }
}
