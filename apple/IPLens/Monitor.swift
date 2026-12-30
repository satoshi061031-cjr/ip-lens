import Combine
import Foundation

@MainActor final class Monitor: ObservableObject {
    @Published var language: Language {
        didSet { defaults?.set(language.rawValue, forKey: "interfaceLanguage") }
    }
    private let defaults: UserDefaults?
    @Published var inspection: ExitChecks?
    @Published var supplementRunning = false
    @Published var peerAddress = ""
    @Published var sharedRange = false
    private var inspectionTask: Task<Void, Never>?
    @Published var exit: ExitInfo?
    @Published var readings: [String: Reading] = [:]
    @Published var running = false
    @Published var speedRunning = false
    @Published var speed = Speed()
    @Published var notice: String?
    @Published var lastScan: Date?
    @Published var masked = false
    @Published var tab: SectionTab = .overview
    @Published var sheet: Inspection?
    @Published var group = "全部"
    @Published var mainland = false
    var selectedServices: [Service] { mainland ? Service.mainland : Service.international }
    func reached(_ list: [Service]) -> Int { list.filter { (readings[$0.id]?.count ?? 0) > 0 }.count }
    func tested(_ list: [Service]) -> Int { list.filter { readings[$0.id] != nil }.count }
    @Published var copied = false
    private let client: Client
    private var work: Task<Void, Never>?
    private var generation = UUID()

    init(client: Client = Client(), defaults: UserDefaults? = .standard) {
        self.client = client
        self.defaults = defaults
        language = defaults?.string(forKey: "interfaceLanguage").flatMap(Language.init(rawValue:)) ?? .system
    }
    var reachable: Int { readings.values.filter { $0.count > 0 }.count }
    var busy: Bool { running || speedRunning }

    func inspect() {
        guard let exit, !supplementRunning && !speedRunning else { return }
        let token = generation
        supplementRunning = true
        inspection = nil
        inspectionTask = Task { [client] in
            let checks = await client.inspect(exit)
            guard !Task.isCancelled, generation == token else { return }
            inspection = checks
            supplementRunning = false
        }
    }

    func clearInspection() {
        inspectionTask?.cancel()
        inspectionTask = nil
        supplementRunning = false
        inspection = nil
        peerAddress = ""
    }

    func stop() {
        generation = UUID()
        clearInspection()
        work?.cancel()
        work = nil
        if speedRunning { speed.phase = "测速已停止" }
        if running { notice = "本次检测已停止" }
        running = false
        speedRunning = false
    }

    func refresh() {
        guard !busy else { return }
        let token = UUID()
        generation = token
        clearInspection()
        running = true
        exit = nil
        notice = nil
        readings.removeAll()
        lastScan = nil
        speed = Speed()
        work = Task { [client] in
            defer { if generation == token { running = false } }
            do {
                let data = try await client.lookup()
                guard token == generation else { return }
                exit = data
                sharedRange = Sharing.hasSharedRange()
                if data.isp == nil && data.city == nil && data.risk == nil { notice = "出口归属信息暂不可用。" }
            } catch {
                guard token == generation else { return }
                notice = "出口查询失败，仍可检测本机连通性。"
            }
            guard token == generation else { return }
            await withTaskGroup(of: (String, Reading)?.self) { group in
                // Interleave the regions so both panels show results early.
                var queue = (0..<max(Service.international.count, Service.mainland.count)).flatMap { index in
                    [Service.international, Service.mainland].compactMap { items in
                        items.indices.contains(index) ? items[index] : nil
                    }
                }.makeIterator()
                func next(_ service: Service) {
                    group.addTask {
                        guard let value = try? await client.probe(service) else { return nil }
                        return (service.id, value)
                    }
                }
                for _ in 0..<4 { if let item = queue.next() { next(item) } }
                for await result in group {
                    guard token == generation, !Task.isCancelled else {
                        group.cancelAll()
                        break
                    }
                    if let (id, value) = result { readings[id] = value }
                    if let item = queue.next() { next(item) }
                }
            }
            if token == generation { lastScan = Date() }
        }
    }

    func startSpeed() {
        guard !busy && !supplementRunning else { return }
        let token = UUID()
        generation = token
        speedRunning = true
        speed = Speed()
        work = Task { [client] in
            defer { if generation == token { speedRunning = false } }
            do {
                try await client.speed { value in
                    if self.generation == token { self.speed = value }
                }
            } catch {
                if token == generation { speed.phase = "测速中断，请检查网络后重试" }
            }
        }
    }
}
