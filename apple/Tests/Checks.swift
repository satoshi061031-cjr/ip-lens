// Command-line smoke checks. Never print a visitor's IP or save network responses.
import Foundation
import Network

final class MockExitChecks: URLProtocol, @unchecked Sendable {
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        let url = request.url!
        let body: String
        switch url.host {
        case "stat.ripe.net":
            precondition(url.query == "resource=192.0.2.1&lod=2")
            body = #"{"status":"ok","data":{"resource":"192.0.2.1/32","rirs":[{"country":"NL"}]}}"#
        case "dns.google":
            precondition(url.query == "name=1.2.0.192.in-addr.arpa&type=PTR")
            body =
                #"{"Status":0,"Question":[{"name":"1.2.0.192.in-addr.arpa.","type":12}],"Answer":[{"type":12,"data":"demo.example."}]}"#
        case "internetdb.shodan.io":
            precondition(url.path == "/192.0.2.1")
            body = #"{"ip":"192.0.2.1","ports":[443,80,80]}"#
        default: fatalError("Unexpected exit lookup")
        }
        let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: nil)!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(body.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }
    override func stopLoading() {}
}

final class MockSpeed: URLProtocol, @unchecked Sendable {
    override class func canInit(with request: URLRequest) -> Bool {
        request.url?.host == "speed.cloudflare.com"
    }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        let url = request.url!
        let size = Int(
            URLComponents(url: url, resolvingAgainstBaseURL: false)!.queryItems!.first { $0.name == "bytes" }!.value!)!
        let sending = request.httpMethod == "POST"
        precondition(
            sending
                ? (url.path == "/__up" && size == 1_048_576) : (url.path == "/__down" && [0, 2_097_152].contains(size)))
        let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: nil)!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        if !sending { client?.urlProtocol(self, didLoad: Data(repeating: 1, count: size)) }
        client?.urlProtocolDidFinishLoading(self)
    }
    override func stopLoading() {}
}

@main
struct Checks {
    @MainActor static func main() async throws {
        for (x, expected) in [(-40, 0), (5, 0), (104, 0), (105, 1), (156, 1), (205, 2), (400, 2)] {
            precondition(SlidingNavigation.tabIndex(CGFloat(x), width: 100) == expected)
        }
        let input = """
            {"ip":"192.0.2.1","country":"Example","asn":"AS64512","signals":{"vpn":false,"tor":null,"proxy":false},
            "riskScore":0,"fraud":{"source":"FFraud","score":7,"signals":{"vpn":true,"tor":null}}}
            """
        let decoded = try JSONDecoder().decode(ExitInfo.self, from: Data(input.utf8))
        precondition(decoded.flags.count == 8)
        precondition(decoded.risk == 0 && decoded.fraudScore == 7)
        precondition(decoded.flags[0].conflict && decoded.flags[0].hit)
        precondition(decoded.flags[2].label == "未知")
        precondition(decoded.summary.0 == "来源有分歧")
        let sampleProxy = """
            {"status":"ok","192.0.2.1":{"network":{"type":"Residential","provider":"Test"},"detections":{"vpn":true,"hosting":false,"risk":8}}}
            """
        let proxy = try JSONDecoder().decode(ProxyReply.self, from: Data(sampleProxy.utf8))
        let sampleGeo = """
            {"ip":"192.0.2.1","success":true,"city":"Sample","connection":{"isp":"Example ISP","asn":64512}}
            """
        let geo = try JSONDecoder().decode(GeoReply.self, from: Data(sampleGeo.utf8))
        var wrong = ExitInfo(ip: "192.0.2.2")
        wrong.merge(geo: geo)
        wrong.merge(proxy: proxy)
        precondition(wrong.city == nil && wrong.risk == nil && wrong.type == nil)
        var same = ExitInfo(ip: "192.0.2.1", signals: ["vpn": false])
        same.merge(proxy: proxy)
        same.merge(geo: geo)
        precondition(same.type == "residential" && same.risk == 8 && same.flags.first?.conflict == true)
        precondition(same.isp == "Example ISP" && same.city == "Sample")
        let partial = ExitInfo(ip: "192.0.2.1", riskScore: 101, fraud: Fraud(source: "IPPure", score: -1))
        precondition(partial.risk == nil && partial.fraudScore == nil)
        precondition(partial.summary.0 == "数据不完整")
        precondition(Client.sameIP("2001:db8::1", "2001:0db8:0:0:0:0:0:1"))
        precondition(!Client.sameIP("192.0.2.1", "192.0.2.2"))
        precondition(!Client.sameIP("not an ip", "not an ip"))
        precondition(Clocks(name: nil).summary == "时差未知")
        precondition(Clocks(name: "Asia/Kathmandu", local: TimeZone(secondsFromGMT: 0)!).summary == "设备慢 5 小时 45 分钟")
        precondition(median([1, 20, 10]) == 10 && median([2, 1]) == 2 && median([]) == nil)
        let blocked = Reading(samples: [Sample(code: 403, ms: 90), Sample(failure: "超时")])
        precondition(blocked.latency == nil && blocked.status == "请求受限")
        let mixed = Reading(samples: blocked.samples + [Sample(code: 204, ms: 38)])
        precondition(mixed.latency == 38 && mixed.status == "部分响应")
        precondition(Service.all.first?.id == "claude" && Set(Service.all.map(\.id)).count == 21)
        precondition(Service.mainland.count == 8 && Service.international.count == 13)
        precondition(Sample.isVisitorPage(URL(string: "https://passport.weibo.com/visitor/")))
        precondition(Sample.isVisitorPage(URL(string: "https://www.zhihu.com/signin")))
        precondition(!Sample.isVisitorPage(URL(string: "https://weixin.qq.com/")))
        precondition(Reading(samples: [Sample(code: 200, ms: 25, visitorPage: true)]).status == "访客或登录页")
        precondition(Service.all.allSatisfy { $0.url.scheme == "https" })
        let ptr = ExitChecks.ptrQuery("192.0.2.1")!
        precondition(ptr == "1.2.0.192.in-addr.arpa")
        let ptr6 = ExitChecks.ptrQuery("2001:db8::1")!
        precondition(ptr6.hasPrefix("1.0.0.") && ptr6.hasSuffix("8.b.d.0.1.0.0.2.ip6.arpa"))
        precondition(ptr6.split(separator: ".").count == 34)
        precondition(ExitChecks.ptrQuery("sample.invalid") == nil)
        let response = """
            {"Status":0,"Question":[{"name":"1.2.0.192.in-addr.arpa.","type":12}],"Answer":[{"type":12,"data":"host.example."}]}
            """
        let dns = try JSONDecoder().decode(ExitChecks.DNSResponse.self, from: Data(response.utf8))
        guard case .found(let names) = dns.parse(query: ptr), names == ["host.example"] else {
            fatalError("PTR answer")
        }
        guard case .failed = dns.parse(query: ptr6) else { fatalError("Unrelated answer") }
        let empty = ExitChecks.DNSResponse(Status: 3, Question: dns.Question, Answer: nil)
        guard case .absent = empty.parse(query: ptr) else { fatalError("NXDOMAIN") }
        let failed = ExitChecks.DNSResponse(Status: 2, Question: dns.Question, Answer: nil)
        guard case .failed = failed.parse(query: ptr) else { fatalError("DNS failure") }
        let db = ExitChecks.History(ip: "192.0.2.1", ports: [443, 80, 80])
        guard case .found([80, 443]) = db.parse(ip: decoded.ip), case .failed = db.parse(ip: "192.0.2.2")
        else { fatalError("Unmatched history") }
        let record = ExitChecks.Registry(
            status: "ok", data: .init(resource: "192.0.2.1/32", rirs: [.init(country: "NL")]))
        let check = ExitChecks(registration: record.parse(ip: decoded.ip), reverseDNS: .absent, exposure: .absent)
        precondition(check.origin(for: .init(ip: decoded.ip, countryCode: "NL")) == .consistent)
        precondition(check.origin(for: .init(ip: decoded.ip, countryCode: "AU")) == .differs)
        precondition(check.origin(for: decoded) == .unknown)
        precondition(Sharing.isCarrierRange(IPv4Address("100.64.0.1")!))
        precondition(Sharing.isCarrierRange(IPv4Address("100.127.255.254")!))
        precondition(!Sharing.isCarrierRange(IPv4Address("100.128.1.1")!))
        precondition(!Sharing.isCarrierRange(IPv4Address("192.168.1.7")!))
        precondition(Sharing.signals(decoded, carrierRange: false).isEmpty)
        precondition(Sharing.signals(decoded, carrierRange: true).count == 1)
        let guest = Reading(samples: [
            Sample(code: 200, ms: 50, visitorPage: true), Sample(code: 200, ms: 65, visitorPage: true),
            Sample(code: 403, ms: 10),
        ])
        precondition(guest.visitorPage && guest.latency == 58 && guest.count == 2)
        let simulated = URLSessionConfiguration.ephemeral
        simulated.protocolClasses = [MockExitChecks.self]
        let session = URLSession(configuration: simulated)
        let state = Monitor(client: Client(session: session), defaults: nil)
        state.exit = decoded
        state.peerAddress = "192.0.2.2"
        state.inspect()
        precondition(state.supplementRunning)
        while state.supplementRunning { try await Task.sleep(for: .milliseconds(10)) }
        guard let details = state.inspection,
            case .found("NL") = details.registration,
            case .found(["demo.example"]) = details.reverseDNS,
            case .found([80, 443]) = details.exposure
        else { fatalError("Exit checks") }
        state.clearInspection()
        precondition(state.inspection == nil && state.peerAddress.isEmpty)
        state.inspect()
        state.stop()
        try await Task.sleep(for: .milliseconds(20))
        precondition(!state.supplementRunning && state.inspection == nil)
        session.finishTasksAndInvalidate()
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [MockSpeed.self]
        let fake = Client(session: URLSession(configuration: config))
        var updates: [Speed] = []
        try await fake.speed { updates.append($0) }
        precondition(updates.filter { $0.phase == "测试下载" }.count == 4)
        precondition(updates.filter { $0.phase == "测试上传" }.count == 2)
        precondition(updates.last?.fraction == 1 && updates.last?.up != nil && updates.last?.down != nil)
        let trial = Monitor(client: fake, defaults: nil)
        precondition(!Language.system.resolvesToEnglish(preferences: ["zh-Hans-CN", "en"]))
        precondition(Language.system.resolvesToEnglish(preferences: ["en-AU", "zh-Hans"]))
        precondition(Language.system.resolvesToEnglish(preferences: ["fr-FR"]))
        precondition(Language.english(blocked.status) == "Restricted")
        precondition(Language.english(decoded.summary.0) == "Conflicting data")
        precondition(Language.english("家庭宽带") == "Residential")
        precondition(Language.english("商业宽带") == "Business")
        precondition(Language.chinese("家庭宽带") == "家庭宽带")
        precondition(
            Clocks(name: "Asia/Kathmandu", local: TimeZone(secondsFromGMT: 0)!).summary(in: .english) == "5h 45m behind"
        )
        let preferences = "dev.iplens.tests." + UUID().uuidString
        let prefs = UserDefaults(suiteName: preferences)!
        let first = Monitor(client: fake, defaults: prefs)
        first.language = .english
        let later = Monitor(client: fake, defaults: prefs)
        precondition(later.language == .english)
        prefs.removePersistentDomain(forName: preferences)
        trial.readings["claude"] = mixed
        trial.language = .english
        precondition(trial.reachable == 1 && !trial.busy)
        let summary = Summary(date: Date(), exit: decoded, claude: mixed)
        precondition(summary.latency == 38 && summary.risk == 0 && summary.fraud == 7)
        precondition(!String(describing: summary).contains(decoded.ip))
        trial.startSpeed()
        precondition(trial.speedRunning)
        trial.stop()
        try await Task.sleep(for: .milliseconds(50))
        precondition(!trial.speedRunning && trial.speed.phase == "测速已停止" && trial.speed.down == nil)
        print(
            "Offline checks passed, including origin, PTR, sharing, port records, language, widgets, simulated speed and cancellation"
        )
        guard CommandLine.arguments.contains("--live") else { return }
        let model = Monitor()
        model.refresh()
        while model.running { try await Task.sleep(for: .milliseconds(100)) }
        print(
            "IP obtained:", model.exit != nil, "location available:", model.exit?.city != nil, "ISP:",
            model.exit?.isp != nil, "risk:", model.exit?.risk != nil, "fraud:", model.exit?.fraudScore != nil)
        print("Services finished:", model.readings.count, "2xx:", model.reachable)
        for service in Service.mainland {
            if let r = model.readings[service.id] { print(service.id, r.count, r.latency ?? -1, r.status) }
        }
        if let result = model.readings["claude"] { print("Claude", result.samples.map(\.description)) }
        precondition(!model.speedRunning && model.speed.down == nil && model.speed.up == nil)
        precondition(model.readings.count == Service.all.count)
        precondition(model.readings.values.allSatisfy { $0.samples.count == 3 })
    }
}
