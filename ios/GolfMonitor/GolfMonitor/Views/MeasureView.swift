import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

struct MeasureView: View {
    @EnvironmentObject var store: SessionStore
    @EnvironmentObject var camera: CameraSession

    @State private var pickedVideo: PhotosPickerItem?
    @State private var showCalibration = false
    @State private var showTrialControls = true

    var body: some View {
        ScrollView {
            VStack(spacing: 10) {
                stageSection
                if camera.isAnalyzingVideo {
                    videoProgressCard
                }
                readoutCard
                quickClubRail
                captureActionRow
                calibrationCard
                trialCard
            }
            .padding(.horizontal, 14)
            .padding(.top, 10)
            .padding(.bottom, 36)
        }
        .background(YardTheme.paper)
        .onChange(of: pickedVideo) { _, item in
            guard let item else { return }
            Task {
                do {
                    if let movie = try await item.loadTransferable(type: PickedMovie.self) {
                        camera.analyzeVideo(at: movie.url, cleanupTempFile: true)
                    } else {
                        store.discardReading("No se pudo leer el video seleccionado de la fototeca.")
                    }
                } catch {
                    store.discardReading("Error al importar el video: \(error.localizedDescription)")
                }
                pickedVideo = nil
            }
        }
        .onChange(of: store.sensitivity) { _, _ in camera.syncConfig() }
        .onChange(of: store.cameraDistance) { _, _ in camera.syncConfig() }
        .onChange(of: store.mode) { _, _ in camera.syncConfig() }
        .onChange(of: store.environment) { _, _ in camera.syncConfig() }
        .onChange(of: store.clubId) { _, _ in camera.syncConfig() }
    }

    // MARK: - Stage (Live Camera or 3-Mode Trajectory Canvas)

    private var stageSection: some View {
        ZStack {
            if camera.isRunning {
                CameraPreview(
                    session: camera.captureSession,
                    mirrored: camera.facing == .front
                )
                .frame(height: 224)
                .clipShape(RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous))
                .overlay {
                    CameraCalibrationOverlay(
                        fps: camera.activeFps,
                        shutterText: camera.activeShutterText,
                        distanceMeters: store.cameraDistance,
                        trackBall: store.mode == .ball && store.environment != .indoor,
                        motionEnergy: camera.liveMotionEnergy,
                        onSwitchCamera: { camera.switchFacing() },
                        onToggleShutter: { camera.setFastShutter(!camera.fastShutterEnabled) },
                        fastShutterEnabled: camera.fastShutterEnabled
                    )
                }
                .overlay(
                    RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous)
                        .stroke(YardTheme.green2, lineWidth: 1)
                )
            } else {
                FlightCanvas(
                    course: store.course,
                    unit: store.unit,
                    flight: store.lastFlight,
                    record: store.lastRecord,
                    history: store.history,
                    activeTarget: store.activeTarget,
                    gameId: store.gameId,
                    trigger: store.flightTrigger,
                    viewMode: $store.stageView,
                    onSelectViewMode: { store.setStageView($0) }
                )
            }
        }
    }

    // MARK: - Video Analysis Progress Banner

    private var videoProgressCard: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                HStack(spacing: 6) {
                    ProgressView()
                        .controlSize(.small)
                        .tint(YardTheme.green)
                    Text(camera.videoStageText.isEmpty ? "Analizando video…" : camera.videoStageText)
                        .font(.system(size: 13.5, weight: .semibold).monospacedDigit())
                        .foregroundStyle(YardTheme.ink)
                }
                Spacer()
                Button("Cancelar") {
                    camera.cancelVideoAnalysis()
                }
                .font(.system(size: 12.5, weight: .semibold))
                .foregroundStyle(YardTheme.flag)
            }

            ProgressView(value: camera.videoProgress, total: 1)
                .tint(YardTheme.green)
        }
        .padding(12)
        .yardCard(topRule: YardTheme.green)
    }

    // MARK: - Hero Yardage-Book Readout Card

    private var readoutCard: some View {
        let rec = store.lastRecord

        return VStack(alignment: .leading, spacing: 0) {
            // Card header + Hero Carry
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .center, spacing: 6) {
                    YardEyebrow(text: "Carry")
                    Spacer()
                    if let rec {
                        YardBadge(
                            text: rec.clubId,
                            tone: .neutral,
                            uppercase: false
                        )
                        YardBadge(
                            text: rec.source == .prueba ? "Prueba · Simulación" : rec.source.badge,
                            tone: rec.source == .prueba ? .gold : .green
                        )
                    } else {
                        YardBadge(text: store.game.name, tone: .neutral)
                    }
                }

                HStack(alignment: .lastTextBaseline) {
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        if let rec {
                            Text(Units.carryText(rec.carry, unit: store.unit))
                                .font(YardTheme.carryHero)
                                .foregroundStyle(YardTheme.green)
                                .contentTransition(.numericText())
                                .animation(.easeOut(duration: 0.2), value: rec.id)
                        } else {
                            Text("--")
                                .font(.system(size: 54, weight: .semibold, design: .serif).monospacedDigit())
                                .foregroundStyle(YardTheme.muted.opacity(0.55))
                        }
                        Text(store.unit.short)
                            .font(.system(size: 18, weight: .semibold, design: .serif))
                            .foregroundStyle(YardTheme.muted)
                    }

                    Spacer()

                    VStack(alignment: .trailing, spacing: 4) {
                        HStack(spacing: 5) {
                            Text("TOTAL")
                                .font(.system(size: 10, weight: .semibold))
                                .tracking(0.8)
                                .foregroundStyle(YardTheme.muted)
                            Text(rec.map { Units.format($0.total, unit: store.unit) } ?? "—")
                                .font(.system(size: 17, weight: .bold).monospacedDigit())
                                .foregroundStyle(YardTheme.ink)
                        }

                        if let pts = rec?.points {
                            HStack(spacing: 4) {
                                Image(systemName: "flag.checkered")
                                    .font(.system(size: 10, weight: .semibold))
                                Text("+\(pts) pts")
                                    .font(.system(size: 12.5, weight: .bold).monospacedDigit())
                            }
                            .foregroundStyle(pts > 0 ? YardTheme.green : YardTheme.muted)
                        } else if let tempo = rec?.tempo {
                            HStack(spacing: 4) {
                                Text("RITMO")
                                    .font(.system(size: 10, weight: .semibold))
                                    .tracking(0.8)
                                    .foregroundStyle(YardTheme.muted)
                                Text(String(format: "%.1f:1", tempo))
                                    .font(.system(size: 13, weight: .semibold).monospacedDigit())
                                    .foregroundStyle(YardTheme.ink)
                            }
                        } else if store.players.count > 1 {
                            Text("Turno: \(store.currentPlayer.name)")
                                .font(.system(size: 12, weight: .medium))
                                .foregroundStyle(YardTheme.gold)
                        }
                    }
                }
            }
            .padding(.horizontal, 14)
            .padding(.top, 10)
            .padding(.bottom, 8)

            Divider().overlay(YardTheme.line)

            // 2x3 Technical Metrics Grid
            VStack(spacing: 0) {
                HStack(spacing: 0) {
                    metricCell(
                        label: "Palo",
                        value: rec.map { "\(Int($0.clubMph.rounded())) mph" } ?? "—",
                        estimated: false
                    )
                    cellDivider
                    metricCell(
                        label: "Bola",
                        value: rec.map { "\(Int($0.ballMph.rounded())) mph" } ?? "—",
                        estimated: rec?.ballEstimated ?? false
                    )
                    cellDivider
                    metricCell(
                        label: "Salida",
                        value: rec.map { String(format: "%.0f°", $0.launch) } ?? "—",
                        estimated: rec?.launchEstimated ?? false
                    )
                }

                Divider().overlay(YardTheme.line)

                HStack(spacing: 0) {
                    metricCell(
                        label: "Altura",
                        value: rec.map { Units.format($0.apex, unit: store.unit) } ?? "—",
                        estimated: false
                    )
                    cellDivider
                    metricCell(
                        label: "Tiempo",
                        value: rec.map { String(format: "%.1f s", $0.time) } ?? "—",
                        estimated: false
                    )
                    cellDivider
                    metricCell(
                        label: "Desvío",
                        value: rec.map { ShotQuality.sideText($0, unit: store.unit) } ?? "—",
                        estimated: false
                    )
                }
            }

            Divider().overlay(YardTheme.line)

            // Status & measurement integrity footer
            VStack(alignment: .leading, spacing: 4) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Image(systemName: store.statusIsWarning ? "exclamationmark.triangle.fill" : "checkmark.circle")
                        .font(.system(size: 11.5, weight: .semibold))
                        .foregroundStyle(store.statusIsWarning ? YardTheme.flag : YardTheme.green)
                    Text(store.statusMessage)
                        .font(.system(size: 12.5, weight: .medium))
                        .foregroundStyle(store.statusIsWarning ? YardTheme.flag : YardTheme.ink)
                        .fixedSize(horizontal: false, vertical: true)
                }

                if let rec {
                    Text(ShotQuality.text(for: rec))
                        .font(.system(size: 11))
                        .foregroundStyle(YardTheme.muted)
                        .lineSpacing(1)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 14)
            .padding(.vertical, 7)
            .background(store.statusIsWarning ? YardTheme.flagSoft : YardTheme.paper3.opacity(0.65))
        }
        .yardCard(topRule: store.statusIsWarning ? YardTheme.flag : YardTheme.green)
    }

    private var cellDivider: some View {
        Rectangle()
            .fill(YardTheme.line)
            .frame(width: 1)
    }

    private func metricCell(label: String, value: String, estimated: Bool) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack(spacing: 4) {
                Text(label.uppercased())
                    .font(.system(size: 9.5, weight: .semibold))
                    .tracking(0.8)
                    .foregroundStyle(YardTheme.muted)
                if estimated {
                    Text("est.")
                        .font(.system(size: 9, weight: .semibold))
                        .foregroundStyle(YardTheme.gold)
                }
            }
            Text(value)
                .font(.system(size: 16, weight: .semibold).monospacedDigit())
                .foregroundStyle(YardTheme.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.82)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
    }

    // MARK: - Quick One-Handed Club Selector Rail

    private var quickClubRail: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                YardEyebrow(text: "Palo activo")
                Spacer()
                Text("\(store.club.name) · \(store.club.loftText)")
                    .font(.system(size: 12, weight: .semibold).monospacedDigit())
                    .foregroundStyle(YardTheme.ink)
            }
            .padding(.horizontal, 2)

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(Catalog.clubs) { club in
                        let selected = club.id == store.clubId
                        Button {
                            store.selectClub(club.id)
                        } label: {
                            VStack(spacing: 2) {
                                Text(club.id)
                                    .font(.system(size: 14, weight: .bold).monospacedDigit())
                                Text(club.loftText)
                                    .font(.system(size: 10, weight: .medium).monospacedDigit())
                                    .opacity(selected ? 0.84 : 0.72)
                            }
                            .frame(minWidth: 48, minHeight: 44)
                            .padding(.horizontal, 6)
                            .foregroundStyle(selected ? YardTheme.paper2 : YardTheme.ink)
                            .background(selected ? YardTheme.green : YardTheme.paper2)
                            .clipShape(RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous)
                                    .stroke(selected ? YardTheme.green : YardTheme.line, lineWidth: 1)
                            )
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("\(club.name), loft \(club.loftText)")
                    }
                }
            }
        }
    }

    // MARK: - Camera & Video Capture Actions

    private var captureActionRow: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                Button {
                    Haptics.lightTap()
                    camera.toggle()
                } label: {
                    Label(
                        camera.isRunning ? "Detener cámara" : "Usar cámara",
                        systemImage: camera.isRunning ? "stop.circle.fill" : "camera.fill"
                    )
                }
                .buttonStyle(YardButtonStyle(prominent: !camera.isRunning))
                .disabled(camera.isAnalyzingVideo)

                PhotosPicker(selection: $pickedVideo, matching: .videos) {
                    Label("Subir video", systemImage: "film")
                        .font(.system(size: 15, weight: .semibold))
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .padding(.horizontal, 12)
                        .foregroundStyle(YardTheme.green)
                        .background(YardTheme.paper2)
                        .clipShape(RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous)
                                .stroke(YardTheme.green, lineWidth: 1)
                        )
                }
                .disabled(camera.isAnalyzingVideo)
            }

            if camera.isRunning {
                Text(camera.cameraNote)
                    .font(.system(size: 12))
                    .foregroundStyle(YardTheme.muted)
                    .padding(.horizontal, 2)
            }
        }
    }

    // MARK: - Collapsible Calibration & Environment Card

    private var calibrationCard: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button {
                Haptics.selection()
                withAnimation(.easeInOut(duration: 0.2)) {
                    showCalibration.toggle()
                }
            } label: {
                HStack(spacing: 8) {
                    Image(systemName: "slider.horizontal.3")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(YardTheme.green)
                    VStack(alignment: .leading, spacing: 2) {
                        YardEyebrow(text: "Calibración y entorno")
                        Text("\(store.environment.shortLabel) · \(store.mode.label) · \(String(format: "%.1f m", store.cameraDistance)) · \(camera.fastShutterEnabled ? "1/1000 s" : "Auto")")
                            .font(.system(size: 12.5, weight: .medium).monospacedDigit())
                            .foregroundStyle(YardTheme.ink)
                            .lineLimit(1)
                    }
                    Spacer()
                    Image(systemName: showCalibration ? "chevron.up" : "chevron.down")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(YardTheme.muted)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 11)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            if showCalibration {
                Divider().overlay(YardTheme.line)

                VStack(alignment: .leading, spacing: 12) {
                    VStack(alignment: .leading, spacing: 5) {
                        YardEyebrow(text: "Lugar")
                        Picker("Lugar", selection: Binding(
                            get: { store.environment },
                            set: { store.setEnvironment($0) }
                        )) {
                            ForEach(HittingEnvironment.allCases) { env in
                                Text(env.shortLabel).tag(env)
                            }
                        }
                        .pickerStyle(.segmented)
                        Text(store.environment.note)
                            .font(.system(size: 12))
                            .foregroundStyle(YardTheme.muted)
                    }

                    VStack(alignment: .leading, spacing: 5) {
                        YardEyebrow(text: "Modo de lectura")
                        Picker("Modo", selection: Binding(
                            get: { store.mode },
                            set: { store.setMode($0) }
                        )) {
                            ForEach(TrackingMode.allCases) { mode in
                                Text(mode.label).tag(mode)
                            }
                        }
                        .pickerStyle(.segmented)
                        .disabled(store.modeLockedToNoBall)
                    }

                    HStack(spacing: 10) {
                        VStack(alignment: .leading, spacing: 5) {
                            YardEyebrow(text: "Lente")
                            Picker("Cámara", selection: Binding(
                                get: { camera.facing },
                                set: { newVal in
                                    if newVal != camera.facing { camera.switchFacing() }
                                }
                            )) {
                                ForEach(CameraFacing.allCases) { f in
                                    Text(f.label).tag(f)
                                }
                            }
                            .pickerStyle(.segmented)
                        }
                        .frame(maxWidth: .infinity)

                        VStack(alignment: .leading, spacing: 5) {
                            YardEyebrow(text: "Obturador")
                            Toggle(isOn: Binding(
                                get: { camera.fastShutterEnabled },
                                set: { camera.setFastShutter($0) }
                            )) {
                                Text("Rápido")
                                    .font(.system(size: 13, weight: .medium))
                                    .foregroundStyle(YardTheme.ink)
                            }
                            .tint(YardTheme.green)
                        }
                        .frame(width: 118)
                    }

                    sliderRow(
                        title: "Distancia cámara–bola",
                        valueText: String(format: "%.1f m", store.cameraDistance),
                        value: $store.cameraDistance,
                        range: 0.5...6.0,
                        step: 0.1
                    )

                    sliderRow(
                        title: "Sensibilidad de movimiento",
                        valueText: "\(store.sensitivity)",
                        value: Binding(
                            get: { Double(store.sensitivity) },
                            set: { store.sensitivity = Int($0.rounded()) }
                        ),
                        range: 10...60,
                        step: 1
                    )
                }
                .padding(14)
            }
        }
        .yardCard()
    }

    // MARK: - Trial / Simulation Card (Explicitly Badged)

    private var trialCard: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button {
                Haptics.selection()
                withAnimation(.easeInOut(duration: 0.2)) {
                    showTrialControls.toggle()
                }
            } label: {
                HStack(spacing: 8) {
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: 6) {
                            YardEyebrow(text: "Golpe de prueba")
                            YardBadge(text: "Simulación", tone: .gold)
                        }
                        Text("\(Int(store.trialClubMph.rounded())) mph · \(Int(store.trialLaunch.rounded()))° · \(directionText(store.trialDir))")
                            .font(.system(size: 12.5, weight: .medium).monospacedDigit())
                            .foregroundStyle(YardTheme.ink)
                    }
                    Spacer()
                    Image(systemName: showTrialControls ? "chevron.up" : "chevron.down")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(YardTheme.muted)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 11)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            if showTrialControls {
                Divider().overlay(YardTheme.line)

                VStack(alignment: .leading, spacing: 11) {
                    Text("Simulación manual para probar física, vistas y juegos sin cámara. No sustituye una lectura real.")
                        .font(.system(size: 12))
                        .foregroundStyle(YardTheme.muted)

                    sliderRow(
                        title: "Velocidad del palo",
                        valueText: "\(Int(store.trialClubMph.rounded())) mph",
                        value: $store.trialClubMph,
                        range: 35...130,
                        step: 1
                    )

                    sliderRow(
                        title: "Ángulo de salida",
                        valueText: "\(Int(store.trialLaunch.rounded()))°",
                        value: $store.trialLaunch,
                        range: 4...45,
                        step: 1
                    )

                    sliderRow(
                        title: "Dirección inicial",
                        valueText: directionText(store.trialDir),
                        value: $store.trialDir,
                        range: -15...15,
                        step: 1
                    )

                    Button {
                        store.runTrialShot()
                    } label: {
                        Label("Registrar golpe de prueba", systemImage: "figure.golf")
                    }
                    .buttonStyle(YardButtonStyle(prominent: true))
                }
                .padding(14)
            }
        }
        .yardCard(topRule: YardTheme.gold)
    }

    private func sliderRow(
        title: String,
        valueText: String,
        value: Binding<Double>,
        range: ClosedRange<Double>,
        step: Double
    ) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(title)
                    .font(.system(size: 12.5, weight: .medium))
                    .foregroundStyle(YardTheme.muted)
                Spacer()
                Text(valueText)
                    .font(.system(size: 13.5, weight: .semibold).monospacedDigit())
                    .foregroundStyle(YardTheme.ink)
            }
            Slider(value: value, in: range, step: step)
                .tint(YardTheme.green)
        }
    }

    private func directionText(_ deg: Double) -> String {
        let rounded = Int(deg.rounded())
        if rounded == 0 { return "Recto" }
        return rounded > 0 ? "\(rounded)° der." : "\(abs(rounded))° izq."
    }
}

struct PickedMovie: Transferable {
    let url: URL

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(contentType: .movie) { movie in
            SentTransferredFile(movie.url)
        } importing: { received in
            let ext = received.file.pathExtension.isEmpty ? "mov" : received.file.pathExtension
            let dest = FileManager.default.temporaryDirectory
                .appendingPathComponent("golf-video-\(UUID().uuidString).\(ext)")
            if FileManager.default.fileExists(atPath: dest.path) {
                try FileManager.default.removeItem(at: dest)
            }
            try FileManager.default.copyItem(at: received.file, to: dest)
            return Self(url: dest)
        }
    }
}
