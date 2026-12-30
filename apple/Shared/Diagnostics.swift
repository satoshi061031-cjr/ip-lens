import Foundation
import Network

struct Fraud: Decodable {
    var source: String?
    var score: Int?
    var signals: [String: Bool?]?
}

struct ExitInfo: Decodable {
    var ip: String
    var country: String?, countryCode: String?, region: String?, city: String?, postalCode: String?
    var timezone: String?, latitude: Double?, longitude: Double?
    var isp: String?, ispBasis: String?, asn: String?, asnOrganization: String?, organization: String?, network: String?
    var type: String?, typeLabel: String?, classificationSource: String?, source: String?,
        classificationEvidence: [String]?
    var riskScore: Int?, fraud: Fraud?
    var signals: [String: Bool?]?, conflicts: [String]?

    var risk: Int? { riskScore.flatMap { (0...100).contains($0) ? $0 : nil } }
    var fraudScore: Int? { fraud?.score.flatMap { (0...100).contains($0) ? $0 : nil } }
    func location(_ language: Language) -> String {
        let localized = countryCode.flatMap { language.locale.localizedString(forRegionCode: $0) }
        var parts: [String] = []
        for item in [localized ?? country, region, city].compactMap({ $0 }) where !item.isEmpty && !parts.contains(item)
        {
            parts.append(item)
        }
        return parts.isEmpty ? language("地区未知") : parts.joined(separator: " · ")
    }
    func provider(_ language: Language) -> String {
        [isp.map { $0 + (ispBasis == "asn" ? language("（ASN 参考）") : "") }, asn].compactMap { $0 }.joined(
            separator: " · ")
    }
    var flags: [Flag] {
        Flag.fields.map { key, label in
            let a = signals?[key] ?? nil
            let b = fraud?.signals?[key] ?? nil
            let disputed = conflicts?.contains(label) == true || (a != nil && b != nil && a != b)
            return Flag(id: key, title: label, first: a, second: b, conflict: disputed)
        }
    }
    var summary: (String, Tone) {
        let checks = flags
        if checks.contains(where: { ["abuser", "recentAbuse", "compromised"].contains($0.id) && $0.hit }) {
            return ("有滥用或失陷记录", .warning)
        }
        if (risk ?? 0) > 50 || (fraud?.source == "FFraud" && (fraudScore ?? 0) > 60) { return ("风险偏高", .warning) }
        if checks.contains(where: { $0.conflict }) || !(conflicts ?? []).isEmpty { return ("来源有分歧", .warning) }
        if checks.contains(where: { $0.hit && $0.id != "datacenter" }) { return ("存在风险标记", .warning) }
        if type == "datacenter" || checks.contains(where: { $0.hit }) { return ("机房网络", .warning) }
        if (risk ?? 0) > 25 || (fraud?.source == "FFraud" && (fraudScore ?? 0) > 30) { return ("中等风险", .warning) }
        if risk == nil || fraudScore == nil || fraud?.source != "FFraud" || checks.contains(where: { !$0.known }) {
            return ("数据不完整", .muted)
        }
        return ("风险较低", .good)
    }
}

enum Tone { case muted, good, warning }
struct Flag: Identifiable {
    static let fields = [
        ("vpn", "VPN"), ("proxy", "代理"), ("tor", "Tor"), ("datacenter", "机房托管"),
        ("abuser", "滥用记录"), ("recentAbuse", "近 30 天滥用"), ("compromised", "设备失陷"), ("scraper", "爬虫"),
    ]
    let id: String, title: String
    let first: Bool?, second: Bool?, conflict: Bool
    var hit: Bool { first == true || second == true }
    var known: Bool { first != nil || second != nil }
    var label: String { conflict ? "有分歧" : hit ? "已标记" : known ? "未检出" : "未知" }
    var tone: Tone { conflict || hit ? .warning : known ? .good : .muted }
}

struct Service: Identifiable, Sendable {
    let id: String, name: String, asset: String, group: String
    let url: URL
    init(_ id: String, _ name: String, _ asset: String, _ group: String, _ url: String) {
        self.id = id
        self.name = name
        self.asset = asset
        self.group = group
        self.url = URL(string: url)!
    }
    var isMainland: Bool { group == "中国大陆" }
    static let international: [Service] = [
        Service("claude", "Claude", "claude", "AI 工具", "https://claude.ai/favicon.ico"),
        Service("google", "Google", "google-icon", "搜索", "https://www.google.com/generate_204"),
        Service("youtube", "YouTube", "youtube", "影音", "https://www.youtube.com/favicon.ico"),
        Service("chatgpt", "ChatGPT", "openai", "AI 工具", "https://chatgpt.com/robots.txt"),
        Service("antigravity", "Antigravity", "antigravity", "AI 工具", "https://antigravity.google/favicon.svg"),
        Service("github", "GitHub", "github", "开发", "https://github.com/favicon.ico"),
        Service("netflix", "Netflix", "netflix", "影音", "https://www.netflix.com/favicon.ico"),
        Service("spotify", "Spotify", "spotify", "影音", "https://open.spotify.com/favicon.ico"),
        Service("x", "X", "x", "社交", "https://x.com/favicon.ico"),
        Service("reddit", "Reddit", "reddit", "社交", "https://www.reddit.com/favicon.ico"),
        Service("wikipedia", "Wikipedia", "wikipedia", "搜索", "https://www.wikipedia.org/static/favicon/wikipedia.ico"),
        Service("bing", "Bing", "bing", "搜索", "https://www.bing.com/favicon.ico"),
        Service("tiktok", "TikTok", "tiktok", "社交", "https://www.tiktok.com/favicon.ico"),
    ]
    static let mainland: [Service] = [
        Service("weixin", "微信", "message.fill", "中国大陆", "https://weixin.qq.com/"),
        Service("qq", "QQ", "bubble.left.and.bubble.right.fill", "中国大陆", "https://im.qq.com/"),
        Service("weibo", "微博", "antenna.radiowaves.left.and.right", "中国大陆", "https://weibo.com/"),
        Service("rednote", "小红书", "book.closed.fill", "中国大陆", "https://www.xiaohongshu.com/"),
        Service("douyin", "抖音", "music.note", "中国大陆", "https://www.douyin.com/"),
        Service("bilibili", "哔哩哔哩", "tv.fill", "中国大陆", "https://www.bilibili.com/"),
        Service("zhihu", "知乎", "questionmark.bubble.fill", "中国大陆", "https://www.zhihu.com/"),
        Service("kuaishou", "快手", "video.fill", "中国大陆", "https://www.kuaishou.com/"),
    ]
    static let all = international + mainland
}

struct Sample: Sendable {
    var code: Int?
    var ms: Int?
    var failure: String?
    var visitorPage = false
    static func isVisitorPage(_ url: URL?) -> Bool {
        guard let url else { return false }
        let host = url.host?.lowercased() ?? ""
        return host.hasPrefix("passport.") || host.hasPrefix("login.")
            || url.pathComponents.contains { ["login", "signin", "visitor", "passport"].contains($0.lowercased()) }
    }
    var success: Bool { code.map { (200...299).contains($0) } == true && ms != nil }
    var description: String {
        guard let code, let ms else { return failure ?? "未响应" }
        return "HTTP \(code)  ·  \(ms) ms"
    }
}

func median(_ values: [Int]) -> Int? {
    let a = values.sorted()
    guard !a.isEmpty else { return nil }
    return (a[(a.count - 1) / 2] + a[a.count / 2] + 1) / 2
}

struct Reading: Sendable {
    var samples: [Sample]
    var count: Int { samples.filter(\.success).count }
    var latency: Int? { median(samples.filter(\.success).compactMap(\.ms)) }
    var visitorPage: Bool { samples.contains { $0.success && $0.visitorPage } }
    var tone: Tone { count == samples.count && count > 0 && !visitorPage ? .good : .warning }
    var status: String {
        if visitorPage { return "访客或登录页" }
        if count > 0 { return count == samples.count ? "资源可达" : "部分响应" }
        if samples.contains(where: { [401, 403, 429, 451].contains($0.code ?? 0) }) { return "请求受限" }
        return samples.contains(where: { $0.code != nil }) ? "响应异常" : "未确认"
    }
}

struct Clocks {
    let local: TimeZone
    let remote: TimeZone?
    let date: Date
    init(name: String?, local: TimeZone = .current, now: Date = Date()) {
        self.local = local
        self.remote = name.flatMap { TimeZone(identifier: $0) }
        date = now
    }
    var summary: String { summary(in: .chinese) }
    func summary(in language: Language) -> String {
        guard let remote else { return language("时差未知") }
        let diff = (local.secondsFromGMT(for: date) - remote.secondsFromGMT(for: date)) / 60
        guard diff != 0 else { return language("当前无时差") }
        let h = abs(diff) / 60
        let m = abs(diff) % 60
        if language.resolvesToEnglish() {
            return (h > 0 ? "\(h)h " : "") + (m > 0 ? "\(m)m " : "") + (diff > 0 ? "ahead" : "behind")
        }
        return (diff > 0 ? "设备快" : "设备慢") + (h > 0 ? " \(h) 小时" : "") + (m > 0 ? " \(m) 分钟" : "")
    }
}

struct Speed {
    var latency: Int?, jitter: Int?
    var down: Double?, up: Double?
    var phase = "准备测速"
    var fraction = 0.0
}

struct Client: Sendable {
    static let site = URL(string: "https://ip-lens-jr-1113.ipbgp-llc-6836.chatgpt.site/")!
    let session: URLSession
    init(session: URLSession? = nil) {
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.urlCache = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.timeoutIntervalForResource = 18
        self.session = session ?? URLSession(configuration: config)
    }

    func json<T: Decodable>(_ type: T.Type, url: URL, timeout: Double = 12) async throws -> T {
        let (data, response) = try await session.data(for: URLRequest(url: url, timeoutInterval: timeout))
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
        return try JSONDecoder().decode(type, from: data)
    }

    static func sameIP(_ a: String, _ b: String) -> Bool {
        if let v4 = IPv4Address(a) { return v4 == IPv4Address(b) }
        if !a.contains("%"), !b.contains("%"), let v6 = IPv6Address(a) { return v6 == IPv6Address(b) }
        return false
    }

    func lookup() async throws -> ExitInfo {
        struct Basic: Decodable { let ip: String }
        struct Fallback: Decodable {
            let ip: String
            let fraudScore: Int
        }
        var info: ExitInfo
        do {
            info = try await json(ExitInfo.self, url: Self.site.appendingPathComponent("api/ip"))
            guard Self.sameIP(info.ip, info.ip) else { throw URLError(.cannotParseResponse) }
        } catch {
            try Task.checkCancellation()
            let basic = try await json(Basic.self, url: URL(string: "https://api64.ipify.org?format=json")!, timeout: 5)
            guard Self.sameIP(basic.ip, basic.ip) else { throw URLError(.cannotParseResponse) }
            info = ExitInfo(ip: basic.ip, source: "ipify")
        }
        try Task.checkCancellation()
        let original = info
        async let details = supplement(original)
        var supplementalFraud: Fraud?
        if info.fraudScore == nil,
            let raw = try? await json(Fallback.self, url: URL(string: "https://my.ippure.com/v1/info")!, timeout: 4),
            Self.sameIP(raw.ip, info.ip), (0...100).contains(raw.fraudScore)
        {
            supplementalFraud = Fraud(source: "IPPure", score: raw.fraudScore)
        }
        var merged = try await details
        if let supplementalFraud { merged.fraud = supplementalFraud }
        return merged
    }

    // Only the predefined public resources are measured. Never send the exit address
    // as a parameter, cookies, login tokens or a custom target URL.
    func probe(_ service: Service, samples: Int = 3) async throws -> Reading {
        var list: [Sample] = []
        for _ in 0..<min(3, max(1, samples)) {
            try Task.checkCancellation()
            let start = ContinuousClock.now
            do {
                let (body, response) = try await session.bytes(for: URLRequest(url: service.url, timeoutInterval: 6))
                let ms = max(1, Int((Self.seconds(start) * 1000).rounded()))
                body.task.cancel()
                list.append(
                    Sample(
                        code: (response as? HTTPURLResponse)?.statusCode, ms: ms,
                        visitorPage: Sample.isVisitorPage(response.url)))
            } catch {
                try Task.checkCancellation()
                list.append(Sample(failure: (error as? URLError)?.code == .timedOut ? "超时" : "网络错误"))
            }
        }
        return Reading(samples: list)
    }

    static func seconds(_ start: ContinuousClock.Instant) -> Double {
        let c = start.duration(to: .now).components
        return Double(c.seconds) + Double(c.attoseconds) / 1e18
    }

}

#if !WIDGET_EXTENSION
    extension Client {
        // Request budget is 8 MiB download plus 2 MiB upload, on explicit tap only.
        func speed(update: @MainActor (Speed) -> Void) async throws {
            var value = Speed()
            var times: [Int] = []
            var download = 0.0
            var upload = 0.0
            let mib = 1_048_576
            for i in 0..<11 {
                try Task.checkCancellation()
                let sending = i >= 9
                let size = i < 5 ? 0 : sending ? mib : 2 * mib
                value.phase = i < 5 ? "测量延迟" : sending ? "测试上传" : "测试下载"
                value.fraction = Double(i) / 11
                await update(value)
                let url = URL(
                    string: "https://speed.cloudflare.com/" + (sending ? "__up" : "__down")
                        + "?bytes=\(size)&id=\(UUID().uuidString)")!
                var request = URLRequest(url: url, timeoutInterval: 8)
                request.setValue("identity", forHTTPHeaderField: "Accept-Encoding")
                let start = ContinuousClock.now
                let response: URLResponse
                let data: Data
                if sending {
                    request.httpMethod = "POST"
                    request.setValue("application/octet-stream", forHTTPHeaderField: "Content-Type")
                    (data, response) = try await session.upload(for: request, from: Data(repeating: 0x5a, count: size))
                } else {
                    (data, response) = try await session.data(for: request)
                }
                let elapsed = max(0.000001, Self.seconds(start))
                guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode),
                    sending || data.count == size
                else { throw URLError(.badServerResponse) }
                if size == 0 {
                    times.append(max(1, Int((elapsed * 1000).rounded())))
                    value.latency = median(times)
                    if times.count > 1 {
                        value.jitter =
                            zip(times, times.dropFirst()).map { abs($0 - $1) }.reduce(0, +) / (times.count - 1)
                    }
                } else if sending {
                    upload += elapsed
                    value.up = Double((i - 8) * size * 8) / upload / 1e6
                } else {
                    download += elapsed
                    value.down = Double((i - 4) * size * 8) / download / 1e6
                }
            }
            value.phase = "测速完成"
            value.fraction = 1
            try Task.checkCancellation()
            await update(value)
        }
    }
#endif
