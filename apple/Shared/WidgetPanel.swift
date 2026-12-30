import SwiftUI

// Only the short summary reaches the system's timeline. No address, ASN or device fields.
struct Summary {
    let date: Date
    var status: String
    var latency: Int?
    var tone: Tone
    var network: String
    var risk: Int?
    var fraud: Int?
    init(date: Date, exit: ExitInfo?, claude: Reading?) {
        self.date = date
        status = claude?.status ?? "待检测"
        latency = claude?.latency
        tone = claude?.tone ?? .muted
        network = exit?.typeLabel ?? "类型未知"
        risk = exit?.risk
        fraud = exit?.fraudScore
    }
}

struct WidgetPanel: View {
    let entry: Summary
    let wide: Bool
    let language: Language
    var stale = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 7) {
                Mark(name: "Brand", size: 21)
                Text("IP Lens").font(.system(size: 15, weight: .semibold))
                Spacer(minLength: 0)
                if wide {
                    Text(language(entry.network)).foregroundStyle(Color.quiet).font(.system(size: 13))
                }
            }
            Spacer(minLength: 1)
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 5) {
                    HStack(spacing: 6) {
                        Mark(name: "claude", size: 16)
                        Text("Claude").font(.system(size: 14, weight: .medium))
                    }
                    HStack(alignment: .lastTextBaseline, spacing: 4) {
                        Text(entry.latency.map(String.init) ?? "—")
                            .font(.system(size: 30, weight: .medium, design: .rounded)).monospacedDigit()
                        Text("ms").font(.system(size: 13)).foregroundStyle(Color.quiet)
                    }
                    Text(language(stale ? "等待更新" : entry.status))
                        .font(.system(size: 13, weight: .medium))
                        .foregroundStyle(stale ? Color.quiet : entry.tone.color)
                }.frame(maxWidth: .infinity, alignment: .leading)
                if wide {
                    Rectangle().fill(Color.rule).frame(width: 1, height: 60)
                    VStack(alignment: .leading, spacing: 9) {
                        score("通用风险", entry.risk)
                        score("欺诈评分", entry.fraud)
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            Spacer(minLength: 1)
            HStack(spacing: 4) {
                Image(systemName: "clock")
                Text(entry.date, style: .time)
                if wide {
                    Spacer(minLength: 3)
                    Text(language("点击打开检测"))
                }
            }.font(.system(size: 12)).foregroundStyle(Color.quiet)
        }
        .foregroundStyle(Color.warm)
        .lineLimit(1).minimumScaleFactor(0.7)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
    private func score(_ label: String, _ value: Int?) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 4) {
            Text(language(label)).font(.system(size: 13)).foregroundStyle(Color.quiet)
            Spacer(minLength: 0)
            Text(value.map(String.init) ?? "—").monospacedDigit().font(.system(size: 18, weight: .medium))
            Text("/100").font(.system(size: 11)).foregroundStyle(Color.quiet)
        }
    }
}
