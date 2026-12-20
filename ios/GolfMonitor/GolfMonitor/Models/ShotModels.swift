import Foundation

enum ShotSource: String, Codable {
    case prueba
    case video
    case camara
}

enum TrackingMode: String, Codable, CaseIterable, Identifiable {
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

enum HittingEnvironment: String, Codable, CaseIterable, Identifiable {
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

    var note: String {
        switch self {
        case .range: return "Al aire libre se puede seguir la bola si el modo es Con bola."
        case .net: return "Hacia una red solo se leen los primeros instantes. El vuelo largo se calcula."
        case .indoor: return "En interior no se sigue la bola. El modo queda en Sin bola y el vuelo sale del palo."
        }
    }
}

struct Player: Identifiable, Codable, Equatable {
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

struct ShotRecord: Identifiable, Codable, Equatable {
    var id: UUID
    var playerName: String
    var clubName: String
    var clubMph: Double
    var ballMph: Double
    var launch: Double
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

    init(
        id: UUID = UUID(),
        playerName: String,
        clubName: String,
        clubMph: Double,
        ballMph: Double,
        launch: Double,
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
        net: Bool
    ) {
        self.id = id
        self.playerName = playerName
        self.clubName = clubName
        self.clubMph = clubMph
        self.ballMph = ballMph
        self.launch = launch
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
    }
}

struct IncomingShot {
    var clubMph: Double
    var ballMph: Double?
    var launch: Double?
    var launchEstimated: Bool
    var dir: Double?
    var tempo: Double?
    var source: ShotSource
}

enum ShotQuality {
    static func text(for record: ShotRecord) -> String {
        let sim = "Carry, total, altura y tiempo son una simulación, no un radar."
        let whereNet = record.net ? "Con red solo se lee el inicio del vuelo. " : ""
        if record.source == .prueba {
            return "Prueba manual: la velocidad de la bola sale del factor del palo. " + sim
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

    static func sideText(_ record: ShotRecord, unit: DistanceUnit) -> String {
        if !record.sideKnown { return "—" }
        if abs(Units.length(record.side, unit: unit)) < 0.5 { return "Recto" }
        let way = record.side >= 0 ? "der." : "izq."
        return Units.format(abs(record.side), unit: unit) + " " + way
    }
}
