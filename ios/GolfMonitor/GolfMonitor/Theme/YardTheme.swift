import SwiftUI

enum YardTheme {
    // Authentic yardage-book palette
    static let paper = Color(red: 232 / 255, green: 224 / 255, blue: 208 / 255)      // #e8e0d0
    static let paper2 = Color(red: 247 / 255, green: 243 / 255, blue: 234 / 255)     // #f7f3ea
    static let paper3 = Color(red: 239 / 255, green: 233 / 255, blue: 220 / 255)     // #efe9dc
    static let ink = Color(red: 27 / 255, green: 40 / 255, blue: 32 / 255)           // #1b2820
    static let muted = Color(red: 63 / 255, green: 81 / 255, blue: 71 / 255)         // #3f5147
    static let line = Color(red: 207 / 255, green: 198 / 255, blue: 180 / 255)       // #cfc6b4
    static let lineStrong = Color(red: 179 / 255, green: 168 / 255, blue: 147 / 255) // #b3a893
    static let green = Color(red: 22 / 255, green: 53 / 255, blue: 40 / 255)         // #163528
    static let green2 = Color(red: 31 / 255, green: 74 / 255, blue: 54 / 255)        // #1f4a36
    static let gold = Color(red: 141 / 255, green: 106 / 255, blue: 47 / 255)        // #8d6a2f
    static let goldSoft = Color(red: 215 / 255, green: 195 / 255, blue: 154 / 255)   // #d7c39a
    static let flag = Color(red: 143 / 255, green: 45 / 255, blue: 40 / 255)         // #8f2d28
    static let flagSoft = Color(red: 143 / 255, green: 45 / 255, blue: 40 / 255).opacity(0.10)
    static let stage = Color(red: 16 / 255, green: 36 / 255, blue: 28 / 255)         // #10241c

    static let corner: CGFloat = 4

    static let serif = Font.system(.title3, design: .serif).weight(.semibold)
    static let serifTitle = Font.system(size: 22, weight: .semibold, design: .serif)
    static let serifLarge = Font.system(size: 32, weight: .semibold, design: .serif)
    static let carryHero = Font.system(size: 54, weight: .bold, design: .serif).monospacedDigit()
    static let metricValue = Font.system(size: 20, weight: .semibold, design: .default).monospacedDigit()
    static let metricCompact = Font.system(size: 16, weight: .semibold, design: .default).monospacedDigit()
    static let eyebrow = Font.system(size: 10.5, weight: .semibold, design: .default)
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

struct YardCardModifier: ViewModifier {
    var topRule: Color? = nil

    func body(content: Content) -> some View {
        content
            .background(YardTheme.paper2)
            .overlay(alignment: .top) {
                if let topRule {
                    Rectangle()
                        .fill(topRule)
                        .frame(height: 2.5)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous)
                    .stroke(YardTheme.line, lineWidth: 1)
            )
    }
}

extension View {
    func yardCard(topRule: Color? = nil) -> some View {
        modifier(YardCardModifier(topRule: topRule))
    }
}

struct YardEyebrow: View {
    let text: String
    var color: Color = YardTheme.muted

    var body: some View {
        Text(text.uppercased())
            .font(YardTheme.eyebrow)
            .tracking(1.1)
            .foregroundStyle(color)
    }
}

struct YardBadge: View {
    enum Tone {
        case neutral
        case green
        case gold
        case flag
        case darkStage
    }

    let text: String
    var tone: Tone = .neutral
    var uppercase: Bool = true

    var body: some View {
        Text(uppercase ? text.uppercased() : text)
            .font(.system(size: 10, weight: .bold).monospacedDigit())
            .tracking(0.8)
            .padding(.horizontal, 7)
            .padding(.vertical, 3)
            .foregroundStyle(foreground)
            .background(background)
            .clipShape(RoundedRectangle(cornerRadius: 2.5, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 2.5, style: .continuous)
                    .stroke(border, lineWidth: 0.9)
            )
    }

    private var foreground: Color {
        switch tone {
        case .neutral: return YardTheme.muted
        case .green: return YardTheme.paper2
        case .gold: return YardTheme.gold
        case .flag: return YardTheme.flag
        case .darkStage: return YardTheme.paper2
        }
    }

    private var background: Color {
        switch tone {
        case .neutral: return YardTheme.paper3
        case .green: return YardTheme.green
        case .gold: return YardTheme.goldSoft.opacity(0.28)
        case .flag: return YardTheme.flagSoft
        case .darkStage: return YardTheme.stage.opacity(0.82)
        }
    }

    private var border: Color {
        switch tone {
        case .neutral: return YardTheme.line
        case .green: return YardTheme.green
        case .gold: return YardTheme.gold.opacity(0.45)
        case .flag: return YardTheme.flag.opacity(0.4)
        case .darkStage: return YardTheme.goldSoft.opacity(0.35)
        }
    }
}

struct YardButtonStyle: ButtonStyle {
    enum Role {
        case prominent
        case secondary
        case destructive
        case subtle
    }

    var role: Role = .secondary
    var compact: Bool = false

    init(prominent: Bool = false, compact: Bool = false) {
        self.role = prominent ? .prominent : .secondary
        self.compact = compact
    }

    init(role: Role, compact: Bool = false) {
        self.role = role
        self.compact = compact
    }

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: compact ? 13.5 : 15, weight: .semibold))
            .frame(maxWidth: .infinity, minHeight: compact ? 36 : 44)
            .padding(.horizontal, compact ? 10 : 14)
            .foregroundStyle(foreground)
            .background(background)
            .clipShape(RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous)
                    .stroke(border, lineWidth: 1)
            )
            .opacity(configuration.isPressed ? 0.78 : 1)
            .scaleEffect(configuration.isPressed ? 0.99 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }

    private var foreground: Color {
        switch role {
        case .prominent: return YardTheme.paper2
        case .secondary: return YardTheme.green
        case .destructive: return YardTheme.flag
        case .subtle: return YardTheme.ink
        }
    }

    private var background: Color {
        switch role {
        case .prominent: return YardTheme.green
        case .secondary: return YardTheme.paper2
        case .destructive: return YardTheme.flagSoft
        case .subtle: return YardTheme.paper3
        }
    }

    private var border: Color {
        switch role {
        case .prominent: return YardTheme.green
        case .secondary: return YardTheme.green
        case .destructive: return YardTheme.flag.opacity(0.45)
        case .subtle: return YardTheme.lineStrong
        }
    }
}
