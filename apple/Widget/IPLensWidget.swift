import SwiftUI
import WidgetKit

extension Summary: TimelineEntry {}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Summary {
        Summary(date: Date(), exit: nil, claude: nil)
    }

    func getSnapshot(in context: Context, completion: @escaping (Summary) -> Void) {
        // The gallery must not perform a network request.
        completion(placeholder(in: context))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Summary>) -> Void) {
        let wide = context.family == .systemMedium
        Task {
            let client = Client()
            defer { client.session.finishTasksAndInvalidate() }
            async let test = try? client.probe(Service.all[0], samples: 1)
            let info = wide ? try? await client.lookup() : nil
            let result = await test
            let now = Date()
            let entry = Summary(date: now, exit: info, claude: result)
            let next = now.addingTimeInterval(30 * 60)
            completion(Timeline(entries: [entry], policy: .after(next)))
        }
    }
}

struct WidgetContent: View {
    @Environment(\.widgetFamily) var family
    let language: Language
    let entry: Summary
    var body: some View {
        WidgetPanel(
            entry: entry, wide: family == .systemMedium, language: language,
            stale: Date().timeIntervalSince(entry.date) > 3600
        )
        .environment(\.locale, language.locale)
        .padding(14)
        .containerBackground(for: .widget) { Color.panel }
        .widgetURL(URL(string: "iplens://refresh"))
    }
}

@MainActor private func configuration(_ language: Language) -> some WidgetConfiguration {
    let english = language == .english
    return StaticConfiguration(kind: "IPLens.Connection." + language.rawValue, provider: Provider()) { entry in
        WidgetContent(language: language, entry: entry)
    }
    .configurationDisplayName(english ? "IP Lens · English" : "IP Lens · 中文")
    .description(
        english
            ? "Check a public Claude resource. Medium adds IP risk and fraud scores. Tap to run checks."
            : "查看 Claude 公开资源响应。中号组件还查询当前出口风险。点击打开应用重测。"
    )
    .supportedFamilies([.systemSmall, .systemMedium])
    .contentMarginsDisabled()
}

struct ChineseWidget: Widget {
    var body: some WidgetConfiguration { configuration(.chinese) }
}

struct EnglishWidget: Widget {
    var body: some WidgetConfiguration { configuration(.english) }
}

@main
struct IPLensWidgets: WidgetBundle {
    var body: some Widget {
        ChineseWidget()
        EnglishWidget()
    }
}
