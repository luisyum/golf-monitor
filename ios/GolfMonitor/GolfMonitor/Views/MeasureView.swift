import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

struct MeasureView: View {
    @EnvironmentObject var store: SessionStore
    @EnvironmentObject var camera: CameraSession

    @State private var pickedVideo: PhotosPickerItem?
    @State private var showCalibration = false
    @State private var showTrialControls = true

    private var t: L10n { store.l10n }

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
                        store.discardReading(t.videoImportReadFailed)
                    }
                } catch {
                    store.discardReading(t.videoImportError(error.localizedDescription))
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
                        l10n: t,
                        onSwitchCamera: { camera.switchFacing() },
                        onToggleShutter: { camera.setFastShutter(!camera.fastShutterEnabled) },
                        fastShutterEnabled: camera.fastShutterEnabled
                    )
                }
                .overlay(
                    RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous)
                        .stroke(YardTheme.stageBorder, lineWidth: 1)
                )
            } else {
                FlightCanvas(
                    course: store.course,
                    unit: store.unit,
                    l10n: t,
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
                    Text(camera.videoStageText.isEmpty ? t.analyzingVideoDefault : camera.videoStageText)
                        .font(.system(size: 13.5, weight: .semibold).monospacedDigit())
                        .foregroundStyle(YardTheme.ink)
                }
                Spacer()
                Button(t.cancel) {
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
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .center, spacing: 6) {
                    YardEyebrow(text: t.carryLabel)
                    Spacer()
                    if let rec {
                        YardBadge(
                            text: rec.clubId,
                            tone: .neutral,
                            uppercase: false
                        )
                        YardBadge(
                            text: t.sourceBadge(rec.source, expandedTrial: true),
                            tone: rec.source == .prueba ? .gold : .green
                        )
                    } else {
                        YardBadge(text: t.gameName(store.game), tone: .neutral)
                    }
                }

                HStack(alignment: .lastTextBaseline) {
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        if let rec {
                            Text(Units.carryText(rec.carry, unit: store.unit))
                                .font(YardTheme.carryHero)
                                .foregroundStyle(YardTheme.heroNumber)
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
                            Text(t.totalLabel.uppercased())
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
                                Text(t.tempoLabel.uppercased())
                                    .font(.system(size: 10, weight: .semibold))
                                    .tracking(0.8)
                                    .foregroundStyle(YardTheme.muted)
                                Text(String(format: "%.1f:1", tempo))
                                    .font(.system(size: 13, weight: .semibold).monospacedDigit())
                                    .foregroundStyle(YardTheme.ink)
                            }
                        } else if store.players.count > 1 {
                            Text(t.turnPrefix(store.currentPlayer.name))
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

            VStack(spacing: 0) {
                HStack(spacing: 0) {
                    metricCell(
                        label: t.clubSpeedLabel,
                        value: rec.map { "\(Int($0.clubMph.rounded())) mph" } ?? "—",
                        estimated: false
                    )
                    cellDivider
                    metricCell(
                        label: t.ballSpeedLabel,
                        value: rec.map { "\(Int($0.ballMph.rounded())) mph" } ?? "—",
                        estimated: rec?.ballEstimated ?? false
                    )
                    cellDivider
                    metricCell(
                        label: t.launchLabel,
                        value: rec.map { String(format: "%.0f°", $0.launch) } ?? "—",
                        estimated: rec?.launchEstimated ?? false
                    )
                }

                Divider().overlay(YardTheme.line)

                HStack(spacing: 0) {
                    metricCell(
                        label: t.apexLabel,
                        value: rec.map { Units.format($0.apex, unit: store.unit) } ?? "—",
                        estimated: false
                    )
                    cellDivider
                    metricCell(
                        label: t.flightTimeLabel,
                        value: rec.map { String(format: "%.1f s", $0.time) } ?? "—",
                        estimated: false
                    )
                    cellDivider
                    metricCell(
                        label: t.offlineLabel,
                        value: rec.map { ShotQuality.sideText($0, unit: store.unit, lang: store.resolvedLanguage) } ?? "—",
                        estimated: false
                    )
                }
            }

            Divider().overlay(YardTheme.line)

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
                    Text(ShotQuality.text(for: rec, lang: store.resolvedLanguage))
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
                    Text(t.estimatedTag)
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
                YardEyebrow(text: t.activeClubTitle)
                Spacer()
                Text("\(t.clubName(store.club)) · \(store.club.loftText)")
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
                                    .opacity(selected ? 0.86 : 0.75)
                            }
                            .frame(minWidth: 48, minHeight: 44)
                            .padding(.horizontal, 6)
                            .foregroundStyle(selected ? YardTheme.onAction : YardTheme.ink)
                            .background(selected ? YardTheme.actionBg : YardTheme.paper2)
                            .clipShape(RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous)
                                    .stroke(selected ? YardTheme.actionBg : YardTheme.line, lineWidth: 1)
                            )
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("\(t.clubName(club)), loft \(club.loftText)")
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
                        camera.isRunning ? t.stopCamera : t.useCamera,
                        systemImage: camera.isRunning ? "stop.circle.fill" : "camera.fill"
                    )
                }
                .buttonStyle(YardButtonStyle(prominent: !camera.isRunning))
                .disabled(camera.isAnalyzingVideo)

                PhotosPicker(selection: $pickedVideo, matching: .videos) {
                    Label(t.importVideo, systemImage: "film")
                        .font(.system(size: 15, weight: .semibold))
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .padding(.horizontal, 12)
                        .foregroundStyle(YardTheme.green)
                        .background(YardTheme.paper2)
                        .clipShape(RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous)
                                .stroke(YardTheme.green.opacity(0.75), lineWidth: 1)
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

    // MARK: - Collapsible Calibration & Setup Card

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
                        YardEyebrow(text: t.calibrationTitle)
                        Text("\(t.envShortLabel(store.environment)) · \(t.trackingModeLabel(store.mode)) · \(String(format: "%.1f m", store.cameraDistance)) · \(t.appearanceLabel(store.appearance))")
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
                        YardEyebrow(text: t.appearanceTitle)
                        Picker(t.appearanceTitle, selection: Binding(
                            get: { store.appearance },
                            set: { store.setAppearance($0) }
                        )) {
                            ForEach(AppAppearance.allCases) { option in
                                Text(t.appearanceLabel(option)).tag(option)
                            }
                        }
                        .pickerStyle(.segmented)
                    }

                    VStack(alignment: .leading, spacing: 5) {
                        YardEyebrow(text: t.languageTitle)
                        Picker(t.languageTitle, selection: Binding(
                            get: { store.language },
                            set: { store.setLanguage($0) }
                        )) {
                            ForEach(AppLanguage.allCases) { option in
                                Text(option.label(in: store.resolvedLanguage)).tag(option)
                            }
                        }
                        .pickerStyle(.segmented)
                    }

                    Divider().overlay(YardTheme.line)

                    VStack(alignment: .leading, spacing: 5) {
                        YardEyebrow(text: t.environmentTitle)
                        Picker(t.environmentTitle, selection: Binding(
                            get: { store.environment },
                            set: { store.setEnvironment($0) }
                        )) {
                            ForEach(HittingEnvironment.allCases) { env in
                                Text(t.envShortLabel(env)).tag(env)
                            }
                        }
                        .pickerStyle(.segmented)
                        Text(t.envNote(store.environment))
                            .font(.system(size: 12))
                            .foregroundStyle(YardTheme.muted)
                    }

                    VStack(alignment: .leading, spacing: 5) {
                        YardEyebrow(text: t.trackingModeTitle)
                        Picker(t.trackingModeTitle, selection: Binding(
                            get: { store.mode },
                            set: { store.setMode($0) }
                        )) {
                            ForEach(TrackingMode.allCases) { mode in
                                Text(t.trackingModeLabel(mode)).tag(mode)
                            }
                        }
                        .pickerStyle(.segmented)
                        .disabled(store.modeLockedToNoBall)
                    }

                    HStack(spacing: 10) {
                        VStack(alignment: .leading, spacing: 5) {
                            YardEyebrow(text: t.lensTitle)
                            Picker(t.lensTitle, selection: Binding(
                                get: { camera.facing },
                                set: { newVal in
                                    if newVal != camera.facing { camera.switchFacing() }
                                }
                            )) {
                                ForEach(CameraFacing.allCases) { f in
                                    Text(t.cameraFacingLabel(f)).tag(f)
                                }
                            }
                            .pickerStyle(.segmented)
                        }
                        .frame(maxWidth: .infinity)

                        VStack(alignment: .leading, spacing: 5) {
                            YardEyebrow(text: t.shutterTitle)
                            Toggle(isOn: Binding(
                                get: { camera.fastShutterEnabled },
                                set: { camera.setFastShutter($0) }
                            )) {
                                Text(t.fastShutterLabel)
                                    .font(.system(size: 13, weight: .medium))
                                    .foregroundStyle(YardTheme.ink)
                            }
                            .tint(YardTheme.green)
                        }
                        .frame(width: 118)
                    }

                    sliderRow(
                        title: t.distanceSliderTitle,
                        valueText: String(format: "%.1f m", store.cameraDistance),
                        value: $store.cameraDistance,
                        range: 0.5...6.0,
                        step: 0.1
                    )

                    sliderRow(
                        title: t.sensitivitySliderTitle,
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

    // MARK: - Trial / Simulation Card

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
                            YardEyebrow(text: t.trialCardTitle)
                            YardBadge(text: t.simulationBadge, tone: .gold)
                        }
                        Text("\(Int(store.trialClubMph.rounded())) mph · \(Int(store.trialLaunch.rounded()))° · \(t.directionText(store.trialDir))")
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
                    Text(t.trialCardNote)
                        .font(.system(size: 12))
                        .foregroundStyle(YardTheme.muted)

                    sliderRow(
                        title: t.trialClubSpeed,
                        valueText: "\(Int(store.trialClubMph.rounded())) mph",
                        value: $store.trialClubMph,
                        range: 35...130,
                        step: 1
                    )

                    sliderRow(
                        title: t.trialLaunchAngle,
                        valueText: "\(Int(store.trialLaunch.rounded()))°",
                        value: $store.trialLaunch,
                        range: 4...45,
                        step: 1
                    )

                    sliderRow(
                        title: t.trialDirection,
                        valueText: t.directionText(store.trialDir),
                        value: $store.trialDir,
                        range: -15...15,
                        step: 1
                    )

                    Button {
                        store.runTrialShot()
                    } label: {
                        Label(t.hitTrialShot, systemImage: "figure.golf")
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
