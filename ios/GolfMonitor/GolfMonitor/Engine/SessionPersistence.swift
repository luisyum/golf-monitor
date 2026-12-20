import Foundation

struct PersistedSessionState: Codable, Equatable, Sendable {
    var version: Int = 2
    var appearance: AppAppearance = .system
    var language: AppLanguage = .system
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

    init(
        version: Int = 2,
        appearance: AppAppearance = .system,
        language: AppLanguage = .system,
        unit: DistanceUnit = .yards,
        clubId: String = "7i",
        mode: TrackingMode = .ball,
        environment: HittingEnvironment = .range,
        cameraDistance: Double = 2.5,
        sensitivity: Int = 26,
        cameraFacing: CameraFacing = .back,
        fastShutter: Bool = true,
        stageView: StageViewMode = .field,
        trialClubMph: Double = 80,
        trialLaunch: Double = 16,
        trialDir: Double = 0,
        courseId: String = "range",
        gameId: String = "free",
        ladder: Int = 0,
        turn: Int = 0,
        players: [Player] = [Player(name: "Jugador 1")],
        history: [ShotRecord] = []
    ) {
        self.version = version
        self.appearance = appearance
        self.language = language
        self.unit = unit
        self.clubId = clubId
        self.mode = mode
        self.environment = environment
        self.cameraDistance = cameraDistance
        self.sensitivity = sensitivity
        self.cameraFacing = cameraFacing
        self.fastShutter = fastShutter
        self.stageView = stageView
        self.trialClubMph = trialClubMph
        self.trialLaunch = trialLaunch
        self.trialDir = trialDir
        self.courseId = courseId
        self.gameId = gameId
        self.ladder = ladder
        self.turn = turn
        self.players = players
        self.history = history
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        version = try c.decodeIfPresent(Int.self, forKey: .version) ?? 2
        appearance = try c.decodeIfPresent(AppAppearance.self, forKey: .appearance) ?? .system
        language = try c.decodeIfPresent(AppLanguage.self, forKey: .language) ?? .system
        unit = try c.decodeIfPresent(DistanceUnit.self, forKey: .unit) ?? .yards
        clubId = try c.decodeIfPresent(String.self, forKey: .clubId) ?? "7i"
        mode = try c.decodeIfPresent(TrackingMode.self, forKey: .mode) ?? .ball
        environment = try c.decodeIfPresent(HittingEnvironment.self, forKey: .environment) ?? .range
        cameraDistance = try c.decodeIfPresent(Double.self, forKey: .cameraDistance) ?? 2.5
        sensitivity = try c.decodeIfPresent(Int.self, forKey: .sensitivity) ?? 26
        cameraFacing = try c.decodeIfPresent(CameraFacing.self, forKey: .cameraFacing) ?? .back
        fastShutter = try c.decodeIfPresent(Bool.self, forKey: .fastShutter) ?? true
        stageView = try c.decodeIfPresent(StageViewMode.self, forKey: .stageView) ?? .field
        trialClubMph = try c.decodeIfPresent(Double.self, forKey: .trialClubMph) ?? 80
        trialLaunch = try c.decodeIfPresent(Double.self, forKey: .trialLaunch) ?? 16
        trialDir = try c.decodeIfPresent(Double.self, forKey: .trialDir) ?? 0
        courseId = try c.decodeIfPresent(String.self, forKey: .courseId) ?? "range"
        gameId = try c.decodeIfPresent(String.self, forKey: .gameId) ?? "free"
        ladder = try c.decodeIfPresent(Int.self, forKey: .ladder) ?? 0
        turn = try c.decodeIfPresent(Int.self, forKey: .turn) ?? 0
        players = try c.decodeIfPresent([Player].self, forKey: .players) ?? [Player(name: "Jugador 1")]
        history = try c.decodeIfPresent([ShotRecord].self, forKey: .history) ?? []
    }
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
