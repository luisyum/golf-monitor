import XCTest
@testable import GolfMonitor

@MainActor
final class PersistenceAndAnalyticsTests: XCTestCase {
    func testPersistenceRoundTripAndReconstructsFlightOnRelaunch() {
        let suite = "gm.persist.\(UUID().uuidString)"
        let persistence = SessionPersistence(suiteName: suite)

        let storeA = SessionStore(persistence: persistence, enableHaptics: false)
        storeA.setUnit(.meters)
        storeA.selectClub("D")
        storeA.setStageView(.profile)
        storeA.cameraFacing = .front
        storeA.fastShutter = false
        storeA.trialClubMph = 92
        storeA.trialLaunch = 13
        storeA.trialDir = 4
        storeA.runTrialShot()

        // Reload in a brand-new SessionStore pointing to the same defaults suite
        let storeB = SessionStore(persistence: persistence, enableHaptics: false)
        XCTAssertEqual(storeB.unit, .meters)
        XCTAssertEqual(storeB.clubId, "D")
        XCTAssertEqual(storeB.stageView, .profile)
        XCTAssertEqual(storeB.cameraFacing, .front)
        XCTAssertEqual(storeB.fastShutter, false)
        XCTAssertEqual(storeB.history.count, 1)
        XCTAssertNotNil(storeB.lastRecord)
        XCTAssertNotNil(storeB.lastFlight)
        XCTAssertEqual(storeB.lastFlight?.carry ?? 0, storeA.lastFlight?.carry ?? -1, accuracy: 0.05)
    }

    func testLegacyKeysMigrateCleanly() {
        let suite = "gm.legacy.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suite)!
        defaults.set("m", forKey: "gm_unit")
        defaults.set("SW", forKey: "gm_club")
        defaults.set("chip", forKey: "gm_course")
        defaults.set(3.2, forKey: "gm_dist")
        defaults.set(34, forKey: "gm_sens")

        let loaded = SessionPersistence(suiteName: suite).load()
        XCTAssertEqual(loaded.unit, .meters)
        XCTAssertEqual(loaded.clubId, "SW")
        XCTAssertEqual(loaded.courseId, "chip")
        XCTAssertEqual(loaded.cameraDistance, 3.2, accuracy: 0.0001)
        XCTAssertEqual(loaded.sensitivity, 34)
    }

    func testLegacyShotRecordWithoutClubIdDecodesSafely() throws {
        let legacyJSON = """
        {
          "id": "11111111-1111-1111-1111-111111111111",
          "playerName": "Luis",
          "clubName": "Hierro 7",
          "clubMph": 80,
          "ballMph": 106.4,
          "launch": 16,
          "carry": 127.4,
          "total": 127.7,
          "apex": 18.5,
          "time": 4.9,
          "side": 0,
          "sideKnown": true,
          "gameId": "free",
          "ballEstimated": true,
          "launchEstimated": false,
          "source": "prueba",
          "net": false
        }
        """.data(using: .utf8)!

        let decoded = try JSONDecoder().decode(ShotRecord.self, from: legacyJSON)
        XCTAssertEqual(decoded.clubId, "7i")
        XCTAssertEqual(decoded.dirDeg, 0, accuracy: 0.001)
    }

    func testSessionAnalyticsSummaryAndBagOrderBreakdown() {
        let shots = [
            ShotRecord(
                playerName: "Luis",
                clubId: "SW",
                clubName: "Sand wedge",
                clubMph: 60,
                ballMph: 70.8,
                launch: 32,
                dirDeg: -2,
                carry: 62,
                total: 62,
                apex: 14,
                time: 3.8,
                side: -2.2,
                sideKnown: true,
                tempo: nil,
                points: nil,
                gameId: "free",
                ballEstimated: true,
                launchEstimated: false,
                source: .prueba,
                net: false
            ),
            ShotRecord(
                playerName: "Luis",
                clubId: "D",
                clubName: "Driver",
                clubMph: 95,
                ballMph: 140.6,
                launch: 12,
                dirDeg: 5,
                carry: 190,
                total: 208,
                apex: 19,
                time: 5.1,
                side: 15.0,
                sideKnown: true,
                tempo: nil,
                points: nil,
                gameId: "free",
                ballEstimated: true,
                launchEstimated: false,
                source: .prueba,
                net: false
            ),
            ShotRecord(
                playerName: "Luis",
                clubId: "D",
                clubName: "Driver",
                clubMph: 91,
                ballMph: 134.7,
                launch: 12,
                dirDeg: 0,
                carry: 180,
                total: 196,
                apex: 17,
                time: 4.9,
                side: 0,
                sideKnown: false,
                tempo: 2.9,
                points: nil,
                gameId: "free",
                ballEstimated: true,
                launchEstimated: true,
                source: .camara,
                net: false
            )
        ]

        let summary = SessionAnalytics.summarize(shots)!
        XCTAssertEqual(summary.shotCount, 3)
        XCTAssertEqual(summary.bestCarry, 190, accuracy: 0.001)
        XCTAssertEqual(summary.carrySpread ?? 0, 128, accuracy: 0.001)
        XCTAssertEqual(summary.knownSideCount, 2)
        XCTAssertEqual(summary.lateralSpread ?? 0, 17.2, accuracy: 0.001)

        // Driver should precede Sand wedge (bag order)
        let breakdown = SessionAnalytics.breakdownByClub(shots)
        XCTAssertEqual(breakdown.map(\.clubId), ["D", "SW"])
        XCTAssertEqual(breakdown[0].averageCarry, 185, accuracy: 0.001)
        XCTAssertEqual(breakdown[0].carrySpread ?? 0, 10, accuracy: 0.001)
        // Only 1 Driver shot has known side -> lateralSpread must be nil (honest, never invented)
        XCTAssertNil(breakdown[0].lateralSpread)
    }
}
