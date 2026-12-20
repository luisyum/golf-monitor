import AVFoundation
import SwiftUI

struct CameraPreview: UIViewRepresentable {
    let session: AVCaptureSession
    var mirrored: Bool

    func makeUIView(context: Context) -> PreviewView {
        let view = PreviewView()
        view.previewLayer.session = session
        view.previewLayer.videoGravity = .resizeAspectFill
        return view
    }

    func updateUIView(_ uiView: PreviewView, context: Context) {
        uiView.previewLayer.session = session
        if let connection = uiView.previewLayer.connection, connection.isVideoMirroringSupported {
            connection.automaticallyAdjustsVideoMirroring = false
            connection.isVideoMirrored = mirrored
        }
    }

    final class PreviewView: UIView {
        override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
        var previewLayer: AVCaptureVideoPreviewLayer { layer as! AVCaptureVideoPreviewLayer }
    }
}

/// Precision optical framing guide drawn over the live camera preview.
struct CameraCalibrationOverlay: View {
    let fps: Int
    let shutterText: String
    let distanceMeters: Double
    let trackBall: Bool
    let motionEnergy: Double
    let l10n: L10n
    let onSwitchCamera: () -> Void
    let onToggleShutter: () -> Void
    let fastShutterEnabled: Bool

    var body: some View {
        ZStack {
            Canvas { ctx, size in
                let w = size.width
                let h = size.height

                let m: CGFloat = 14
                let arm: CGFloat = 16
                var corners = Path()
                corners.move(to: CGPoint(x: m, y: m + arm))
                corners.addLine(to: CGPoint(x: m, y: m))
                corners.addLine(to: CGPoint(x: m + arm, y: m))
                corners.move(to: CGPoint(x: w - m - arm, y: m))
                corners.addLine(to: CGPoint(x: w - m, y: m))
                corners.addLine(to: CGPoint(x: w - m, y: m + arm))
                corners.move(to: CGPoint(x: m, y: h - m - arm))
                corners.addLine(to: CGPoint(x: m, y: h - m))
                corners.addLine(to: CGPoint(x: m + arm, y: h - m))
                corners.move(to: CGPoint(x: w - m - arm, y: h - m))
                corners.addLine(to: CGPoint(x: w - m, y: h - m))
                corners.addLine(to: CGPoint(x: w - m, y: h - m - arm))
                ctx.stroke(corners, with: .color(YardTheme.stageGold.opacity(0.68)), lineWidth: 1.2)

                let groundY = h * 0.78
                var ground = Path()
                ground.move(to: CGPoint(x: m + 8, y: groundY))
                ground.addLine(to: CGPoint(x: w - m - 8, y: groundY))
                ctx.stroke(
                    ground,
                    with: .color(YardTheme.stageInk.opacity(0.45)),
                    style: StrokeStyle(lineWidth: 1, dash: [5, 5])
                )

                let midX = w * 0.5
                var axis = Path()
                axis.move(to: CGPoint(x: midX, y: h * 0.22))
                axis.addLine(to: CGPoint(x: midX, y: groundY - 12))
                ctx.stroke(
                    axis,
                    with: .color(YardTheme.stageInk.opacity(0.28)),
                    style: StrokeStyle(lineWidth: 1, dash: [3, 4])
                )

                let zoneRadius: CGFloat = trackBall ? 15 : 22
                let zoneRect = CGRect(
                    x: midX - zoneRadius,
                    y: groundY - zoneRadius,
                    width: zoneRadius * 2,
                    height: zoneRadius * 2
                )
                ctx.stroke(
                    Path(ellipseIn: zoneRect),
                    with: .color(YardTheme.stageGold.opacity(0.92)),
                    lineWidth: 1.4
                )
                var cross = Path()
                cross.move(to: CGPoint(x: midX - 5, y: groundY))
                cross.addLine(to: CGPoint(x: midX + 5, y: groundY))
                cross.move(to: CGPoint(x: midX, y: groundY - 5))
                cross.addLine(to: CGPoint(x: midX, y: groundY + 5))
                ctx.stroke(cross, with: .color(YardTheme.stageGold), lineWidth: 1.2)
            }

            VStack {
                HStack(spacing: 6) {
                    YardBadge(text: fps > 0 ? "\(fps) fps" : l10n.liveBadge, tone: .darkStage)
                    YardBadge(text: "\(l10n.shutterPrefix) \(shutterText)", tone: .darkStage)
                    YardBadge(text: String(format: "%.1f m", distanceMeters), tone: .darkStage)
                    Spacer()
                    Button(action: onToggleShutter) {
                        Image(systemName: fastShutterEnabled ? "bolt.circle.fill" : "bolt.circle")
                            .font(.system(size: 16, weight: .semibold))
                            .foregroundStyle(fastShutterEnabled ? YardTheme.stageGold : YardTheme.stageInk)
                            .frame(width: 30, height: 30)
                            .background(YardTheme.stage.opacity(0.75))
                            .clipShape(RoundedRectangle(cornerRadius: 3, style: .continuous))
                    }
                    .accessibilityLabel(l10n.shutterTitle)

                    Button(action: onSwitchCamera) {
                        Image(systemName: "arrow.triangle.2.circlepath.camera")
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundStyle(YardTheme.stageInk)
                            .frame(width: 30, height: 30)
                            .background(YardTheme.stage.opacity(0.75))
                            .clipShape(RoundedRectangle(cornerRadius: 3, style: .continuous))
                    }
                    .accessibilityLabel(l10n.lensTitle)
                }
                .padding(.horizontal, 10)
                .padding(.top, 10)

                Spacer()

                HStack(spacing: 8) {
                    Text(trackBall ? l10n.overlayBallHint : l10n.overlayClubHint)
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(YardTheme.stageInk)
                    Spacer()
                    HStack(spacing: 4) {
                        Text(l10n.motionMeterLabel)
                            .font(.system(size: 9, weight: .bold))
                            .tracking(0.8)
                            .foregroundStyle(YardTheme.stageGold)
                        GeometryReader { geo in
                            ZStack(alignment: .leading) {
                                Rectangle()
                                    .fill(YardTheme.stageInk.opacity(0.22))
                                Rectangle()
                                    .fill(motionEnergy > 0.35 ? YardTheme.stageGold : YardTheme.stageInk.opacity(0.85))
                                    .frame(width: geo.size.width * min(1, max(0.04, motionEnergy)))
                            }
                        }
                        .frame(width: 44, height: 5)
                    }
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
                .background(YardTheme.stage.opacity(0.78))
            }
        }
    }
}
