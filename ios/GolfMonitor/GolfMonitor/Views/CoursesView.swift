import SwiftUI

struct CoursesView: View {
    @EnvironmentObject var store: SessionStore
    let onSelectAndMeasure: () -> Void

    private var t: L10n { store.l10n }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 3) {
                    YardEyebrow(text: t.coursesEyebrow)
                    Text(t.coursesTitle)
                        .font(YardTheme.serifTitle)
                        .foregroundStyle(YardTheme.heroNumber)
                }

                VStack(spacing: 12) {
                    ForEach(Catalog.courses) { course in
                        courseCard(course)
                    }
                }
            }
            .padding(.horizontal, 14)
            .padding(.top, 14)
            .padding(.bottom, 36)
        }
        .background(YardTheme.paper)
    }

    private func courseCard(_ course: Course) -> some View {
        let selected = course.id == store.courseId
        return Button {
            store.selectCourse(course.id)
        } label: {
            VStack(alignment: .leading, spacing: 0) {
                CourseThumbnailCanvas(course: course)
                    .frame(height: 82)
                    .clipped()

                VStack(alignment: .leading, spacing: 8) {
                    HStack(alignment: .center) {
                        Text(t.courseName(course))
                            .font(.system(size: 16.5, weight: .semibold, design: .serif))
                            .foregroundStyle(YardTheme.ink)
                        Spacer()
                        YardBadge(
                            text: selected ? t.selectedBadge : t.selectBadge,
                            tone: selected ? .green : .neutral
                        )
                    }

                    Text(t.courseDetail(course))
                        .font(.system(size: 13))
                        .foregroundStyle(YardTheme.muted)
                        .multilineTextAlignment(.leading)

                    HStack(spacing: 12) {
                        Label(
                            t.flagsSummary(course.targets.map { Units.format($0.distanceMeters, unit: store.unit) }.joined(separator: " · ")),
                            systemImage: "flag"
                        )
                        .font(.system(size: 11.5, weight: .medium).monospacedDigit())
                        .foregroundStyle(YardTheme.ink)

                        Spacer()

                        if selected {
                            Button(t.goToMeasure) {
                                Haptics.selection()
                                onSelectAndMeasure()
                            }
                            .font(.system(size: 12, weight: .bold))
                            .foregroundStyle(YardTheme.green)
                        }
                    }
                }
                .padding(14)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .yardCard(
                selected: selected,
                topRule: selected ? YardTheme.green : nil
            )
        }
        .buttonStyle(.plain)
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
                with: .color(Color(hex: course.night ? "#133a24" : "#286634"))
            )

            let bands = 5
            for i in 0..<bands {
                let y1 = horizon + CGFloat(i) * (h - horizon) / CGFloat(bands)
                let y2 = horizon + CGFloat(i + 1) * (h - horizon) / CGFloat(bands)
                let inset1 = w * 0.30 * (1 - CGFloat(i) / CGFloat(bands))
                let inset2 = w * 0.30 * (1 - CGFloat(i + 1) / CGFloat(bands))
                var p = Path()
                p.move(to: CGPoint(x: inset1, y: y1))
                p.addLine(to: CGPoint(x: w - inset1, y: y1))
                p.addLine(to: CGPoint(x: w - inset2, y: y2))
                p.addLine(to: CGPoint(x: inset2, y: y2))
                p.closeSubpath()
                ctx.fill(p, with: .color(Color(hex: i % 2 == 0 ? course.grassA : course.grassB)))
            }

            if course.water != nil {
                let waterRect = CGRect(x: 0, y: horizon + (h - horizon) * 0.25, width: w, height: (h - horizon) * 0.26)
                ctx.fill(Path(waterRect), with: .color(Color(hex: "#2174a0").opacity(0.88)))
            }

            if course.bunker != nil {
                let bRect = CGRect(x: w * 0.56, y: horizon + (h - horizon) * 0.44, width: 32, height: 11)
                ctx.fill(Path(ellipseIn: bRect), with: .color(Color(hex: "#e3d3a8")))
            }

            let pinX = w * 0.5
            let pinY = horizon + (h - horizon) * 0.42
            var pole = Path()
            pole.move(to: CGPoint(x: pinX, y: pinY))
            pole.addLine(to: CGPoint(x: pinX, y: pinY - 18))
            ctx.stroke(pole, with: .color(YardTheme.stageInk), lineWidth: 1.3)

            var flag = Path()
            flag.move(to: CGPoint(x: pinX, y: pinY - 18))
            flag.addLine(to: CGPoint(x: pinX + 9, y: pinY - 14.5))
            flag.addLine(to: CGPoint(x: pinX, y: pinY - 11))
            flag.closeSubpath()
            ctx.fill(flag, with: .color(YardTheme.stageFlag))
        }
    }
}
