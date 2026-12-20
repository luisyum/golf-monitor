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
        unit: DistanceUnit
    ) -> ScoreResult {
        let land = CourseTarget(
            distanceMeters: flight.landX + flight.roll,
            lateralMeters: flight.side
        )
        let d = target.map { distanceYards(from: land, to: $0) } ?? 0
        let distText = Units.format(d * Catalog.yard, unit: unit, decimals: 1)

        if (gameId == "pin" || gameId == "target" || gameId == "ladder") && target == nil {
            return ScoreResult(points: 0, message: "No hay bandera. Elige el juego otra vez.", nextLadder: nil, finishedLadder: false)
        }

        switch gameId {
        case "pin":
            let pts = d < 2 ? 10 : d < 5 ? 5 : d < 10 ? 2 : 0
            return ScoreResult(points: pts, message: "A \(distText) del hoyo. +\(pts).", nextLadder: nil, finishedLadder: false)
        case "target":
            let pts = d < 2 ? 25 : d < 5 ? 15 : d < 9 ? 10 : d < 14 ? 5 : 0
            return ScoreResult(points: pts, message: "A \(distText) del centro. +\(pts).", nextLadder: nil, finishedLadder: false)
        case "ladder":
            let ok = d < 3
            let pts = ok ? 10 * (ladder + 1) : 0
            let finished = ok && ladder == 2
            let next = ok ? (ladder + 1) % 3 : ladder
            let nextYards = [10.0, 20.0, 30.0][next]
            let nextText = Units.format(nextYards * Catalog.yard, unit: unit, decimals: 0)
            if finished {
                return ScoreResult(points: pts, message: "Quedó a \(distText). Escalera completa. Otra vez desde \(nextText).", nextLadder: next, finishedLadder: true)
            }
            if ok {
                return ScoreResult(points: pts, message: "Quedó a \(distText). Siguiente: \(nextText).", nextLadder: next, finishedLadder: false)
            }
            return ScoreResult(points: pts, message: "Quedó a \(distText). Otra vez a \(nextText).", nextLadder: next, finishedLadder: false)
        case "speed", "tempo":
            return ScoreResult(points: 0, message: "", nextLadder: nil, finishedLadder: false)
        default:
            return ScoreResult(
                points: 0,
                message: "Carry \(Units.format(flight.carry, unit: unit)). Total \(Units.format(flight.total, unit: unit)).",
                nextLadder: nil,
                finishedLadder: false
            )
        }
    }

    static func speedPoints(clubMph: Double) -> (Int, String) {
        let pts = Int((clubMph / 10).rounded())
        return (pts, "Swing a \(Int(clubMph.rounded())) mph. +\(pts).")
    }

    static func tempoPoints(_ tempo: Double?) -> (Int, String) {
        guard let tempo else {
            return (0, "El ritmo se mide con la cámara o con un video, no con el golpe de prueba.")
        }
        let error = abs(tempo - 3)
        let pts = error < 0.25 ? 10 : error < 0.5 ? 6 : error < 1 ? 3 : 0
        return (pts, String(format: "Ritmo %.1f:1. +%d.", tempo, pts))
    }

    static func ladderTarget(_ ladder: Int) -> CourseTarget {
        let yards = [10.0, 20.0, 30.0][max(0, min(2, ladder))]
        return CourseTarget(distanceMeters: yards * Catalog.yard, lateralMeters: 0)
    }
}
