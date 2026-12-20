import XCTest
@testable import GolfMonitor

@MainActor
final class SessionStoreTests: XCTestCase {
    private func makeStore(rng: @escaping () -> Double = { 0.2 }) -> SessionStore {
        let persistence = SessionPersistence(suiteName: "gm.tests.\(UUID().uuidString)")
        return SessionStore(persistence: persistence, enableHaptics: false, rng: rng)
    }

    func testTrialShotUsesClubSmashAndMarksSource() {
        let store = makeStore()
        store.selectClub("7i")
        store.trialClubMph = 80
        store.trialLaunch = 16
        store.trialDir = 0
        store.runTrialShot()

        let record = store.history.first
        XCTAssertEqual(record?.source, .prueba)
        XCTAssertEqual(record?.clubId, "7i")
        XCTAssertEqual(record?.ballMph ?? 0, 80 * 1.33, accuracy: 0.0001)
        XCTAssertEqual(record?.carry ?? 0, 127.38544564510684, accuracy: 0.05)
        XCTAssertEqual(record?.sideKnown, true)
        XCTAssertTrue(ShotQuality.text(for: record!).contains("Prueba manual"))
    }

    func testCameraShotWithoutBallDoesNotInventDirection() {
        let store = makeStore()
        store.record(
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

    func testPlayersCapAtEightRotateTurnsAndKeepAtLeastOne() {
        let store = makeStore()
        for i in 2...10 {
            store.addPlayer(name: "Jugador \(i)")
        }
        XCTAssertEqual(store.players.count, 8)
        XCTAssertEqual(store.currentPlayer.name, "Jugador 1")

        store.runTrialShot()
        XCTAssertEqual(store.currentPlayer.name, "Jugador 2")

        store.advanceTurn()
        XCTAssertEqual(store.currentPlayer.name, "Jugador 3")

        while store.players.count > 1 {
            store.removePlayer(at: 0)
        }
        store.removePlayer(at: 0)
        XCTAssertEqual(store.players.count, 1)
    }

    func testLadderGameSwitchesCourseAndClub() {
        let store = makeStore()
        store.selectGame("ladder")
        XCTAssertEqual(store.courseId, "chip")
        XCTAssertEqual(store.clubId, "SW")
        XCTAssertEqual(store.trialLaunch, Catalog.club(id: "SW").launch)
        XCTAssertEqual(store.activeTarget?.distanceMeters ?? 0, 10 * Catalog.yard, accuracy: 0.0001)
    }

    func testIndoorCourseSetsNetAndIndoorEnvLocksNoBall() {
        let store = makeStore()
        store.selectCourse("indoor")
        XCTAssertEqual(store.environment, .net)

        store.setEnvironment(.indoor)
        XCTAssertEqual(store.mode, .noball)
        store.setMode(.ball)
        XCTAssertEqual(store.mode, .noball)
    }

    func testInspectAndDeleteHistoryShotUpdatesStageState() {
        let store = makeStore()
        store.selectClub("7i")
        store.trialClubMph = 80
        store.runTrialShot()
        let first = store.history[0]

        store.selectClub("D")
        store.trialClubMph = 95
        store.runTrialShot()
        let second = store.history[0]
        XCTAssertEqual(store.lastRecord?.id, second.id)

        store.inspectShot(first)
        XCTAssertEqual(store.lastRecord?.id, first.id)
        XCTAssertEqual(store.lastFlight?.carry ?? 0, first.carry, accuracy: 0.1)

        store.deleteShot(id: first.id)
        XCTAssertEqual(store.history.count, 1)
        XCTAssertEqual(store.lastRecord?.id, second.id)
    }

    func testDiscardReadingSetsWarningFlag() {
        let store = makeStore()
        store.discardReading("Lectura descartada por poca luz.")
        XCTAssertTrue(store.statusIsWarning)
        XCTAssertTrue(store.statusMessage.contains("descartada"))
        XCTAssertTrue(store.history.isEmpty)
    }
}
