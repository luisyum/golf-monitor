import SwiftUI

struct CoursesView: View {
    @EnvironmentObject var store: SessionStore
    let onSelectAndMeasure: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 3) {
                    YardEyebrow(text: "Escenarios visuales")
                    Text("Campos de tiro")
                        .font(YardTheme.serifTitle)
                        .foregroundStyle(YardTheme.green)
                }

                VStack(spacing: 12) {
                    ForEach(Catalog.courses) { course in
                        let selected = store.courseId == course.id
                        Button {
                            store.selectCourse(course.id)
                        } label: {
                            VStack(alignment: .leading, spacing: 0) {
                                CourseThumbnailCanvas(course: course)
                                    .frame(height: 82)
                                    .overlay(alignment: .topTrailing) {
                                        if selected {
                                            YardBadge(text: "Seleccionado", tone: .darkStage)
                                                .padding(8)
                                        }
                                    }

                                VStack(alignment: .leading, spacing: 6) {
                                    HStack(alignment: .center) {
                                        Text(course.name)
                                            .font(.system(size: 16, weight: .semibold, design: .serif))
                                            .foregroundStyle(YardTheme.ink)
                                        Spacer()
                                        if selected {
                                            Image(systemName: "checkmark.circle.fill")
                                                .foregroundStyle(YardTheme.green)
                                        }
                                    }

                                    Text(course.detail)
                                        .font(.system(size: 13))
                                        .foregroundStyle(YardTheme.muted)
                                        .multilineTextAlignment(.leading)
                                        .fixedSize(horizontal: false, vertical: true)

                                    // Target distances strip
                                    HStack(spacing: 5) {
                                        Image(systemName: "flag.fill")
                                            .font(.system(size: 10))
                                            .foregroundStyle(YardTheme.flag)
                                        Text(targetsSummary(course))
                                            .font(.system(size: 11.5, weight: .medium).monospacedDigit())
                                            .foregroundStyle(YardTheme.muted)
                                    }
                                    .padding(.top, 2)
                                }
                                .padding(13)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(YardTheme.paper2)
                            .clipShape(RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: YardTheme.corner, style: .continuous)
                                    .stroke(selected ? YardTheme.green : YardTheme.line, lineWidth: selected ? 1.6 : 1)
                            )
                        }
                        .buttonStyle(.plain)
                    }
                }

                Button {
                    Haptics.lightTap()
                    onSelectAndMeasure()
                } label: {
                    Label("Volver al escenario", systemImage: "scope")
                }
                .buttonStyle(YardButtonStyle(prominent: true))
            }
            .padding(.horizontal, 14)
            .padding(.top, 14)
            .padding(.bottom, 28)
        }
        .background(YardTheme.paper)
    }

    private func targetsSummary(_ course: Course) -> String {
        let formatted = course.targets.map {
            String(format: "%.0f", Units.length($0.distanceMeters, unit: store.unit))
        }
        return "Banderas: " + formatted.joined(separator: " · ") + " \(store.unit.short)"
    }
}

private struct CourseThumbnailCanvas: View {
    let course: Course

    var body: some View {
        Canvas { ctx, size in
            let w = size.width
            let h = size.height
            let horizon = h * 0.42

            ctx.fill(
                Path(CGRect(x: 0, y: 0, width: w, height: horizon + 1)),
                with: .linearGradient(
                    Gradient(colors: [Color(hex: course.skyTop), Color(hex: course.skyBottom)]),
                    startPoint: CGPoint(x: 0, y: 0),
                    endPoint: CGPoint(x: 0, y: horizon)
                )
            )

            ctx.fill(
                Path(CGRect(x: 0, y: horizon, width: w, height: h - horizon)),
                with: .color(Color(hex: course.grassB))
            )

            // Fairway stripes
            let stripes = 5
            for i in 0..<stripes {
                let y0 = horizon + (h - horizon) * CGFloat(i) / CGFloat(stripes)
                let y1 = horizon + (h - horizon) * CGFloat(i + 1) / CGFloat(stripes)
                let inset0 = w * (0.28 - 0.14 * CGFloat(i) / CGFloat(stripes))
                let inset1 = w * (0.28 - 0.14 * CGFloat(i + 1) / CGFloat(stripes))
                var band = Path()
                band.move(to: CGPoint(x: inset0, y: y0))
                band.addLine(to: CGPoint(x: w - inset0, y: y0))
                band.addLine(to: CGPoint(x: w - inset1, y: y1))
                band.addLine(to: CGPoint(x: inset1, y: y1))
                band.closeSubpath()
                ctx.fill(band, with: .color(Color(hex: i % 2 == 0 ? course.grassA : course.grassB)))
            }

            if course.water != nil {
                let waterRect = CGRect(x: 0, y: horizon + (h - horizon) * 0.2, width: w, height: (h - horizon) * 0.42)
                ctx.fill(Path(waterRect), with: .color(Color(hex: "#216e9a")))
                let island = CGRect(x: w * 0.36, y: horizon + (h - horizon) * 0.27, width: w * 0.28, height: (h - horizon) * 0.28)
                ctx.fill(Path(ellipseIn: island), with: .color(Color(hex: "#58ba61")))
            }

            if course.bunker != nil {
                let bunker = CGRect(x: w * 0.24, y: horizon + (h - horizon) * 0.48, width: 34, height: 12)
                ctx.fill(Path(ellipseIn: bunker), with: .color(Color(hex: "#e3d3a8")))
            }

            if course.trees {
                for x in [w * 0.1, w * 0.18, w * 0.82, w * 0.9] {
                    var tree = Path()
                    tree.move(to: CGPoint(x: x, y: horizon - 14))
                    tree.addLine(to: CGPoint(x: x - 9, y: horizon + 3))
                    tree.addLine(to: CGPoint(x: x + 9, y: horizon + 3))
                    tree.closeSubpath()
                    ctx.fill(tree, with: .color(Color(hex: "#1b4a2b")))
                }
            }

            // Central mini flag
            let fx = w * 0.5
            let fy = horizon + (h - horizon) * 0.38
            var pole = Path()
            pole.move(to: CGPoint(x: fx, y: fy))
            pole.addLine(to: CGPoint(x: fx, y: fy - 18))
            ctx.stroke(pole, with: .color(YardTheme.paper2), lineWidth: 1.3)
            var flag = Path()
            flag.move(to: CGPoint(x: fx, y: fy - 18))
            flag.addLine(to: CGPoint(x: fx + 9, y: fy - 14))
            flag.addLine(to: CGPoint(x: fx, y: fy - 10))
            flag.closeSubpath()
            ctx.fill(flag, with: .color(YardTheme.flag))
        }
    }
}
