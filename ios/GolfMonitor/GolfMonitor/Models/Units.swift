import Foundation

enum DistanceUnit: String, Codable, CaseIterable, Identifiable, Sendable {
    case yards = "yd"
    case meters = "m"

    var id: String { rawValue }

    var label: String {
        switch self {
        case .yards: return "Yardas"
        case .meters: return "Metros"
        }
    }

    var short: String { rawValue }
}

enum Units {
    static let yard = Catalog.yard

    static func length(_ meters: Double, unit: DistanceUnit) -> Double {
        unit == .yards ? meters / yard : meters
    }

    static func format(_ meters: Double, unit: DistanceUnit, decimals: Int = 0) -> String {
        let value = length(meters, unit: unit)
        return String(format: "%.\(decimals)f %@", value, unit.short)
    }

    static func carryText(_ meters: Double, unit: DistanceUnit) -> String {
        String(format: "%.0f", length(meters, unit: unit))
    }
}
