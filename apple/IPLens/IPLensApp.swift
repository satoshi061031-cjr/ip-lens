import SwiftUI

@main
struct IPLensApp: App {
    @StateObject private var monitor = Monitor()

    var body: some Scene {
        WindowGroup {
            Dashboard(model: monitor)
                #if os(macOS)
                    .frame(minWidth: 320, idealWidth: 930, minHeight: 520, idealHeight: 800)
                #endif
                .preferredColorScheme(.dark)
                .environment(\.locale, monitor.language.locale)
                .onOpenURL { url in
                    guard url.scheme == "iplens", url.host == "refresh" else { return }
                    monitor.sheet = nil
                    monitor.tab = .overview
                    if !monitor.busy { monitor.refresh() }
                }
                .onAppear {
                    if !monitor.busy && monitor.lastScan == nil { monitor.refresh() }
                }
        }
        #if os(macOS)
            .defaultSize(width: 930, height: 800)
        #endif
    }
}
