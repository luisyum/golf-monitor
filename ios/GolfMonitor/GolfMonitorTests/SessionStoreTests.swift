import XCTest
@testable import GolfMonitor

@MainActor
final class SessionStoreTests: XCTestCase {
    func testTrialShotUsesClubSmashAndMarksSource() {
        let defaults = UserDefaults(suiteName: "gm.tests.\(UUID().uuidString)")!
        let store = SessionStore(defaults: defaults, rng: { 0.2 })
        store.setClub("7i")
        store.trialClubMph = 80
        store.trialLaunch = 16
        store.trialDir = 0
        store.fireTrialShot()
        let record = store.history.first
        XCTAssertEqual(record?.source, .prueba)
        XCTAssertEqual(record?.ballMph ?? 0, 80 * 1.33, accuracy: 0.0001)
        XCTAssertEqual(record?.carry ?? 0, 127.38544564510684, accuracy: 0.05)
        XCTAssertEqual(record?.sideKnown, true)
        XCTAssertTrue(ShotQuality.text(for: record!).contains("Prueba manual"))
    }

    func testCameraShotWithoutBallDoesNotInventDirection() {
        let defaults = UserDefaults(suiteName: "gm.tests.\(UUID().uuidString)")!
        let store = SessionStore(defaults: defaults, rng: { 0.2 })
        store.register(
            IncomingShot(
                clubMph: 90,
                ballMph: nil,
                launch: nil,
                launchEstimated: true,
                dir: nil,
                tempo: 2.8,
                source: .camara
            )
        )
        let record = store.history.first!
        XCTAssertEqual(record.sideKnown, false)
        XCTAssertEqual(ShotQuality.sideText(record, unit: .yards), "—")
        XCTAssertTrue(record.ballEstimated)
        XCTAssertEqual(record.tempo, 2.8)
    }

    func testPlayersCapAtEightAndKeepOne() {
        let defaults = UserDefaults(suiteName: "gm.tests.\(UUID().uuidString)")!
        let store = SessionStore(defaults: defaults)
        for i in 2...10 {
            store.addPlayer(named: "Jugador \(i)")
        }
        XCTAssertEqual(store.players.count, 8)
        store.removePlayer(at: 0)
        XCTAssertEqual(store.players.count, 7)
    }

    func testLadderGameSwitchesCourseAndClub() {
        let defaults = UserDefaults(suiteName: "gm.tests.\(UUID().uuidString)")!
        let store = SessionStore(defaults: defaults)
        store.selectGame("ladder")
        XCTAssertEqual(store.courseId, "chip")
        XCTAssertEqual(store.clubId, "SW")
        XCTAssertEqual(store.target?.distanceMeters ?? 0, 10 * Catalog.yard, accuracy: 0.0001)
    }
}
