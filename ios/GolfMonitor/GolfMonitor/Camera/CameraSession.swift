@preconcurrency import AVFoundation
import CoreGraphics
import Foundation
import SwiftUI

struct CameraAnalysisConfig: Equatable, Sendable {
    var sensitivity: Int
    var cameraDistance: Double
    var trackBall: Bool
    var netMode: Bool
    var smash: Double
}

struct CameraFormatCandidate: Equatable, Sendable {
    let index: Int
    let width: Int
    let height: Int
    let minFps: Double
    let maxFps: Double
    let isVideoBinned: Bool
}

struct SelectedCameraFormat: Equatable, Sendable {
    let index: Int
    let targetFps: Int
    let width: Int
    let height: Int
}

enum CameraFormatSelector {
    /// Picks the highest frame-rate format up to 240 fps, favoring 720p–1080p for fast grayscale analysis.
    static func bestFormat(from candidates: [CameraFormatCandidate], preferredMaxFps: Double = 240) -> SelectedCameraFormat? {
        guard !candidates.isEmpty else { return nil }

        let ranked = candidates.compactMap { c -> (candidate: CameraFormatCandidate, fps: Int, score: Double)? in
            guard c.width >= 640, c.height >= 480, c.maxFps >= 24 else { return nil }
            let fpsTier: Int
            if c.maxFps >= 239 && preferredMaxFps >= 240 {
                fpsTier = 240
            } else if c.maxFps >= 119 && preferredMaxFps >= 120 {
                fpsTier = 120
            } else if c.maxFps >= 59 && preferredMaxFps >= 60 {
                fpsTier = 60
            } else {
                fpsTier = Int(min(preferredMaxFps, c.maxFps).rounded(.down))
            }

            // Favor 720p–1080p: plenty of detail for club/ball tracking without 4K bandwidth overhead.
            let resolutionScore: Double
            if c.width == 1280 && c.height == 720 {
                resolutionScore = 40
            } else if c.width == 1920 && c.height == 1080 {
                resolutionScore = 36
            } else if c.width <= 1920 && c.height <= 1080 {
                resolutionScore = 24
            } else {
                resolutionScore = 10
            }

            let binningBonus: Double = c.isVideoBinned ? 0 : 4
            let score = Double(fpsTier) * 10 + resolutionScore + binningBonus
            return (c, fpsTier, score)
        }

        guard let best = ranked.max(by: { $0.score < $1.score }) else {
            let fallback = candidates[0]
            return SelectedCameraFormat(
                index: fallback.index,
                targetFps: max(24, Int(fallback.maxFps.rounded(.down))),
                width: fallback.width,
                height: fallback.height
            )
        }

        return SelectedCameraFormat(
            index: best.candidate.index,
            targetFps: best.fps,
            width: best.candidate.width,
            height: best.candidate.height
        )
    }

    static func shutterLabel(for durationSeconds: Double, isCustom: Bool) -> String {
        guard isCustom, durationSeconds > 0 else { return "Auto" }
        let denom = Int((1.0 / durationSeconds).rounded())
        return "1/\(max(1, denom)) s"
    }
}

private enum WorkerEvent: Sendable {
    case telemetry(energy: Double)
    case shot(SwingReading)
    case discarded(String)
}

/// Runs all grayscale conversion, motion differencing, and swing detection on the video queue.
private final class SwingProcessingWorker: @unchecked Sendable {
    private var config: CameraAnalysisConfig
    private var previousGray: [UInt8]?
    private var frames: [MotionFrame] = []
    private var cooldownUntil: Double = 0
    private var lastTelemetryTime: Double = 0
    private let onEvent: @Sendable (WorkerEvent) -> Void

    init(config: CameraAnalysisConfig, onEvent: @escaping @Sendable (WorkerEvent) -> Void) {
        self.config = config
        self.onEvent = onEvent
    }

    func update(config: CameraAnalysisConfig) {
        self.config = config
    }

    func reset() {
        previousGray = nil
        frames.removeAll(keepingCapacity: true)
        cooldownUntil = 0
        lastTelemetryTime = 0
    }

    func process(pixelBuffer: CVPixelBuffer, timestamp: Double) {
        CVPixelBufferLockBaseAddress(pixelBuffer, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(pixelBuffer, .readOnly) }

        guard let baseAddress = CVPixelBufferGetBaseAddress(pixelBuffer) else { return }
        let width = CVPixelBufferGetWidth(pixelBuffer)
        let height = CVPixelBufferGetHeight(pixelBuffer)
        let bytesPerRow = CVPixelBufferGetBytesPerRow(pixelBuffer)
        let ptr = baseAddress.assumingMemoryBound(to: UInt8.self)

        let gray = SwingAnalyzer.grayscale(
            fromBGRA: ptr,
            sourceWidth: width,
            sourceHeight: height,
            bytesPerRow: bytesPerRow
        )

        guard let previous = previousGray else {
            previousGray = gray
            return
        }
        previousGray = gray

        let frame = SwingAnalyzer.motion(
            current: gray,
            previous: previous,
            threshold: config.sensitivity,
            time: timestamp
        )
        frames.append(frame)
        SwingAnalyzer.prune(&frames, now: timestamp)

        if timestamp - lastTelemetryTime >= 0.065 {
            lastTelemetryTime = timestamp
            onEvent(.telemetry(energy: frame.energy))
        }

        if timestamp < cooldownUntil { return }

        switch SwingAnalyzer.detect(
            frames: frames,
            now: timestamp,
            cameraDistanceMeters: config.cameraDistance,
            trackBall: config.trackBall,
            netMode: config.netMode,
            smash: config.smash
        ) {
        case .none:
            break
        case .discarded(let reason):
            cooldownUntil = timestamp + 1.6
            frames.removeAll(keepingCapacity: true)
            onEvent(.discarded(reason))
        case .shot(let reading):
            cooldownUntil = timestamp + 1.8
            frames.removeAll(keepingCapacity: true)
            onEvent(.shot(reading))
        }
    }
}

private enum VideoAnalysisOutcome: Sendable {
    case shot(SwingReading)
    case discarded(String)
    case noSwing
    case failed(String)
}

@MainActor
final class CameraSession: NSObject, ObservableObject {
    @Published var isRunning = false
    @Published var isAnalyzingVideo = false
    @Published var videoProgress: Double = 0
    @Published var videoStageText: String = ""
    @Published var facing: CameraFacing = .back
    @Published var fastShutterEnabled: Bool = true
    @Published var activeFps: Int = 0
    @Published var activeShutterText: String = "Auto"
    @Published var liveMotionEnergy: Double = 0
    @Published var cameraNote: String = "Sin cámara activa. Puedes grabar en vivo, subir un video o usar el golpe de prueba."

    let captureSession = AVCaptureSession()

    private let sessionQueue = DispatchQueue(label: "golfmonitor.camera.session", qos: .userInitiated)
    private let videoQueue = DispatchQueue(label: "golfmonitor.camera.video", qos: .userInitiated)

    private weak var store: SessionStore?
    private nonisolated let workerBox = WorkerBox()
    private var videoTask: Task<Void, Never>?

    func bind(store: SessionStore) {
        self.store = store
        self.facing = store.cameraFacing
        self.fastShutterEnabled = store.fastShutter
        syncConfig()
    }

    func syncConfig() {
        guard let store else { return }
        let config = currentConfig(from: store)
        if let worker = workerBox.current() {
            videoQueue.async {
                worker.update(config: config)
            }
        }
    }

    func toggle() {
        if isRunning {
            stop()
        } else {
            Task { await start() }
        }
    }

    func switchFacing() {
        let next: CameraFacing = facing == .back ? .front : .back
        facing = next
        store?.cameraFacing = next
        if isRunning {
            stop(silent: true)
            Task { await start() }
        }
    }

    func setFastShutter(_ enabled: Bool) {
        fastShutterEnabled = enabled
        store?.fastShutter = enabled
        guard isRunning else { return }
        let session = captureSession
        sessionQueue.async { [weak self] in
            guard let device = (session.inputs.first as? AVCaptureDeviceInput)?.device else { return }
            let shutterLabel = Self.applyExposure(to: device, fastShutter: enabled)
            Task { @MainActor [weak self] in
                self?.activeShutterText = shutterLabel
            }
        }
    }

    func start() async {
        guard !isAnalyzingVideo else { return }
        let auth = AVCaptureDevice.authorizationStatus(for: .video)
        if auth == .notDetermined {
            let granted = await AVCaptureDevice.requestAccess(for: .video)
            if !granted {
                cameraNote = "Permiso de cámara denegado. Puedes analizar un video de la fototeca o usar el golpe de prueba."
                store?.discardReading(cameraNote)
                return
            }
        } else if auth != .authorized {
            cameraNote = "Sin permiso de cámara. Actívalo en Ajustes o usa un video / golpe de prueba."
            store?.discardReading(cameraNote)
            return
        }

        let initialConfig = store.map { currentConfig(from: $0) }
            ?? CameraAnalysisConfig(sensitivity: 26, cameraDistance: 2.5, trackBall: true, netMode: false, smash: 1.33)

        let createdWorker = SwingProcessingWorker(config: initialConfig) { [weak self] event in
            Task { @MainActor [weak self] in
                self?.handle(event: event)
            }
        }
        workerBox.set(createdWorker)
        videoQueue.async {
            createdWorker.reset()
        }

        let targetPosition: AVCaptureDevice.Position = facing == .back ? .back : .front
        let wantFastShutter = fastShutterEnabled
        let session = captureSession

        let result: Result<(fps: Int, shutter: String), CameraStartError> = await withCheckedContinuation { continuation in
            sessionQueue.async { [weak self] in
                guard let self else {
                    continuation.resume(returning: .failure(.unavailable))
                    return
                }
                session.beginConfiguration()
                for input in session.inputs { session.removeInput(input) }
                for output in session.outputs { session.removeOutput(output) }

                guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: targetPosition)
                    ?? AVCaptureDevice.default(for: .video) else {
                    session.commitConfiguration()
                    continuation.resume(returning: .failure(.noDevice))
                    return
                }

                do {
                    let input = try AVCaptureDeviceInput(device: device)
                    if session.canAddInput(input) {
                        session.addInput(input)
                    } else {
                        session.commitConfiguration()
                        continuation.resume(returning: .failure(.cannotConfigure))
                        return
                    }
                } catch {
                    session.commitConfiguration()
                    continuation.resume(returning: .failure(.cannotConfigure))
                    return
                }

                let output = AVCaptureVideoDataOutput()
                output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
                output.alwaysDiscardsLateVideoFrames = true
                output.setSampleBufferDelegate(self, queue: self.videoQueue)
                if session.canAddOutput(output) {
                    session.addOutput(output)
                }

                if let conn = output.connection(with: .video), conn.isVideoRotationAngleSupported(90) {
                    conn.videoRotationAngle = 90
                }

                let configuredFps = Self.configureHighFrameRate(device: device)
                let shutterLabel = Self.applyExposure(to: device, fastShutter: wantFastShutter)

                session.commitConfiguration()
                session.startRunning()
                continuation.resume(returning: .success((configuredFps, shutterLabel)))
            }
        }

        switch result {
        case .success(let info):
            isRunning = true
            activeFps = info.fps
            activeShutterText = info.shutter
            liveMotionEnergy = 0
            cameraNote = "Cámara activa a \(info.fps) fps (\(info.shutter)). Alinea la bola en el recuadro inferior y haz tu swing."
        case .failure(let error):
            isRunning = false
            activeFps = 0
            activeShutterText = "Auto"
            cameraNote = error.message
            store?.discardReading(error.message)
        }
    }

    func stop(silent: Bool = false) {
        let session = captureSession
        let currentWorker = workerBox.current()
        workerBox.set(nil)
        sessionQueue.async {
            if session.isRunning { session.stopRunning() }
        }
        videoQueue.async {
            currentWorker?.reset()
        }
        isRunning = false
        liveMotionEnergy = 0
        activeFps = 0
        if !silent {
            cameraNote = "Cámara detenida."
        }
    }

    func cancelVideoAnalysis() {
        videoTask?.cancel()
        videoTask = nil
        isAnalyzingVideo = false
        videoProgress = 0
        videoStageText = ""
        cameraNote = "Análisis de video cancelado."
    }

    func analyzeVideo(at url: URL, cleanupTempFile: Bool = false) {
        guard let store else { return }
        if isRunning { stop(silent: true) }
        videoTask?.cancel()

        let config = currentConfig(from: store)
        isAnalyzingVideo = true
        videoProgress = 0
        videoStageText = "Cargando video…"
        cameraNote = "Preparando análisis del video seleccionado…"

        let reportProgress: @Sendable (Double, String) -> Void = { [weak self] progress, stage in
            Task { @MainActor [weak self] in
                guard let self, self.isAnalyzingVideo else { return }
                self.videoProgress = progress
                self.videoStageText = stage
            }
        }

        videoTask = Task { [weak self] in
            let outcome = await Task.detached(priority: .userInitiated) { () -> VideoAnalysisOutcome in
                defer {
                    if cleanupTempFile {
                        try? FileManager.default.removeItem(at: url)
                    }
                }
                return await Self.readVideo(
                    url: url,
                    config: config,
                    onProgress: reportProgress
                )
            }.value

            guard let self else { return }
            self.isAnalyzingVideo = false
            self.videoProgress = 0
            self.videoStageText = ""
            self.videoTask = nil

            if Task.isCancelled { return }

            switch outcome {
            case .shot(let reading):
                self.cameraNote = "Swing detectado en el video."
                self.record(reading, source: .video)
            case .discarded(let reason):
                self.cameraNote = reason
                self.store?.discardReading(reason)
            case .noSwing:
                let msg = "No se encontró un swing claro en el video. Graba de lado con el teléfono quieto y buena luz."
                self.cameraNote = msg
                self.store?.discardReading(msg)
            case .failed(let msg):
                self.cameraNote = msg
                self.store?.discardReading(msg)
            }
        }
    }

    private func handle(event: WorkerEvent) {
        switch event {
        case .telemetry(let energy):
            liveMotionEnergy = min(1, energy / 0.12)
        case .discarded(let reason):
            cameraNote = reason
            store?.discardReading(reason)
        case .shot(let reading):
            cameraNote = "Golpe leído con cámara (\(activeFps) fps)."
            record(reading, source: .camara)
        }
    }

    private func record(_ reading: SwingReading, source: ShotSource) {
        guard let store else { return }
        store.record(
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

    private func currentConfig(from store: SessionStore) -> CameraAnalysisConfig {
        CameraAnalysisConfig(
            sensitivity: store.sensitivity,
            cameraDistance: store.cameraDistance,
            trackBall: store.mode == .ball && store.environment != .indoor,
            netMode: store.environment == .net,
            smash: store.club.smash
        )
    }

    private nonisolated static func configureHighFrameRate(device: AVCaptureDevice) -> Int {
        let formats = device.formats
        let candidates: [CameraFormatCandidate] = formats.enumerated().compactMap { index, format in
            let dims = CMVideoFormatDescriptionGetDimensions(format.formatDescription)
            guard let maxRange = format.videoSupportedFrameRateRanges.max(by: { $0.maxFrameRate < $1.maxFrameRate }) else {
                return nil
            }
            return CameraFormatCandidate(
                index: index,
                width: Int(dims.width),
                height: Int(dims.height),
                minFps: maxRange.minFrameRate,
                maxFps: maxRange.maxFrameRate,
                isVideoBinned: format.isVideoBinned
            )
        }

        guard let selected = CameraFormatSelector.bestFormat(from: candidates),
              formats.indices.contains(selected.index) else {
            return 30
        }

        let targetFormat = formats[selected.index]
        do {
            try device.lockForConfiguration()
            defer { device.unlockForConfiguration() }
            device.activeFormat = targetFormat
            let fps = Double(selected.targetFps)
            let frameDuration = CMTime(value: 1, timescale: CMTimeScale(selected.targetFps))
            if let range = targetFormat.videoSupportedFrameRateRanges.first(where: { $0.minFrameRate <= fps && fps <= $0.maxFrameRate }) {
                let clamped = max(range.minFrameDuration, min(range.maxFrameDuration, frameDuration))
                device.activeVideoMinFrameDuration = clamped
                device.activeVideoMaxFrameDuration = clamped
            }
            if device.isFocusModeSupported(.continuousAutoFocus) {
                device.focusMode = .continuousAutoFocus
            }
            return selected.targetFps
        } catch {
            return 30
        }
    }

    private nonisolated static func applyExposure(to device: AVCaptureDevice, fastShutter: Bool) -> String {
        do {
            try device.lockForConfiguration()
            defer { device.unlockForConfiguration() }

            if fastShutter, device.isExposureModeSupported(.custom) {
                let format = device.activeFormat
                let desired = CMTime(value: 1, timescale: 1000)
                let minD = format.minExposureDuration
                let maxFast = min(format.maxExposureDuration, CMTime(value: 1, timescale: 500))
                if CMTimeCompare(minD, maxFast) <= 0 {
                    let clampedDuration = max(minD, min(maxFast, desired))
                    let minISO = format.minISO
                    let maxISO = format.maxISO
                    let targetISO = min(maxISO, max(minISO, min(1200, max(device.iso, minISO * 3))))
                    device.setExposureModeCustom(duration: clampedDuration, iso: targetISO)
                    return CameraFormatSelector.shutterLabel(for: CMTimeGetSeconds(clampedDuration), isCustom: true)
                }
            }

            if device.isExposureModeSupported(.continuousAutoExposure) {
                device.exposureMode = .continuousAutoExposure
            }
            return "Auto"
        } catch {
            return "Auto"
        }
    }

    private nonisolated static func readVideo(
        url: URL,
        config: CameraAnalysisConfig,
        onProgress: @escaping @Sendable (Double, String) -> Void
    ) async -> VideoAnalysisOutcome {
        let asset = AVURLAsset(url: url)
        let tracks: [AVAssetTrack]
        let duration: CMTime
        do {
            tracks = try await asset.loadTracks(withMediaType: .video)
            duration = try await asset.load(.duration)
        } catch {
            return .failed("No se pudo abrir el video. Verifica que esté descargado en el dispositivo.")
        }

        guard let track = tracks.first else {
            return .failed("El archivo seleccionado no contiene una pista de video.")
        }

        let totalSeconds = CMTimeGetSeconds(duration)
        guard totalSeconds.isFinite && totalSeconds > 0.1 else {
            return .failed("El video es demasiado corto para detectar un swing.")
        }

        let reader: AVAssetReader
        do {
            reader = try AVAssetReader(asset: asset)
        } catch {
            return .failed("No se pudo leer el formato de este video.")
        }

        let settings: [String: Any] = [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
        ]
        let output = AVAssetReaderTrackOutput(track: track, outputSettings: settings)
        output.alwaysCopiesSampleData = false
        guard reader.canAdd(output) else {
            return .failed("No se pudo decodificar la pista de video.")
        }
        reader.add(output)
        guard reader.startReading() else {
            return .failed("No se pudo iniciar la lectura del video.")
        }

        var previous: [UInt8]?
        var frames: [MotionFrame] = []
        var lastDiscardReason: String?
        var lastReportedPercent = -1

        while reader.status == .reading {
            if Task.isCancelled {
                reader.cancelReading()
                return .noSwing
            }
            guard let sample = output.copyNextSampleBuffer() else { break }
            guard let buffer = CMSampleBufferGetImageBuffer(sample) else { continue }

            let timestamp = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sample))
            guard timestamp.isFinite else { continue }

            let progress = min(1, max(0, timestamp / totalSeconds))
            let percent = Int((progress * 100).rounded())
            if percent >= lastReportedPercent + 4 {
                lastReportedPercent = percent
                onProgress(progress, "Analizando cuadros (\(percent)%)…")
            }

            CVPixelBufferLockBaseAddress(buffer, .readOnly)
            let gray: [UInt8]?
            if let base = CVPixelBufferGetBaseAddress(buffer) {
                let ptr = base.assumingMemoryBound(to: UInt8.self)
                gray = SwingAnalyzer.grayscale(
                    fromBGRA: ptr,
                    sourceWidth: CVPixelBufferGetWidth(buffer),
                    sourceHeight: CVPixelBufferGetHeight(buffer),
                    bytesPerRow: CVPixelBufferGetBytesPerRow(buffer)
                )
            } else {
                gray = nil
            }
            CVPixelBufferUnlockBaseAddress(buffer, .readOnly)

            guard let gray else { continue }
            if let prev = previous {
                let frame = SwingAnalyzer.motion(
                    current: gray,
                    previous: prev,
                    threshold: config.sensitivity,
                    time: timestamp
                )
                frames.append(frame)
                SwingAnalyzer.prune(&frames, now: timestamp)

                switch SwingAnalyzer.detect(
                    frames: frames,
                    now: timestamp,
                    cameraDistanceMeters: config.cameraDistance,
                    trackBall: config.trackBall,
                    netMode: config.netMode,
                    smash: config.smash
                ) {
                case .shot(let reading):
                    reader.cancelReading()
                    onProgress(1, "Swing detectado")
                    return .shot(reading)
                case .discarded(let reason):
                    lastDiscardReason = reason
                    frames.removeAll(keepingCapacity: true)
                case .none:
                    break
                }
            }
            previous = gray
        }

        if reader.status == .failed {
            return .failed("Ocurrió un error al decodificar el video.")
        }
        if let reason = lastDiscardReason {
            return .discarded(reason)
        }
        return .noSwing
    }
}

extension CameraSession: AVCaptureVideoDataOutputSampleBufferDelegate {
    nonisolated func captureOutput(
        _ output: AVCaptureOutput,
        didOutput sampleBuffer: CMSampleBuffer,
        from connection: AVCaptureConnection
    ) {
        guard let buffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        let timestamp = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sampleBuffer))
        guard timestamp.isFinite else { return }

        if let worker = workerBox.current() {
            worker.process(pixelBuffer: buffer, timestamp: timestamp)
        }
    }
}

private enum CameraStartError: Error, Sendable {
    case noDevice
    case cannotConfigure
    case unavailable

    var message: String {
        switch self {
        case .noDevice:
            return "No hay cámara disponible en este dispositivo. Puedes usar un video o el golpe de prueba."
        case .cannotConfigure:
            return "No se pudo iniciar la cámara. Prueba con un video o con el golpe de prueba."
        case .unavailable:
            return "Cámara no disponible."
        }
    }
}

/// Thread-safe holder for the active worker accessed from `videoQueue` without actor hopping.
private final class WorkerBox: @unchecked Sendable {
    private let lock = NSLock()
    private var worker: SwingProcessingWorker?

    func set(_ newWorker: SwingProcessingWorker?) {
        lock.lock()
        worker = newWorker
        lock.unlock()
    }

    func current() -> SwingProcessingWorker? {
        lock.lock()
        defer { lock.unlock() }
        return worker
    }
}
