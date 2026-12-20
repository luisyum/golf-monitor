import Foundation

struct MotionFrame: Equatable {
    var time: Double
    var energy: Double
    var cx: Double
    var cy: Double
    var top: Int
    var bright: [(x: Int, y: Int)]

    static func == (lhs: MotionFrame, rhs: MotionFrame) -> Bool {
        lhs.time == rhs.time && lhs.energy == rhs.energy && lhs.cx == rhs.cx && lhs.cy == rhs.cy && lhs.top == rhs.top
    }
}

struct SwingReading: Equatable {
    var clubMph: Double
    var ballMph: Double?
    var launch: Double?
    var tempo: Double
    var ballEstimated: Bool
    var launchEstimated: Bool
}

enum SwingDecision: Equatable {
    case none
    case discarded(String)
    case shot(SwingReading)
}

enum SwingAnalyzer {
    static let width = 160
    static let height = 120
    static let maxFrames = 240

    static func grayscale(fromRGBA data: [UInt8], width: Int, height: Int) -> [UInt8] {
        var gray = [UInt8](repeating: 0, count: width * height)
        for i in 0..<(width * height) {
            let j = i * 4
            let r = Int(data[j])
            let g = Int(data[j + 1])
            let b = Int(data[j + 2])
            gray[i] = UInt8((r * 3 + g * 6 + b) / 10)
        }
        return gray
    }

    static func motion(
        current: [UInt8],
        previous: [UInt8],
        threshold: Int,
        time: Double
    ) -> MotionFrame {
        var n = 0
        var sx = 0
        var sy = 0
        var minY = height
        var bright: [(Int, Int)] = []
        for y in 0..<height {
            for x in 0..<width {
                let i = y * width + x
                let diff = abs(Int(current[i]) - Int(previous[i]))
                if diff > threshold {
                    n += 1
                    sx += x
                    sy += y
                    if y < minY { minY = y }
                    if current[i] > 215 && bright.count < 80 {
                        bright.append((x, y))
                    }
                }
            }
        }
        let energy = Double(n) / Double(width * height)
        return MotionFrame(
            time: time,
            energy: energy,
            cx: n == 0 ? 0 : Double(sx) / Double(n),
            cy: n == 0 ? 0 : Double(sy) / Double(n),
            top: minY,
            bright: bright
        )
    }

    static func detect(
        frames: [MotionFrame],
        now: Double,
        cameraDistanceMeters: Double,
        trackBall: Bool,
        netMode: Bool,
        smash: Double
    ) -> SwingDecision {
        let recent = frames.filter { now - $0.time < 2.5 }
        if recent.count < 8 { return .none }
        guard let peak = recent.max(by: { $0.energy < $1.energy }) else { return .none }
        let last = recent[recent.count - 1]
        if peak.energy < 0.045 || last.energy > peak.energy * 0.35 || now - peak.time < 0.25 {
            return .none
        }

        let start = recent.first { $0.energy > 0.008 && $0.time > peak.time - 2.2 } ?? recent[0]
        let pre = recent.filter { $0.time >= start.time && $0.time <= peak.time && $0.energy > 0.005 }
        let topF = pre.min(by: { $0.top < $1.top }) ?? peak
        let back = max(0.05, topF.time - start.time)
        let down = max(0.05, peak.time - topF.time)
        let tempo = min(6, back / down)

        let window = recent.filter { abs($0.time - peak.time) < 0.12 && $0.energy > 0.01 }
        var pixelSpeed = 0.0
        if window.count >= 2 {
            for i in 1..<window.count {
                let a = window[i - 1]
                let b = window[i]
                let dt = max(1.0 / 240.0, b.time - a.time)
                pixelSpeed = max(pixelSpeed, hypot(b.cx - a.cx, b.cy - a.cy) / dt)
            }
        }

        let dist = min(6, max(0.5, cameraDistanceMeters))
        let fovW = 2 * dist * tan(32 * Double.pi / 180)
        let mps = pixelSpeed * fovW / Double(width) * 2.4
        var clubMph = mps * 2.237
        var launch: Double?
        var ballMph: Double?

        if trackBall {
            let win2 = netMode ? 0.1 : 0.25
            let after = recent.filter { $0.time > peak.time && $0.time < peak.time + win2 && !$0.bright.isEmpty }
            let path: [(Double, Double, Double)] = after.map { frame in
                let count = Double(frame.bright.count)
                let x = frame.bright.reduce(0.0) { $0 + Double($1.x) } / count
                let y = frame.bright.reduce(0.0) { $0 + Double($1.y) } / count
                return (x, y, frame.time)
            }
            if path.count >= 2 {
                let a = path[0]
                let b = path[path.count - 1]
                let dx = abs(b.0 - a.0)
                let dy = a.1 - b.1
                if dx + abs(dy) > 3 {
                    launch = max(1, min(55, atan2(dy, dx) * 180 / .pi))
                    let bv = hypot(dx, dy) / max(0.01, b.2 - a.2) * fovW / Double(width) * 2.237
                    if bv > 20 && bv < 220 { ballMph = bv }
                }
            }
        }

        if let ball = ballMph, ball < clubMph * 1.05 {
            clubMph = ball / smash
        }
        if !(clubMph > 15 && clubMph < 150) {
            return .discarded("Lectura descartada: no se ve una velocidad de palo creíble. Ajusta la distancia de la cámara o la sensibilidad.")
        }

        return .shot(
            SwingReading(
                clubMph: clubMph,
                ballMph: ballMph,
                launch: launch,
                tempo: tempo,
                ballEstimated: ballMph == nil,
                launchEstimated: launch == nil
            )
        )
    }
}
