import Foundation

enum ShotSource: String, Codable, Sendable {
    case prueba
    case video
    case camara

    var badge: String {
        switch self {
        case .prueba: return "Prueba"
        case .video: return "Video"
        case .camara: return "Cámara"
        }
    }
}

enum CameraFacing: String, Codable, CaseIterable, Identifiable, Sendable {
    case back
    case front

    var id: String { rawValue }

    var label: String {
        switch self {
        case .back: return "Trasera"
        case .front: return "Frontal"
        }
    }
}

enum AppAppearance: String, Codable, CaseIterable, Identifiable, Sendable {
    case system
    case light
    case dark

    var id: String { rawValue }

    var label: String {
        switch self {
        case .system: return "Sistema"
        case .light: return "Claro"
        case .dark: return "Oscuro"
        }
    }

    var symbol: String {
        switch self {
        case .system: return "circle.lefthalf.filled"
        case .light: return "sun.max"
        case .dark: return "moon.stars"
        }
    }
}

enum StageViewMode: String, Codable, CaseIterable, Identifiable, Sendable {
    case field
    case profile
    case map

    var id: String { rawValue }

    var label: String {
        switch self {
        case .field: return "Campo"
        case .profile: return "Perfil"
        case .map: return "Mapa"
        }
    }

    var tag: String {
        switch self {
        case .field: return "Desde atrás"
        case .profile: return "Perfil de vuelo"
        case .map: return "Vista aérea"
        }
    }
}

enum TrackingMode: String, Codable, CaseIterable, Identifiable, Sendable {
    case ball
    case noball

    var id: String { rawValue }

    var label: String {
        switch self {
        case .ball: return "Con bola"
        case .noball: return "Sin bola"
        }
    }
}

enum HittingEnvironment: String, Codable, CaseIterable, Identifiable, Sendable {
    case range
    case net
    case indoor

    var id: String { rawValue }

    var label: String {
        switch self {
        case .range: return "Al aire libre"
        case .net: return "Hacia una red"
        case .indoor: return "Interior, sin bola"
        }
    }

    var shortLabel: String {
        switch self {
        case .range: return "Aire libre"
        case .net: return "Red"
        case .indoor: return "Interior"
        }
    }

    var note: String {
        switch self {
        case .range: return "Al aire libre se puede seguir la bola si el modo es Con bola."
        case .net: return "Hacia una red solo se leen los primeros instantes. El vuelo largo se calcula."
        case .indoor: return "En interior no se sigue la bola. El modo queda en Sin bola y el vuelo sale del palo."
        }
    }
}

struct Player: Identifiable, Codable, Equatable, Sendable {
    var id: UUID
    var name: String
    var shots: Int
    var points: Int
    var bestCarry: Double

    init(id: UUID = UUID(), name: String, shots: Int = 0, points: Int = 0, bestCarry: Double = 0) {
        self.id = id
        self.name = name
        self.shots = shots
        self.points = points
        self.bestCarry = bestCarry
    }
}

struct ShotRecord: Identifiable, Codable, Equatable, Sendable {
    var id: UUID
    var playerName: String
    var clubId: String
    var clubName: String
    var clubMph: Double
    var ballMph: Double
    var launch: Double
    var dirDeg: Double
    var carry: Double
    var total: Double
    var apex: Double
    var time: Double
    var side: Double
    var sideKnown: Bool
    var tempo: Double?
    var points: Int?
    var gameId: String
    var ballEstimated: Bool
    var launchEstimated: Bool
    var source: ShotSource
    var net: Bool
    var timestamp: Date

    init(
        id: UUID = UUID(),
        playerName: String,
        clubId: String? = nil,
        clubName: String,
        clubMph: Double,
        ballMph: Double,
        launch: Double,
        dirDeg: Double = 0,
        carry: Double,
        total: Double,
        apex: Double,
        time: Double,
        side: Double,
        sideKnown: Bool,
        tempo: Double?,
        points: Int?,
        gameId: String,
        ballEstimated: Bool,
        launchEstimated: Bool,
        source: ShotSource,
        net: Bool,
        timestamp: Date = Date()
    ) {
        self.id = id
        self.playerName = playerName
        self.clubId = clubId ?? Catalog.club(named: clubName).id
        self.clubName = clubName
        self.clubMph = clubMph
        self.ballMph = ballMph
        self.launch = launch
        self.dirDeg = dirDeg
        self.carry = carry
        self.total = total
        self.apex = apex
        self.time = time
        self.side = side
        self.sideKnown = sideKnown
        self.tempo = tempo
        self.points = points
        self.gameId = gameId
        self.ballEstimated = ballEstimated
        self.launchEstimated = launchEstimated
        self.source = source
        self.net = net
        self.timestamp = timestamp
    }

    private enum CodingKeys: String, CodingKey {
        case id, playerName, clubId, clubName, clubMph, ballMph, launch, dirDeg
        case carry, total, apex, time, side, sideKnown, tempo, points, gameId
        case ballEstimated, launchEstimated, source, net, timestamp
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIfPresent(UUID.self, forKey: .id) ?? UUID()
        playerName = try c.decode(String.self, forKey: .playerName)
        clubName = try c.decode(String.self, forKey: .clubName)
        clubId = try c.decodeIfPresent(String.self, forKey: .clubId) ?? Catalog.club(named: clubName).id
        clubMph = try c.decode(Double.self, forKey: .clubMph)
        ballMph = try c.decode(Double.self, forKey: .ballMph)
        launch = try c.decode(Double.self, forKey: .launch)
        carry = try c.decode(Double.self, forKey: .carry)
        total = try c.decode(Double.self, forKey: .total)
        apex = try c.decode(Double.self, forKey: .apex)
        time = try c.decode(Double.self, forKey: .time)
        side = try c.decode(Double.self, forKey: .side)
        sideKnown = try c.decode(Bool.self, forKey: .sideKnown)
        if let decodedDir = try c.decodeIfPresent(Double.self, forKey: .dirDeg) {
            dirDeg = decodedDir
        } else if sideKnown && total > 0.4 {
            dirDeg = atan2(side, total) * 180 / .pi
        } else {
            dirDeg = 0
        }
        tempo = try c.decodeIfPresent(Double.self, forKey: .tempo)
        points = try c.decodeIfPresent(Int.self, forKey: .points)
        gameId = try c.decode(String.self, forKey: .gameId)
        ballEstimated = try c.decode(Bool.self, forKey: .ballEstimated)
        launchEstimated = try c.decode(Bool.self, forKey: .launchEstimated)
        source = try c.decode(ShotSource.self, forKey: .source)
        net = try c.decode(Bool.self, forKey: .net)
        timestamp = try c.decodeIfPresent(Date.self, forKey: .timestamp) ?? Date()
    }
}

struct IncomingShot: Sendable {
    var clubMph: Double
    var ballMph: Double?
    var launch: Double?
    var launchEstimated: Bool
    var dir: Double?
    var tempo: Double?
    var source: ShotSource
}

enum ShotQuality {
    static func text(for record: ShotRecord, lang: ResolvedLanguage = .es) -> String {
        if lang == .en {
            let sim = "Carry, total, apex, and flight time are simulated, not radar-measured."
            let whereNet = record.net ? "Into a net only initial launch is read. " : ""
            if record.source == .prueba {
                return "Manual test (simulation): ball speed derives from club smash factor. " + sim
            }
            let via = record.source == .video ? "video" : "camera"
            if record.ballEstimated && record.launchEstimated {
                return whereNet + "Club measured via \(via). Ball speed and launch derive from the selected club. " + sim
            }
            if record.ballEstimated {
                return whereNet + "Club and launch measured via \(via). Ball speed derives from the selected club. " + sim
            }
            if record.launchEstimated {
                return whereNet + "Club and ball measured via \(via). Launch derives from the selected club. " + sim
            }
            return whereNet + "Club and ball measured via \(via). Offline deviation was not measured. " + sim
        }

        let sim = "Carry, total, altura y tiempo son una simulación, no un radar."
        let whereNet = record.net ? "Con red solo se lee el inicio del vuelo. " : ""
        if record.source == .prueba {
            return "Prueba manual (simulación): la velocidad de la bola sale del factor del palo. " + sim
        }
        let via = record.source == .video ? "el video" : "la cámara"
        if record.ballEstimated && record.launchEstimated {
            return whereNet + "El palo se midió con \(via). La bola y el ángulo salen del palo elegido. " + sim
        }
        if record.ballEstimated {
            return whereNet + "Palo y ángulo medidos con \(via). La velocidad de la bola sale del palo elegido. " + sim
        }
        if record.launchEstimated {
            return whereNet + "Palo y bola medidos con \(via). El ángulo sale del palo elegido. " + sim
        }
        return whereNet + "Palo y bola medidos con \(via). El desvío lateral no se midió. " + sim
    }

    static func sideText(_ record: ShotRecord, unit: DistanceUnit, lang: ResolvedLanguage = .es) -> String {
        if !record.sideKnown { return "—" }
        let t = L10n(lang: lang)
        if abs(Units.length(record.side, unit: unit)) < 0.5 { return t.straightWord }
        let way = record.side >= 0 ? t.rightSuffix : t.leftSuffix
        return Units.format(abs(record.side), unit: unit) + " " + way
    }
}
