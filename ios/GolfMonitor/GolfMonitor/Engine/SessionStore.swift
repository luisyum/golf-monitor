import Foundation
import Combine

@MainActor
final class SessionStore: ObservableObject {
    @Published var unit: DistanceUnit
    @Published var clubId: String
    @Published var mode: TrackingMode
    @Published var environment: HittingEnvironment
    @Published var cameraDistance: Double
    @Published var sensitivity: Double
    @Published var trialClubMph: Double
    @Published var trialLaunch: Double
    @Published var trialDir: Double
    @Published var courseId: String
    @Published var gameId: String
    @Published var ladder: Int
    @Published var players: [Player]
    @Published var turn: Int
    @Published var history: [ShotRecord]
    @Published var target: CourseTarget?
    @Published var banner: String
    @Published var lastFlight: FlightResult?
    @Published var lastRecord: ShotRecord?
    @Published var playerMessage: String

    private let defaults: UserDefaults
    private var rng: () -> Double

    var club: Club { Catalog.club(id: clubId) }
    var course: Course { Catalog.course(id: courseId) }
    var game: GameMode { Catalog.game(id: gameId) }
    var currentPlayer: Player { players[safe: turn] ?? players[0] }

    init(defaults: UserDefaults = .standard, rng: @escaping () -> Double = { Double.random(in: 0...1) }) {
        self.defaults = defaults
        self.rng = rng
        let storedUnit = DistanceUnit(rawValue: defaults.string(forKey: "gm_unit") ?? "yd") ?? .yards
        unit = storedUnit
        clubId = Catalog.clubs.contains(where: { $0.id == defaults.string(forKey: "gm_club") }) ? (defaults.string(forKey: "gm_club") ?? "7i") : "7i"
        mode = TrackingMode(rawValue: defaults.string(forKey: "gm_mode") ?? "ball") ?? .ball
        environment = HittingEnvironment(rawValue: defaults.string(forKey: "gm_env") ?? "range") ?? .range
        cameraDistance = Self.clamp(defaults.object(forKey: "gm_dist") as? Double ?? 2, 0.5, 6)
        sensitivity = Self.clamp(defaults.object(forKey: "gm_sens") as? Double ?? 28, 10, 60)
        trialClubMph = Self.clamp(defaults.object(forKey: "gm_mClub") as? Double ?? 80, 20, 130)
        let savedLaunch = defaults.object(forKey: "gm_mLaunch") as? Double
        let loadedClub = Catalog.clubs.contains(where: { $0.id == defaults.string(forKey: "gm_club") }) ? (defaults.string(forKey: "gm_club") ?? "7i") : "7i"
        trialLaunch = savedLaunch.map { Self.clamp($0, 2, 50) } ?? Catalog.club(id: loadedClub).launch
        trialDir = Self.clamp(defaults.object(forKey: "gm_mDir") as? Double ?? 0, -15, 15)
        courseId = Catalog.courses.contains(where: { $0.id == defaults.string(forKey: "gm_course") }) ? (defaults.string(forKey: "gm_course") ?? "range") : "range"
        gameId = Catalog.games.contains(where: { $0.id == defaults.string(forKey: "gm_game") }) ? (defaults.string(forKey: "gm_game") ?? "free") : "free"
        let storedLadder = defaults.object(forKey: "gm_ladder") as? Int ?? 0
        ladder = (storedLadder == 0 || storedLadder == 1 || storedLadder == 2) ? storedLadder : 0
        let loadedPlayers = Self.loadPlayers(defaults)
        players = loadedPlayers
        let storedTurn = defaults.object(forKey: "gm_turn") as? Int ?? 0
        turn = (storedTurn >= 0 && storedTurn < loadedPlayers.count) ? storedTurn : 0
        let loadedHistory = Self.loadHistory(defaults)
        history = loadedHistory
        target = nil
        banner = "Listo. Usa el golpe de prueba, o enciende la cámara para medir."
        lastFlight = nil
        lastRecord = loadedHistory.first
        playerMessage = ""
        if environment == .indoor { mode = .noball }
        refreshTarget(silent: true)
        if lastRecord != nil {
            banner = "Hay golpes guardados en este iPhone."
        }
    }

    func persist() {
        defaults.set(unit.rawValue, forKey: "gm_unit")
        defaults.set(clubId, forKey: "gm_club")
        defaults.set(mode.rawValue, forKey: "gm_mode")
        defaults.set(environment.rawValue, forKey: "gm_env")
        defaults.set(cameraDistance, forKey: "gm_dist")
        defaults.set(sensitivity, forKey: "gm_sens")
        defaults.set(trialClubMph, forKey: "gm_mClub")
        defaults.set(trialLaunch, forKey: "gm_mLaunch")
        defaults.set(trialDir, forKey: "gm_mDir")
        defaults.set(courseId, forKey: "gm_course")
        defaults.set(gameId, forKey: "gm_game")
        defaults.set(ladder, forKey: "gm_ladder")
        defaults.set(turn, forKey: "gm_turn")
        if let data = try? JSONEncoder().encode(players) { defaults.set(data, forKey: "gm_players") }
        if let data = try? JSONEncoder().encode(history) { defaults.set(data, forKey: "gm_hist") }
    }

    func setClub(_ id: String) {
        clubId = id
        trialLaunch = club.launch
        persist()
    }

    func setMode(_ value: TrackingMode) {
        mode = value
        if mode == .ball && environment == .indoor {
            environment = .range
        }
        persist()
    }

    func setEnvironment(_ value: HittingEnvironment) {
        environment = value
        if environment == .indoor { mode = .noball }
        persist()
    }

    func setUnit(_ value: DistanceUnit) {
        unit = value
        persist()
    }

    func selectGame(_ id: String) {
        gameId = id
        ladder = 0
        if gameId == "ladder" {
            courseId = "chip"
            setClub("SW")
        }
        if gameId == "speed" {
            mode = .noball
        }
        persist()
        refreshTarget(silent: false)
    }

    func selectCourse(_ id: String) {
        courseId = id
        if courseId == "indoor" {
            environment = .net
        }
        persist()
        refreshTarget(silent: true)
        banner = "\(course.name). \(course.detail)"
    }

    func refreshTarget(silent: Bool) {
        switch gameId {
        case "pin":
            let base = course.targets[Int(rng() * Double(course.targets.count)) % max(course.targets.count, 1)]
            target = CourseTarget(
                distanceMeters: (base.distanceMeters * (0.85 + rng() * 0.3)).rounded(),
                lateralMeters: ((rng() - 0.5) * 10).rounded()
            )
        case "target":
            let meters = club.launch > 25 ? 40.0 : 60 + rng() * 90
            target = CourseTarget(distanceMeters: meters.rounded(), lateralMeters: 0)
        case "ladder":
            target = Scoring.ladderTarget(ladder)
        default:
            target = nil
        }
        persist()
        if !silent {
            banner = game.detail
        }
    }

    @discardableResult
    func register(_ incoming: IncomingShot) -> ShotRecord? {
        var clubMph = incoming.clubMph
        var launch = incoming.launch ?? club.launch
        var ballMph = incoming.ballMph
        var dir = incoming.dir ?? 0

        if incoming.source == .prueba {
            clubMph = Self.clamp(clubMph, 20, 130)
            launch = Self.clamp(launch, 2, 50)
            dir = Self.clamp(dir, -15, 15)
        }

        guard clubMph > 0, clubMph.isFinite else {
            banner = "No hay una velocidad de palo válida."
            return nil
        }

        let ballEstimated = !(ballMph ?? 0 > 0)
        var launchEstimated = incoming.launchEstimated
        if ballEstimated { ballMph = clubMph * club.smash }
        if launchEstimated { launch = club.launch }

        let sideKnown = incoming.dir != nil && incoming.source == .prueba
        if !sideKnown { dir = 0 }

        let spin = Ballistics.spin(for: club, launch: launch)
        let flight = Ballistics.simulate(ballMph: ballMph ?? 0, launchDeg: launch, spin: spin, dirDeg: dir)
        let scored = Scoring.score(gameId: gameId, flight: flight, target: target, ladder: ladder, unit: unit)
        var pts = scored.points
        var msg = scored.message

        if gameId == "speed" {
            let speed = Scoring.speedPoints(clubMph: clubMph)
            pts = speed.0
            msg = speed.1
        } else if gameId == "tempo" {
            let tempo = Scoring.tempoPoints(incoming.tempo)
            pts = tempo.0
            msg = tempo.1
        }

        if let next = scored.nextLadder {
            ladder = next
            refreshTarget(silent: true)
        }

        if incoming.source == .prueba {
            launchEstimated = true
        }

        let record = ShotRecord(
            playerName: currentPlayer.name,
            clubName: club.name,
            clubMph: clubMph,
            ballMph: ballMph ?? 0,
            launch: launch,
            carry: flight.carry,
            total: flight.total,
            apex: flight.apex,
            time: flight.time,
            side: flight.side,
            sideKnown: sideKnown,
            tempo: incoming.tempo,
            points: gameId == "free" ? nil : pts,
            gameId: gameId,
            ballEstimated: ballEstimated,
            launchEstimated: launchEstimated,
            source: incoming.source,
            net: incoming.source != .prueba && environment == .net
        )

        history.insert(record, at: 0)
        if history.count > 40 { history = Array(history.prefix(40)) }
        players[turn].shots += 1
        players[turn].points += pts
        players[turn].bestCarry = max(players[turn].bestCarry, flight.carry)
        lastFlight = flight
        lastRecord = record
        banner = msg
        persist()
        return record
    }

    func finishShotAnimation() {
        if players.count > 1 {
            turn = (turn + 1) % players.count
        }
        if gameId == "pin" || gameId == "target" {
            refreshTarget(silent: true)
        }
        persist()
    }

    func fireTrialShot() {
        register(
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

    func clearHistory() {
        if history.isEmpty {
            banner = "La lista ya está vacía."
            return
        }
        history = []
        lastRecord = nil
        persist()
        banner = "Lista borrada. El campo sigue mostrando el último vuelo. Los puntos de los jugadores no cambian."
    }

    func addPlayer(named raw: String) {
        if players.count >= 8 {
            playerMessage = "Máximo 8 jugadores."
            return
        }
        var name = raw.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
        if name.isEmpty { name = "Jugador \(players.count + 1)" }
        name = String(name.prefix(24))
        players.append(Player(name: name))
        persist()
        playerMessage = "Se agregó \(name)."
    }

    func removePlayer(at index: Int) {
        guard players.count > 1, players.indices.contains(index) else { return }
        let name = players[index].name
        players.remove(at: index)
        if turn > index { turn -= 1 }
        if turn >= players.count { turn = 0 }
        persist()
        playerMessage = "Se quitó a \(name)."
    }

    func resetScores() {
        for i in players.indices {
            players[i].shots = 0
            players[i].points = 0
            players[i].bestCarry = 0
        }
        turn = 0
        persist()
        playerMessage = "Puntos en cero. La lista de golpes sigue en Medir."
    }

    private static func clamp(_ value: Double, _ minValue: Double, _ maxValue: Double) -> Double {
        min(maxValue, max(minValue, value))
    }

    private static func loadPlayers(_ defaults: UserDefaults) -> [Player] {
        guard let data = defaults.data(forKey: "gm_players"),
              let decoded = try? JSONDecoder().decode([Player].self, from: data),
              !decoded.isEmpty else {
            return [Player(name: "Jugador 1")]
        }
        return Array(decoded.prefix(8)).map { player in
            var copy = player
            copy.name = String(player.name.trimmingCharacters(in: .whitespacesAndNewlines).prefix(24))
            if copy.name.isEmpty { copy.name = "Jugador" }
            copy.shots = max(0, player.shots)
            copy.points = max(0, player.points)
            copy.bestCarry = max(0, player.bestCarry)
            return copy
        }
    }

    private static func loadHistory(_ defaults: UserDefaults) -> [ShotRecord] {
        guard let data = defaults.data(forKey: "gm_hist"),
              let decoded = try? JSONDecoder().decode([ShotRecord].self, from: data) else {
            return []
        }
        return Array(decoded.prefix(40))
    }
}

private extension Array {
    subscript(safe index: Int) -> Element? {
        indices.contains(index) ? self[index] : nil
    }
}
