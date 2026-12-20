import Foundation

struct FlightPoint: Equatable, Sendable {
    var x: Double
    var y: Double
    var z: Double
}

struct FlightResult: Equatable, Sendable {
    var points: [FlightPoint]
    var carry: Double
    var total: Double
    var apex: Double
    var time: Double
    var roll: Double
    var side: Double
    var landX: Double
    var landZ: Double
}

enum Ballistics {
    static let mass = 0.0459
    static let radius = 0.02135
    static let airDensity = 1.2
    static let dt = 0.01
    static let mphToMps = 0.44704

    /// Port of the web `simulate` function. Distances are meters.
    static func simulate(ballMph: Double, launchDeg: Double, spin: Double, dirDeg: Double) -> FlightResult {
        let v0 = max(0, ballMph) * mphToMps
        let la = launchDeg * .pi / 180
        let dir = dirDeg * .pi / 180
        var x = 0.0, y = 0.0, z = 0.0
        var vx = v0 * cos(la) * cos(dir)
        var vy = v0 * sin(la)
        var vz = v0 * cos(la) * sin(dir)
        let area = Double.pi * radius * radius
        var points: [FlightPoint] = []
        var apex = 0.0
        var t = 0.0
        let omega = spin * 2 * Double.pi / 60

        while y >= 0 && t < 12 {
            let v = hypot3(vx, vy, vz)
            if v < 0.05 { break }
            let spinRatio = radius * omega / v
            let cd = 0.19 + 0.45 * spinRatio
            let cl = min(0.3, 1.2 * spinRatio)
            let k = 0.5 * airDensity * area * v / mass
            vx += (-k * cd * vx) * dt
            vz += (-k * cd * vz) * dt
            vy += (-9.81 - k * cd * vy + k * cl * hypot(vx, vz)) * dt
            x += vx * dt
            y += vy * dt
            z += vz * dt
            t += dt
            if y > apex { apex = y }
            if Int((t * 100).rounded()) % 3 == 0 {
                points.append(FlightPoint(x: x, y: max(0, y), z: z))
            }
        }

        if points.count < 2 {
            points = [FlightPoint(x: 0, y: 0, z: 0), FlightPoint(x: max(0, x), y: 0, z: z)]
        }

        let carry = max(0, x)
        let descent = atan2(-vy, hypot(vx, vz) == 0 ? 1 : hypot(vx, vz))
        let roll = max(0, carry * (0.14 - descent * 0.17) * (spin < 4000 ? 1.3 : 0.6))
        let total = carry + roll
        let side = carry > 0.4 ? z + (z / carry) * roll : z
        return FlightResult(
            points: points,
            carry: carry,
            total: total,
            apex: apex,
            time: t,
            roll: roll,
            side: side,
            landX: carry,
            landZ: z
        )
    }

    static func simulate(record: ShotRecord) -> FlightResult {
        let club = Catalog.club(id: record.clubId)
        let spinValue = spin(for: club, launch: record.launch)
        let dir = record.sideKnown ? record.dirDeg : 0
        return simulate(ballMph: record.ballMph, launchDeg: record.launch, spin: spinValue, dirDeg: dir)
    }

    static func spin(for club: Club, launch: Double) -> Double {
        club.spin * (0.8 + 0.4 * min(1, launch / (club.launch * 1.6 == 0 ? 1 : club.launch * 1.6)))
    }

    private static func hypot3(_ x: Double, _ y: Double, _ z: Double) -> Double {
        sqrt(x * x + y * y + z * z)
    }
}
