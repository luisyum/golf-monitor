import Foundation
import SwiftUI

@MainActor
final class SessionStore: ObservableObject {
    @Published var unit: DistanceUnit { didSet { persist() } }
    @Published var clubId: String { didSet { persist() } }
    @Published var mode: TrackingMode { didSet { persist() } }
    @Published var environment: HittingEnvironment { didSet { persist() } }
    @Published var cameraDistance: Double { didSet { persist() } }
    @Published var sensitivity: Int { didSet { persist() } }
    @Published var cameraFacing: CameraFacing { didSet { persist() } }
    @Published var fastShutter: Bool { didSet { persist() } }
    @Published var stageView: StageViewMode { didSet { persist() } }

    @Published var trialClubMph: Double { didSet { persist() } }
    @Published var trialLaunch: Double { didSet { persist() } }
    @Published var trialDir: Double { didSet { persist() } }

    @Published var courseId: String { didSet { persist() } }
    @Published var gameId: String { didSet { persist() } }
    @Published var activeTarget: CourseTarget?
    @Published var ladder: Int { didSet { persist() } }

    @Published var players: [Player] { didSet { persist() } }
    @Published var turn: Int { didSet { persist() } }
    @Published var history: [ShotRecord] { didSet { persist() } }

    @Published var lastRecord: ShotRecord?
    @Published var lastFlight: FlightResult?
    @Published var flightTrigger: Int = 0
    @Published var statusMessage: String = "Sin golpe todavía."
    @Published var statusIsWarning: Bool = false

    private let persistence: SessionPersistence
    private let enableHaptics: Bool
    private let rng: () -> Double
    private var isBootstrapping = true

    init(
        persistence: SessionPersistence = SessionPersistence(),
        enableHaptics: Bool = true,
        rng: @escaping () -> Double = { Double.random(in: 0..<1) }
    ) {
        self.persistence = persistence
        self.enableHaptics = enableHaptics
        self.rng = rng

        let saved = persistence.load()
        self.unit = saved.unit
        self.clubId = saved.clubId
        self.mode = saved.mode
        self.environment = saved.environment
        self.cameraDistance = saved.cameraDistance
        self.sensitivity = saved.sensitivity
        self.cameraFacing = saved.cameraFacing
        self.fastShutter = saved.fastShutter
        self.stageView = saved.stageView
        self.trialClubMph = saved.trialClubMph
        self.trialLaunch = saved.trialLaunch
        self.trialDir = saved.trialDir
        self.courseId = saved.courseId
        self.gameId = saved.gameId
        self.ladder = saved.ladder
        self.players = saved.players
        self.turn = saved.turn
        self.history = saved.history

        if let latest = saved.history.first {
            self.lastRecord = latest
            self.lastFlight = Ballistics.simulate(record: latest)
            self.statusMessage = "Último golpe: \(latest.clubName), \(Units.format(latest.carry, unit: saved.unit)) carry."
        }

        configureTarget(for: saved.gameId, resetLadder: false)
        isBootstrapping = false
    }

    var club: Club { Catalog.club(id: clubId) }
    var course: Course { Catalog.course(id: courseId) }
    var game: GameMode { Catalog.game(id: gameId) }

    var currentPlayer: Player {
        let index = players.isEmpty ? 0 : turn % players.count
        return players.isEmpty ? Player(name: "Jugador 1") : players[index]
    }

    var modeLockedToNoBall: Bool { environment == .indoor }

    var summary: SessionSummary? {
        SessionAnalytics.summarize(history)
    }

    var clubBreakdown: [ClubSummary] {
        SessionAnalytics.breakdownByClub(history)
    }

    func selectClub(_ id: String) {
        let selected = Catalog.club(id: id)
        guard clubId != selected.id else { return }
        clubId = selected.id
        trialLaunch = selected.launch
        if enableHaptics { Haptics.selection() }
    }

    func setUnit(_ newUnit: DistanceUnit) {
        guard unit != newUnit else { return }
        unit = newUnit
        if enableHaptics { Haptics.selection() }
    }

    func setStageView(_ newView: StageViewMode) {
        guard stageView != newView else { return }
        stageView = newView
        if enableHaptics { Haptics.selection() }
    }

    func setEnvironment(_ newEnv: HittingEnvironment) {
        environment = newEnv
        if newEnv == .indoor {
            mode = .noball
        }
        if enableHaptics { Haptics.selection() }
    }

    func setMode(_ newMode: TrackingMode) {
        mode = environment == .indoor ? .noball : newMode
        if enableHaptics { Haptics.selection() }
    }

    func selectCourse(_ id: String) {
        let chosen = Catalog.course(id: id)
        courseId = chosen.id
        if chosen.id == "indoor" {
            environment = .net
        }
        configureTarget(for: gameId, resetLadder: false)
        statusIsWarning = false
        statusMessage = "\(chosen.name). \(chosen.detail)"
        if enableHaptics { Haptics.selection() }
    }

    func selectGame(_ id: String) {
        let validId = Catalog.game(id: id).id
        gameId = validId
        if validId == "ladder" {
            courseId = "chip"
            clubId = "SW"
            trialLaunch = Catalog.club(id: "SW").launch
        } else if validId == "speed" {
            mode = .noball
        }
        configureTarget(for: validId, resetLadder: true)
        statusIsWarning = false
        statusMessage = targetStatusMessage(for: validId)
        if enableHaptics { Haptics.selection() }
    }

    func randomizeTarget() {
        guard gameId == "pin" || gameId == "target" else { return }
        configureTarget(for: gameId, resetLadder: false)
        statusIsWarning = false
        statusMessage = targetStatusMessage(for: gameId)
        if enableHaptics { Haptics.lightTap() }
    }

    private func configureTarget(for id: String, resetLadder: Bool) {
        switch id {
        case "pin":
            let targets = course.targets
            let idx = targets.isEmpty ? 0 : min(targets.count - 1, Int(rng() * Double(targets.count)))
            let base = targets.isEmpty ? CourseTarget(distanceMeters: 100 * Catalog.yard, lateralMeters: 0) : targets[idx]
            let dist = (base.distanceMeters * (0.85 + rng() * 0.3)).rounded()
            let lat = ((rng() - 0.5) * 10).rounded()
            activeTarget = CourseTarget(distanceMeters: dist, lateralMeters: lat)
        case "target":
            let dist = (club.launch > 25 ? 40.0 : 60.0 + rng() * 90.0).rounded()
            activeTarget = CourseTarget(distanceMeters: dist, lateralMeters: 0)
        case "ladder":
            if resetLadder { ladder = 0 }
            activeTarget = Scoring.ladderTarget(ladder)
        default:
            activeTarget = nil
        }
    }

    private func targetStatusMessage(for id: String) -> String {
        switch id {
        case "pin":
            if let t = activeTarget {
                return "Bandera a \(Units.format(t.distanceMeters, unit: unit))."
            }
        case "target":
            if let t = activeTarget {
                return "Diana a \(Units.format(t.distanceMeters, unit: unit))."
            }
        case "ladder":
            if let t = activeTarget {
                return "Escalera: objetivo a \(Units.format(t.distanceMeters, unit: unit))."
            }
        case "speed":
            return "Reto de velocidad listo (sin bola)."
        case "tempo":
            return "Ritmo 3:1 listo: mide con cámara o video."
        default:
            return "Práctica libre activa."
        }
        return "Listo."
    }

    func runTrialShot() {
        record(
            IncomingShot(
                clubMph: trialClubMph,
                ballMph: nil,
                launch: trialLaunch,
                launchEstimated: false,
                dir: trialDir,
                tempo: nil,
                source: .prueba
            )
        )
    }

    func discardReading(_ reason: String) {
        statusIsWarning = true
        statusMessage = reason
        if enableHaptics { Haptics.readingDiscarded() }
    }

    func inspectShot(_ record: ShotRecord) {
        lastRecord = record
        lastFlight = Ballistics.simulate(record: record)
        flightTrigger += 1
        statusIsWarning = false
        statusMessage = "Golpe de \(record.playerName) · \(record.clubName) · \(Units.format(record.carry, unit: unit)) carry."
        if enableHaptics { Haptics.selection() }
    }

    func deleteShot(id: UUID) {
        history.removeAll { $0.id == id }
        if lastRecord?.id == id {
            if let next = history.first {
                lastRecord = next
                lastFlight = Ballistics.simulate(record: next)
            } else {
                lastRecord = nil
                lastFlight = nil
                statusMessage = "Sin golpe todavía."
            }
        }
        if enableHaptics { Haptics.lightTap() }
    }

    func record(_ incoming: IncomingShot) {
        let currentClub = club
        let ballEstimated = incoming.ballMph == nil
        let ballMph = incoming.ballMph ?? (incoming.clubMph * currentClub.smash)
        let launch = incoming.launch ?? currentClub.launch
        let dir = incoming.dir ?? 0
        let sideKnown = incoming.dir != nil
        let spin = Ballistics.spin(for: currentClub, launch: launch)
        let flight = Ballistics.simulate(ballMph: ballMph, launchDeg: launch, spin: spin, dirDeg: dir)

        let points: Int?
        let message: String

        if gameId == "speed" {
            let (p, m) = Scoring.speedPoints(clubMph: incoming.clubMph)
            points = p
            message = m
        } else if gameId == "tempo" {
            let (p, m) = Scoring.tempoPoints(incoming.tempo)
            points = p
            message = m
        } else {
            let result = Scoring.score(
                gameId: gameId,
                flight: flight,
                target: activeTarget,
                ladder: ladder,
                unit: unit
            )
            points = gameId == "free" ? nil : result.points
            message = result.message
            if let next = result.nextLadder {
                ladder = next
                activeTarget = Scoring.ladderTarget(next)
            }
            if gameId == "pin" || gameId == "target" {
                configureTarget(for: gameId, resetLadder: false)
            }
        }

        if players.isEmpty {
            players = [Player(name: "Jugador 1")]
            turn = 0
        }
        let playerIndex = turn % players.count
        let playerName = players[playerIndex].name
        players[playerIndex].shots += 1
        if let p = points { players[playerIndex].points += p }
        if flight.carry > players[playerIndex].bestCarry {
            players[playerIndex].bestCarry = flight.carry
        }

        let shot = ShotRecord(
            playerName: playerName,
            clubId: currentClub.id,
            clubName: currentClub.name,
            clubMph: incoming.clubMph,
            ballMph: ballMph,
            launch: launch,
            dirDeg: dir,
            carry: flight.carry,
            total: flight.total,
            apex: flight.apex,
            time: flight.time,
            side: flight.side,
            sideKnown: sideKnown,
            tempo: incoming.tempo,
            points: points,
            gameId: gameId,
            ballEstimated: ballEstimated,
            launchEstimated: incoming.launchEstimated,
            source: incoming.source,
            net: environment == .net
        )

        history.insert(shot, at: 0)
        if history.count > 100 { history = Array(history.prefix(100)) }
        lastRecord = shot
        lastFlight = flight
        flightTrigger += 1
        statusIsWarning = false
        statusMessage = message

        if players.count > 1 {
            turn = (playerIndex + 1) % players.count
        }
        if enableHaptics {
            Haptics.shotRegistered(scoredPoints: (points ?? 0) > 0)
        }
    }

    func addPlayer(name raw: String) {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, players.count < 8 else { return }
        players.append(Player(name: String(trimmed.prefix(18))))
        if enableHaptics { Haptics.lightTap() }
    }

    func removePlayer(at index: Int) {
        guard players.count > 1, players.indices.contains(index) else { return }
        players.remove(at: index)
        turn = turn % players.count
        if enableHaptics { Haptics.lightTap() }
    }

    func advanceTurn() {
        guard players.count > 1 else { return }
        turn = (turn + 1) % players.count
        if enableHaptics { Haptics.selection() }
    }

    func resetScores() {
        players = players.map { Player(id: $0.id, name: $0.name) }
        turn = 0
        if gameId == "ladder" {
            ladder = 0
            activeTarget = Scoring.ladderTarget(0)
        }
        statusIsWarning = false
        statusMessage = "Marcadores en cero."
        if enableHaptics { Haptics.lightTap() }
    }

    func clearHistory() {
        history = []
        lastRecord = nil
        lastFlight = nil
        statusIsWarning = false
        statusMessage = "Historial limpio."
        if enableHaptics { Haptics.lightTap() }
    }

    private func persist() {
        guard !isBootstrapping else { return }
        persistence.save(
            PersistedSessionState(
                unit: unit,
                clubId: clubId,
                mode: mode,
                environment: environment,
                cameraDistance: cameraDistance,
                sensitivity: sensitivity,
                cameraFacing: cameraFacing,
                fastShutter: fastShutter,
                stageView: stageView,
                trialClubMph: trialClubMph,
                trialLaunch: trialLaunch,
                trialDir: trialDir,
                courseId: courseId,
                gameId: gameId,
                ladder: ladder,
                turn: turn,
                players: players,
                history: history
            )
        )
    }
}
