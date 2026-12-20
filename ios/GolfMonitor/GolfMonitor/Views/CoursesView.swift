import SwiftUI

struct CoursesView: View {
    @EnvironmentObject private var store: SessionStore
    var onPicked: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                Text("Campos")
                    .font(.system(size: 32, weight: .semibold, design: .serif))
                Text("El campo es el dibujo de la pantalla. No cambia la medición.")
                    .font(.system(size: 16))
                    .padding(.bottom, 8)
                ForEach(Catalog.courses) { course in
                    Button {
                        store.selectCourse(course.id)
                        onPicked()
                    } label: {
                        HStack(alignment: .center, spacing: 12) {
                            Rectangle()
                                .fill(Color(hex: course.grassA))
                                .frame(width: 12)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(course.name)
                                    .font(.system(size: 20, weight: .semibold, design: .serif))
                                    .foregroundStyle(YardTheme.ink)
                                Text(course.detail)
                                    .font(.system(size: 14))
                                    .foregroundStyle(YardTheme.muted)
                                    .multilineTextAlignment(.leading)
                            }
                            Spacer()
                            Text(store.courseId == course.id ? "Ver" : "Usar")
                                .font(.system(size: 16, weight: .bold))
                                .foregroundStyle(YardTheme.green)
                        }
                        .padding(.vertical, 12)
                        .padding(.horizontal, 8)
                        .background(store.courseId == course.id ? YardTheme.paper2 : Color.clear)
                        .overlay(alignment: .leading) {
                            Rectangle()
                                .fill(store.courseId == course.id ? YardTheme.flag : Color.clear)
                                .frame(width: 3)
                        }
                        .overlay(alignment: .bottom) {
                            Rectangle().fill(YardTheme.line).frame(height: 1)
                        }
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(16)
            .padding(.bottom, 88)
        }
        .background(YardTheme.paper)
    }
}
