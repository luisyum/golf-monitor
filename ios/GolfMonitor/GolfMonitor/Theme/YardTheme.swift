import SwiftUI
import UIKit

extension AppAppearance {
    var colorScheme: ColorScheme? {
        switch self {
        case .system: return nil
        case .light: return .light
        case .dark: return .dark
        }
    }
}

enum YardTheme {
    // MARK: - Semantic Adaptive Palette (Light: Yardage Paper · Dark: Night Fairway Slate)

    /// App canvas background
    static let paper = dynamic(light: 0xE8E0D0, dark: 0x0D1512)
    /// Elevated card surface
    static let paper2 = dynamic(light: 0xF7F3EA, dark: 0x15201B)
    /// Secondary inset surface (table headers, fields, footers, neutral pills)
    static let paper3 = dynamic(light: 0xEFE9DC, dark: 0x1C2B24)

    /// Primary text and metric values
    static let ink = dynamic(light: 0x1B2820, dark: 0xEFEAE0)
    /// Secondary text, eyebrows, footnotes
    static let muted = dynamic(light: 0x3F5147, dark: 0xA3B4AA)
    /// Hairline dividers and card borders
    static let line = dynamic(light: 0xCFC6B4, dark: 0x283A31)
    /// Stronger borders (inputs, subtle buttons)
    static let lineStrong = dynamic(light: 0xB3A893, dark: 0x3B5347)

    /// Primary accent tint (links, secondary button text/borders, active icons, sliders, tab tint)
    static let green = dynamic(light: 0x163528, dark: 0x7EC29A)
    /// Secondary accent green
    static let green2 = dynamic(light: 0x1F4A36, dark: 0x2E684C)

    /// High-contrast protagonist numerals (Hero Carry, Summary values, Headers)
    static let heroNumber = dynamic(light: 0x163528, dark: 0xF3EFE6)
    /// Solid prominent button / active club / active badge fill
    static let actionBg = dynamic(light: 0x163528, dark: 0x245940)
    /// Foreground on solid prominent green fills
    static let onAction = Color(hex: "#F7F3EA")

    /// Warm brass / parchment gold accents (trial badge, est. markers)
    static let gold = dynamic(light: 0x8D6A2F, dark: 0xD8BC87)
    static let goldSoft = dynamic(light: 0xD7C39A, dark: 0xC7AE7D)
    static let goldTint = dynamic(light: 0xD7C39A, lightAlpha: 0.28, dark: 0xD8BC87, darkAlpha: 0.16)
    static let rowHighlight = dynamic(light: 0xD7C39A, lightAlpha: 0.20, dark: 0x7EC29A, darkAlpha: 0.12)

    /// Semantic flag / warning / destructive crimson
    static let flag = dynamic(light: 0x8F2D28, dark: 0xE57D76)
    static let flagSoft = dynamic(light: 0x8F2D28, lightAlpha: 0.10, dark: 0xE57D76, darkAlpha: 0.16)

    // MARK: - Masthead & Dark Optical Stage Tokens (Always high-contrast on dark backdrop)

    static let mastheadBg = dynamic(light: 0x163528, dark: 0x101C16)
    static let mastheadInk = Color(hex: "#F7F3EA")
    static let mastheadSub = Color(hex: "#D7C39A")
    static let mastheadBorder = dynamic(light: 0x8D6A2F, lightAlpha: 0.55, dark: 0x2B4036, darkAlpha: 1.0)

    static let stage = dynamic(light: 0x10241C, dark: 0x09120E)
    static let stageBorder = dynamic(light: 0x1F4A36, dark: 0x2B4036)
    static let stageInk = Color(hex: "#F7F3EA")
    static let stageGold = Color(hex: "#D7C39A")
    static let stageFlag = Color(hex: "#C9463E")

    // MARK: - Typography & Geometry

    static let corner: CGFloat = 4

    static let serif = Font.system(.title3, design: .serif).weight(.semibold)
    static let serifTitle = Font.system(size: 22, weight: .semibold, design: .serif)
    static let serifLarge = Font.system(size: 32, weight: .semibold, design: .serif)
    static let carryHero = Font.system(size: 54, weight: .bold, design: .serif).monospacedDigit()
    static let metricValue = Font.system(size: 20, weight: .semibold, design: .default).monospacedDigit()
    static let metricCompact = Font.system(size: 16, weight: .semibold, design: .default).monospacedDigit()
    static let eyebrow = Font.system(size: 10.5, weight: .semibold, design: .default)

    static func dynamic(
        light: UInt32,
        lightAlpha: CGFloat = 1,
        dark: UInt32,
        darkAlpha: CGFloat = 1
    ) -> Color {
        Color(uiColor: dynamicUIColor(light: light, lightAlpha: lightAlpha, dark: dark, darkAlpha: darkAlpha))
    }

    static func dynamicUIColor(
        light: UInt32,
        lightAlpha: CGFloat = 1,
        dark: UInt32,
        darkAlpha: CGFloat = 1
    ) -> UIColor {
        UIColor { traits in
            let isDark = traits.userInterfaceStyle == .dark
            let hex = isDark ? dark : light
            let alpha = isDark ? darkAlpha : lightAlpha
            return UIColor(
                red: CGFloat((hex >> 16) & 0xFF) / 255,
                green: CGFloat((hex >> 8) & 0xFF) / 255,
                blue: CGFloat(hex & 0xFF) / 255,
                alpha: alpha
            )
        }
    }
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
    var selected: Bool = false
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
                    .stroke(selected ? YardTheme.green.opacity(0.7) : YardTheme.line, lineWidth: selected ? 1.2 : 1)
            )
    }
}

extension View {
    func yardCard(selected: Bool = false, topRule: Color? = nil) -> some View {
        modifier(YardCardModifier(selected: selected, topRule: topRule))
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
        case .green: return YardTheme.onAction
        case .gold: return YardTheme.gold
        case .flag: return YardTheme.flag
        case .darkStage: return YardTheme.stageInk
        }
    }

    private var background: Color {
        switch tone {
        case .neutral: return YardTheme.paper3
        case .green: return YardTheme.actionBg
        case .gold: return YardTheme.goldTint
        case .flag: return YardTheme.flagSoft
        case .darkStage: return YardTheme.stage.opacity(0.86)
        }
    }

    private var border: Color {
        switch tone {
        case .neutral: return YardTheme.line
        case .green: return YardTheme.actionBg
        case .gold: return YardTheme.gold.opacity(0.45)
        case .flag: return YardTheme.flag.opacity(0.45)
        case .darkStage: return YardTheme.stageGold.opacity(0.38)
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
        case .prominent: return YardTheme.onAction
        case .secondary: return YardTheme.green
        case .destructive: return YardTheme.flag
        case .subtle: return YardTheme.ink
        }
    }

    private var background: Color {
        switch role {
        case .prominent: return YardTheme.actionBg
        case .secondary: return YardTheme.paper2
        case .destructive: return YardTheme.flagSoft
        case .subtle: return YardTheme.paper3
        }
    }

    private var border: Color {
        switch role {
        case .prominent: return YardTheme.actionBg
        case .secondary: return YardTheme.green.opacity(0.75)
        case .destructive: return YardTheme.flag.opacity(0.45)
        case .subtle: return YardTheme.lineStrong
        }
    }
}
