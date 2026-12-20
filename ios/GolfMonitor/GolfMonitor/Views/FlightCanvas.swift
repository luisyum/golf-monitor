import SwiftUI

struct FlightCanvas: View {
    let course: Course
    let unit: DistanceUnit
    let flight: FlightResult?
    let record: ShotRecord?
    let history: [ShotRecord]
    let activeTarget: CourseTarget?
    let gameId: String
    let trigger: Int
    @Binding var viewMode: StageViewMode
    let onSelectViewMode: (StageViewMode) -> Void

    @State private var progress: Double = 1

    var body: some View {
        ZStack(alignment: .top) {
            Group {
                switch viewMode {
                case .field:
                    fieldPerspectiveCanvas
                case .profile:
                    sideProfileCanvas
                case .map:
                    topDownMapCanvas
                }
            }
            .frame(height: 224)
            .background(YardTheme.stage)
            .clipShape(RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous)
                    .stroke(YardTheme.green2, lineWidth: 1)
            )

            // Top stage HUD
            HStack(alignment: .center, spacing: 8) {
                HStack(spacing: 6) {
                    Text(course.name)
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundStyle(YardTheme.paper2)
                        .lineLimit(1)
                    if let target = activeTarget {
                        Text("·")
                            .foregroundStyle(YardTheme.goldSoft)
                        Text("OBJ \(Units.format(target.distanceMeters, unit: unit))")
                            .font(.system(size: 10.5, weight: .bold).monospacedDigit())
                            .foregroundStyle(YardTheme.goldSoft)
                    }
                }
                .padding(.horizontal, 8)
                .padding(.vertical, 4)
                .background(YardTheme.stage.opacity(0.84))
                .clipShape(RoundedRectangle(cornerRadius: 3, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 3, style: .continuous)
                        .stroke(YardTheme.goldSoft.opacity(0.28), lineWidth: 0.8)
                )

                Spacer(minLength: 4)

                stageModePicker
            }
            .padding(10)
        }
        .onChange(of: trigger) { _, _ in
            guard flight != nil else { return }
            progress = 0.02
            withAnimation(.easeOut(duration: 1.05)) {
                progress = 1
            }
        }
    }

    private var stageModePicker: some View {
        HStack(spacing: 2) {
            ForEach(StageViewMode.allCases) { mode in
                let active = viewMode == mode
                Button {
                    onSelectViewMode(mode)
                } label: {
                    Text(mode.label)
                        .font(.system(size: 10.5, weight: .semibold))
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .foregroundStyle(active ? YardTheme.stage : YardTheme.paper2.opacity(0.86))
                        .background(active ? YardTheme.paper2 : Color.clear)
                        .clipShape(RoundedRectangle(cornerRadius: 2.5, style: .continuous))
                }
                .buttonStyle(.plain)
            }
        }
        .padding(2)
        .background(YardTheme.stage.opacity(0.86))
        .clipShape(RoundedRectangle(cornerRadius: 3.5, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 3.5, style: .continuous)
                .stroke(YardTheme.goldSoft.opacity(0.32), lineWidth: 0.8)
        )
    }

    // MARK: - 1. Perspective Fairway View ("Campo")

    private var fieldPerspectiveCanvas: some View {
        TimelineView(.animation(minimumInterval: 1 / 60, paused: progress >= 1)) { _ in
            Canvas { ctx, size in
                let w = size.width
                let h = size.height
                let horizon = h * 0.36

                // Sky
                let skyRect = CGRect(x: 0, y: 0, width: w, height: horizon + 2)
                ctx.fill(
                    Path(skyRect),
                    with: .linearGradient(
                        Gradient(colors: [Color(hex: course.skyTop), Color(hex: course.skyBottom)]),
                        startPoint: CGPoint(x: 0, y: 0),
                        endPoint: CGPoint(x: 0, y: horizon)
                    )
                )

                // Subtle indoor architectural beams when in simulator course
                if course.night {
                    var ceiling = Path()
                    for i in 1...4 {
                        let y = horizon * CGFloat(i) / 5
                        ceiling.move(to: CGPoint(x: 0, y: y))
                        ceiling.addLine(to: CGPoint(x: w, y: y))
                    }
                    ctx.stroke(ceiling, with: .color(YardTheme.goldSoft.opacity(0.09)), lineWidth: 0.8)
                }

                // Base rough ground
                let roughColor = course.night ? Color(hex: "#123822") : Color(hex: "#276432")
                ctx.fill(
                    Path(CGRect(x: 0, y: horizon, width: w, height: h - horizon)),
                    with: .color(roughColor)
                )

                // Elevated down-the-line camera with slight right offset so even 0° shots read as a true arc
                let camLateral = 3.2
                let camHeight = 4.6
                let camBack = 14.0

                func project(dist: Double, lateral: Double, height: Double) -> CGPoint? {
                    let depth = dist + camBack
                    guard depth > 1.2 else { return nil }
                    let focal = w * 0.78
                    let px = w * 0.5 + CGFloat((lateral - camLateral) / depth) * focal
                    let groundScale = (h - horizon) * 1.18
                    let py = horizon + CGFloat((camHeight - height) / depth) * (groundScale * 2.18)
                    return CGPoint(x: px, y: py)
                }

                let maxDist = max(270.0, (flight?.total ?? 0) + 40)

                // Fairway alternating mowed bands extending smoothly to the bottom foreground edge
                let bandStep = 14.0
                var d = -8.0
                var bandIndex = 0
                while d < maxDist {
                    let d2 = min(maxDist, d + bandStep)
                    let halfW = course.id == "chip" ? 13.0 : 22.0
                    if let p1 = project(dist: d, lateral: -halfW, height: 0),
                       let p2 = project(dist: d, lateral: halfW, height: 0),
                       let p3 = project(dist: d2, lateral: halfW, height: 0),
                       let p4 = project(dist: d2, lateral: -halfW, height: 0) {
                        var quad = Path()
                        quad.move(to: p1)
                        quad.addLine(to: p2)
                        quad.addLine(to: p3)
                        quad.addLine(to: p4)
                        quad.closeSubpath()
                        let fill = Color(hex: bandIndex % 2 == 0 ? course.grassA : course.grassB)
                        ctx.fill(quad, with: .color(fill))
                    }
                    d = d2
                    bandIndex += 1
                }

                // Water hazard (Island green)
                if let water = course.water {
                    let wHalf = 65.0
                    if let p1 = project(dist: water.start, lateral: -wHalf, height: 0),
                       let p2 = project(dist: water.start, lateral: wHalf, height: 0),
                       let p3 = project(dist: water.end, lateral: wHalf, height: 0),
                       let p4 = project(dist: water.end, lateral: -wHalf, height: 0) {
                        var pond = Path()
                        pond.move(to: p1)
                        pond.addLine(to: p2)
                        pond.addLine(to: p3)
                        pond.addLine(to: p4)
                        pond.closeSubpath()
                        ctx.fill(
                            pond,
                            with: .linearGradient(
                                Gradient(colors: [Color(hex: "#195c84"), Color(hex: "#2579a8")]),
                                startPoint: CGPoint(x: 0, y: p3.y),
                                endPoint: CGPoint(x: 0, y: p1.y)
                            )
                        )
                    }
                }

                // Bunker
                if let bunker = course.bunker,
                   let c = project(dist: bunker.distance, lateral: bunker.lateral, height: 0),
                   let edge = project(dist: bunker.distance, lateral: bunker.lateral + bunker.radius, height: 0) {
                    let rx = max(8, abs(edge.x - c.x))
                    let ry = max(3.5, rx * 0.34)
                    let rect = CGRect(x: c.x - rx, y: c.y - ry, width: rx * 2, height: ry * 2)
                    ctx.fill(Path(ellipseIn: rect), with: .color(Color(hex: "#e3d3a8")))
                    ctx.stroke(Path(ellipseIn: rect), with: .color(Color(hex: "#b59d6d")), lineWidth: 1)
                }

                // Tree line framing along the rough (sized to stay comfortably below the top HUD)
                if course.trees {
                    let treeDistances: [Double] = [44, 78, 118, 165, 220]
                    for (idx, td) in treeDistances.enumerated() {
                        let lat = (course.id == "chip" ? 18.0 : 29.0) + Double(idx % 2) * 3.5
                        for side in [-1.0, 1.0] {
                            if let base = project(dist: td, lateral: side * lat, height: 0),
                               let top = project(dist: td, lateral: side * lat, height: 7.2) {
                                let treeH = max(6, min(32, base.y - top.y))
                                let treeW = treeH * 0.58
                                var canopy = Path()
                                canopy.move(to: CGPoint(x: base.x, y: base.y - treeH))
                                canopy.addLine(to: CGPoint(x: base.x - treeW * 0.5, y: base.y - treeH * 0.14))
                                canopy.addLine(to: CGPoint(x: base.x + treeW * 0.5, y: base.y - treeH * 0.14))
                                canopy.closeSubpath()
                                ctx.fill(canopy, with: .color(Color(hex: idx % 2 == 0 ? "#184226" : "#1f502f")))
                            }
                        }
                    }
                }

                // Subtle horizon divider line
                var hLine = Path()
                hLine.move(to: CGPoint(x: 0, y: horizon))
                hLine.addLine(to: CGPoint(x: w, y: horizon))
                ctx.stroke(hLine, with: .color(YardTheme.stage.opacity(0.25)), lineWidth: 0.8)

                // Yardage markers (spaced cleanly so labels never overlap)
                let marks: [Double] = course.id == "chip" ? [10, 20, 30, 40] : [50, 100, 150, 200, 250]
                var lastLabelY: CGFloat = h + 40
                for mark in marks {
                    let meters = unit == .yards ? mark * Catalog.yard : mark
                    let halfW = course.id == "chip" ? 12.5 : 21.0
                    guard let left = project(dist: meters, lateral: -halfW, height: 0),
                          let right = project(dist: meters, lateral: halfW, height: 0) else { continue }
                    var line = Path()
                    line.move(to: left)
                    line.addLine(to: right)
                    ctx.stroke(
                        line,
                        with: .color(YardTheme.paper2.opacity(0.24)),
                        style: StrokeStyle(lineWidth: 0.9, dash: [4, 4])
                    )

                    if lastLabelY - right.y >= 12 && right.y > horizon + 5 && right.y < h - 10 {
                        let label = Text("\(Int(mark)) \(unit.short)")
                            .font(.system(size: 9.5, weight: .semibold).monospacedDigit())
                            .foregroundStyle(YardTheme.paper2.opacity(0.92))
                        ctx.draw(label, at: CGPoint(x: min(w - 24, right.x + 18), y: right.y))
                        lastLabelY = right.y
                    }
                }

                // Course greens & flags
                let allTargets: [(CourseTarget, Bool)] = {
                    if let active = activeTarget {
                        return [(active, true)]
                    }
                    return course.targets.map { ($0, false) }
                }()

                for (target, isActiveGameTarget) in allTargets {
                    guard let pt = project(dist: target.distanceMeters, lateral: target.lateralMeters, height: 0),
                          let edge = project(dist: target.distanceMeters, lateral: target.lateralMeters + (isActiveGameTarget ? 9.5 : 6.8), height: 0) else {
                        continue
                    }
                    let rx = max(7, abs(edge.x - pt.x))
                    let ry = max(2.8, rx * 0.34)
                    let greenRect = CGRect(x: pt.x - rx, y: pt.y - ry, width: rx * 2, height: ry * 2)
                    ctx.fill(Path(ellipseIn: greenRect), with: .color(Color(hex: "#58ba61")))
                    ctx.stroke(Path(ellipseIn: greenRect), with: .color(YardTheme.paper2.opacity(0.35)), lineWidth: 0.8)

                    if isActiveGameTarget {
                        let ringYards: [Double] = gameId == "target" ? [14, 9, 5, 2] : (gameId == "ladder" ? [3] : [10, 5, 2])
                        for (idx, rYards) in ringYards.enumerated() {
                            if let re = project(dist: target.distanceMeters, lateral: target.lateralMeters + rYards * Catalog.yard, height: 0) {
                                let rrx = max(3, abs(re.x - pt.x))
                                let rry = max(1.4, rrx * 0.34)
                                let rr = CGRect(x: pt.x - rrx, y: pt.y - rry, width: rrx * 2, height: rry * 2)
                                let ringColor = idx == ringYards.count - 1 ? YardTheme.flag : YardTheme.paper2.opacity(0.75)
                                ctx.stroke(Path(ellipseIn: rr), with: .color(ringColor), lineWidth: 1)
                            }
                        }
                    }

                    // Flagstick
                    let poleH = max(11, min(26, rx * 1.15))
                    var pole = Path()
                    pole.move(to: pt)
                    pole.addLine(to: CGPoint(x: pt.x, y: pt.y - poleH))
                    ctx.stroke(pole, with: .color(YardTheme.paper2), lineWidth: 1.3)

                    var flag = Path()
                    flag.move(to: CGPoint(x: pt.x, y: pt.y - poleH))
                    flag.addLine(to: CGPoint(x: pt.x + poleH * 0.48, y: pt.y - poleH * 0.82))
                    flag.addLine(to: CGPoint(x: pt.x, y: pt.y - poleH * 0.64))
                    flag.closeSubpath()
                    ctx.fill(flag, with: .color(isActiveGameTarget ? YardTheme.flag : Color(hex: "#c43e37")))
                }

                // Tee marker at foreground
                if let tee = project(dist: 0, lateral: 0, height: 0) {
                    let teeRect = CGRect(x: tee.x - 16, y: tee.y - 3, width: 32, height: 6)
                    ctx.fill(Path(ellipseIn: teeRect), with: .color(YardTheme.paper2.opacity(0.28)))
                    ctx.fill(Path(ellipseIn: CGRect(x: tee.x - 3, y: tee.y - 3, width: 6, height: 6)), with: .color(YardTheme.paper2))
                }

                // Flight trajectory + ground shadow + bounce/roll + apex drop-line
                if let flight, flight.points.count >= 2 {
                    let visibleCount = max(2, Int(Double(flight.points.count) * progress))
                    let slice = Array(flight.points.prefix(visibleCount))

                    // Ground shadow arc starting seamlessly from tee
                    var shadowPath = Path()
                    var startedShadow = false
                    if let teeP = project(dist: 0, lateral: 0, height: 0) {
                        shadowPath.move(to: teeP)
                        startedShadow = true
                    }
                    for pt in slice {
                        guard let sp = project(dist: pt.x, lateral: pt.z, height: 0) else { continue }
                        if !startedShadow {
                            shadowPath.move(to: sp)
                            startedShadow = true
                        } else {
                            shadowPath.addLine(to: sp)
                        }
                    }
                    ctx.stroke(shadowPath, with: .color(YardTheme.stage.opacity(0.42)), lineWidth: 2)

                    // Air flight arc starting cleanly at tee
                    var airPath = Path()
                    var startedAir = false
                    var lastScreenPoint: CGPoint?
                    var apexPoint: (world: FlightPoint, screen: CGPoint)?

                    if let teeP = project(dist: 0, lateral: 0, height: 0) {
                        airPath.move(to: teeP)
                        startedAir = true
                    }
                    for pt in slice {
                        guard let ap = project(dist: pt.x, lateral: pt.z, height: pt.y) else { continue }
                        if !startedAir {
                            airPath.move(to: ap)
                            startedAir = true
                        } else {
                            airPath.addLine(to: ap)
                        }
                        lastScreenPoint = ap
                        if apexPoint == nil || pt.y > (apexPoint?.world.y ?? -1) {
                            apexPoint = (pt, ap)
                        }
                    }

                    ctx.stroke(
                        airPath,
                        with: .color(YardTheme.stage.opacity(0.55)),
                        style: StrokeStyle(lineWidth: 4.8, lineCap: .round, lineJoin: .round)
                    )
                    ctx.stroke(
                        airPath,
                        with: .color(YardTheme.paper2),
                        style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round)
                    )

                    // Apex drop-line & pill badge offset cleanly beside the arc so it never collides with the curve
                    if progress > 0.72,
                       let apex = apexPoint,
                       apex.world.y > 2,
                       let groundBelow = project(dist: apex.world.x, lateral: apex.world.z, height: 0) {
                        var drop = Path()
                        drop.move(to: apex.screen)
                        drop.addLine(to: groundBelow)
                        ctx.stroke(
                            drop,
                            with: .color(YardTheme.goldSoft.opacity(0.75)),
                            style: StrokeStyle(lineWidth: 1, dash: [3, 3])
                        )
                        ctx.fill(
                            Path(ellipseIn: CGRect(x: apex.screen.x - 3, y: apex.screen.y - 3, width: 6, height: 6)),
                            with: .color(YardTheme.goldSoft)
                        )
                        let placeLeft = apex.screen.x > w * 0.55
                        let labelCenterX = placeLeft ? max(56, apex.screen.x - 52) : min(w - 56, apex.screen.x + 52)
                        let labelCenterY = max(50, min(horizon - 10, apex.screen.y + 4))
                        let pill = CGRect(x: labelCenterX - 42, y: labelCenterY - 9, width: 84, height: 18)
                        ctx.fill(Path(roundedRect: pill, cornerRadius: 3), with: .color(YardTheme.stage.opacity(0.78)))
                        let apexLabel = Text("Ápice \(Units.format(apex.world.y, unit: unit))")
                            .font(.system(size: 9.5, weight: .bold).monospacedDigit())
                            .foregroundStyle(YardTheme.paper2)
                        ctx.draw(apexLabel, at: CGPoint(x: labelCenterX, y: labelCenterY))
                    }

                    // Landing carry ring & roll trace
                    if progress > 0.94,
                       let landPt = project(dist: flight.landX, lateral: flight.landZ, height: 0) {
                        ctx.stroke(
                            Path(ellipseIn: CGRect(x: landPt.x - 6, y: landPt.y - 2.6, width: 12, height: 5.2)),
                            with: .color(YardTheme.goldSoft),
                            lineWidth: 1.4
                        )
                        if flight.roll > 0.5,
                           let restPt = project(dist: flight.total, lateral: flight.side, height: 0) {
                            var rollPath = Path()
                            rollPath.move(to: landPt)
                            rollPath.addLine(to: restPt)
                            ctx.stroke(
                                rollPath,
                                with: .color(YardTheme.goldSoft),
                                style: StrokeStyle(lineWidth: 1.8, dash: [3, 3])
                            )
                            ctx.fill(
                                Path(ellipseIn: CGRect(x: restPt.x - 3.5, y: restPt.y - 3.5, width: 7, height: 7)),
                                with: .color(YardTheme.paper2)
                            )
                        }
                    } else if let ball = lastScreenPoint {
                        // Moving golf ball
                        ctx.fill(
                            Path(ellipseIn: CGRect(x: ball.x - 6, y: ball.y - 6, width: 12, height: 12)),
                            with: .color(YardTheme.goldSoft.opacity(0.35))
                        )
                        ctx.fill(
                            Path(ellipseIn: CGRect(x: ball.x - 3.5, y: ball.y - 3.5, width: 7, height: 7)),
                            with: .color(YardTheme.paper2)
                        )
                    }
                } else {
                    // Subtle clean empty prompt on stage with light dark scrim for contrast
                    let scrimRect = CGRect(x: 0, y: h - 34, width: w, height: 34)
                    ctx.fill(
                        Path(scrimRect),
                        with: .linearGradient(
                            Gradient(colors: [YardTheme.stage.opacity(0), YardTheme.stage.opacity(0.55)]),
                            startPoint: CGPoint(x: 0, y: h - 34),
                            endPoint: CGPoint(x: 0, y: h)
                        )
                    )
                    let prompt = Text("Haz un swing o dispara un golpe de prueba")
                        .font(.system(size: 11.5, weight: .medium))
                        .foregroundStyle(YardTheme.paper2.opacity(0.92))
                    ctx.draw(prompt, at: CGPoint(x: w * 0.5, y: h - 14))
                }
            }
        }
    }

    // MARK: - 2. Side Elevation Profile ("Perfil")

    private var sideProfileCanvas: some View {
        TimelineView(.animation(minimumInterval: 1 / 60, paused: progress >= 1)) { _ in
            Canvas { ctx, size in
                let w = size.width
                let h = size.height
                let padL: CGFloat = 40
                let padR: CGFloat = 18
                let padT: CGFloat = 46
                let padB: CGFloat = 30
                let plotW = max(1, w - padL - padR)
                let plotH = max(1, h - padT - padB)

                // Dark blueprint yardage background
                ctx.fill(Path(CGRect(origin: .zero, size: size)), with: .color(YardTheme.stage))

                let maxMetersX: Double = {
                    let raw = max(
                        flight?.total ?? 0,
                        activeTarget?.distanceMeters ?? 0,
                        course.id == "chip" ? 38 : 165
                    )
                    let inUnit = Units.length(raw, unit: unit)
                    let step: Double = course.id == "chip" ? 10 : 50
                    let nice = ceil((inUnit * 1.12) / step) * step
                    return unit == .yards ? nice * Catalog.yard : nice
                }()

                let maxMetersY: Double = {
                    let raw = max((flight?.apex ?? 0) * 1.32, course.id == "chip" ? 16 : 28)
                    let inUnit = Units.length(raw, unit: unit)
                    let step: Double = 20
                    let nice = max(20, ceil(inUnit / step) * step)
                    return unit == .yards ? nice * Catalog.yard : nice
                }()

                func point(xMeters: Double, yMeters: Double) -> CGPoint {
                    let nx = CGFloat(min(1.02, max(0, xMeters / maxMetersX)))
                    let ny = CGFloat(min(1.02, max(0, yMeters / maxMetersY)))
                    return CGPoint(x: padL + nx * plotW, y: padT + (1 - ny) * plotH)
                }

                // Horizontal height gridlines (4 clean even bands: e.g. 10, 20, 30, 40)
                let ySteps = 4
                for i in 0...ySteps {
                    let frac = Double(i) / Double(ySteps)
                    let ym = maxMetersY * frac
                    let y = padT + CGFloat(1 - frac) * plotH
                    var gl = Path()
                    gl.move(to: CGPoint(x: padL, y: y))
                    gl.addLine(to: CGPoint(x: w - padR, y: y))
                    ctx.stroke(
                        gl,
                        with: .color(i == 0 ? YardTheme.goldSoft.opacity(0.65) : YardTheme.paper2.opacity(0.10)),
                        lineWidth: i == 0 ? 1.2 : 0.8
                    )
                    if i > 0 {
                        let lbl = Text("\(Int(Units.length(ym, unit: unit).rounded()))")
                            .font(.system(size: 9.5, weight: .medium).monospacedDigit())
                            .foregroundStyle(YardTheme.goldSoft.opacity(0.75))
                        ctx.draw(lbl, at: CGPoint(x: padL - 16, y: y))
                    }
                }

                // Vertical distance gridlines
                let xUnitMax = Units.length(maxMetersX, unit: unit)
                let xStepUnit: Double = xUnitMax <= 60 ? 10 : (xUnitMax <= 180 ? 30 : 50)
                var xu = 0.0
                while xu <= xUnitMax + 0.1 {
                    let xm = unit == .yards ? xu * Catalog.yard : xu
                    let pBottom = point(xMeters: xm, yMeters: 0)
                    var vl = Path()
                    vl.move(to: CGPoint(x: pBottom.x, y: padT))
                    vl.addLine(to: pBottom)
                    ctx.stroke(vl, with: .color(YardTheme.paper2.opacity(0.09)), lineWidth: 0.8)

                    let lbl = Text("\(Int(xu))\(xu == xUnitMax ? " \(unit.short)" : "")")
                        .font(.system(size: 9.5, weight: .medium).monospacedDigit())
                        .foregroundStyle(YardTheme.paper2.opacity(0.72))
                    ctx.draw(lbl, at: CGPoint(x: pBottom.x, y: h - 13))
                    xu += xStepUnit
                }

                // Active target pin marker along turf
                if let target = activeTarget {
                    let tp = point(xMeters: target.distanceMeters, yMeters: 0)
                    var pin = Path()
                    pin.move(to: tp)
                    pin.addLine(to: CGPoint(x: tp.x, y: tp.y - 26))
                    ctx.stroke(pin, with: .color(YardTheme.flag), lineWidth: 1.5)
                    var flag = Path()
                    flag.move(to: CGPoint(x: tp.x, y: tp.y - 26))
                    flag.addLine(to: CGPoint(x: tp.x + 11, y: tp.y - 21))
                    flag.addLine(to: CGPoint(x: tp.x, y: tp.y - 16))
                    flag.closeSubpath()
                    ctx.fill(flag, with: .color(YardTheme.flag))
                }

                guard let flight, flight.points.count >= 2 else {
                    let empty = Text("Sin trayectoria registrada todavía")
                        .font(.system(size: 12, weight: .medium))
                        .foregroundStyle(YardTheme.goldSoft.opacity(0.85))
                    ctx.draw(empty, at: CGPoint(x: padL + plotW * 0.5, y: padT + plotH * 0.5))
                    return
                }

                let visibleCount = max(2, Int(Double(flight.points.count) * progress))
                let slice = Array(flight.points.prefix(visibleCount))

                var curve = Path()
                var area = Path()
                var apexPt: (world: FlightPoint, screen: CGPoint)?

                let startP = point(xMeters: 0, yMeters: 0)
                curve.move(to: startP)
                area.move(to: startP)

                var lastP = startP
                for pt in slice {
                    let sp = point(xMeters: pt.x, yMeters: pt.y)
                    curve.addLine(to: sp)
                    area.addLine(to: sp)
                    lastP = sp
                    if apexPt == nil || pt.y > (apexPt?.world.y ?? -1) {
                        apexPt = (pt, sp)
                    }
                }
                area.addLine(to: CGPoint(x: lastP.x, y: startP.y))
                area.closeSubpath()

                ctx.fill(
                    area,
                    with: .linearGradient(
                        Gradient(colors: [YardTheme.goldSoft.opacity(0.24), YardTheme.goldSoft.opacity(0.02)]),
                        startPoint: CGPoint(x: 0, y: padT),
                        endPoint: CGPoint(x: 0, y: startP.y)
                    )
                )
                ctx.stroke(
                    curve,
                    with: .color(YardTheme.paper2),
                    style: StrokeStyle(lineWidth: 2.4, lineCap: .round, lineJoin: .round)
                )

                // Launch degree tag placed cleanly inside the wedge under the flight line
                if let rec = record {
                    let launchTag = Text(String(format: "%.0f°", rec.launch))
                        .font(.system(size: 10, weight: .bold).monospacedDigit())
                        .foregroundStyle(YardTheme.goldSoft)
                    ctx.draw(launchTag, at: CGPoint(x: padL + 30, y: startP.y - 9))
                }

                // Apex callout
                if progress > 0.65, let apex = apexPt {
                    var drop = Path()
                    drop.move(to: apex.screen)
                    drop.addLine(to: CGPoint(x: apex.screen.x, y: startP.y))
                    ctx.stroke(
                        drop,
                        with: .color(YardTheme.goldSoft.opacity(0.65)),
                        style: StrokeStyle(lineWidth: 1, dash: [3, 3])
                    )
                    ctx.fill(
                        Path(ellipseIn: CGRect(x: apex.screen.x - 3, y: apex.screen.y - 3, width: 6, height: 6)),
                        with: .color(YardTheme.goldSoft)
                    )
                    let text = Text("Ápice \(Units.format(apex.world.y, unit: unit))")
                        .font(.system(size: 10, weight: .bold).monospacedDigit())
                        .foregroundStyle(YardTheme.paper2)
                    let lx = min(w - padR - 44, max(padL + 44, apex.screen.x))
                    ctx.draw(text, at: CGPoint(x: lx, y: max(padT + 8, apex.screen.y - 12)))
                }

                // Carry + roll along turf
                if progress > 0.94 {
                    let carryP = point(xMeters: flight.carry, yMeters: 0)
                    let totalP = point(xMeters: flight.total, yMeters: 0)
                    if flight.roll > 0.5 {
                        var rollLine = Path()
                        rollLine.move(to: carryP)
                        rollLine.addLine(to: totalP)
                        ctx.stroke(
                            rollLine,
                            with: .color(YardTheme.goldSoft),
                            style: StrokeStyle(lineWidth: 2.2, dash: [3, 3])
                        )
                        ctx.fill(
                            Path(ellipseIn: CGRect(x: totalP.x - 3.5, y: totalP.y - 3.5, width: 7, height: 7)),
                            with: .color(YardTheme.goldSoft)
                        )
                    }
                    ctx.fill(
                        Path(ellipseIn: CGRect(x: carryP.x - 4, y: carryP.y - 4, width: 8, height: 8)),
                        with: .color(YardTheme.paper2)
                    )
                    let carryLbl = Text("Carry \(Units.format(flight.carry, unit: unit))")
                        .font(.system(size: 10, weight: .bold).monospacedDigit())
                        .foregroundStyle(YardTheme.paper2)
                    let labelRight = carryP.x < w - padR - 86
                    let carryLblX = labelRight ? carryP.x + 44 : carryP.x - 44
                    ctx.draw(carryLbl, at: CGPoint(x: carryLblX, y: carryP.y - 12))
                } else {
                    ctx.fill(
                        Path(ellipseIn: CGRect(x: lastP.x - 4, y: lastP.y - 4, width: 8, height: 8)),
                        with: .color(YardTheme.paper2)
                    )
                }
            }
        }
    }

    // MARK: - 3. Top-Down Yardage-Book Map ("Mapa")

    private var topDownMapCanvas: some View {
        TimelineView(.animation(minimumInterval: 1 / 60, paused: progress >= 1)) { _ in
            Canvas { ctx, size in
                let w = size.width
                let h = size.height
                let padT: CGFloat = 46
                let padB: CGFloat = 24
                let plotH = max(1, h - padT - padB)
                let centerX = w * 0.5

                ctx.fill(Path(CGRect(origin: .zero, size: size)), with: .color(YardTheme.stage))

                let maxMetersDist: Double = {
                    let maxHist = history.prefix(20).map(\.total).max() ?? 0
                    let raw = max(
                        flight?.total ?? 0,
                        maxHist,
                        activeTarget?.distanceMeters ?? 0,
                        course.id == "chip" ? 36 : 190
                    )
                    let inUnit = Units.length(raw, unit: unit)
                    let step: Double = course.id == "chip" ? 10 : 50
                    let nice = ceil((inUnit * 1.12) / step) * step
                    return unit == .yards ? nice * Catalog.yard : nice
                }()

                let maxLateralMeters: Double = {
                    let maxSideHist = history.prefix(20).filter(\.sideKnown).map { abs($0.side) }.max() ?? 0
                    let curSide = abs(flight?.side ?? 0)
                    return max(course.id == "chip" ? 18 : 34, max(maxSideHist, curSide) * 1.35)
                }()

                let pxPerMeterY = plotH / CGFloat(maxMetersDist)
                let pxPerMeterX = min(pxPerMeterY * 1.15, (w * 0.44) / CGFloat(maxLateralMeters))

                func mapPoint(dist: Double, lateral: Double) -> CGPoint {
                    CGPoint(
                        x: centerX + CGFloat(lateral) * pxPerMeterX,
                        y: h - padB - CGFloat(dist) * pxPerMeterY
                    )
                }

                // Fairway corridor band
                let fairwayHalfW = course.id == "chip" ? 12.0 : 20.0
                let fwLeft = mapPoint(dist: maxMetersDist, lateral: -fairwayHalfW)
                let fwRight = mapPoint(dist: 0, lateral: fairwayHalfW)
                let fairwayRect = CGRect(
                    x: fwLeft.x,
                    y: fwLeft.y,
                    width: fwRight.x - fwLeft.x,
                    height: fwRight.y - fwLeft.y
                )
                ctx.fill(
                    Path(roundedRect: fairwayRect, cornerRadius: 10),
                    with: .color(YardTheme.green2.opacity(0.68))
                )
                ctx.stroke(
                    Path(roundedRect: fairwayRect, cornerRadius: 10),
                    with: .color(YardTheme.goldSoft.opacity(0.22)),
                    lineWidth: 1
                )

                // Water hazard on map
                if let water = course.water {
                    let top = mapPoint(dist: min(maxMetersDist, water.end), lateral: -maxLateralMeters * 0.9)
                    let bot = mapPoint(dist: water.start, lateral: maxLateralMeters * 0.9)
                    let rect = CGRect(x: top.x, y: top.y, width: bot.x - top.x, height: max(0, bot.y - top.y))
                    ctx.fill(Path(roundedRect: rect, cornerRadius: 8), with: .color(Color(hex: "#1c628c").opacity(0.65)))
                }

                // Bunker on map
                if let bunker = course.bunker {
                    let c = mapPoint(dist: bunker.distance, lateral: bunker.lateral)
                    let r = max(5, CGFloat(bunker.radius) * pxPerMeterX)
                    ctx.fill(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r * 0.7, width: r * 2, height: r * 1.4)), with: .color(Color(hex: "#d9c698").opacity(0.85)))
                }

                // Center target line
                var centerLine = Path()
                centerLine.move(to: mapPoint(dist: 0, lateral: 0))
                centerLine.addLine(to: mapPoint(dist: maxMetersDist, lateral: 0))
                ctx.stroke(
                    centerLine,
                    with: .color(YardTheme.paper2.opacity(0.2)),
                    style: StrokeStyle(lineWidth: 0.9, dash: [4, 4])
                )

                // Distance arcs / lines
                let maxUnit = Units.length(maxMetersDist, unit: unit)
                let stepUnit: Double = maxUnit <= 60 ? 10 : 50
                var du = stepUnit
                while du <= maxUnit + 0.1 {
                    let dm = unit == .yards ? du * Catalog.yard : du
                    let y = mapPoint(dist: dm, lateral: 0).y
                    var arc = Path()
                    arc.move(to: CGPoint(x: 18, y: y))
                    arc.addLine(to: CGPoint(x: w - 42, y: y))
                    ctx.stroke(arc, with: .color(YardTheme.paper2.opacity(0.14)), lineWidth: 0.8)

                    let lbl = Text("\(Int(du)) \(unit.short)")
                        .font(.system(size: 9.5, weight: .semibold).monospacedDigit())
                        .foregroundStyle(YardTheme.goldSoft.opacity(0.82))
                    ctx.draw(lbl, at: CGPoint(x: w - 22, y: y))
                    du += stepUnit
                }

                // Target green(s)
                let mapTargets: [(CourseTarget, Bool)] = activeTarget.map { [($0, true)] } ?? course.targets.map { ($0, false) }
                for (target, isActive) in mapTargets {
                    let c = mapPoint(dist: target.distanceMeters, lateral: target.lateralMeters)
                    let r = max(7, CGFloat(isActive ? 11 : 8) * pxPerMeterX)
                    ctx.fill(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r * 0.72, width: r * 2, height: r * 1.44)), with: .color(Color(hex: "#4ca657").opacity(0.75)))
                    if isActive {
                        let rings: [Double] = gameId == "target" ? [14, 9, 5, 2] : (gameId == "ladder" ? [3] : [10, 5, 2])
                        for ry in rings {
                            let rr = max(3, CGFloat(ry * Catalog.yard) * pxPerMeterX)
                            ctx.stroke(
                                Path(ellipseIn: CGRect(x: c.x - rr, y: c.y - rr, width: rr * 2, height: rr * 2)),
                                with: .color(YardTheme.paper2.opacity(0.45)),
                                lineWidth: 0.8
                            )
                        }
                    }
                    ctx.fill(Path(ellipseIn: CGRect(x: c.x - 2.5, y: c.y - 2.5, width: 5, height: 5)), with: .color(YardTheme.flag))
                }

                // Previous session shots (dispersion dots)
                let recentShots = Array(history.prefix(20))
                for shot in recentShots {
                    if shot.id == record?.id { continue }
                    let p = mapPoint(dist: shot.carry, lateral: shot.sideKnown ? shot.side : 0)
                    ctx.fill(
                        Path(ellipseIn: CGRect(x: p.x - 3, y: p.y - 3, width: 6, height: 6)),
                        with: .color(YardTheme.goldSoft.opacity(shot.sideKnown ? 0.58 : 0.30))
                    )
                }

                // Tee dot
                let teePt = mapPoint(dist: 0, lateral: 0)
                ctx.fill(Path(ellipseIn: CGRect(x: teePt.x - 3.5, y: teePt.y - 3.5, width: 7, height: 7)), with: .color(YardTheme.paper2))

                // Current flight top-down path
                if let flight, flight.points.count >= 2 {
                    let visibleCount = max(2, Int(Double(flight.points.count) * progress))
                    let slice = Array(flight.points.prefix(visibleCount))

                    var path = Path()
                    path.move(to: teePt)
                    var lastP = teePt
                    for pt in slice {
                        let p = mapPoint(dist: pt.x, lateral: pt.z)
                        path.addLine(to: p)
                        lastP = p
                    }
                    ctx.stroke(
                        path,
                        with: .color(YardTheme.paper2),
                        style: StrokeStyle(lineWidth: 2.2, lineCap: .round, lineJoin: .round)
                    )

                    if progress > 0.94 {
                        let carryP = mapPoint(dist: flight.carry, lateral: flight.landZ)
                        let totalP = mapPoint(dist: flight.total, lateral: flight.side)
                        if flight.roll > 0.5 {
                            var rollP = Path()
                            rollP.move(to: carryP)
                            rollP.addLine(to: totalP)
                            ctx.stroke(rollP, with: .color(YardTheme.goldSoft), style: StrokeStyle(lineWidth: 1.8, dash: [3, 3]))
                            ctx.fill(Path(ellipseIn: CGRect(x: totalP.x - 3, y: totalP.y - 3, width: 6, height: 6)), with: .color(YardTheme.goldSoft))
                        }
                        ctx.fill(Path(ellipseIn: CGRect(x: carryP.x - 4.5, y: carryP.y - 4.5, width: 9, height: 9)), with: .color(YardTheme.flag))
                        ctx.stroke(Path(ellipseIn: CGRect(x: carryP.x - 4.5, y: carryP.y - 4.5, width: 9, height: 9)), with: .color(YardTheme.paper2), lineWidth: 1.4)
                    } else {
                        ctx.fill(Path(ellipseIn: CGRect(x: lastP.x - 4, y: lastP.y - 4, width: 8, height: 8)), with: .color(YardTheme.paper2))
                    }
                }

                // Bottom-left caption
                let countText = recentShots.count == 1 ? "1 golpe" : "\(recentShots.count) golpes"
                let note: String = {
                    if let rec = record {
                        if rec.sideKnown {
                            return "Desvío: \(ShotQuality.sideText(rec, unit: unit)) · \(countText)"
                        }
                        return "Desvío lateral no medido · \(countText)"
                    }
                    return "Vista superior del hoyo y dispersión"
                }()
                let caption = Text(note)
                    .font(.system(size: 10, weight: .medium).monospacedDigit())
                    .foregroundStyle(YardTheme.paper2.opacity(0.8))
                ctx.draw(caption, at: CGPoint(x: 14, y: h - 11), anchor: .leading)
            }
        }
    }
}
