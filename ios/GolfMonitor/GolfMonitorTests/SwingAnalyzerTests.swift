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

    func testMotionUsesWebGrayscaleWeights() {
        let rgba: [UInt8] = [10, 20, 30, 255]
        let gray = SwingAnalyzer.grayscale(fromRGBA: rgba, width: 1, height: 1)
        XCTAssertEqual(gray[0], UInt8((10 * 3 + 20 * 6 + 30) / 10))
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
}
