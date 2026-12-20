import Foundation

struct Club: Identifiable, Equatable, Hashable, Sendable {
    let id: String
    let name: String
    let smash: Double
    let launch: Double
    let spin: Double
    let loft: Double

    var loftText: String {
        loft.truncatingRemainder(dividingBy: 1) == 0 ? "\(Int(loft))°" : String(format: "%.1f°", loft)
    }
}

struct CourseTarget: Equatable, Hashable, Sendable {
    var distanceMeters: Double
    var lateralMeters: Double
}

struct CourseBunker: Equatable, Hashable, Sendable {
    let distance: Double
    let lateral: Double
    let radius: Double
}

struct CourseWater: Equatable, Hashable, Sendable {
    let start: Double
    let end: Double
}

struct Course: Identifiable, Equatable, Hashable, Sendable {
    let id: String
    let name: String
    let detail: String
    let skyTop: String
    let skyBottom: String
    let grassA: String
    let grassB: String
    let targets: [CourseTarget]
    let trees: Bool
    let bunker: CourseBunker?
    let water: CourseWater?
    let night: Bool
}

struct GameMode: Identifiable, Equatable, Hashable, Sendable {
    let id: String
    let name: String
    let detail: String
    let symbol: String
    let scoringTag: String
}

enum Catalog {
    static let yard = 0.9144

    static let clubs: [Club] = [
        Club(id: "D", name: "Driver", smash: 1.48, launch: 12, spin: 2600, loft: 10.5),
        Club(id: "3W", name: "Madera 3", smash: 1.46, launch: 11, spin: 3600, loft: 15),
        Club(id: "5i", name: "Hierro 5", smash: 1.38, launch: 13, spin: 5300, loft: 24),
        Club(id: "7i", name: "Hierro 7", smash: 1.33, launch: 16, spin: 7000, loft: 31),
        Club(id: "9i", name: "Hierro 9", smash: 1.28, launch: 21, spin: 8600, loft: 40),
        Club(id: "PW", name: "Pitching wedge", smash: 1.24, launch: 25, spin: 9300, loft: 46),
        Club(id: "SW", name: "Sand wedge", smash: 1.18, launch: 32, spin: 10000, loft: 56),
        Club(id: "LW", name: "Lob wedge", smash: 1.12, launch: 38, spin: 10500, loft: 60)
    ]

    static let courses: [Course] = [
        Course(
            id: "range",
            name: "Campo de prácticas",
            detail: "Calle abierta con banderas cada 50 yardas.",
            skyTop: "#5fb0e8",
            skyBottom: "#cbe8f5",
            grassA: "#3f9b4b",
            grassB: "#358a41",
            targets: yards([(50, -8), (100, 6), (150, -4), (200, 8), (250, 0)]),
            trees: true,
            bunker: nil,
            water: nil,
            night: false
        ),
        Course(
            id: "chip",
            name: "Zona de chipping",
            detail: "Green corto, banderas a 10, 20 y 30 yardas, bunker adelante.",
            skyTop: "#7cc3ea",
            skyBottom: "#e2f2fa",
            grassA: "#4daa55",
            grassB: "#44994b",
            targets: yards([(10, -2), (20, 3), (30, -1)]),
            trees: true,
            bunker: CourseBunker(distance: 16, lateral: -6, radius: 4),
            water: nil,
            night: false
        ),
        Course(
            id: "island",
            name: "Green isla",
            detail: "Par 3 de 140 yardas sobre el agua.",
            skyTop: "#f6a35c",
            skyBottom: "#ffe2b8",
            grassA: "#3c9447",
            grassB: "#347f3d",
            targets: [CourseTarget(distanceMeters: 140 * yard, lateralMeters: 0)],
            trees: true,
            bunker: nil,
            water: CourseWater(start: 60, end: 170),
            night: false
        ),
        Course(
            id: "indoor",
            name: "Simulador interior",
            detail: "Sala oscura con luces. El dibujo no mide por sí solo.",
            skyTop: "#0b1530",
            skyBottom: "#22305a",
            grassA: "#1f6b3a",
            grassB: "#1a5b31",
            targets: yards([(100, 0), (175, 0), (250, 0)]),
            trees: false,
            bunker: nil,
            water: nil,
            night: true
        )
    ]

    static let games: [GameMode] = [
        GameMode(
            id: "free",
            name: "Práctica libre",
            detail: "Mira los números de cada golpe. No suma puntos.",
            symbol: "scope",
            scoringTag: "Sin marcador"
        ),
        GameMode(
            id: "pin",
            name: "Más cerca del hoyo",
            detail: "La bandera cambia de lugar. 10 puntos a menos de 2 yd, 5 a menos de 5 yd y 2 a menos de 10 yd.",
            symbol: "flag.fill",
            scoringTag: "10 · 5 · 2 pts"
        ),
        GameMode(
            id: "target",
            name: "Diana de distancia",
            detail: "Anillos en un green: 25, 15, 10 o 5 puntos según la distancia al centro.",
            symbol: "target",
            scoringTag: "25 · 15 · 10 · 5 pts"
        ),
        GameMode(
            id: "ladder",
            name: "Escalera de chipping",
            detail: "10, 20 y 30 yardas, en ese orden. Avanza si la bola queda a menos de 3 yardas.",
            symbol: "figure.golf",
            scoringTag: "10 → 20 → 30 yd"
        ),
        GameMode(
            id: "speed",
            name: "Reto de velocidad",
            detail: "Sin bola. Gana el swing más rápido. Sirve en la casa.",
            symbol: "speedometer",
            scoringTag: "mph / 10"
        ),
        GameMode(
            id: "tempo",
            name: "Ritmo 3:1",
            detail: "La subida debería durar cerca de tres veces la bajada. Se mide con la cámara o con un video.",
            symbol: "metronome",
            scoringTag: "Solo cámara / video"
        )
    ]

    static func club(id: String) -> Club {
        clubs.first { $0.id == id } ?? clubs[3]
    }

    static func club(named name: String) -> Club {
        clubs.first { $0.name == name } ?? clubs[3]
    }

    static func course(id: String) -> Course {
        courses.first { $0.id == id } ?? courses[0]
    }

    static func game(id: String) -> GameMode {
        games.first { $0.id == id } ?? games[0]
    }

    private static func yards(_ pairs: [(Double, Double)]) -> [CourseTarget] {
        pairs.map { CourseTarget(distanceMeters: $0.0 * yard, lateralMeters: $0.1) }
    }
}
