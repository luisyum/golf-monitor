import AVFoundation
import UIKit

enum CameraFacing {
    case back
    case front
}

final class CameraSession: NSObject, ObservableObject {
    @Published var isRunning = false
    @Published var facing: CameraFacing = .back
    @Published var status: String = ""
    @Published var overlayEnergy: Double = 0
    @Published var overlayPoint: CGPoint?
    @Published var permissionDenied = false

    let session = AVCaptureSession()

    var onDecision: ((SwingDecision, ShotSource) -> Void)?
    var sensitivity: Double = 28
    var cameraDistance: Double = 2
    var trackBall = true
    var netMode = false
    var smash = 1.33
    var source: ShotSource = .camara

    private let sessionQueue = DispatchQueue(label: "golfmonitor.camera")
    private let videoOutput = AVCaptureVideoDataOutput()
    private var currentInput: AVCaptureDeviceInput?
    private var previousGray: [UInt8]?
    private var frames: [MotionFrame] = []
    private var cooldownUntil: Double = 0
    private var analyzing = false
    private var videoCancelled = false

    func start(facing: CameraFacing) {
        self.facing = facing
        source = .camara
        permissionDenied = false
        videoCancelled = true
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized:
            configureAndStart(facing: facing)
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
                DispatchQueue.main.async {
                    guard let self else { return }
                    if granted {
                        self.configureAndStart(facing: facing)
                    } else {
                        self.permissionDenied = true
                        self.status = "Permiso de cámara denegado. Puedes subir un video o usar el golpe de prueba."
                    }
                }
            }
        default:
            permissionDenied = true
            status = "Permiso de cámara denegado. Puedes subir un video o usar el golpe de prueba."
        }
    }

    func stop() {
        analyzing = false
        videoCancelled = true
        sessionQueue.async { [session] in
            session.stopRunning()
        }
        isRunning = false
        previousGray = nil
        frames = []
        overlayEnergy = 0
        overlayPoint = nil
        status = "Cámara y video detenidos."
    }

    func analyzeVideo(url: URL) {
        stop()
        source = .video
        status = "Analizando el video…"
        analyzing = true
        videoCancelled = false
        previousGray = nil
        frames = []
        cooldownUntil = 0
        isRunning = true
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            self?.readVideo(url: url)
        }
    }

    private func configureAndStart(facing: CameraFacing) {
        sessionQueue.async { [weak self] in
            guard let self else { return }
            self.session.beginConfiguration()
            self.session.sessionPreset = .hd1280x720
            if let current = self.currentInput {
                self.session.removeInput(current)
                self.currentInput = nil
            }
            let position: AVCaptureDevice.Position = facing == .front ? .front : .back
            guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position)
                    ?? AVCaptureDevice.default(for: .video) else {
                self.session.commitConfiguration()
                DispatchQueue.main.async {
                    self.status = "No hay una cámara usable. En el simulador usa el golpe de prueba, marcado como prueba."
                    self.isRunning = false
                }
                return
            }
            do {
                try device.lockForConfiguration()
                if device.activeFormat.videoSupportedFrameRateRanges.contains(where: { $0.maxFrameRate >= 60 }) {
                    device.activeVideoMinFrameDuration = CMTime(value: 1, timescale: 60)
                    device.activeVideoMaxFrameDuration = CMTime(value: 1, timescale: 60)
                }
                device.unlockForConfiguration()
                let input = try AVCaptureDeviceInput(device: device)
                if self.session.canAddInput(input) {
                    self.session.addInput(input)
                    self.currentInput = input
                }
                if self.session.outputs.isEmpty {
                    self.videoOutput.alwaysDiscardsLateVideoFrames = true
                    self.videoOutput.videoSettings = [
                        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
                    ]
                    self.videoOutput.setSampleBufferDelegate(self, queue: DispatchQueue(label: "golfmonitor.frames"))
                    if self.session.canAddOutput(self.videoOutput) {
                        self.session.addOutput(self.videoOutput)
                    }
                }
                if let connection = self.videoOutput.connection(with: .video) {
                    if connection.isVideoRotationAngleSupported(90) {
                        connection.videoRotationAngle = 90
                    }
                    if connection.isVideoMirroringSupported {
                        connection.isVideoMirrored = facing == .front
                    }
                }
                self.session.commitConfiguration()
                self.session.startRunning()
                DispatchQueue.main.async {
                    self.previousGray = nil
                    self.frames = []
                    self.cooldownUntil = 0
                    self.analyzing = true
                    self.videoCancelled = false
                    self.isRunning = true
                    self.status = "Cámara lista. Colócate y haz el swing."
                }
            } catch {
                self.session.commitConfiguration()
                DispatchQueue.main.async {
                    self.status = "No se pudo abrir la cámara. Sube un video o usa el golpe de prueba."
                    self.isRunning = false
                }
            }
        }
    }

    private func awaitTrack(_ asset: AVURLAsset) -> [AVAssetTrack] {
        let semaphore = DispatchSemaphore(value: 0)
        var tracks: [AVAssetTrack] = []
        Task {
            tracks = (try? await asset.loadTracks(withMediaType: .video)) ?? []
            semaphore.signal()
        }
        semaphore.wait()
        return tracks
    }

    private func readVideo(url: URL) {
        let asset = AVURLAsset(url: url)
        let tracks = awaitTrack(asset)
        guard let track = tracks.first else {
            DispatchQueue.main.async { self.status = "Ese archivo no es un video."; self.isRunning = false }
            return
        }
        guard let reader = try? AVAssetReader(asset: asset) else {
            DispatchQueue.main.async { self.status = "No se pudo reproducir ese video."; self.isRunning = false }
            return
        }
        let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
        ])
        output.alwaysCopiesSampleData = false
        guard reader.canAdd(output) else {
            DispatchQueue.main.async { self.status = "No se pudo leer ese video."; self.isRunning = false }
            return
        }
        reader.add(output)
        reader.startReading()
        var sawShot = false
        while reader.status == .reading {
            if videoCancelled { break }
            guard let sample = output.copyNextSampleBuffer(),
                  let buffer = CMSampleBufferGetImageBuffer(sample) else { break }
            let time = CMSampleBufferGetPresentationTimeStamp(sample).seconds
            if process(pixelBuffer: buffer, time: time) {
                sawShot = true
            }
        }
        DispatchQueue.main.async {
            self.isRunning = false
            self.analyzing = false
            if !sawShot && !self.videoCancelled {
                self.status = "Video terminado. No se vio un swing claro. Prueba más luz, más cerca, o sube la sensibilidad."
            }
        }
    }

    @discardableResult
    private func process(pixelBuffer: CVPixelBuffer, time: Double) -> Bool {
        guard let gray = grayscale(from: pixelBuffer) else { return false }
        var registered = false
        let work = {
            if self.previousGray == nil {
                self.previousGray = gray
                return
            }
            let frame = SwingAnalyzer.motion(
                current: gray,
                previous: self.previousGray!,
                threshold: Int(self.sensitivity),
                time: time
            )
            self.previousGray = gray
            self.frames.append(frame)
            if self.frames.count > SwingAnalyzer.maxFrames {
                self.frames.removeFirst()
            }
            self.overlayEnergy = frame.energy
            self.overlayPoint = frame.energy > 0 ? CGPoint(x: frame.cx / Double(SwingAnalyzer.width), y: frame.cy / Double(SwingAnalyzer.height)) : nil
            if self.cooldownUntil > time { return }
            let decision = SwingAnalyzer.detect(
                frames: self.frames,
                now: time,
                cameraDistanceMeters: self.cameraDistance,
                trackBall: self.trackBall,
                netMode: self.netMode,
                smash: self.smash
            )
            switch decision {
            case .none:
                break
            case .discarded:
                self.cooldownUntil = time + 1.2
                self.onDecision?(decision, self.source)
            case .shot:
                self.cooldownUntil = time + 2.2
                self.frames = []
                registered = true
                self.onDecision?(decision, self.source)
            }
        }
        if Thread.isMainThread {
            work()
        } else {
            DispatchQueue.main.sync(execute: work)
        }
        return registered
    }

    private func grayscale(from pixelBuffer: CVPixelBuffer) -> [UInt8]? {
        CVPixelBufferLockBaseAddress(pixelBuffer, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(pixelBuffer, .readOnly) }
        guard let base = CVPixelBufferGetBaseAddress(pixelBuffer) else { return nil }
        let srcW = CVPixelBufferGetWidth(pixelBuffer)
        let srcH = CVPixelBufferGetHeight(pixelBuffer)
        let bytesPerRow = CVPixelBufferGetBytesPerRow(pixelBuffer)
        let ptr = base.assumingMemoryBound(to: UInt8.self)
        var rgba = [UInt8](repeating: 0, count: SwingAnalyzer.width * SwingAnalyzer.height * 4)
        for y in 0..<SwingAnalyzer.height {
            let sy = y * srcH / SwingAnalyzer.height
            for x in 0..<SwingAnalyzer.width {
                let sx = x * srcW / SwingAnalyzer.width
                let src = sy * bytesPerRow + sx * 4
                let dst = (y * SwingAnalyzer.width + x) * 4
                rgba[dst] = ptr[src + 2]
                rgba[dst + 1] = ptr[src + 1]
                rgba[dst + 2] = ptr[src]
                rgba[dst + 3] = 255
            }
        }
        return SwingAnalyzer.grayscale(fromRGBA: rgba, width: SwingAnalyzer.width, height: SwingAnalyzer.height)
    }
}

extension CameraSession: AVCaptureVideoDataOutputSampleBufferDelegate {
    func captureOutput(
        _ output: AVCaptureOutput,
        didOutput sampleBuffer: CMSampleBuffer,
        from connection: AVCaptureConnection
    ) {
        guard analyzing, source == .camara else { return }
        guard let buffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        let time = CMSampleBufferGetPresentationTimeStamp(sampleBuffer).seconds
        _ = process(pixelBuffer: buffer, time: time)
    }
}
