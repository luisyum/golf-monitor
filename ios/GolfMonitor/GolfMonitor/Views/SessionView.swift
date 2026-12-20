import SwiftUI

struct SessionView: View {
    @EnvironmentObject var store: SessionStore
    let onInspectOnStage: () -> Void

    enum ChartMode: String, CaseIterable, Identifiable {
        case dispersion = "Dispersión"
        case trend = "Tendencia"
        var id: String { rawValue }
    }

    @State private var selectedClubFilter: String? = nil
    @State private var chartMode: ChartMode = .dispersion
    @State private var confirmClearHistory = false

    private var filteredShots: [ShotRecord] {
        guard let clubId = selectedClubFilter else { return store.history }
        return store.history.filter { $0.clubId == clubId }
    }

    private var filteredSummary: SessionSummary? {
        SessionAnalytics.summarize(filteredShots)
    }

    private var clubsUsed: [Club] {
        SessionAnalytics.clubsUsed(in: store.history)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                headerRow

                if store.history.isEmpty {
                    emptyStateCard
                } else {
                    if clubsUsed.count > 1 {
                        clubFilterRail
                    }

                    if let summary = filteredSummary {
                        summaryGrid(summary)
                        visualAnalysisCard(shots: filteredShots, summary: summary)
                    }

                    if selectedClubFilter == nil && !store.clubBreakdown.isEmpty {
                        clubBreakdownCard
                    }

                    shotHistoryCard
                }
            }
            .padding(.horizontal, 14)
            .padding(.top, 14)
            .padding(.bottom, 28)
        }
        .background(YardTheme.paper)
        .onChange(of: store.history) { _, newValue in
            if let filter = selectedClubFilter, !newValue.contains(where: { $0.clubId == filter }) {
                selectedClubFilter = nil
            }
        }
        .alert("¿Limpiar el historial?", isPresented: $confirmClearHistory) {
            Button("Cancelar", role: .cancel) {}
            Button("Limpiar", role: .destructive) {
                selectedClubFilter = nil
                store.clearHistory()
            }
        } message: {
            Text("Se borrarán los \(store.history.count) golpes guardados de esta sesión.")
        }
    }

    private var headerRow: some View {
        HStack(alignment: .lastTextBaseline) {
            VStack(alignment: .leading, spacing: 3) {
                YardEyebrow(text: "Libreta de sesión")
                Text("Historial y dispersión")
                    .font(YardTheme.serifTitle)
                    .foregroundStyle(YardTheme.green)
            }
            Spacer()
            if !store.history.isEmpty {
                Text("\(store.history.count) \(store.history.count == 1 ? "golpe" : "golpes")")
                    .font(.system(size: 12.5, weight: .semibold).monospacedDigit())
                    .foregroundStyle(YardTheme.muted)
            }
        }
    }

    private var emptyStateCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                Image(systemName: "book.pages")
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(YardTheme.green)
                Text("Todavía no hay golpes registrados")
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(YardTheme.ink)
            }
            Text("Cuando midas un swing con la cámara, analices un video o registres un golpe de prueba, verás aquí tu tabla de distancias por palo, la dispersión y el historial completo.")
                .font(.system(size: 13.5))
                .foregroundStyle(YardTheme.muted)
                .fixedSize(horizontal: false, vertical: true)

            Button {
                Haptics.selection()
                onInspectOnStage()
            } label: {
                Label("Ir a Medir", systemImage: "scope")
            }
            .buttonStyle(YardButtonStyle(prominent: true))
        }
        .padding(16)
        .yardCard(topRule: YardTheme.green)
    }

    private var clubFilterRail: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                filterPill(title: "Todos", count: store.history.count, isSelected: selectedClubFilter == nil) {
                    Haptics.selection()
                    selectedClubFilter = nil
                }
                ForEach(clubsUsed) { club in
                    let count = store.history.filter { $0.clubId == club.id }.count
                    filterPill(title: club.id, count: count, isSelected: selectedClubFilter == club.id) {
                        Haptics.selection()
                        selectedClubFilter = club.id
                    }
                }
            }
        }
    }

    private func filterPill(title: String, count: Int, isSelected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 5) {
                Text(title)
                    .font(.system(size: 13, weight: .bold))
                Text("\(count)")
                    .font(.system(size: 11, weight: .semibold).monospacedDigit())
                    .opacity(0.75)
            }
            .padding(.horizontal, 11)
            .padding(.vertical, 7)
            .foregroundStyle(isSelected ? YardTheme.paper2 : YardTheme.ink)
            .background(isSelected ? YardTheme.green : YardTheme.paper2)
            .clipShape(RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous)
                    .stroke(isSelected ? YardTheme.green : YardTheme.line, lineWidth: 1)
            )
        }
        .buttonStyle(.plain)
    }

    private func summaryGrid(_ summary: SessionSummary) -> some View {
        VStack(spacing: 0) {
            HStack(spacing: 0) {
                summaryCell(
                    label: "Carry prom.",
                    value: Units.format(summary.averageCarry, unit: store.unit),
                    sub: "Total \(Units.format(summary.averageTotal, unit: store.unit))"
                )
                Rectangle().fill(YardTheme.line).frame(width: 1)
                summaryCell(
                    label: "Mejor carry",
                    value: Units.format(summary.bestCarry, unit: store.unit),
                    sub: "\(summary.shotCount) \(summary.shotCount == 1 ? "tiro" : "tiros")"
                )
            }
            Divider().overlay(YardTheme.line)
            HStack(spacing: 0) {
                summaryCell(
                    label: "Palo prom.",
                    value: "\(Int(summary.averageClubMph.rounded())) mph",
                    sub: "Bola \(Int(summary.averageBallMph.rounded())) mph"
                )
                Rectangle().fill(YardTheme.line).frame(width: 1)
                summaryCell(
                    label: "Dispersión",
                    value: summary.carrySpread.map { Units.format($0, unit: store.unit) } ?? "—",
                    sub: summary.lateralSpread.map { "Lat. \(Units.format($0, unit: store.unit))" } ?? "Lateral n/d"
                )
            }
        }
        .yardCard(topRule: YardTheme.green)
    }

    private func summaryCell(label: String, value: String, sub: String) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            YardEyebrow(text: label)
            Text(value)
                .font(.system(size: 22, weight: .bold, design: .serif).monospacedDigit())
                .foregroundStyle(YardTheme.green)
            Text(sub)
                .font(.system(size: 11.5).monospacedDigit())
                .foregroundStyle(YardTheme.muted)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 14)
        .padding(.vertical, 11)
    }

    private func visualAnalysisCard(shots: [ShotRecord], summary: SessionSummary) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                YardEyebrow(text: chartMode == .dispersion ? "Mapa de dispersión" : "Consistencia de carry")
                Spacer()
                HStack(spacing: 2) {
                    ForEach(ChartMode.allCases) { mode in
                        let active = chartMode == mode
                        Button {
                            Haptics.selection()
                            chartMode = mode
                        } label: {
                            Text(mode.rawValue)
                                .font(.system(size: 11, weight: .semibold))
                                .padding(.horizontal, 9)
                                .padding(.vertical, 4)
                                .foregroundStyle(active ? YardTheme.paper2 : YardTheme.muted)
                                .background(active ? YardTheme.green : Color.clear)
                                .clipShape(RoundedRectangle(cornerRadius: 2.5, style: .continuous))
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(2)
                .background(YardTheme.paper3)
                .clipShape(RoundedRectangle(cornerRadius: 3.5, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 3.5, style: .continuous)
                        .stroke(YardTheme.line, lineWidth: 0.9)
                )
            }

            if chartMode == .dispersion {
                DispersionPlotCanvas(shots: shots, averageCarry: summary.averageCarry, unit: store.unit)
                    .frame(height: 190)
                    .clipShape(RoundedRectangle(cornerRadius: 3, style: .continuous))
            } else {
                CarryTrendCanvas(shots: shots, averageCarry: summary.averageCarry, unit: store.unit)
                    .frame(height: 190)
                    .clipShape(RoundedRectangle(cornerRadius: 3, style: .continuous))
            }

            HStack(spacing: 12) {
                HStack(spacing: 5) {
                    Circle().fill(YardTheme.flag).frame(width: 7, height: 7)
                    Text("Último golpe")
                }
                HStack(spacing: 5) {
                    Circle().fill(YardTheme.goldSoft).frame(width: 7, height: 7)
                    Text("Anteriores")
                }
                Spacer()
                if chartMode == .dispersion && summary.knownSideCount < shots.count {
                    Text("Tiros sin desvío en eje central")
                }
            }
            .font(.system(size: 11))
            .foregroundStyle(YardTheme.muted)
        }
        .padding(14)
        .yardCard()
    }

    private var clubBreakdownCard: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                YardEyebrow(text: "Tabla de yardas por palo")
                Spacer()
                Text("Toca un palo para filtrar")
                    .font(.system(size: 11))
                    .foregroundStyle(YardTheme.muted)
            }
            .padding(.horizontal, 14)
            .padding(.top, 12)
            .padding(.bottom, 8)

            // Column headers
            HStack(spacing: 6) {
                Text("PALO")
                    .frame(width: 58, alignment: .leading)
                Text("TIROS")
                    .frame(width: 38, alignment: .trailing)
                Text("PROM.")
                    .frame(maxWidth: .infinity, alignment: .trailing)
                Text("MEJOR")
                    .frame(maxWidth: .infinity, alignment: .trailing)
                Text("RANGO")
                    .frame(width: 60, alignment: .trailing)
            }
            .font(.system(size: 9.5, weight: .bold))
            .tracking(0.7)
            .foregroundStyle(YardTheme.muted)
            .padding(.horizontal, 14)
            .padding(.vertical, 6)
            .background(YardTheme.paper3)

            Divider().overlay(YardTheme.line)

            ForEach(Array(store.clubBreakdown.enumerated()), id: \.element.id) { idx, row in
                Button {
                    Haptics.selection()
                    selectedClubFilter = row.clubId
                } label: {
                    HStack(spacing: 6) {
                        HStack(spacing: 6) {
                            Text(row.clubId)
                                .font(.system(size: 13, weight: .bold).monospacedDigit())
                                .foregroundStyle(YardTheme.paper2)
                                .frame(width: 34, height: 24)
                                .background(YardTheme.green)
                                .clipShape(RoundedRectangle(cornerRadius: 2.5, style: .continuous))
                        }
                        .frame(width: 58, alignment: .leading)

                        Text("\(row.shotCount)")
                            .font(.system(size: 13, weight: .medium).monospacedDigit())
                            .foregroundStyle(YardTheme.muted)
                            .frame(width: 38, alignment: .trailing)

                        Text(Units.format(row.averageCarry, unit: store.unit))
                            .font(.system(size: 14, weight: .bold).monospacedDigit())
                            .foregroundStyle(YardTheme.ink)
                            .frame(maxWidth: .infinity, alignment: .trailing)

                        Text(Units.format(row.bestCarry, unit: store.unit))
                            .font(.system(size: 13.5, weight: .medium).monospacedDigit())
                            .foregroundStyle(YardTheme.ink)
                            .frame(maxWidth: .infinity, alignment: .trailing)

                        Text(row.carrySpread.map { Units.format($0, unit: store.unit) } ?? "—")
                            .font(.system(size: 12.5, weight: .medium).monospacedDigit())
                            .foregroundStyle(YardTheme.muted)
                            .frame(width: 60, alignment: .trailing)
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 9)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)

                if idx < store.clubBreakdown.count - 1 {
                    Divider().overlay(YardTheme.line)
                }
            }
        }
        .yardCard()
    }

    private var shotHistoryCard: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                YardEyebrow(text: selectedClubFilter.map { "Golpes · \($0)" } ?? "Historial completo")
                Spacer()
                Button {
                    confirmClearHistory = true
                } label: {
                    Label("Limpiar", systemImage: "trash")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(YardTheme.flag)
                }
                .buttonStyle(.plain)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 11)

            Divider().overlay(YardTheme.line)

            ForEach(Array(filteredShots.enumerated()), id: \.element.id) { index, shot in
                let isCurrent = store.lastRecord?.id == shot.id
                HStack(alignment: .center, spacing: 10) {
                    Button {
                        store.inspectShot(shot)
                        onInspectOnStage()
                    } label: {
                        HStack(alignment: .center, spacing: 10) {
                            Text("#\(filteredShots.count - index)")
                                .font(.system(size: 11, weight: .semibold).monospacedDigit())
                                .foregroundStyle(YardTheme.muted)
                                .frame(width: 26, alignment: .leading)

                            VStack(alignment: .leading, spacing: 3) {
                                HStack(spacing: 6) {
                                    Text(shot.clubId)
                                        .font(.system(size: 12, weight: .bold).monospacedDigit())
                                        .foregroundStyle(YardTheme.green)
                                    Text(Units.format(shot.carry, unit: store.unit))
                                        .font(.system(size: 16, weight: .bold).monospacedDigit())
                                        .foregroundStyle(YardTheme.ink)
                                    Text("(\(Units.format(shot.total, unit: store.unit)) tot.)")
                                        .font(.system(size: 12).monospacedDigit())
                                        .foregroundStyle(YardTheme.muted)
                                }

                                Text("Palo \(Int(shot.clubMph.rounded())) · Bola \(Int(shot.ballMph.rounded())) · \(Int(shot.launch.rounded()))° · \(ShotQuality.sideText(shot, unit: store.unit))")
                                    .font(.system(size: 11.5).monospacedDigit())
                                    .foregroundStyle(YardTheme.muted)
                                    .lineLimit(1)
                                    .minimumScaleFactor(0.84)
                            }

                            Spacer(minLength: 4)

                            VStack(alignment: .trailing, spacing: 4) {
                                YardBadge(
                                    text: shot.source.badge,
                                    tone: shot.source == .prueba ? .gold : .green
                                )
                                if let pts = shot.points {
                                    Text("+\(pts) pts")
                                        .font(.system(size: 11, weight: .bold).monospacedDigit())
                                        .foregroundStyle(pts > 0 ? YardTheme.green : YardTheme.muted)
                                } else if store.players.count > 1 {
                                    Text(shot.playerName)
                                        .font(.system(size: 10.5))
                                        .foregroundStyle(YardTheme.muted)
                                }
                            }
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)

                    Button {
                        store.deleteShot(id: shot.id)
                    } label: {
                        Image(systemName: "xmark")
                            .font(.system(size: 11, weight: .semibold))
                            .foregroundStyle(YardTheme.muted)
                            .frame(width: 26, height: 26)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Eliminar golpe")
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .background(isCurrent ? YardTheme.goldSoft.opacity(0.18) : Color.clear)

                if index < filteredShots.count - 1 {
                    Divider().overlay(YardTheme.line)
                }
            }
        }
        .yardCard()
    }
}

// MARK: - Dispersion Scatter Canvas

private struct DispersionPlotCanvas: View {
    let shots: [ShotRecord]
    let averageCarry: Double
    let unit: DistanceUnit

    var body: some View {
        Canvas { ctx, size in
            let w = size.width
            let h = size.height
            let padT: CGFloat = 16
            let padB: CGFloat = 24
            let padL: CGFloat = 16
            let padR: CGFloat = 46
            let plotW = max(1, w - padL - padR)
            let plotH = max(1, h - padT - padB)
            let centerX = padL + plotW * 0.5

            ctx.fill(Path(CGRect(origin: .zero, size: size)), with: .color(YardTheme.stage))

            let maxCarry = shots.map(\.carry).max() ?? 100
            let minCarry = shots.map(\.carry).min() ?? 0
            let topDist = max(maxCarry * 1.15, 45)
            let bottomDist = max(0, min(minCarry * 0.72, topDist - 40))
            let spanDist = max(20, topDist - bottomDist)

            let maxLat = max(18.0, (shots.filter(\.sideKnown).map { abs($0.side) }.max() ?? 0) * 1.35)

            func pt(carry: Double, side: Double) -> CGPoint {
                let ny = CGFloat((carry - bottomDist) / spanDist)
                let nx = CGFloat(side / maxLat)
                return CGPoint(
                    x: centerX + nx * (plotW * 0.45),
                    y: padT + (1 - ny) * plotH
                )
            }

            // Center line
            var axis = Path()
            axis.move(to: CGPoint(x: centerX, y: padT))
            axis.addLine(to: CGPoint(x: centerX, y: h - padB))
            ctx.stroke(axis, with: .color(YardTheme.paper2.opacity(0.24)), style: StrokeStyle(lineWidth: 1, dash: [4, 4]))

            // Horizontal distance reference lines
            for i in 0...3 {
                let frac = Double(i) / 3.0
                let d = bottomDist + spanDist * frac
                let y = padT + CGFloat(1 - frac) * plotH
                var line = Path()
                line.move(to: CGPoint(x: padL, y: y))
                line.addLine(to: CGPoint(x: w - padR, y: y))
                ctx.stroke(line, with: .color(YardTheme.paper2.opacity(0.12)), lineWidth: 0.8)

                let lbl = Text(Units.format(d, unit: unit))
                    .font(.system(size: 9.5, weight: .medium).monospacedDigit())
                    .foregroundStyle(YardTheme.goldSoft.opacity(0.82))
                ctx.draw(lbl, at: CGPoint(x: w - 23, y: y))
            }

            // Average carry reference band
            let avgY = pt(carry: averageCarry, side: 0).y
            var avgLine = Path()
            avgLine.move(to: CGPoint(x: padL, y: avgY))
            avgLine.addLine(to: CGPoint(x: w - padR, y: avgY))
            ctx.stroke(avgLine, with: .color(YardTheme.goldSoft.opacity(0.75)), style: StrokeStyle(lineWidth: 1.1, dash: [3, 3]))

            // Lateral labels
            let leftLbl = Text("IZQ \(Units.format(maxLat, unit: unit))")
                .font(.system(size: 9, weight: .semibold).monospacedDigit())
                .foregroundStyle(YardTheme.paper2.opacity(0.55))
            ctx.draw(leftLbl, at: CGPoint(x: padL + 28, y: h - 10))
            let rightLbl = Text("DER \(Units.format(maxLat, unit: unit))")
                .font(.system(size: 9, weight: .semibold).monospacedDigit())
                .foregroundStyle(YardTheme.paper2.opacity(0.55))
            ctx.draw(rightLbl, at: CGPoint(x: w - padR - 28, y: h - 10))

            // Dispersion ellipse when >= 2 shots have known side
            let knownSideShots = shots.filter(\.sideKnown)
            if knownSideShots.count >= 2 {
                let avgSide = knownSideShots.map(\.side).reduce(0, +) / Double(knownSideShots.count)
                let sideRadius = max(2.5, (knownSideShots.map { abs($0.side - avgSide) }.max() ?? 3) * 1.05)
                let carryRadius = max(3.0, (knownSideShots.map { abs($0.carry - averageCarry) }.max() ?? 4) * 1.05)
                let centerP = pt(carry: averageCarry, side: avgSide)
                let rx = max(10, CGFloat(sideRadius / maxLat) * (plotW * 0.45))
                let ry = max(8, CGFloat(carryRadius / spanDist) * plotH)
                let oval = CGRect(x: centerP.x - rx, y: centerP.y - ry, width: rx * 2, height: ry * 2)
                ctx.fill(Path(ellipseIn: oval), with: .color(YardTheme.goldSoft.opacity(0.11)))
                ctx.stroke(Path(ellipseIn: oval), with: .color(YardTheme.goldSoft.opacity(0.42)), style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
            }

            // Plot shots (oldest first so latest stays on top)
            for (idx, shot) in shots.reversed().enumerated() {
                let isLatest = idx == shots.count - 1
                let p = pt(carry: shot.carry, side: shot.sideKnown ? shot.side : 0)
                if isLatest {
                    ctx.fill(Path(ellipseIn: CGRect(x: p.x - 5.5, y: p.y - 5.5, width: 11, height: 11)), with: .color(YardTheme.flag))
                    ctx.stroke(Path(ellipseIn: CGRect(x: p.x - 5.5, y: p.y - 5.5, width: 11, height: 11)), with: .color(YardTheme.paper2), lineWidth: 1.5)
                } else {
                    ctx.fill(
                        Path(ellipseIn: CGRect(x: p.x - 3.8, y: p.y - 3.8, width: 7.6, height: 7.6)),
                        with: .color(YardTheme.goldSoft.opacity(shot.sideKnown ? 0.85 : 0.45))
                    )
                }
            }
        }
    }
}

// MARK: - Carry Trend Canvas

private struct CarryTrendCanvas: View {
    let shots: [ShotRecord]
    let averageCarry: Double
    let unit: DistanceUnit

    var body: some View {
        Canvas { ctx, size in
            let w = size.width
            let h = size.height
            let padT: CGFloat = 18
            let padB: CGFloat = 24
            let padL: CGFloat = 16
            let padR: CGFloat = 46
            let plotW = max(1, w - padL - padR)
            let plotH = max(1, h - padT - padB)

            ctx.fill(Path(CGRect(origin: .zero, size: size)), with: .color(YardTheme.stage))

            // Chronological order (oldest left -> newest right), capped to last 20 for legibility
            let chronological = Array(shots.prefix(20).reversed())
            guard !chronological.isEmpty else { return }

            let maxVal = max((chronological.map(\.carry).max() ?? 100) * 1.15, 40)
            let minVal = max(0, (chronological.map(\.carry).min() ?? 0) * 0.65)
            let span = max(15, maxVal - minVal)

            func yFor(_ meters: Double) -> CGFloat {
                padT + CGFloat(1 - (meters - minVal) / span) * plotH
            }

            // Grid lines
            for i in 0...3 {
                let frac = Double(i) / 3.0
                let v = minVal + span * frac
                let y = padT + CGFloat(1 - frac) * plotH
                var gl = Path()
                gl.move(to: CGPoint(x: padL, y: y))
                gl.addLine(to: CGPoint(x: w - padR, y: y))
                ctx.stroke(gl, with: .color(YardTheme.paper2.opacity(0.11)), lineWidth: 0.8)

                let lbl = Text(Units.format(v, unit: unit))
                    .font(.system(size: 9.5, weight: .medium).monospacedDigit())
                    .foregroundStyle(YardTheme.goldSoft.opacity(0.82))
                ctx.draw(lbl, at: CGPoint(x: w - 23, y: y))
            }

            // Average line
            let avgY = yFor(averageCarry)
            var avgLine = Path()
            avgLine.move(to: CGPoint(x: padL, y: avgY))
            avgLine.addLine(to: CGPoint(x: w - padR, y: avgY))
            ctx.stroke(avgLine, with: .color(YardTheme.goldSoft.opacity(0.85)), style: StrokeStyle(lineWidth: 1.2, dash: [4, 4]))

            // Connecting line + dots
            let count = chronological.count
            var linePath = Path()
            var points: [CGPoint] = []
            for (idx, shot) in chronological.enumerated() {
                let nx: CGFloat = count == 1 ? 0.5 : CGFloat(idx) / CGFloat(count - 1)
                let p = CGPoint(x: padL + nx * plotW, y: yFor(shot.carry))
                points.append(p)
                if idx == 0 {
                    linePath.move(to: p)
                } else {
                    linePath.addLine(to: p)
                }
            }

            if points.count >= 2 {
                ctx.stroke(linePath, with: .color(YardTheme.paper2.opacity(0.8)), style: StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
            }

            for (idx, p) in points.enumerated() {
                let isLast = idx == points.count - 1
                if isLast {
                    ctx.fill(Path(ellipseIn: CGRect(x: p.x - 5, y: p.y - 5, width: 10, height: 10)), with: .color(YardTheme.flag))
                    ctx.stroke(Path(ellipseIn: CGRect(x: p.x - 5, y: p.y - 5, width: 10, height: 10)), with: .color(YardTheme.paper2), lineWidth: 1.5)
                } else {
                    ctx.fill(Path(ellipseIn: CGRect(x: p.x - 3.5, y: p.y - 3.5, width: 7, height: 7)), with: .color(YardTheme.goldSoft))
                }
            }

            let caption = Text("Prom. \(Units.format(averageCarry, unit: unit)) · últimos \(count)")
                .font(.system(size: 9.5, weight: .medium).monospacedDigit())
                .foregroundStyle(YardTheme.paper2.opacity(0.7))
            ctx.draw(caption, at: CGPoint(x: padL, y: h - 10), anchor: .leading)
        }
    }
}
