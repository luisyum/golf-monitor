import XCTest
@testable import GolfMonitor

@MainActor
final class LocalizationAndThemeTests: XCTestCase {
    func testAppearanceAndLanguagePersistAcrossRelaunch() {
        let suite = "gm.appearance.lang.\(UUID().uuidString)"
        let persistence = SessionPersistence(suiteName: suite)

        let storeA = SessionStore(persistence: persistence, enableHaptics: false)
        XCTAssertEqual(storeA.appearance, .system)
        XCTAssertEqual(storeA.language, .system)

        storeA.setAppearance(.dark)
        storeA.setLanguage(.en)

        let storeB = SessionStore(persistence: persistence, enableHaptics: false)
        XCTAssertEqual(storeB.appearance, .dark)
        XCTAssertEqual(storeB.appearance.colorScheme, .dark)
        XCTAssertEqual(storeB.language, .en)
        XCTAssertEqual(storeB.resolvedLanguage, .en)
        XCTAssertEqual(storeB.statusMessage, "No shot yet.")
    }

    func testBackwardsCompatibleDecodingDefaultsAppearanceAndLanguageToSystem() throws {
        let legacyStateJSON = """
        {
          "version": 1,
          "unit": "yd",
          "clubId": "7i",
          "mode": "ball",
          "environment": "range",
          "cameraDistance": 2.5,
          "sensitivity": 26,
          "cameraFacing": "back",
          "fastShutter": true,
          "stageView": "field",
          "trialClubMph": 78,
          "trialLaunch": 16,
          "trialDir": 0,
          "courseId": "range",
          "gameId": "free",
          "ladder": 0,
          "turn": 0,
          "players": [{"id": "11111111-1111-1111-1111-111111111111", "name": "Jugador 1", "shots": 0, "points": 0, "bestCarry": 0}],
          "history": []
        }
        """.data(using: .utf8)!

        let decoded = try JSONDecoder().decode(PersistedSessionState.self, from: legacyStateJSON)
        XCTAssertEqual(decoded.appearance, .system)
        XCTAssertEqual(decoded.language, .system)
    }

    func testAppLanguageSystemResolutionAndFallback() {
        XCTAssertEqual(AppLanguage.en.resolved(preferredLanguages: ["es-MX"]), .en)
        XCTAssertEqual(AppLanguage.es.resolved(preferredLanguages: ["en-US"]), .es)

        XCTAssertEqual(AppLanguage.system.resolved(preferredLanguages: ["en-US", "es-MX"]), .en)
        XCTAssertEqual(AppLanguage.system.resolved(preferredLanguages: ["en-GB"]), .en)
        XCTAssertEqual(AppLanguage.system.resolved(preferredLanguages: ["es-MX", "en-US"]), .es)
        XCTAssertEqual(AppLanguage.system.resolved(preferredLanguages: ["fr-FR", "en-CA"]), .en)
        XCTAssertEqual(AppLanguage.system.resolved(preferredLanguages: ["fr-FR", "de-DE"]), .es)
        XCTAssertEqual(AppLanguage.system.resolved(preferredLanguages: []), .es)
    }

    func testAppearanceColorSchemeMapping() {
        XCTAssertNil(AppAppearance.system.colorScheme)
        XCTAssertEqual(AppAppearance.light.colorScheme, .light)
        XCTAssertEqual(AppAppearance.dark.colorScheme, .dark)
    }

    func testRuntimeLanguageSwitchUpdatesStoreAndL10nImmediately() {
        let suite = "gm.lang.switch.\(UUID().uuidString)"
        let store = SessionStore(persistence: SessionPersistence(suiteName: suite), enableHaptics: false)

        store.setLanguage(.es)
        XCTAssertEqual(store.l10n.tabMeasure, "Medir")
        XCTAssertEqual(store.l10n.tabSession, "Sesión")
        XCTAssertEqual(store.l10n.tabGames, "Juegos")
        XCTAssertEqual(store.l10n.tabCourses, "Campos")
        XCTAssertEqual(store.l10n.tabPlayers, "Turnos")
        XCTAssertEqual(store.l10n.sourceBadge(.prueba, expandedTrial: true), "Prueba · Simulación")
        XCTAssertEqual(store.l10n.helpNavTitle, "Guía de campo")
        XCTAssertEqual(store.statusMessage, "Sin golpe todavía.")

        store.setLanguage(.en)
        XCTAssertEqual(store.l10n.tabMeasure, "Measure")
        XCTAssertEqual(store.l10n.tabSession, "Session")
        XCTAssertEqual(store.l10n.tabGames, "Games")
        XCTAssertEqual(store.l10n.tabCourses, "Courses")
        XCTAssertEqual(store.l10n.tabPlayers, "Players")
        XCTAssertEqual(store.l10n.sourceBadge(.prueba, expandedTrial: true), "Test · Simulation")
        XCTAssertEqual(store.l10n.sourceBadge(.camara), "Camera")
        XCTAssertEqual(store.l10n.sourceBadge(.video), "Video")
        XCTAssertEqual(store.l10n.helpNavTitle, "Field Guide")
        XCTAssertEqual(store.l10n.clubName(Catalog.club(id: "7i")), "7-Iron")
        XCTAssertEqual(store.l10n.courseName(Catalog.course(id: "island")), "Island Green")
        XCTAssertEqual(store.l10n.gameName(Catalog.game(id: "pin")), "Closest to the Pin")
        XCTAssertEqual(store.l10n.displayPlayerName("Jugador 1"), "Player 1")
        XCTAssertEqual(store.l10n.displayPlayerName("Luis"), "Luis")
        XCTAssertEqual(store.statusMessage, "No shot yet.")

        store.selectGame("pin")
        XCTAssertTrue(store.statusMessage.hasPrefix("Pin set at"))

        store.setLanguage(.es)
        store.selectGame("pin")
        XCTAssertTrue(store.statusMessage.hasPrefix("Bandera a"))
    }

    func testLocalizedScoringQualityAndDiscardMessages() {
        let flight = FlightResult(
            points: [],
            carry: 100,
            total: 108,
            apex: 22,
            time: 4.5,
            roll: 8,
            side: 4.572,
            landX: 100,
            landZ: 4.2
        )
        let target = CourseTarget(distanceMeters: 108, lateralMeters: 4.572)

        let esPin = Scoring.score(gameId: "pin", flight: flight, target: target, ladder: 0, unit: .yards, lang: .es)
        let enPin = Scoring.score(gameId: "pin", flight: flight, target: target, ladder: 0, unit: .yards, lang: .en)
        XCTAssertEqual(esPin.points, 10)
        XCTAssertEqual(enPin.points, 10)
        XCTAssertTrue(esPin.message.contains("del hoyo"))
        XCTAssertTrue(enPin.message.contains("from the pin"))

        let (_, esTempo) = Scoring.tempoPoints(nil, lang: .es)
        let (_, enTempo) = Scoring.tempoPoints(nil, lang: .en)
        XCTAssertTrue(esTempo.contains("cámara"))
        XCTAssertTrue(enTempo.contains("camera"))

        let shot = ShotRecord(
            playerName: "Player 1",
            clubId: "7i",
            clubName: "Hierro 7",
            clubMph: 80,
            ballMph: 106.4,
            launch: 16,
            dirDeg: 3,
            carry: 127,
            total: 132,
            apex: 19,
            time: 4.9,
            side: 4.572,
            sideKnown: true,
            tempo: nil,
            points: nil,
            gameId: "free",
            ballEstimated: true,
            launchEstimated: false,
            source: .prueba,
            net: false
        )
        XCTAssertEqual(ShotQuality.sideText(shot, unit: .yards, lang: .es), "5 yd der.")
        XCTAssertEqual(ShotQuality.sideText(shot, unit: .yards, lang: .en), "5 yd R")
        XCTAssertTrue(ShotQuality.text(for: shot, lang: .en).contains("Manual test (simulation)"))
        XCTAssertTrue(ShotQuality.text(for: shot, lang: .es).contains("Prueba manual (simulación)"))

        // Build an implausible motion spike that triggers discard in both languages
        var spikeFrames: [MotionFrame] = []
        for i in 0..<12 {
            let t = Double(i) * 0.04
            let energy = i == 8 ? 0.12 : (i > 8 ? 0.01 : 0.02)
            spikeFrames.append(MotionFrame(time: t, energy: energy, cx: 20, cy: 40, top: 30, bright: []))
        }
        if case .discarded(let esReason) = SwingAnalyzer.detect(
            frames: spikeFrames,
            now: 0.70,
            cameraDistanceMeters: 2.0,
            trackBall: false,
            netMode: false,
            smash: 1.33,
            lang: .es
        ) {
            XCTAssertTrue(esReason.contains("Lectura descartada"))
        } else {
            XCTFail("Expected Spanish discard notice for implausible speed")
        }

        if case .discarded(let enReason) = SwingAnalyzer.detect(
            frames: spikeFrames,
            now: 0.70,
            cameraDistanceMeters: 2.0,
            trackBall: false,
            netMode: false,
            smash: 1.33,
            lang: .en
        ) {
            XCTAssertTrue(enReason.contains("Reading discarded"))
        } else {
            XCTFail("Expected English discard notice for implausible speed")
        }
    }
}
