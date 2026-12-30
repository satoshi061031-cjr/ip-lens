import SwiftUI

#if os(iOS)
    import UIKit
#endif

struct Line: View {
    var body: some View { Rectangle().fill(Color.rule).frame(height: 0.6) }
}

enum SectionTab: String, CaseIterable {
    case overview = "概览"
    case services = "连通性"
    case speed = "测速"
    var icon: String {
        switch self {
        case .overview: return "globe"
        case .services: return "waveform.path.ecg"
        case .speed: return "speedometer"
        }
    }
}

enum Inspection: Identifiable {
    case ip, environment, about, widgets, network
    case service(Service)
    var id: String {
        switch self {
        case .network: return "出口诊断"
        case .widgets: return "小组件"
        case .ip: return "IP 详情"
        case .environment: return "设备环境"
        case .about: return "方法与隐私"
        case .service(let service): return service.name
        }
    }
}

struct Dashboard: View {
    @ObservedObject var model: Monitor
    @AppStorage("lens-appearance") private var appearance: LensAppearance = .system
    @Environment(\.dynamicTypeSize) private var dynamicType

    private var t: Language { model.language }

    var body: some View {
        ZStack {
            Color.ash.ignoresSafeArea()
            VStack(spacing: 0) {
                header.padding(.horizontal, 20)
                Line()
                #if os(macOS)
                    GeometryReader { proxy in
                        if proxy.size.width >= 780 { desktop } else { compact }
                    }
                #else
                    compact
                #endif
            }
        }
        .foregroundStyle(Color.warm)
        .tint(.apricot)
        .preferredColorScheme(appearance.scheme)
        .buttonStyle(.plain)
        .sheet(item: $model.sheet) { item in
            InspectionView(model: model, item: item)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
                .preferredColorScheme(appearance.scheme)
        }
    }

    #if os(macOS)
        private var desktop: some View {
            HStack(spacing: 0) {
                ScrollView {
                    VStack(alignment: .leading, spacing: 18) { overview }
                        .padding(24)
                }.frame(minWidth: 390, maxWidth: 485)
                Rectangle().fill(Color.rule).frame(width: 1)
                VStack(spacing: 0) {
                    HStack(spacing: 20) {
                        forTab(.services)
                        forTab(.speed)
                        Spacer()
                    }.padding(.horizontal, 24).padding(.top, 20)
                    ScrollView {
                        VStack(alignment: .leading, spacing: 16) {
                            if model.tab == .speed { speed } else { services }
                        }
                        .padding(.horizontal, 24).padding(.vertical, 18)
                    }.id(model.tab)
                }.frame(minWidth: 385, maxWidth: .infinity)
            }
        }
        private func forTab(_ tab: SectionTab) -> some View {
            let active = tab == .speed ? model.tab == .speed : model.tab != .speed
            return Button {
                model.tab = tab
            } label: {
                Label(t(tab.rawValue), systemImage: tab.icon).font(.headline.weight(.medium))
                    .padding(.bottom, 9)
                    .overlay(alignment: .bottom) {
                        Rectangle().fill(active ? Color.apricot : .clear).frame(height: 2)
                    }
                    .foregroundStyle(active ? Color.apricot : Color.quiet)
            }
        }
    #endif

    private var compact: some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    switch model.tab {
                    case .overview: overview
                    case .services: services
                    case .speed: speed
                    }
                }
                .padding(.horizontal, 20).padding(.vertical, 22)
                .frame(maxWidth: 680, alignment: .leading)
                .frame(maxWidth: .infinity)
            }
            .id(model.tab)
            SlidingNavigation(selection: $model.tab, language: t)
        }
    }

    private var header: some View {
        HStack(spacing: 5) {
            Mark(name: "Brand", size: 32)
            Text("IP Lens").font(.system(size: 23, weight: .semibold)).tracking(-0.8)
            Spacer(minLength: 2)
            Menu {
                Picker("语言与外观 / Language & Appearance", selection: $model.language) {
                    ForEach(Language.allCases, id: \.self) { option in
                        Text(option.title).tag(option)
                    }
                }.pickerStyle(.inline)
                Divider()
                Picker(t.resolvesToEnglish() ? "Appearance" : "外观", selection: $appearance) {
                    ForEach(LensAppearance.allCases, id: \.self) { option in
                        Text(option.title(in: t)).tag(option)
                    }
                }.pickerStyle(.inline)
            } label: {
                Image(systemName: "globe").frame(width: 40, height: 44).foregroundStyle(Color.warm)
            }
            #if os(macOS)
                .menuStyle(.borderlessButton)
                .menuIndicator(.hidden)
                .fixedSize()
                .help("语言与外观 / Language & Appearance")
            #endif
            .accessibilityLabel(t("语言与外观 / Language & Appearance"))
            Button {
                model.sheet = .about
            } label: {
                Image(systemName: "info.circle").frame(width: 40, height: 44)
            }.accessibilityLabel(t("方法与隐私"))
            Button {
                model.busy ? model.stop() : model.refresh()
            } label: {
                Image(systemName: model.busy ? "stop.circle" : "arrow.clockwise")
                    .frame(width: 44, height: 44)
            }.accessibilityLabel(t(model.busy ? "停止检测" : "重新检测"))
        }
        .font(.system(size: 19, weight: .regular))
        .foregroundStyle(Color.warm)
        .frame(minHeight: 60)
    }

    private var overview: some View {
        Group {
            identity
            if let notice = model.notice {
                Text(t(notice)).font(.subheadline).foregroundStyle(Color.apricot)
            }
            if let data = model.exit {
                VStack(alignment: .leading, spacing: 8) {
                    Label(data.location(t), systemImage: "mappin.and.ellipse")
                    Label(data.provider(t).isEmpty ? t("运营商未知") : data.provider(t), systemImage: "building.2")
                }
                .font(.subheadline)
                .foregroundStyle(Color.warm.opacity(0.78))
            }
            Button {
                model.sheet = .ip
            } label: {
                VStack(alignment: .leading, spacing: 15) {
                    HStack {
                        Label(t("IP 纯净度"), systemImage: "shield.lefthalf.filled")
                            .font(.headline.weight(.medium))
                        Spacer()
                        Text(t(model.exit?.summary.0 ?? (model.running ? "查询中" : "待确认")))
                            .font(.subheadline).foregroundStyle(model.exit?.summary.1.color ?? .quiet)
                        chevron
                    }
                    HStack(spacing: 16) {
                        score("通用风险", model.exit?.risk, "ProxyCheck")
                        Rectangle().fill(Color.rule).frame(width: 1, height: 56)
                        score("欺诈评分", model.exit?.fraudScore, model.exit?.fraud?.source ?? "FFraud")
                    }
                }
                .padding(17)
                .background(Color.panel, in: RoundedRectangle(cornerRadius: 20))
            }
            VStack(spacing: 0) {
                Button {
                    model.sheet = .service(Service.all[0])
                } label: {
                    HStack(spacing: 10) {
                        Mark(name: "claude", size: 22)
                        Text(t("Claude 连接")).font(.headline.weight(.medium))
                        Spacer(minLength: 4)
                        if let result = model.readings["claude"] {
                            VStack(alignment: .trailing, spacing: 4) {
                                Text(t(result.status)).font(.subheadline).foregroundStyle(result.tone.color)
                                Text(resultText(result)).font(.caption.monospacedDigit()).foregroundStyle(Color.quiet)
                            }
                        } else {
                            waiting
                        }
                        chevron
                    }.frame(minHeight: 66).contentShape(Rectangle())
                }
                Line()
                Button {
                    model.sheet = .network
                } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "network").frame(width: 22)
                        Text(t("出口诊断")).font(.headline.weight(.medium))
                        Spacer(minLength: 4)
                        Text(t(model.supplementRunning ? "检测中" : "原生 IP · rDNS · 端口 · 共享"))
                            .multilineTextAlignment(.trailing)
                            .font(.footnote).foregroundStyle(Color.quiet)
                        chevron
                    }.frame(minHeight: 58).contentShape(Rectangle())
                }
                Line()
                Button {
                    model.sheet = .environment
                } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "clock").frame(width: 22)
                        Text(t("设备环境")).font(.headline.weight(.medium))
                        Spacer(minLength: 4)
                        Text(Clocks(name: model.exit?.timezone).summary(in: t)).font(.subheadline).foregroundStyle(
                            Color.quiet)
                        chevron
                    }.frame(minHeight: 58).contentShape(Rectangle())
                }
                Line()
                Button {
                    model.mainland = false
                    model.tab = .services
                } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "waveform.path.ecg").frame(width: 22)
                        Text(t("国际平台")).font(.headline.weight(.medium))
                        Spacer(minLength: 4)
                        Text(progress(Service.international)).font(.subheadline.monospacedDigit()).foregroundStyle(
                            Color.quiet)
                        chevron
                    }.frame(minHeight: 58).contentShape(Rectangle())
                }
                Line()
                Button {
                    model.mainland = true
                    model.tab = .services
                } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "globe.asia.australia.fill").frame(width: 22)
                        Text(t("中国大陆")).font(.headline.weight(.medium))
                        Spacer(minLength: 4)
                        Text(progress(Service.mainland)).font(.subheadline.monospacedDigit()).foregroundStyle(
                            Color.quiet)
                        chevron
                    }.frame(minHeight: 58).contentShape(Rectangle())
                }
            }
            Text(t("分数来自第三方。公开资源可达，仍需单独确认 Claude 登录和对话权限。"))
                .font(.footnote).lineSpacing(3).foregroundStyle(Color.quiet)
            if let time = model.lastScan {
                HStack {
                    Text(t("更新于 ") + time.formatted(.dateTime.hour().minute().locale(t.locale)))
                        .font(.footnote).foregroundStyle(Color.quiet)
                    Spacer()
                    Button(t("重新检测")) { model.refresh() }
                        .foregroundStyle(Color.apricot).disabled(model.busy).frame(minHeight: 44)
                }
            }
        }
    }

    private var identity: some View {
        HStack(alignment: .center, spacing: 4) {
            VStack(alignment: .leading, spacing: 12) {
                Text(t("当前公网 IP")).foregroundStyle(Color.quiet).font(.subheadline)
                let ip = model.exit?.ip
                let ipv6 = ip?.contains(":") == true
                Text(model.masked ? "•••.•••.•••.•••" : (ip ?? (model.running ? t("查询中…") : t("暂未识别"))))
                    .font(.system(size: ipv6 ? 21 : 32, weight: .medium, design: .rounded))
                    .lineLimit(ipv6 ? 4 : 1).minimumScaleFactor(0.58)
                    .monospacedDigit()
                    .accessibilityLabel(t(model.masked ? "地址已隐藏" : (ip ?? "查询中")))
                HStack(spacing: 3) {
                    Text(t(model.exit?.typeLabel ?? "类型待确认")).font(.subheadline)
                        .foregroundStyle(Color.warm).fixedSize(horizontal: false, vertical: true)
                    if let ip {
                        Button {
                            model.masked.toggle()
                        } label: {
                            Image(systemName: model.masked ? "eye.slash" : "eye")
                                .frame(width: 44, height: 44)
                        }.accessibilityLabel(t(model.masked ? "显示 IP" : "隐藏 IP"))
                        Button {
                            #if os(iOS)
                                UIPasteboard.general.string = ip
                            #else
                                NSPasteboard.general.clearContents()
                                NSPasteboard.general.setString(ip, forType: .string)
                            #endif
                            model.copied = true
                            Task {
                                try? await Task.sleep(for: .seconds(1.4))
                                model.copied = false
                            }
                        } label: {
                            Image(systemName: model.copied ? "checkmark" : "doc.on.doc").frame(width: 44, height: 44)
                        }.accessibilityLabel(t(model.copied ? "已复制" : "复制 IP"))
                    }
                }.foregroundStyle(Color.quiet)
            }.frame(maxWidth: .infinity, alignment: .leading)
            if !dynamicType.isAccessibilitySize {
                Globe(exit: model.exit)
                    .aspectRatio(1, contentMode: .fit)
                    .frame(minWidth: 82, idealWidth: 124, maxWidth: 134, maxHeight: 134)
            }
        }
    }

    private func progress(_ services: [Service]) -> String {
        let done = model.tested(services)
        if model.running && done < services.count { return t("检测中") + " \(done)/\(services.count)" }
        if done == 0 { return t("待检测") }
        if done < services.count { return t("已测") + " \(done)/\(services.count)" }
        return "\(model.reached(services))/\(services.count)" + (t.resolvesToEnglish() ? " reachable" : " 可达")
    }
    private var waiting: some View {
        Text(t(model.running ? "检测中" : "待检测")).font(.subheadline).foregroundStyle(Color.quiet)
    }
    private var chevron: some View {
        Image(systemName: "chevron.right").font(.caption.weight(.medium)).foregroundStyle(Color.quiet.opacity(0.8))
    }
    private func resultText(_ reading: Reading) -> String {
        let ms = reading.latency.map { " · \($0) ms" } ?? ""
        return "\(reading.count)/\(reading.samples.count)" + ms
    }
    private func score(_ label: String, _ score: Int?, _ source: String) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(t(label)).font(.subheadline).foregroundStyle(Color.quiet)
            HStack(alignment: .lastTextBaseline, spacing: 5) {
                Text(score.map(String.init) ?? "—").font(.system(size: 32, weight: .regular, design: .rounded))
                Text("/ 100").font(.caption).foregroundStyle(Color.quiet)
            }
            Text(source).font(.caption).foregroundStyle(Color.quiet)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }

    private var services: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text(t("服务连通性")).font(.title2.weight(.semibold))
                Spacer()
                Text(progress(model.selectedServices)).font(.subheadline.monospacedDigit()).foregroundStyle(Color.quiet)
            }
            Picker(t("检测范围"), selection: $model.mainland) {
                Text(t("国际平台")).tag(false)
                Text(t("中国大陆")).tag(true)
            }
            .pickerStyle(.segmented).labelsHidden()
            if model.mainland {
                Text(t("从当前设备请求各平台公开网页，记录三次响应。访客页和登录页单独标注。无法据此确认发帖、私信、播放或地区版权。"))
                    .font(.footnote).lineSpacing(3).foregroundStyle(Color.quiet)
            } else {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(["全部", "AI 工具", "影音", "开发", "社交", "搜索"], id: \.self) { category in
                            Button {
                                model.group = category
                            } label: {
                                Text(t(category)).font(.subheadline.weight(.medium))
                                    .padding(.horizontal, 14).padding(.vertical, 9)
                                    .background(model.group == category ? Color.warm : Color.panel, in: Capsule())
                                    .foregroundStyle(model.group == category ? Color.ash : Color.quiet)
                                    .frame(minHeight: 44)
                            }
                        }
                    }
                }
            }
            VStack(spacing: 0) {
                ForEach(
                    model.selectedServices.filter { model.mainland || model.group == "全部" || model.group == $0.group }
                ) { service in
                    Line()
                    Button {
                        model.sheet = .service(service)
                    } label: {
                        HStack(spacing: 12) {
                            if service.isMainland {
                                Image(systemName: service.asset).font(.system(size: 17, weight: .medium))
                                    .frame(width: 23, height: 23).foregroundStyle(Color.quiet)
                            } else {
                                Mark(name: service.asset)
                            }
                            Text(t(service.name)).font(.body)
                            Spacer(minLength: 2)
                            if let result = model.readings[service.id] {
                                VStack(alignment: .trailing, spacing: 3) {
                                    if service.isMainland && result.latency != nil {
                                        Text(t(result.status)).font(.caption)
                                    }
                                    Text(result.latency == nil ? t(result.status) : resultText(result))
                                        .font(.subheadline.monospacedDigit())
                                }.foregroundStyle(result.tone == .good ? Color.quiet : result.tone.color)
                            } else {
                                waiting
                            }
                            chevron
                        }.frame(minHeight: 56).contentShape(Rectangle())
                    }
                }
            }
            Text(t("从本机匿名请求公开资源，每项三次。点按服务查看 HTTP 状态和每次响应时间。"))
                .font(.footnote).foregroundStyle(Color.quiet)
        }
    }

    private var speed: some View {
        let speed = model.speed
        return VStack(alignment: .leading, spacing: 22) {
            Text(t("网络测速")).font(.title2.weight(.semibold))
            VStack(alignment: .leading, spacing: 16) {
                Text(t(speed.phase)).foregroundStyle(Color.quiet)
                ProgressView(value: speed.fraction).tint(.apricot)
                metric("下载", speed.down.map { String(format: "%.1f", $0) }, "Mbps")
                Line()
                metric("上传", speed.up.map { String(format: "%.1f", $0) }, "Mbps")
                Line()
                metric("延迟", speed.latency.map(String.init), "ms")
                Line()
                metric("抖动", speed.jitter.map(String.init), "ms")
            }
            .padding(20).background(Color.panel, in: RoundedRectangle(cornerRadius: 20))
            Button {
                if model.busy { model.stop() } else { model.startSpeed() }
            } label: {
                Text(t(model.running ? "停止服务检测" : model.speedRunning ? "停止测速" : "开始测速"))
                    .font(.headline.weight(.medium)).foregroundStyle(Color.ash)
                    .frame(maxWidth: .infinity, minHeight: 52).background(Color.warm, in: Capsule())
            }
            .disabled(model.supplementRunning)
            if model.supplementRunning { Text(t("请等待出口诊断完成")).font(.footnote) }
            Text(t("使用 Cloudflare 测量 HTTPS 传输速度。一次最多请求下载 8 MiB、上传 2 MiB，另有协议开销。蜂窝网络可能产生流量费用。"))
                .font(.subheadline).lineSpacing(4).foregroundStyle(Color.quiet)
        }
    }
    private func metric(_ label: String, _ value: String?, _ unit: String) -> some View {
        HStack(alignment: .lastTextBaseline) {
            Text(t(label))
            Spacer()
            Text(value ?? "—").font(.title.monospacedDigit())
            Text(unit).font(.footnote).foregroundStyle(Color.quiet)
        }
    }
}

struct SlidingNavigation: View {
    @Binding var selection: SectionTab
    let language: Language
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.accessibilityReduceTransparency) private var solid
    @Environment(\.colorScheme) private var scheme
    @GestureState private var pointer: CGFloat?
    @ScaledMetric(relativeTo: .caption) private var scaledHeight: CGFloat = 54
    private let tabs = SectionTab.allCases
    private static let inset: CGFloat = 5

    static func tabIndex(_ x: CGFloat, width: CGFloat) -> Int {
        let slot = Int(((x - Self.inset) / max(1, width)).rounded(.down))
        return min(SectionTab.allCases.count - 1, max(0, slot))
    }

    var body: some View {
        GeometryReader { bounds in
            let inset = Self.inset
            let width = max(1, (bounds.size.width - inset * 2) / CGFloat(tabs.count))
            let index = tabs.firstIndex(of: selection) ?? 0
            let current = pointer.map { Self.tabIndex($0, width: width) } ?? index
            let target = CGFloat(index) * width
            let left = pointer.map { max(0, min($0 - inset - width / 2, width * CGFloat(tabs.count - 1))) } ?? target
            let motion = reduceMotion ? nil : Animation.spring(response: 0.32, dampingFraction: 0.82)
            ZStack(alignment: .leading) {
                Capsule()
                    .fill(Color.apricot.opacity(scheme == .dark ? 0.115 : 0.085))
                    .clipShape(Capsule())
                    .frame(width: width)
                    .offset(x: left)
                    .animation(pointer == nil ? motion : nil, value: left)
                    .allowsHitTesting(false)
                HStack(spacing: 0) {
                    ForEach(tabs, id: \.self) { tab in
                        let active = tabs[current] == tab
                        Button {
                            selection = tab
                        } label: {
                            VStack(spacing: 4) {
                                Image(systemName: tab.icon)
                                    .font(.system(size: 19, weight: active ? .medium : .regular))
                                    .frame(height: 22)
                                    .accessibilityHidden(true)
                                Text(language(tab.rawValue))
                                    .font(.caption.weight(active ? .medium : .regular))
                                    .lineLimit(1).minimumScaleFactor(0.72)
                            }
                            .frame(width: width)
                            .frame(maxHeight: .infinity)
                            .foregroundStyle(active ? Color.apricot : Color.quiet)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(selection == tab ? .isSelected : [])
                    }
                }
            }
            .padding(inset)
            .background {
                if solid {
                    Capsule().fill(Color.panel)
                } else {
                    Capsule().fill(.regularMaterial)
                        .overlay(Capsule().fill(Color.panel.opacity(0.96)))
                }
            }
            .clipShape(Capsule())
            .overlay(Capsule().stroke(Color.rule.opacity(0.68), lineWidth: 0.8))
            .contentShape(Capsule())
            .shadow(color: Color.black.opacity(scheme == .dark ? 0 : 0.022), radius: 6, y: 2)
            .highPriorityGesture(DragGesture(minimumDistance: 5, coordinateSpace: .local)
                .updating($pointer) { value, state, transaction in
                    transaction.disablesAnimations = true
                    state = value.location.x
                }
                .onEnded { value in
                    guard value.location.y > -32, value.location.y < bounds.size.height + 32 else { return }
                    selection = tabs[Self.tabIndex(value.location.x, width: width)]
                })
        }
        .frame(height: max(62, min(84, scaledHeight + Self.inset * 2)))
        .frame(maxWidth: 398)
        .padding(.horizontal, 16)
        .padding(.top, 6)
        .padding(.bottom, 10)
    }
}
