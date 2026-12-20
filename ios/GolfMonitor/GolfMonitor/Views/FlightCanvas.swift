import SwiftUI

struct FlightCanvas: View {
    let course: Course
    let unit: DistanceUnit
    let target: CourseTarget?
    let flight: FlightResult?
    var progress: Double = 1

    var body: some View {
        Canvas { context, size in
            draw(context: context, size: size)
        }
        .background(YardTheme.stage)
        .accessibilityHidden(true)
    }

    private func draw(context: GraphicsContext, size: CGSize) {
        let width = size.width
        let height = size.height
        guard width > 1, height > 1 else { return }
        let horizon = height * 0.38

        context.fill(
            Path(CGRect(x: 0, y: 0, width: width, height: horizon + 1)),
            with: .linearGradient(
                Gradient(colors: [Color(hex: course.skyTop), Color(hex: course.skyBottom)]),
                startPoint: .zero,
                endPoint: CGPoint(x: 0, y: horizon)
            )
        )

        var hills = Path()
        hills.move(to: CGPoint(x: 0, y: horizon))
        for i in 0...20 {
            let x = width * CGFloat(i) / 20
            let y = horizon - 12 - 14 * sin(CGFloat(i) * 1.3)
            hills.addLine(to: CGPoint(x: x, y: y))
        }
        hills.addLine(to: CGPoint(x: width, y: horizon))
        hills.closeSubpath()
        context.fill(hills, with: .color(course.night ? Color(hex: "#0f2a22") : Color(hex: "#5c9c6a")))

        for d in stride(from: 0, to: 320, by: 10) {
            let y0 = project(Double(d), 0, 0, size: size).y
            let y1 = project(Double(d + 10), 0, 0, size: size).y
            let color = Color(hex: (d / 10) % 2 == 0 ? course.grassA : course.grassB)
            context.fill(Path(CGRect(x: 0, y: y1, width: width, height: y0 - y1 + 1)), with: .color(color))
        }

        let groundY = project(0, 0, 0, size: size).y
        context.fill(
            Path(CGRect(x: 0, y: groundY, width: width, height: height - groundY)),
            with: .color(Color(hex: course.grassA))
        )

        if let water = course.water {
            let y0 = project(water.start, 0, 0, size: size).y
            let y1 = project(water.end, 0, 0, size: size).y
            context.fill(Path(CGRect(x: 0, y: y1, width: width, height: y0 - y1)), with: .color(Color(hex: "#1d5f96")))
        }

        for n in stride(from: 50, through: 300, by: 50) {
            let meters = unit == .yards ? Double(n) * Catalog.yard : Double(n)
            let p = project(meters, 0, -24, size: size)
            let label = Text("\(n) \(unit.short)")
                .font(.system(size: 12, weight: .semibold))
                .foregroundColor(YardTheme.paper2)
            context.draw(label, at: CGPoint(x: p.x, y: p.y))
        }

        if course.trees {
            for i in 0..<10 {
                let d = 40 + i * 26
                for side in [-30.0, 32.0] {
                    let p = project(Double(d), 0, side, size: size)
                    drawTree(context: context, at: CGPoint(x: p.x, y: p.y), scale: p.scale * 6, night: course.night)
                }
            }
        }

        if let bunker = course.bunker {
            ellipse(context: context, x: bunker.distance, z: bunker.lateral, radius: bunker.radius, color: Color(hex: "#e8d39a"), size: size)
        }

        let flags = target.map { [$0] } ?? course.targets
        for flag in flags {
            ellipse(context: context, x: flag.distanceMeters, z: flag.lateralMeters, radius: 8, color: Color(hex: "#8fbf78"), size: size)
            drawFlag(context: context, x: flag.distanceMeters, z: flag.lateralMeters, size: size)
        }

        let tee = project(0, 0, 0, size: size)
        context.fill(
            Path(CGRect(x: tee.x - 50, y: tee.y - 3, width: 100, height: 6)),
            with: .color(Color(hex: "#d9c49a"))
        )

        guard let flight else { return }
        let count = max(2, Int((Double(flight.points.count) * progress).rounded()))
        let shown = Array(flight.points.prefix(count))
        var path = Path()
        for (index, point) in shown.enumerated() {
            let p = project(point.x, point.y, point.z, size: size)
            if index == 0 {
                path.move(to: CGPoint(x: p.x, y: p.y))
            } else {
                path.addLine(to: CGPoint(x: p.x, y: p.y))
            }
        }
        context.stroke(path, with: .color(YardTheme.flag), lineWidth: 2)
    }

    private func project(_ x: Double, _ y: Double, _ z: Double, size: CGSize) -> (x: CGFloat, y: CGFloat, scale: CGFloat) {
        let camZ = 2.2
        let zc = x + 6
        let f = size.height * 1.1
        let hz = size.height * 0.38
        return (
            size.width / 2 + CGFloat(z * f / zc),
            hz + CGFloat((camZ - y) * f / zc * 0.55),
            CGFloat(f / zc)
        )
    }

    private func drawTree(context: GraphicsContext, at point: CGPoint, scale: CGFloat, night: Bool) {
        let trunk = Path(CGRect(x: point.x - scale * 0.06, y: point.y - scale * 0.35, width: scale * 0.12, height: scale * 0.35))
        context.fill(trunk, with: .color(night ? Color(hex: "#0d2a1a") : Color(hex: "#3b2a1a")))
        let crown = Path(ellipseIn: CGRect(x: point.x - scale * 0.32, y: point.y - scale * 1.04, width: scale * 0.64, height: scale * 0.84))
        context.fill(crown, with: .color(night ? Color(hex: "#1d4a2c") : Color(hex: "#2f7a35")))
    }

    private func drawFlag(context: GraphicsContext, x: Double, z: Double, size: CGSize) {
        let p = project(x, 0, z, size: size)
        let h = max(10, p.scale * 2.2)
        var pole = Path()
        pole.move(to: CGPoint(x: p.x, y: p.y))
        pole.addLine(to: CGPoint(x: p.x, y: p.y - h))
        context.stroke(pole, with: .color(.white), lineWidth: max(1, p.scale * 0.04))
        var flag = Path()
        flag.move(to: CGPoint(x: p.x, y: p.y - h))
        flag.addLine(to: CGPoint(x: p.x + h * 0.45, y: p.y - h * 0.83))
        flag.addLine(to: CGPoint(x: p.x, y: p.y - h * 0.66))
        flag.closeSubpath()
        context.fill(flag, with: .color(YardTheme.flag))
    }

    private func ellipse(context: GraphicsContext, x: Double, z: Double, radius: Double, color: Color, size: CGSize) {
        let p = project(x, 0, z, size: size)
        let rect = CGRect(
            x: p.x - abs(CGFloat(radius) * p.scale),
            y: p.y - abs(CGFloat(radius) * p.scale * 0.22),
            width: abs(CGFloat(radius) * p.scale) * 2,
            height: abs(CGFloat(radius) * p.scale * 0.22) * 2
        )
        context.fill(Path(ellipseIn: rect), with: .color(color))
    }
}
