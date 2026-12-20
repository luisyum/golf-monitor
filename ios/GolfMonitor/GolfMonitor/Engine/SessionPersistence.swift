import Foundation

struct PersistedSessionState: Codable, Equatable, Sendable {
    var version: Int = 2
    var unit: DistanceUnit = .yards
    var clubId: String = "7i"
    var mode: TrackingMode = .ball
    var environment: HittingEnvironment = .range
    var cameraDistance: Double = 2.5
    var sensitivity: Int = 26
    var cameraFacing: CameraFacing = .back
    var fastShutter: Bool = true
    var stageView: StageViewMode = .field
    var trialClubMph: Double = 80
    var trialLaunch: Double = 16
    var trialDir: Double = 0
    var courseId: String = "range"
    var gameId: String = "free"
    var ladder: Int = 0
    var turn: Int = 0
    var players: [Player] = [Player(name: "Jugador 1")]
    var history: [ShotRecord] = []
}

final class SessionPersistence: Sendable {
    private static let stateKey = "gm_session_state_v2"
    private let suiteName: String?

    init(suiteName: String? = nil) {
        self.suiteName = suiteName
    }

    private func defaults() -> UserDefaults {
        if let suiteName, let custom = UserDefaults(suiteName: suiteName) {
            return custom
        }
        return .standard
    }

    func load() -> PersistedSessionState {
        let d = defaults()
        let decoder = JSONDecoder()
        if let data = d.data(forKey: Self.stateKey),
           let decoded = try? decoder.decode(PersistedSessionState.self, from: data) {
            return sanitize(decoded)
        }
        return sanitize(migrateLegacy(from: d, decoder: decoder))
    }

    func save(_ state: PersistedSessionState) {
        let d = defaults()
        let encoder = JSONEncoder()
        if let data = try? encoder.encode(sanitize(state)) {
            d.set(data, forKey: Self.stateKey)
        }
    }

    private func migrateLegacy(from d: UserDefaults, decoder: JSONDecoder) -> PersistedSessionState {
        var state = PersistedSessionState()
        if let raw = d.string(forKey: "gm_unit"), let unit = DistanceUnit(rawValue: raw) {
            state.unit = unit
        }
        if let clubId = d.string(forKey: "gm_club"), Catalog.clubs.contains(where: { $0.id == clubId }) {
            state.clubId = clubId
        }
        if let raw = d.string(forKey: "gm_mode"), let mode = TrackingMode(rawValue: raw) {
            state.mode = mode
        }
        if let raw = d.string(forKey: "gm_env"), let env = HittingEnvironment(rawValue: raw) {
            state.environment = env
        }
        if let raw = d.string(forKey: "gm_course"), Catalog.courses.contains(where: { $0.id == raw }) {
            state.courseId = raw
        }
        if let raw = d.string(forKey: "gm_game"), Catalog.games.contains(where: { $0.id == raw }) {
            state.gameId = raw
        }
        let dist = d.double(forKey: "gm_dist")
        if dist >= 0.5 && dist <= 6 {
            state.cameraDistance = dist
        }
        let sens = d.integer(forKey: "gm_sens")
        if sens >= 10 && sens <= 60 {
            state.sensitivity = sens
        }
        if let data = d.data(forKey: "gm_players"),
           let players = try? decoder.decode([Player].self, from: data),
           !players.isEmpty {
            state.players = players
        }
        if let data = d.data(forKey: "gm_history"),
           let history = try? decoder.decode([ShotRecord].self, from: data) {
            state.history = history
        }
        return state
    }

    private func sanitize(_ input: PersistedSessionState) -> PersistedSessionState {
        var s = input
        if !Catalog.clubs.contains(where: { $0.id == s.clubId }) { s.clubId = "7i" }
        if !Catalog.courses.contains(where: { $0.id == s.courseId }) { s.courseId = "range" }
        if !Catalog.games.contains(where: { $0.id == s.gameId }) { s.gameId = "free" }
        s.cameraDistance = min(6, max(0.5, s.cameraDistance))
        s.sensitivity = min(60, max(10, s.sensitivity))
        s.trialClubMph = min(130, max(35, s.trialClubMph))
        s.trialLaunch = min(45, max(4, s.trialLaunch))
        s.trialDir = min(15, max(-15, s.trialDir))
        s.ladder = max(0, min(2, s.ladder))
        if s.environment == .indoor { s.mode = .noball }
        if s.players.isEmpty { s.players = [Player(name: "Jugador 1")] }
        s.turn = max(0, min(s.players.count - 1, s.turn))
        if s.history.count > 100 {
            s.history = Array(s.history.prefix(100))
        }
        return s
    }
}
