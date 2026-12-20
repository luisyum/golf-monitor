import SwiftUI

enum YardTheme {
    static let paper = Color(red: 232 / 255, green: 224 / 255, blue: 208 / 255)
    static let paper2 = Color(red: 247 / 255, green: 243 / 255, blue: 234 / 255)
    static let ink = Color(red: 27 / 255, green: 40 / 255, blue: 32 / 255)
    static let muted = Color(red: 63 / 255, green: 81 / 255, blue: 71 / 255)
    static let line = Color(red: 207 / 255, green: 198 / 255, blue: 180 / 255)
    static let green = Color(red: 22 / 255, green: 53 / 255, blue: 40 / 255)
    static let green2 = Color(red: 31 / 255, green: 74 / 255, blue: 54 / 255)
    static let gold = Color(red: 141 / 255, green: 106 / 255, blue: 47 / 255)
    static let goldSoft = Color(red: 215 / 255, green: 195 / 255, blue: 154 / 255)
    static let flag = Color(red: 143 / 255, green: 45 / 255, blue: 40 / 255)
    static let stage = Color(red: 16 / 255, green: 36 / 255, blue: 28 / 255)

    static let serif = Font.system(.title, design: .serif).weight(.semibold)
    static let serifLarge = Font.system(size: 34, weight: .semibold, design: .serif)
}

extension Color {
    init(hex: String) {
        let cleaned = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var value: UInt64 = 0
        Scanner(string: cleaned).scanHexInt64(&value)
        let r = Double((value >> 16) & 0xFF) / 255
        let g = Double((value >> 8) & 0xFF) / 255
        let b = Double(value & 0xFF) / 255
        self.init(red: r, green: g, blue: b)
    }
}

struct YardButtonStyle: ButtonStyle {
    var prominent: Bool = false

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 16, weight: .semibold))
            .frame(maxWidth: .infinity, minHeight: 44)
            .padding(.horizontal, 12)
            .foregroundStyle(prominent ? YardTheme.paper2 : YardTheme.green)
            .background(prominent ? YardTheme.green : Color.clear)
            .overlay(
                Rectangle()
                    .stroke(YardTheme.green, lineWidth: 1)
            )
            .opacity(configuration.isPressed ? 0.75 : 1)
    }
}
