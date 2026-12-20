import SwiftUI

@main
struct GolfMonitorApp: App {
    @StateObject private var store = SessionStore()
    @StateObject private var camera = CameraSession()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .environmentObject(camera)
                .preferredColorScheme(store.appearance.colorScheme)
                .environment(\.locale, store.resolvedLanguage.locale)
        }
    }
}
