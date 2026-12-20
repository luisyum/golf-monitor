import XCTest
@testable import GolfMonitor

final class ScoringAndUnitsTests: XCTestCase {
    func testYardsAreDefaultConversion() {
        XCTAssertEqual(Units.length(0.9144, unit: .yards), 1, accuracy: 0.0000001)
        XCTAssertEqual(Units.length(10, unit: .meters), 10, accuracy: 0.0000001)
        XCTAssertEqual(Units.format(0.9144, unit: .yards), "1 yd")
        XCTAssertEqual(Units.format(10, unit: .meters), "10 m")
    }

    func testPinScoringBands() {
        let flight = Ballistics.simulate(ballMph: 70, launchDeg: 30, spin: 9000, dirDeg: 0)
        let target = CourseTarget(distanceMeters: flight.landX + flight.roll, lateralMeters: flight.side)
        let close = Scoring.score(gameId: "pin", flight: flight, target: target, ladder: 0, unit: .yards)
        XCTAssertEqual(close.points, 10)

        let far = CourseTarget(distanceMeters: target.distanceMeters + 20, lateralMeters: 0)
        let miss = Scoring.score(gameId: "pin", flight: flight, target: far, ladder: 0, unit: .yards)
        XCTAssertEqual(miss.points, 0)
    }

    func testTargetScoringUsesYardRings() {
        let flight = FlightResult(
            points: [FlightPoint(x: 0, y: 0, z: 0), FlightPoint(x: 50, y: 0, z: 0)],
            carry: 50,
            total: 50,
            apex: 10,
            time: 3,
            roll: 0,
            side: 0,
            landX: 50,
            landZ: 0
        )
        let center = CourseTarget(distanceMeters: 50, lateralMeters: 0)
        XCTAssertEqual(Scoring.score(gameId: "target", flight: flight, target: center, ladder: 0, unit: .yards).points, 25)

        let fiveYards = CourseTarget(distanceMeters: 50 + 4.5 * Catalog.yard, lateralMeters: 0)
        XCTAssertEqual(Scoring.score(gameId: "target", flight: flight, target: fiveYards, ladder: 0, unit: .yards).points, 15)
    }

    func testLadderAdvancesOnlyWhenClose() {
        let flight = FlightResult(
            points: [FlightPoint(x: 0, y: 0, z: 0), FlightPoint(x: 10 * Catalog.yard, y: 0, z: 0)],
            carry: 10 * Catalog.yard,
            total: 10 * Catalog.yard,
            apex: 4,
            time: 2,
            roll: 0,
            side: 0,
            landX: 10 * Catalog.yard,
            landZ: 0
        )
        let hit = Scoring.score(gameId: "ladder", flight: flight, target: Scoring.ladderTarget(0), ladder: 0, unit: .yards)
        XCTAssertEqual(hit.points, 10)
        XCTAssertEqual(hit.nextLadder, 1)

        let missFlight = FlightResult(
            points: flight.points,
            carry: 20 * Catalog.yard,
            total: 20 * Catalog.yard,
            apex: 4,
            time: 2,
            roll: 0,
            side: 0,
            landX: 20 * Catalog.yard,
            landZ: 0
        )
        let miss = Scoring.score(gameId: "ladder", flight: missFlight, target: Scoring.ladderTarget(0), ladder: 0, unit: .yards)
        XCTAssertEqual(miss.points, 0)
        XCTAssertEqual(miss.nextLadder, 0)
    }

    func testTempoAndSpeedPoints() {
        XCTAssertEqual(Scoring.speedPoints(clubMph: 84).0, 8)
        XCTAssertEqual(Scoring.tempoPoints(3.0).0, 10)
        XCTAssertEqual(Scoring.tempoPoints(3.4).0, 6)
        XCTAssertEqual(Scoring.tempoPoints(nil).0, 0)
        XCTAssertTrue(Scoring.tempoPoints(nil).1.contains("golpe de prueba"))
    }

    func testCatalogMatchesWeb() {
        XCTAssertEqual(Catalog.clubs.count, 8)
        XCTAssertEqual(Catalog.courses.map(\.id), ["range", "chip", "island", "indoor"])
        XCTAssertEqual(Catalog.games.map(\.id), ["free", "pin", "target", "ladder", "speed", "tempo"])
        XCTAssertEqual(Catalog.club(id: "7i").smash, 1.33)
        XCTAssertEqual(Catalog.course(id: "island").targets[0].distanceMeters, 140 * Catalog.yard, accuracy: 0.0001)
    }
}
