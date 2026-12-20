import Foundation

struct SessionSummary: Equatable, Sendable {
    let shotCount: Int
    let averageCarry: Double
    let bestCarry: Double
    let averageTotal: Double
    let averageClubMph: Double
    let averageBallMph: Double
    let averageLaunch: Double
    /// Carry range (max - min) in meters when at least 2 shots exist.
    let carrySpread: Double?
    /// Lateral range (max side - min side) in meters when at least 2 shots have a known lateral deviation.
    let lateralSpread: Double?
    let knownSideCount: Int
}

struct ClubSummary: Identifiable, Equatable, Sendable {
    var id: String { clubId }
    let clubId: String
    let clubName: String
    let shotCount: Int
    let averageCarry: Double
    let bestCarry: Double
    let averageTotal: Double
    let averageClubMph: Double
    let carrySpread: Double?
    let lateralSpread: Double?
}

enum SessionAnalytics {
    static func summarize(_ records: [ShotRecord]) -> SessionSummary? {
        guard !records.isEmpty else { return nil }
        let n = Double(records.count)
        let carries = records.map(\.carry)
        let totals = records.map(\.total)
        let clubs = records.map(\.clubMph)
        let balls = records.map(\.ballMph)
        let launches = records.map(\.launch)

        let avgCarry = carries.reduce(0, +) / n
        let bestCarry = carries.max() ?? 0
        let avgTotal = totals.reduce(0, +) / n
        let avgClub = clubs.reduce(0, +) / n
        let avgBall = balls.reduce(0, +) / n
        let avgLaunch = launches.reduce(0, +) / n

        let carrySpread: Double?
        if records.count >= 2, let minC = carries.min(), let maxC = carries.max() {
            carrySpread = maxC - minC
        } else {
            carrySpread = nil
        }

        let sides = records.filter(\.sideKnown).map(\.side)
        let lateralSpread: Double?
        if sides.count >= 2, let minS = sides.min(), let maxS = sides.max() {
            lateralSpread = maxS - minS
        } else {
            lateralSpread = nil
        }

        return SessionSummary(
            shotCount: records.count,
            averageCarry: avgCarry,
            bestCarry: bestCarry,
            averageTotal: avgTotal,
            averageClubMph: avgClub,
            averageBallMph: avgBall,
            averageLaunch: avgLaunch,
            carrySpread: carrySpread,
            lateralSpread: lateralSpread,
            knownSideCount: sides.count
        )
    }

    /// Per-club yardage table ordered by bag order (Driver -> Lob wedge).
    static func breakdownByClub(_ records: [ShotRecord]) -> [ClubSummary] {
        guard !records.isEmpty else { return [] }
        let grouped = Dictionary(grouping: records, by: \.clubId)
        let bagOrder = Dictionary(uniqueKeysWithValues: Catalog.clubs.enumerated().map { ($1.id, $0) })

        return grouped.compactMap { clubId, shots -> ClubSummary? in
            guard let summary = summarize(shots) else { return nil }
            let club = Catalog.club(id: clubId)
            return ClubSummary(
                clubId: clubId,
                clubName: club.name,
                shotCount: summary.shotCount,
                averageCarry: summary.averageCarry,
                bestCarry: summary.bestCarry,
                averageTotal: summary.averageTotal,
                averageClubMph: summary.averageClubMph,
                carrySpread: summary.carrySpread,
                lateralSpread: summary.lateralSpread
            )
        }
        .sorted { lhs, rhs in
            let li = bagOrder[lhs.clubId] ?? 99
            let ri = bagOrder[rhs.clubId] ?? 99
            if li != ri { return li < ri }
            return lhs.averageCarry > rhs.averageCarry
        }
    }

    static func clubsUsed(in records: [ShotRecord]) -> [Club] {
        let ids = Set(records.map(\.clubId))
        return Catalog.clubs.filter { ids.contains($0.id) }
    }
}
