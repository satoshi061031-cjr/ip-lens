import SwiftUI

struct InspectionView: View {
    @ObservedObject var model: Monitor
    private var t: Language { model.language }
    let item: Inspection
    @Environment(\.dismiss) var dismiss

    var body: some View {
        ZStack {
            Color.panel.ignoresSafeArea()
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text(t(item.id)).font(.title2.bold())
                    Spacer()
                    Button(t("完成")) { dismiss() }.foregroundStyle(Color.apricot).frame(minWidth: 44, minHeight: 44)
                }.padding(.top, 14)
                ScrollView {
                    VStack(alignment: .leading, spacing: 12) {
                        switch item {
                        case .ip: details
                        case .network: networkChecks
                        case .environment: environment
                        case .about: about
                        case .widgets: widgets
                        case .service(let service): serviceDetails(service)
                        }
                    }.frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 24)
                }
            }.padding(.horizontal, 20)
        }
        #if os(macOS)
            .frame(minWidth: 320, idealWidth: 378, minHeight: 380, idealHeight: 570)
        #endif
        .buttonStyle(.plain).foregroundStyle(Color.warm).tint(.apricot)
    }

    @ViewBuilder private var details: some View {
        if let ip = model.exit {
            Button {
                model.sheet = .network
            } label: {
                Label(t("出口诊断"), systemImage: "network").foregroundStyle(Color.apricot).frame(minHeight: 36)
            }
            Text(t(ip.summary.0)).font(.headline).foregroundStyle(ip.summary.1.color)
            row("ProxyCheck", ip.risk.map { "\($0) / 100" })
            row(ip.fraud?.source ?? "FFraud", ip.fraudScore.map { "\($0) / 100" })
            note("通用风险和欺诈评分来自不同数据源。分值越高，报告的风险越高。缺失项保留为未知。")
            ForEach(ip.flags) { flag in row(flag.title, flag.label, flag.tone.color) }
            Text(t("归属与地区")).font(.headline).padding(.top, 10)
            row("网络类型", ip.typeLabel)
            row("分类来源", ip.classificationSource ?? ip.source)
            row("运营商", ip.isp.map { $0 + (ip.ispBasis == "asn" ? t("（ASN 参考）") : "") })
            row("自治系统", ip.asn)
            row("ASN 组织", ip.asnOrganization)
            row("地址段持有者", ip.organization)
            row("网段", model.masked ? "已隐藏" : ip.network)
            row("地区", ip.location(t))
            row("邮编", ip.postalCode)
            row("IP 时区", ip.timezone)
            if let evidence = ip.classificationEvidence, !evidence.isEmpty {
                let lines = evidence.map { hint in
                    if t.resolvesToEnglish(), hint.hasPrefix("ProxyCheck 将此 IP") {
                        return "ProxyCheck reports this allocation as " + t(ip.typeLabel ?? "未知") + "."
                    }
                    return t(hint)
                }
                note(lines.joined(separator: " "))
            }
            note("地区为数据库估计，无法确定设备的实际位置。")
        } else {
            note(model.running ? "正在查询当前出口…" : "没有获取到 IP 信息，请返回概览重试。")
        }
    }

    private func country(_ code: String?) -> String? {
        code.map { t.locale.localizedString(forRegionCode: $0) ?? $0 }
    }

    private func lookupText<T>(_ result: Lookup<T>?, absent: String = "未查到记录", format: (T) -> String) -> String {
        guard let result else { return t(model.supplementRunning ? "查询中" : "未查询") }
        switch result {
        case .found(let value): return format(value)
        case .absent: return t(absent)
        case .failed: return t("查询失败")
        }
    }

    @ViewBuilder private var networkChecks: some View {
        if let ip = model.exit {
            let checks = model.inspection
            let placeholder = model.supplementRunning ? "查询中" : "未查询"
            row("运营商", ip.provider(t).isEmpty ? nil : ip.provider(t))
            row("运营商 IP 类型", ip.typeLabel)
            row("分类来源", ip.classificationSource ?? ip.source)
            note(
                t.resolvesToEnglish()
                    ? "Check this exit sends its IP to RIPEstat for registration, Google Public DNS for PTR and Shodan InternetDB for public port history. No active scanning."
                    : "点击查询会将本次出口 IP 交给 RIPEstat 查登记地、Google 公共 DNS 查 PTR、Shodan InternetDB 查历史端口，不发起端口扫描。")
            Button {
                model.inspect()
            } label: {
                HStack {
                    if model.supplementRunning { ProgressView().controlSize(.small) }
                    Text(t(model.supplementRunning ? "查询中" : checks == nil ? "查询当前出口" : "重新查询"))
                        .font(.headline)
                }.frame(maxWidth: .infinity, minHeight: 44)
                    .background(Color.apricot, in: Capsule()).foregroundStyle(Color.ash)
            }.disabled(model.supplementRunning || model.speedRunning)
            if model.speedRunning { note(t.resolvesToEnglish() ? "Wait until the speed test finishes." : "请等待测速完成。") }
            row("原生 IP 线索", checks?.origin(for: ip).rawValue ?? placeholder, .apricot)
            row("IP 登记地", lookupText(checks?.registration) { country($0) ?? $0 })
            row("IP 定位", country(ip.countryCode) ?? ip.country)
            note(
                t.resolvesToEnglish()
                    ? "Matching registration and geolocation countries support a local allocation. They cannot prove the address is native, residential or exclusive."
                    : "比对地址段登记国家与 IP 定位国家。一致可作原生线索，仍无法证明物理位置、家宽或独享。")
            row(
                "rDNS / PTR",
                lookupText(checks?.reverseDNS, absent: "未查到 PTR") {
                    model.masked ? t("已隐藏") : $0.joined(separator: "\n")
                })
            row(
                "公网端口记录",
                lookupText(checks?.exposure) {
                    model.masked ? t("已隐藏") : $0.map(String.init).joined(separator: ", ")
                })
            note(
                t.resolvesToEnglish()
                    ? "InternetDB updates weekly. A record may belong to a router or a previous user of this IP. Missing records do not establish that all ports are closed."
                    : "InternetDB 每周更新。历史记录可能属于路由器或该 IP 的前一位使用者。未查到记录也不能证明当前所有端口均关闭。")
            sharing(ip)
        } else {
            note(model.running ? "正在查询当前出口…" : "没有获取到 IP 信息，请返回概览重试。")
        }
    }

    @ViewBuilder private func sharing(_ ip: ExitInfo) -> some View {
        let clues = Sharing.signals(ip, carrierRange: model.sharedRange)
        let peer = model.peerAddress.trimmingCharacters(in: .whitespacesAndNewlines)
        let same = Client.sameIP(ip.ip, peer)
        row("出口共享", same ? "两台设备出口相同" : clues.isEmpty ? "无法确认" : "有共享线索", .apricot)
        if !clues.isEmpty { note(clues.map { t($0) }.joined(separator: " · ")) }
        note(
            t.resolvesToEnglish()
                ? "VPN, proxy, Tor or shared IPv4 space provide clues only. Compare the current public IP on another device at the same time to check for a shared exit. This comparison stays on this device."
                : "VPN、代理、Tor 或本机共享地址段只能提供线索，无法确认人数。可用另一台设备同时测得的公网 IP 比对，两者相同说明当时共用出口。比对仅在本机进行。")
        if !model.masked {
            TextField(t("另一台设备的公网 IP"), text: $model.peerAddress)
                .textFieldStyle(.roundedBorder).autocorrectionDisabled()
                #if os(iOS)
                    .textInputAutocapitalization(.never).keyboardType(.asciiCapable)
                #endif
            if !peer.isEmpty {
                row("本机比对", !Client.sameIP(peer, peer) ? "地址格式无效" : same ? "两台设备出口相同" : "两台设备出口不同")
            }
        }
    }

    private var osVersion: String {
        let os = ProcessInfo.processInfo.operatingSystemVersion
        return "\(os.majorVersion).\(os.minorVersion).\(os.patchVersion)"
    }

    private var environment: some View {
        let zones = Clocks(name: model.exit?.timezone)
        let language = Locale.preferredLanguages.first
        return VStack(alignment: .leading, spacing: 14) {
            row("设备时区", zones.local.identifier)
            row("IP 时区", zones.remote?.identifier)
            row("当前时差", zones.summary(in: t), .apricot)
            row("首选语言", language.flatMap { t.locale.localizedString(forIdentifier: $0) } ?? language)
            #if os(iOS)
                row("系统", "iOS " + osVersion)
            #else
                row("系统", "macOS " + osVersion)
            #endif
            row("客户端", "IP Lens " + (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0"))
            note("以同一时刻的时区偏移量计算，包含夏令时。环境信息仅在本机显示，不计入 IP 评分。")
        }
    }

    @ViewBuilder private func serviceDetails(_ service: Service) -> some View {
        row("资源", service.url.host)
        if service.isMainland {
            note("从当前设备请求各平台公开网页，记录三次响应。访客页和登录页单独标注。无法据此确认发帖、私信、播放或地区版权。")
        }
        if let result = model.readings[service.id] {
            row("连接", result.status, result.tone.color)
            if result.visitorPage {
                note(
                    t.resolvesToEnglish()
                        ? "Time includes redirects and ends when guest or sign-in page headers arrive. No login is attempted."
                        : "延迟包含中间跳转，计时到收到访客页或登录页响应头为止。不会尝试登录。")
            }
            row("响应中位数", result.latency.map { "\($0) ms" })
            ForEach(result.samples.indices, id: \.self) { index in
                row(
                    t.resolvesToEnglish() ? "Sample \(index+1)" : "第 \(index+1) 次",
                    t(result.samples[index].description)
                        + (result.samples[index].visitorPage ? " · " + t("访客或登录页") : ""))
            }
        } else {
            note(model.running ? "正在采样…" : "暂无结果，返回概览重新检测。")
        }
        if !service.isMainland {
            note("仅计入 HTTP 2xx 响应，耗时截至收到响应头。代理分流可能使不同服务走不同出口。公开资源响应无法验证账号登录或对话权限。")
        } else {
            note("仅计入 HTTP 2xx，延迟为成功响应头的中位数。存在代理分流时，不同平台可能走不同出口。")
        }
        if let host = service.url.host, let url = URL(string: "https://" + host + "/") {
            Link(t.resolvesToEnglish() ? "Open " + t(service.name) : "打开 " + service.name + " 官网", destination: url)
                .foregroundStyle(Color.apricot).frame(minHeight: 44)
        }
    }

    private var widgets: some View {
        let entry = Summary(date: model.lastScan ?? Date(), exit: model.exit, claude: model.readings["claude"])
        return VStack(alignment: .leading, spacing: 16) {
            note(t.resolvesToEnglish() ? "Preview using the current app check." : "以下预览使用应用当前的检测结果。")
            ForEach([false, true], id: \.self) { wide in
                WidgetPanel(entry: entry, wide: wide, language: t)
                    .padding(14).frame(maxWidth: wide ? 338 : 158, minHeight: 158, maxHeight: 158)
                    .background(Color.ash, in: RoundedRectangle(cornerRadius: 22))
            }
            note(
                t.resolvesToEnglish()
                    ? "Choose IP Lens · English or IP Lens · 中文 in the widget gallery. Widgets have their own language and update schedule. The small widget checks a public Claude resource. Medium also looks up your exit network and scores. Neither displays your IP or runs a speed test."
                    : "在系统小组件库搜索 IP Lens，可分别添加中文或英文版。小组件独立更新，小号请求 Claude 公开资源，中号还会查询出口网络与评分。两种尺寸都隐藏 IP，不会自动测速。")
        }
    }

    private var about: some View {
        VStack(alignment: .leading, spacing: 14) {
            Button {
                model.sheet = .widgets
            } label: {
                Label(t("小组件"), systemImage: "rectangle.grid.1x2").foregroundStyle(Color.apricot).frame(minHeight: 40)
            }
            Text(t("出口 IP 与风险")).font(.headline)
            note(
                "启动时向 IP Lens 查询当前出口。网站通过 ProxyCheck、FFraud、ipapi.is 和 ipwho.is 获取归属与风险。查询失败时使用 ipify，缺少欺诈评分时向 IPPure 获取同一出口的评分。"
            )
            note(
                t.resolvesToEnglish()
                    ? "For incomplete results, this device may ask ipwho.is for its location and ProxyCheck for the IP’s allocation and risk. Only results matching the exit IP are used."
                    : "归属或风险资料缺失时，设备会向 ipwho.is 查询归属，或将出口 IP 发给 ProxyCheck 补查。仅采用同一 IP 的结果。")
            Text(t("连通性与隐私")).font(.headline)
            note("应用在前台向 21 个服务的公开资源发起匿名请求，对方可见出口 IP。检测不使用登录凭证。本机不保存检测历史。测速仅在手动开始后联系 Cloudflare。")
            note("IP Lens 与 Anthropic 无关联。没有任何评分代表 Claude 的内部评估。")
            Link(t("打开 IP Lens 网页版"), destination: Client.site).foregroundStyle(Color.apricot)
            Link(t("查看开源项目"), destination: URL(string: "https://github.com/satoshi061031-cjr/ip-lens")!)
                .foregroundStyle(Color.apricot)
            note("地图数据来自 Natural Earth。服务标志归各自所有。")
        }
    }
    private func note(_ text: String) -> some View {
        Text(t(text)).font(.subheadline).lineSpacing(4).foregroundStyle(Color.quiet).fixedSize(
            horizontal: false, vertical: true)
    }
    private func row(_ name: String, _ value: String?, _ color: Color = .warm) -> some View {
        VStack(spacing: 12) {
            Line()
            HStack(alignment: .firstTextBaseline, spacing: 16) {
                Text(t(name)).foregroundStyle(Color.quiet).layoutPriority(1)
                Spacer(minLength: 0)
                Text(t(value ?? "未知")).multilineTextAlignment(.trailing).foregroundStyle(color).textSelection(.enabled)
            }.font(.subheadline)
        }
    }
}
