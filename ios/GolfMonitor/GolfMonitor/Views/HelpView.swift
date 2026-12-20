import SwiftUI

struct HelpView: View {
    @EnvironmentObject var store: SessionStore
    @Environment(\.dismiss) private var dismiss

    private var t: L10n { store.l10n }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    ForEach(Array(t.helpSections.enumerated()), id: \.offset) { _, section in
                        helpCard(symbol: section.symbol, title: section.title, body: section.body)
                    }
                }
                .padding(16)
            }
            .background(YardTheme.paper)
            .navigationTitle(t.helpNavTitle)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button(t.helpClose) { dismiss() }
                        .foregroundStyle(YardTheme.green)
                }
            }
        }
        .environment(\.locale, store.resolvedLanguage.locale)
    }

    private func helpCard(symbol: String, title: String, body: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                Image(systemName: symbol)
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(YardTheme.green)
                Text(title)
                    .font(.system(size: 16, weight: .semibold, design: .serif))
                    .foregroundStyle(YardTheme.heroNumber)
            }
            Text(body)
                .font(.system(size: 13.5))
                .foregroundStyle(YardTheme.ink)
                .lineSpacing(2)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .yardCard()
    }
}
