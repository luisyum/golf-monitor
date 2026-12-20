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
        XCTAssertEqual(Scoring.score(gameId: "pin", flight: flight, target: target, ladder: 0, unit: .yards).points, 10)

        let fourYd = CourseTarget(distanceMeters: target.distanceMeters + 4 * Catalog.yard, lateralMeters: target.lateralMeters)
        XCTAssertEqual(Scoring.score(gameId: "pin", flight: flight, target: fourYd, ladder: 0, unit: .yards).points, 5)

        let eightYd = CourseTarget(distanceMeters: target.distanceMeters + 8 * Catalog.yard, lateralMeters: target.lateralMeters)
        XCTAssertEqual(Scoring.score(gameId: "pin", flight: flight, target: eightYd, ladder: 0, unit: .yards).points, 2)

        let far = CourseTarget(distanceMeters: target.distanceMeters + 20, lateralMeters: 0)
        XCTAssertEqual(Scoring.score(gameId: "pin", flight: flight, target: far, ladder: 0, unit: .yards).points, 0)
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

        let fourHalf = CourseTarget(distanceMeters: 50 + 4.5 * Catalog.yard, lateralMeters: 0)
        XCTAssertEqual(Scoring.score(gameId: "target", flight: flight, target: fourHalf, ladder: 0, unit: .yards).points, 15)

        let eightYd = CourseTarget(distanceMeters: 50 + 8.0 * Catalog.yard, lateralMeters: 0)
        XCTAssertEqual(Scoring.score(gameId: "target", flight: flight, target: eightYd, ladder: 0, unit: .yards).points, 10)

        let twelveYd = CourseTarget(distanceMeters: 50 + 12.0 * Catalog.yard, lateralMeters: 0)
        XCTAssertEqual(Scoring.score(gameId: "target", flight: flight, target: twelveYd, ladder: 0, unit: .yards).points, 5)
    }

    func testLadderAdvancesAndCompletesThirdStep() {
        func flightAt(yards: Double) -> FlightResult {
            let m = yards * Catalog.yard
            return FlightResult(
                points: [FlightPoint(x: 0, y: 0, z: 0), FlightPoint(x: m, y: 0, z: 0)],
                carry: m,
                total: m,
                apex: 4,
                time: 2,
                roll: 0,
                side: 0,
                landX: m,
                landZ: 0
            )
        }

        let step1 = Scoring.score(gameId: "ladder", flight: flightAt(yards: 10), target: Scoring.ladderTarget(0), ladder: 0, unit: .yards)
        XCTAssertEqual(step1.points, 10)
        XCTAssertEqual(step1.nextLadder, 1)
        XCTAssertFalse(step1.finishedLadder)

        let step2 = Scoring.score(gameId: "ladder", flight: flightAt(yards: 20), target: Scoring.ladderTarget(1), ladder: 1, unit: .yards)
        XCTAssertEqual(step2.points, 20)
        XCTAssertEqual(step2.nextLadder, 2)
        XCTAssertFalse(step2.finishedLadder)

        let step3 = Scoring.score(gameId: "ladder", flight: flightAt(yards: 30), target: Scoring.ladderTarget(2), ladder: 2, unit: .yards)
        XCTAssertEqual(step3.points, 30)
        XCTAssertEqual(step3.nextLadder, 0)
        XCTAssertTrue(step3.finishedLadder)

        let miss = Scoring.score(gameId: "ladder", flight: flightAt(yards: 25), target: Scoring.ladderTarget(0), ladder: 0, unit: .yards)
        XCTAssertEqual(miss.points, 0)
        XCTAssertEqual(miss.nextLadder, 0)
    }

    func testMissingTargetReturnsZeroWithClearMessage() {
        let flight = Ballistics.simulate(ballMph: 80, launchDeg: 20, spin: 7000, dirDeg: 0)
        let res = Scoring.score(gameId: "pin", flight: flight, target: nil, ladder: 0, unit: .yards)
        XCTAssertEqual(res.points, 0)
        XCTAssertTrue(res.message.contains("bandera"))
    }

    func testTempoAndSpeedPoints() {
        XCTAssertEqual(Scoring.speedPoints(clubMph: 84).0, 8)
        XCTAssertEqual(Scoring.tempoPoints(3.0).0, 10)
        XCTAssertEqual(Scoring.tempoPoints(3.4).0, 6)
        XCTAssertEqual(Scoring.tempoPoints(3.8).0, 3)
        XCTAssertEqual(Scoring.tempoPoints(5.0).0, 0)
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
