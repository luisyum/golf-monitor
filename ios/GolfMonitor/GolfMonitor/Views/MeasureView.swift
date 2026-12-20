import PhotosUI
import SwiftUI

struct MeasureView: View {
    @EnvironmentObject private var store: SessionStore
    @EnvironmentObject private var camera: CameraSession
    @State private var pickerItem: PhotosPickerItem?
    @State private var flightProgress: Double = 1
    @State private var animating = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                cameraBlock
                Text(store.banner)
                    .font(.system(size: 15))
                    .foregroundStyle(YardTheme.ink)
                    .frame(maxWidth: .infinity, alignment: .leading)

                ZStack(alignment: .topLeading) {
                    FlightCanvas(
                        course: store.course,
                        unit: store.unit,
                        target: store.target,
                        flight: store.lastFlight,
                        progress: flightProgress
                    )
                    .frame(height: 240)
                    Text("Desde atrás")
                        .font(.system(size: 12, weight: .semibold))
                        .tracking(0.6)
                        .textCase(.uppercase)
                        .foregroundStyle(YardTheme.paper2)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(YardTheme.green)
                        .padding(8)
                }

                readout
                cameraActions
                measurementControls
                trialBlock
                sessionBlock
            }
            .padding(16)
            .padding(.bottom, 96)
        }
        .background(YardTheme.paper)
        .onAppear { bindCamera() }
        .onChange(of: store.clubId) { _, _ in bindCamera() }
        .onChange(of: store.mode) { _, _ in bindCamera() }
        .onChange(of: store.environment) { _, _ in bindCamera() }
        .onChange(of: store.cameraDistance) { _, _ in bindCamera() }
        .onChange(of: store.sensitivity) { _, _ in bindCamera() }
        .onChange(of: pickerItem) { _, item in
            guard let item else { return }
            Task { await loadVideo(item) }
        }
        .onChange(of: store.lastRecord?.id) { _, _ in
            animateFlight()
        }
    }

    private var cameraBlock: some View {
        Group {
            if camera.isRunning && camera.source == .camara {
                ZStack(alignment: .topLeading) {
                    CameraPreview(session: camera.session, mirrored: camera.facing == .front)
                    GeometryReader { geo in
                        if let point = camera.overlayPoint {
                            Circle()
                                .fill(YardTheme.paper2)
                                .frame(width: 12, height: 12)
                                .position(x: point.x * geo.size.width, y: point.y * geo.size.height)
                        }
                        VStack {
                            Spacer()
                            Rectangle()
                                .fill(camera.overlayEnergy > 0.06 ? YardTheme.flag : YardTheme.goldSoft)
                                .frame(width: geo.size.width * min(1, camera.overlayEnergy * 6), height: 6)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .background(YardTheme.green)
                        }
                    }
                    HStack(spacing: 6) {
                        Circle().fill(YardTheme.flag).frame(width: 8, height: 8)
                        Text(camera.facing == .front ? "Frontal · en vivo" : "Trasera · en vivo")
                            .font(.system(size: 12, weight: .semibold))
                    }
                    .foregroundStyle(YardTheme.paper2)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(YardTheme.green)
                    .padding(8)
                }
                .frame(height: 200)
                .clipped()
            } else if !camera.status.isEmpty && camera.source == .video && camera.isRunning {
                Text(camera.status)
                    .font(.system(size: 14))
                    .foregroundStyle(YardTheme.muted)
            }
        }
    }

    private var readout: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(headerLine)
                .font(.system(size: 12, weight: .semibold))
                .tracking(0.8)
                .textCase(.uppercase)
                .foregroundStyle(YardTheme.muted)
            HStack(alignment: .lastTextBaseline, spacing: 8) {
                Text(store.lastRecord.map { Units.carryText($0.carry, unit: store.unit) } ?? "–")
                    .font(.system(size: store.lastRecord == nil ? 56 : 72, weight: .bold))
                    .monospacedDigit()
                    .foregroundStyle(YardTheme.ink)
                    .minimumScaleFactor(0.5)
                    .lineLimit(1)
                Text(store.unit.short)
                    .font(.system(size: 22))
                    .foregroundStyle(YardTheme.muted)
                    .padding(.bottom, 8)
            }
            Text(totalLine)
                .font(.system(size: 16, weight: .semibold))
                .monospacedDigit()
                .padding(.top, 6)
            metricsGrid
                .padding(.top, 12)
            Text(store.lastRecord.map { ShotQuality.text(for: $0) } ?? "Los números aparecen con el primer golpe.")
                .font(.system(size: 13))
                .foregroundStyle(YardTheme.muted)
                .padding(.top, 10)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(YardTheme.paper2)
        .overlay(alignment: .top) {
            Rectangle().fill(YardTheme.flag).frame(height: 4)
        }
        .overlay(Rectangle().stroke(YardTheme.line, lineWidth: 1))
    }

    private var metricsGrid: some View {
        let record = store.lastRecord
        let cells: [(String, String)] = [
            ("Vel. palo", record.map { "\(Int($0.clubMph.rounded())) mph" } ?? "—"),
            ("Vel. bola", record.map { "\(Int($0.ballMph.rounded())) mph" } ?? "—"),
            ("Ángulo", record.map { String(format: "%.1f°", $0.launch) } ?? "—"),
            ("Desvío", record.map { ShotQuality.sideText($0, unit: store.unit) } ?? "—"),
            ("Altura", record.map { Units.format($0.apex, unit: store.unit) } ?? "—"),
            ("Tiempo", record.map { String(format: "%.1f s", $0.time) } ?? "—")
        ]
        return VStack(spacing: 0) {
            Rectangle().fill(YardTheme.line).frame(height: 1)
            ForEach(0..<3, id: \.self) { row in
                HStack(spacing: 0) {
                    metricCell(cells[row * 2])
                    Rectangle().fill(YardTheme.line).frame(width: 1)
                    metricCell(cells[row * 2 + 1])
                }
                Rectangle().fill(YardTheme.line).frame(height: 1)
            }
        }
    }

    private func metricCell(_ cell: (String, String)) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(cell.0)
                .font(.system(size: 12, weight: .semibold))
                .tracking(0.4)
                .textCase(.uppercase)
                .foregroundStyle(YardTheme.muted)
            Text(cell.1)
                .font(.system(size: 22, weight: .bold))
                .monospacedDigit()
                .foregroundStyle(YardTheme.ink)
        }
        .padding(.vertical, 8)
        .padding(.horizontal, 8)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var cameraActions: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                Button("Cámara trasera") { startCamera(.back) }
                    .buttonStyle(YardButtonStyle(prominent: camera.isRunning && camera.facing == .back && camera.source == .camara))
                Button("Cámara frontal") { startCamera(.front) }
                    .buttonStyle(YardButtonStyle(prominent: camera.isRunning && camera.facing == .front && camera.source == .camara))
            }
            HStack(spacing: 8) {
                PhotosPicker(selection: $pickerItem, matching: .videos) {
                    Text("Subir video")
                        .font(.system(size: 16, weight: .semibold))
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .foregroundStyle(YardTheme.green)
                        .overlay(Rectangle().stroke(YardTheme.green, lineWidth: 1))
                }
                Button("Detener") {
                    camera.stop()
                    store.banner = camera.status
                }
                .buttonStyle(YardButtonStyle())
            }
            if !camera.status.isEmpty {
                Text(camera.status)
                    .font(.system(size: 13))
                    .foregroundStyle(YardTheme.muted)
            }
        }
    }

    private var measurementControls: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Medición")
                .font(.system(size: 22, weight: .semibold, design: .serif))
            labeledPicker("Palo", selection: Binding(
                get: { store.clubId },
                set: { store.setClub($0) }
            )) {
                ForEach(Catalog.clubs) { club in
                    Text(club.name).tag(club.id)
                }
            }
            labeledPicker("Modo", selection: Binding(
                get: { store.mode },
                set: { store.setMode($0) }
            )) {
                ForEach(TrackingMode.allCases) { mode in
                    Text(mode.label).tag(mode)
                }
            }
            labeledPicker("Unidades", selection: Binding(
                get: { store.unit },
                set: { store.setUnit($0) }
            )) {
                ForEach(DistanceUnit.allCases) { unit in
                    Text(unit.label).tag(unit)
                }
            }
            labeledPicker("Dónde pegas", selection: Binding(
                get: { store.environment },
                set: { store.setEnvironment($0) }
            )) {
                ForEach(HittingEnvironment.allCases) { env in
                    Text(env.label).tag(env)
                }
            }
            VStack(alignment: .leading, spacing: 4) {
                Text("Cámara a la bola (m)")
                    .font(.system(size: 13))
                    .foregroundStyle(YardTheme.muted)
                TextField("2", value: $store.cameraDistance, format: .number)
                    .keyboardType(.decimalPad)
                    .padding(10)
                    .background(YardTheme.paper2)
                    .overlay(Rectangle().stroke(YardTheme.line, lineWidth: 1))
                    .onChange(of: store.cameraDistance) { _, value in
                        store.cameraDistance = min(6, max(0.5, value))
                        store.persist()
                    }
            }
            VStack(alignment: .leading, spacing: 4) {
                HStack {
                    Text("Sensibilidad del movimiento")
                    Spacer()
                    Text("\(Int(store.sensitivity.rounded()))")
                        .fontWeight(.bold)
                        .monospacedDigit()
                }
                .font(.system(size: 13))
                .foregroundStyle(YardTheme.muted)
                Slider(value: $store.sensitivity, in: 10...60, step: 1)
                    .tint(YardTheme.green)
                    .onChange(of: store.sensitivity) { _, _ in store.persist() }
            }
            Text(store.environment.note)
                .font(.system(size: 13))
                .foregroundStyle(YardTheme.muted)
            Text("El dibujo se cambia en Campos. Aquí se dice cómo estás pegando. Las velocidades se quedan en millas por hora.")
                .font(.system(size: 13))
                .foregroundStyle(YardTheme.muted)
        }
    }

    private var trialBlock: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Golpe de prueba")
                .font(.system(size: 22, weight: .semibold, design: .serif))
            Text("Prueba / simulación. No usa la cámara. Sirve para ver el vuelo y los juegos con números que tú eliges. La bola sale del factor del palo.")
                .font(.system(size: 15))
                .foregroundStyle(YardTheme.ink)
            sliderRow("Velocidad del palo", value: $store.trialClubMph, range: 20...130, text: "\(Int(store.trialClubMph.rounded())) mph")
            sliderRow("Ángulo de salida", value: $store.trialLaunch, range: 2...50, text: "\(Int(store.trialLaunch.rounded()))°")
            sliderRow("Dirección", value: $store.trialDir, range: -15...15, text: dirText)
            Button("Golpear (prueba)") {
                camera.stop()
                store.fireTrialShot()
            }
            .buttonStyle(YardButtonStyle(prominent: true))
        }
        .padding(.top, 8)
        .onChange(of: store.trialClubMph) { _, _ in store.persist() }
        .onChange(of: store.trialLaunch) { _, _ in store.persist() }
        .onChange(of: store.trialDir) { _, _ in store.persist() }
    }

    private var sessionBlock: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Esta sesión")
                    .font(.system(size: 26, weight: .semibold, design: .serif))
                Spacer()
                Button("Borrar lista") { store.clearHistory() }
                    .buttonStyle(YardButtonStyle())
                    .frame(width: 140)
            }
            Text("Carry")
                .font(.system(size: 12, weight: .semibold))
                .tracking(0.8)
                .textCase(.uppercase)
                .foregroundStyle(YardTheme.muted)
            CarryChart(history: store.history, unit: store.unit)
                .frame(height: 88)
            if store.history.isEmpty {
                Text("Sin golpes todavía. El primero puede ser un golpe de prueba.")
                    .font(.system(size: 14))
                    .foregroundStyle(YardTheme.muted)
            } else {
                ForEach(store.history.prefix(30)) { row in
                    VStack(alignment: .leading, spacing: 4) {
                        HStack {
                            Text(row.playerName).fontWeight(.semibold)
                            Spacer()
                            Text(row.clubName).foregroundStyle(YardTheme.muted)
                        }
                        HStack {
                            Text("\(Int(row.clubMph.rounded())) / \(Int(row.ballMph.rounded())) mph")
                            Spacer()
                            Text(Units.format(row.carry, unit: store.unit))
                            Text(row.points.map(String.init) ?? "—")
                                .frame(width: 36, alignment: .trailing)
                        }
                        .font(.system(size: 14))
                        .monospacedDigit()
                        .foregroundStyle(YardTheme.muted)
                    }
                    .padding(.vertical, 8)
                    .overlay(alignment: .bottom) { Rectangle().fill(YardTheme.line).frame(height: 1) }
                }
            }
        }
        .padding(.top, 8)
    }

    private var headerLine: String {
        var text = "\(store.game.name) · \(store.course.name)"
        if let target = store.target {
            text += " · Bandera a \(Units.format(target.distanceMeters, unit: store.unit))"
        }
        return text
    }

    private var totalLine: String {
        guard let record = store.lastRecord else { return "Total —" }
        var text = "Total \(Units.format(record.total, unit: store.unit))"
        if let tempo = record.tempo {
            text += String(format: " · Ritmo %.1f:1", tempo)
        }
        return text
    }

    private var dirText: String {
        let dir = Int(store.trialDir.rounded())
        if dir == 0 { return "Recto" }
        return dir > 0 ? "\(dir)° der." : "\(abs(dir))° izq."
    }

    private func labeledPicker<Selection: Hashable, Content: View>(
        _ title: String,
        selection: Binding<Selection>,
        @ViewBuilder content: () -> Content
    ) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title)
                .font(.system(size: 13))
                .foregroundStyle(YardTheme.muted)
            Picker(title, selection: selection, content: content)
                .pickerStyle(.menu)
                .tint(YardTheme.green)
                .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                .padding(.horizontal, 10)
                .background(YardTheme.paper2)
                .overlay(Rectangle().stroke(YardTheme.line, lineWidth: 1))
        }
    }

    private func sliderRow(_ title: String, value: Binding<Double>, range: ClosedRange<Double>, text: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(title)
                Spacer()
                Text(text).fontWeight(.bold).monospacedDigit().foregroundStyle(YardTheme.ink)
            }
            .font(.system(size: 13))
            .foregroundStyle(YardTheme.muted)
            Slider(value: value, in: range, step: 1)
                .tint(YardTheme.green)
        }
    }

    private func startCamera(_ facing: CameraFacing) {
        bindCamera()
        camera.start(facing: facing)
        store.banner = "Abriendo la cámara…"
    }

    private func bindCamera() {
        camera.sensitivity = store.sensitivity
        camera.cameraDistance = store.cameraDistance
        camera.trackBall = store.mode == .ball && store.environment != .indoor
        camera.netMode = store.environment == .net
        camera.smash = store.club.smash
        camera.onDecision = { decision, source in
            switch decision {
            case .none:
                break
            case .discarded(let message):
                store.banner = message
            case .shot(let reading):
                store.register(
                    IncomingShot(
                        clubMph: reading.clubMph,
                        ballMph: reading.ballMph,
                        launch: reading.launch,
                        launchEstimated: reading.launchEstimated,
                        dir: nil,
                        tempo: reading.tempo,
                        source: source
                    )
                )
            }
        }
    }

    private func loadVideo(_ item: PhotosPickerItem) async {
        do {
            guard let movie = try await item.loadTransferable(type: VideoFile.self) else {
                store.banner = "Ese archivo no es un video."
                return
            }
            bindCamera()
            camera.analyzeVideo(url: movie.url)
            store.banner = "Analizando el video…"
        } catch {
            store.banner = "No se pudo abrir ese video."
        }
    }

    private func animateFlight() {
        guard store.lastFlight != nil else { return }
        animating = true
        flightProgress = 0
        let steps = 45
        Task { @MainActor in
            for i in 1...steps {
                try? await Task.sleep(nanoseconds: 40_000_000)
                flightProgress = Double(i) / Double(steps)
            }
            flightProgress = 1
            animating = false
            store.finishShotAnimation()
        }
    }
}

struct CarryChart: View {
    let history: [ShotRecord]
    let unit: DistanceUnit

    var body: some View {
        Canvas { context, size in
            let rows = Array(history.prefix(16).reversed())
            if rows.isEmpty {
                context.draw(
                    Text("Sin golpes todavía").font(.system(size: 14)).foregroundColor(YardTheme.muted),
                    at: CGPoint(x: 8, y: size.height / 2),
                    anchor: .leading
                )
                return
            }
            let values = rows.map { Units.length($0.carry, unit: unit) }
            let maxValue = max(values.max() ?? 1, 1)
            let pad: CGFloat = 8
            var path = Path()
            var last = CGPoint.zero
            for (index, value) in values.enumerated() {
                let x = values.count == 1 ? size.width / 2 : pad + CGFloat(index) * (size.width - pad * 2) / CGFloat(values.count - 1)
                let y = size.height - pad - CGFloat(value / maxValue) * (size.height - pad * 2)
                let point = CGPoint(x: x, y: y)
                if index == 0 { path.move(to: point) } else { path.addLine(to: point) }
                last = point
            }
            var baseline = Path()
            baseline.move(to: CGPoint(x: 8, y: size.height - pad))
            baseline.addLine(to: CGPoint(x: size.width - 8, y: size.height - pad))
            context.stroke(baseline, with: .color(YardTheme.line), lineWidth: 1)
            if values.count == 1 {
                var stem = Path()
                stem.move(to: CGPoint(x: last.x, y: size.height - pad))
                stem.addLine(to: last)
                context.stroke(stem, with: .color(YardTheme.green), lineWidth: 2)
            }
            context.stroke(path, with: .color(YardTheme.green), lineWidth: 2)
            context.fill(Path(ellipseIn: CGRect(x: last.x - 3.5, y: last.y - 3.5, width: 7, height: 7)), with: .color(YardTheme.flag))
        }
    }
}

struct VideoFile: Transferable {
    let url: URL

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(contentType: .movie) { file in
            SentTransferredFile(file.url)
        } importing: { received in
            let copy = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".mov")
            try FileManager.default.copyItem(at: received.file, to: copy)
            return VideoFile(url: copy)
        }
    }
}
