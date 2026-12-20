import XCTest
@testable import GolfMonitor

final class BallisticsTests: XCTestCase {
    func testMatchesWebDriverShot() {
        let club = Catalog.club(id: "D")
        let ballMph = 80 * club.smash
        let spin = Ballistics.spin(for: club, launch: 12)
        let flight = Ballistics.simulate(ballMph: ballMph, launchDeg: 12, spin: spin, dirDeg: 0)
        XCTAssertEqual(ballMph, 118.4, accuracy: 0.0001)
        XCTAssertEqual(spin, 2730, accuracy: 0.0001)
        XCTAssertEqual(flight.carry, 148.10422164208725, accuracy: 0.0001)
        XCTAssertEqual(flight.total, 161.51288346050978, accuracy: 0.0001)
        XCTAssertEqual(flight.apex, 11.380189918192372, accuracy: 0.0001)
        XCTAssertEqual(flight.time, 4.21, accuracy: 0.0001)
        XCTAssertEqual(flight.roll, 13.408661818422539, accuracy: 0.0001)
        XCTAssertEqual(flight.side, 0, accuracy: 0.0001)
    }

    func testMatchesWebSevenIron() {
        let club = Catalog.club(id: "7i")
        let ballMph = 80 * club.smash
        let spin = Ballistics.spin(for: club, launch: 16)
        let flight = Ballistics.simulate(ballMph: ballMph, launchDeg: 16, spin: spin, dirDeg: 0)
        XCTAssertEqual(flight.carry, 127.38544564510684, accuracy: 0.0001)
        XCTAssertEqual(flight.total, 127.74518189539023, accuracy: 0.0001)
        XCTAssertEqual(flight.apex, 18.480479927074843, accuracy: 0.0001)
        XCTAssertEqual(flight.roll, 0.35973625028339645, accuracy: 0.0001)
    }

    func testMatchesWebSevenIronWithDirection() {
        let club = Catalog.club(id: "7i")
        let spin = Ballistics.spin(for: club, launch: 16)
        let flight = Ballistics.simulate(ballMph: 106.4, launchDeg: 16, spin: spin, dirDeg: 8)
        XCTAssertEqual(flight.carry, 126.14573924476404, accuracy: 0.0001)
        XCTAssertEqual(flight.side, 17.778693097089082, accuracy: 0.0001)
    }

    func testMatchesWebSandWedge() {
        let club = Catalog.club(id: "SW")
        let spin = Ballistics.spin(for: club, launch: 32)
        let flight = Ballistics.simulate(ballMph: 70.8, launchDeg: 32, spin: spin, dirDeg: 0)
        XCTAssertEqual(flight.carry, 62.701409696875274, accuracy: 0.0001)
        XCTAssertEqual(flight.roll, 0, accuracy: 0.0001)
        XCTAssertEqual(flight.apex, 14.35438416718156, accuracy: 0.0001)
    }

    func testRawSimulateMatchesWeb() {
        let flight = Ballistics.simulate(ballMph: 106.4, launchDeg: 16, spin: 7000, dirDeg: 0)
        XCTAssertEqual(flight.carry, 129.75011305807766, accuracy: 0.0001)
        XCTAssertEqual(flight.total, 130.16658828306208, accuracy: 0.0001)
        XCTAssertEqual(flight.time, 4.97, accuracy: 0.0001)
    }

    func testSimulateFromShotRecordReconstructsFlight() {
        let record = ShotRecord(
            playerName: "Jugador 1",
            clubId: "7i",
            clubName: "Hierro 7",
            clubMph: 80,
            ballMph: 106.4,
            launch: 16,
            dirDeg: 8,
            carry: 126.15,
            total: 126.5,
            apex: 18.48,
            time: 4.9,
            side: 17.78,
            sideKnown: true,
            tempo: nil,
            points: nil,
            gameId: "free",
            ballEstimated: true,
            launchEstimated: false,
            source: .prueba,
            net: false
        )
        let flight = Ballistics.simulate(record: record)
        XCTAssertEqual(flight.carry, 126.14573924476404, accuracy: 0.001)
        XCTAssertEqual(flight.side, 17.778693097089082, accuracy: 0.001)
        XCTAssertGreaterThanOrEqual(flight.points.count, 10)
    }

    func testZeroVelocityDoesNotProduceNaN() {
        let flight = Ballistics.simulate(ballMph: 0, launchDeg: 15, spin: 5000, dirDeg: 0)
        XCTAssertEqual(flight.carry, 0)
        XCTAssertEqual(flight.total, 0)
        XCTAssertTrue(flight.apex.isFinite)
        XCTAssertGreaterThanOrEqual(flight.points.count, 2)
    }
}
