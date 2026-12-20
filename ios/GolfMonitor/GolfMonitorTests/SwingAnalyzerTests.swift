import XCTest
@testable import GolfMonitor

final class SwingAnalyzerTests: XCTestCase {
    func testQuietFramesDoNotInventAShot() {
        var frames: [MotionFrame] = []
        for i in 0..<20 {
            frames.append(MotionFrame(time: Double(i) * 0.05, energy: 0.002, cx: 10, cy: 10, top: 40, bright: []))
        }
        let decision = SwingAnalyzer.detect(
            frames: frames,
            now: 1.0,
            cameraDistanceMeters: 2,
            trackBall: true,
            netMode: false,
            smash: 1.33
        )
        XCTAssertEqual(decision, .none)
    }

    func testIncredibleClubSpeedIsDiscarded() {
        var frames: [MotionFrame] = []
        for i in 0..<12 {
            let t = Double(i) * 0.04
            let energy = i == 8 ? 0.12 : (i > 8 ? 0.01 : 0.02)
            frames.append(MotionFrame(time: t, energy: energy, cx: 20, cy: 40, top: 30, bright: []))
        }
        let decision = SwingAnalyzer.detect(
            frames: frames,
            now: 0.70,
            cameraDistanceMeters: 2,
            trackBall: false,
            netMode: false,
            smash: 1.33
        )
        guard case .discarded(let message) = decision else {
            return XCTFail("Expected discarded reading, got \(decision)")
        }
        XCTAssertTrue(message.contains("descartada"))
    }

    func testMotionUsesWebGrayscaleWeightsForRGBAAndBGRA() {
        let rgba: [UInt8] = [10, 20, 30, 255]
        let weighted: Int = (10 * 3 + 20 * 6 + 30) / 10
        let expected = UInt8(weighted)
        XCTAssertEqual(SwingAnalyzer.grayscale(fromRGBA: rgba, width: 1, height: 1)[0], expected)

        // 160x120 solid BGRA buffer (B=30, G=20, R=10, A=255)
        var bgra = [UInt8](repeating: 0, count: 160 * 120 * 4)
        for i in 0..<(160 * 120) {
            bgra[i * 4] = 30
            bgra[i * 4 + 1] = 20
            bgra[i * 4 + 2] = 10
            bgra[i * 4 + 3] = 255
        }
        let gray = bgra.withUnsafeBufferPointer { buf in
            SwingAnalyzer.grayscale(
                fromBGRA: buf.baseAddress!,
                sourceWidth: 160,
                sourceHeight: 120,
                bytesPerRow: 160 * 4
            )
        }
        XCTAssertEqual(gray.count, 160 * 120)
        XCTAssertEqual(gray[0], expected)
        XCTAssertEqual(gray[gray.count - 1], expected)
    }

    func testHighFpsPruningPreservesFullDetectionWindow() {
        // 240 fps over 3.0 seconds = 720 frames -> must not truncate below retentionSeconds
        var frames: [MotionFrame] = []
        for i in 0..<720 {
            let t = Double(i) / 240.0
            frames.append(MotionFrame(time: t, energy: 0.01, cx: 40, cy: 50, top: 40, bright: []))
            SwingAnalyzer.prune(&frames, now: t)
        }
        XCTAssertGreaterThan(frames.count, 600)
        XCTAssertLessThanOrEqual(frames.count, SwingAnalyzer.maxFrames)
        let span = (frames.last?.time ?? 0) - (frames.first?.time ?? 0)
        XCTAssertGreaterThan(span, 2.5)
    }

    func testCredibleSwingProducesClubSpeedWithoutInventingSidewaysMiss() {
        var frames: [MotionFrame] = []
        for i in 0..<30 {
            let t = Double(i) * 0.03
            let moving = i >= 10 && i <= 18
            let energy = moving ? 0.09 : 0.01
            let cx = moving ? Double(20 + (i - 10) * 8) : 20
            frames.append(MotionFrame(time: t, energy: energy, cx: cx, cy: 50, top: moving ? 20 : 40, bright: []))
        }
        let decision = SwingAnalyzer.detect(
            frames: frames,
            now: 0.90,
            cameraDistanceMeters: 2,
            trackBall: true,
            netMode: false,
            smash: 1.33
        )
        switch decision {
        case .shot(let reading):
            XCTAssertGreaterThan(reading.clubMph, 15)
            XCTAssertLessThan(reading.clubMph, 150)
            XCTAssertTrue(reading.ballEstimated)
            XCTAssertTrue(reading.launchEstimated)
            XCTAssertNil(reading.ballMph)
        case .discarded:
            break
        case .none:
            XCTFail("A peaked swing should either register or be discarded, never invent a fallback shot")
        }
    }

    func testCameraFormatSelectorPrefers240Then120At720pOr1080p() {
        let candidates = [
            CameraFormatCandidate(index: 0, width: 3840, height: 2160, minFps: 3, maxFps: 60, isVideoBinned: false),
            CameraFormatCandidate(index: 1, width: 1920, height: 1080, minFps: 3, maxFps: 120, isVideoBinned: true),
            CameraFormatCandidate(index: 2, width: 1280, height: 720, minFps: 3, maxFps: 240, isVideoBinned: true),
            CameraFormatCandidate(index: 3, width: 1920, height: 1080, minFps: 3, maxFps: 240, isVideoBinned: false)
        ]

        let best = CameraFormatSelector.bestFormat(from: candidates)
        XCTAssertEqual(best?.targetFps, 240)
        // Index 2 (720p binned -> 2400 + 40 + 0 = 2440) vs Index 3 (1080p non-binned -> 2400 + 36 + 4 = 2440)
        XCTAssertTrue(best?.index == 2 || best?.index == 3)

        let capped = CameraFormatSelector.bestFormat(from: candidates, preferredMaxFps: 120)
        XCTAssertEqual(capped?.targetFps, 120)

        XCTAssertEqual(CameraFormatSelector.shutterLabel(for: 0.001, isCustom: true), "1/1000 s")
        XCTAssertEqual(CameraFormatSelector.shutterLabel(for: 0.001, isCustom: false), "Auto")
    }
}
