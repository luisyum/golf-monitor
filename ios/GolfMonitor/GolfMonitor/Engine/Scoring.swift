import Foundation

struct ScoreResult: Equatable, Sendable {
    var points: Int
    var message: String
    var nextLadder: Int?
    var finishedLadder: Bool
}

enum Scoring {
    static func distanceYards(from landing: CourseTarget, to target: CourseTarget) -> Double {
        hypot(landing.distanceMeters - target.distanceMeters, landing.lateralMeters - target.lateralMeters) / Catalog.yard
    }

    static func score(
        gameId: String,
        flight: FlightResult,
        target: CourseTarget?,
        ladder: Int,
        unit: DistanceUnit,
        lang: ResolvedLanguage = .es
    ) -> ScoreResult {
        let isEn = lang == .en
        let land = CourseTarget(
            distanceMeters: flight.landX + flight.roll,
            lateralMeters: flight.side
        )
        let d = target.map { distanceYards(from: land, to: $0) } ?? 0
        let distText = Units.format(d * Catalog.yard, unit: unit, decimals: 1)

        if (gameId == "pin" || gameId == "target" || gameId == "ladder") && target == nil {
            let msg = isEn ? "No active pin. Select the game again." : "No hay bandera. Elige el juego otra vez."
            return ScoreResult(points: 0, message: msg, nextLadder: nil, finishedLadder: false)
        }

        switch gameId {
        case "pin":
            let pts = d < 2 ? 10 : d < 5 ? 5 : d < 10 ? 2 : 0
            let msg = isEn ? "\(distText) from the pin. +\(pts)." : "A \(distText) del hoyo. +\(pts)."
            return ScoreResult(points: pts, message: msg, nextLadder: nil, finishedLadder: false)
        case "target":
            let pts = d < 2 ? 25 : d < 5 ? 15 : d < 9 ? 10 : d < 14 ? 5 : 0
            let msg = isEn ? "\(distText) from center. +\(pts)." : "A \(distText) del centro. +\(pts)."
            return ScoreResult(points: pts, message: msg, nextLadder: nil, finishedLadder: false)
        case "ladder":
            let ok = d < 3
            let pts = ok ? 10 * (ladder + 1) : 0
            let finished = ok && ladder == 2
            let next = ok ? (ladder + 1) % 3 : ladder
            let nextYards = [10.0, 20.0, 30.0][next]
            let nextText = Units.format(nextYards * Catalog.yard, unit: unit, decimals: 0)
            if finished {
                let msg = isEn
                    ? "Finished \(distText) away. Ladder complete — restarting at \(nextText)."
                    : "Quedó a \(distText). Escalera completa. Otra vez desde \(nextText)."
                return ScoreResult(points: pts, message: msg, nextLadder: next, finishedLadder: true)
            }
            if ok {
                let msg = isEn
                    ? "Finished \(distText) away. Next target: \(nextText)."
                    : "Quedó a \(distText). Siguiente: \(nextText)."
                return ScoreResult(points: pts, message: msg, nextLadder: next, finishedLadder: false)
            }
            let msg = isEn
                ? "Finished \(distText) away. Try \(nextText) again."
                : "Quedó a \(distText). Otra vez a \(nextText)."
            return ScoreResult(points: pts, message: msg, nextLadder: next, finishedLadder: false)
        case "speed", "tempo":
            return ScoreResult(points: 0, message: "", nextLadder: nil, finishedLadder: false)
        default:
            let msg = "Carry \(Units.format(flight.carry, unit: unit)). Total \(Units.format(flight.total, unit: unit))."
            return ScoreResult(points: 0, message: msg, nextLadder: nil, finishedLadder: false)
        }
    }

    static func speedPoints(clubMph: Double, lang: ResolvedLanguage = .es) -> (Int, String) {
        let pts = Int((clubMph / 10).rounded())
        let mph = Int(clubMph.rounded())
        let msg = lang == .en ? "Swing at \(mph) mph. +\(pts)." : "Swing a \(mph) mph. +\(pts)."
        return (pts, msg)
    }

    static func tempoPoints(_ tempo: Double?, lang: ResolvedLanguage = .es) -> (Int, String) {
        guard let tempo else {
            let msg = lang == .en
                ? "Tempo is measured with camera or video, not with the test shot."
                : "El ritmo se mide con la cámara o con un video, no con el golpe de prueba."
            return (0, msg)
        }
        let error = abs(tempo - 3)
        let pts = error < 0.25 ? 10 : error < 0.5 ? 6 : error < 1 ? 3 : 0
        let msg = lang == .en
            ? String(format: "Tempo %.1f:1. +%d.", tempo, pts)
            : String(format: "Ritmo %.1f:1. +%d.", tempo, pts)
        return (pts, msg)
    }

    static func ladderTarget(_ ladder: Int) -> CourseTarget {
        let yards = [10.0, 20.0, 30.0][max(0, min(2, ladder))]
        return CourseTarget(distanceMeters: yards * Catalog.yard, lateralMeters: 0)
    }
}
