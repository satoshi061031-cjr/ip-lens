import Darwin
import Foundation
import Network

enum Lookup<Value> {
    case found(Value)
    case absent, failed
}

struct ExitChecks {
    var registration: Lookup<String>
    var reverseDNS: Lookup<[String]>
    var exposure: Lookup<[Int]>

    static func ptrQuery(_ ip: String) -> String? {
        if let v4 = IPv4Address(ip) {
            return v4.rawValue.reversed().map { String($0) }.joined(separator: ".") + ".in-addr.arpa"
        }
        if let v6 = IPv6Address(ip), !ip.contains("%") {
            let hex = v6.rawValue.map { String(format: "%02x", $0) }.joined()
            return hex.reversed().map(String.init).joined(separator: ".") + ".ip6.arpa"
        }
        return nil
    }

    struct DNSResponse: Decodable {
        struct Record: Decodable { let type: Int, data: String }
        struct DNSQuestion: Decodable { let name: String, type: Int }
        let Status: Int
        let Question: [DNSQuestion]
        let Answer: [Record]?
        func parse(query: String) -> Lookup<[String]> {
            guard let question = Question.first, question.type == 12,
                question.name.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: ".")) == query
            else { return .failed }
            if Status == 3 { return .absent }
            guard Status == 0 else { return .failed }
            let names = (Answer ?? []).filter { $0.type == 12 }
                .map { $0.data.trimmingCharacters(in: CharacterSet(charactersIn: ".")) }
                .filter { !$0.isEmpty && $0.count <= 253 }
            if !names.isEmpty { return .found(Array(Set(names)).sorted()) }
            return (Answer ?? []).contains { $0.type == 5 } ? .failed : .absent
        }
    }

    struct Registry: Decodable {
        struct Allocation: Decodable { let country: String? }
        struct Result: Decodable { let resource: String, rirs: [Allocation] }
        let status: String, data: Result
        func parse(ip: String) -> Lookup<String> {
            let address = String(data.resource.prefix { $0 != "/" })
            guard status == "ok", Client.sameIP(ip, address) else { return .failed }
            let codes = Set(
                data.rirs.compactMap { $0.country?.uppercased() }.filter {
                    Locale.Region.isoRegions.contains(Locale.Region($0)) && $0.count == 2
                        && !["ZZ", "EU", "AP"].contains($0)
                })
            if let single = codes.first, codes.count == 1 { return .found(single) }
            return codes.isEmpty ? .absent : .failed
        }
    }

    enum Origin: String {
        case consistent = "登记与定位一致"
        case differs = "登记与定位不同"
        case unknown = "无法确认"
    }

    func origin(for exit: ExitInfo) -> Origin {
        guard case .found(let registered) = registration, let located = exit.countryCode,
            located.count == 2, !["ZZ", "EU", "AP"].contains(located.uppercased())
        else { return .unknown }
        return located.uppercased() == registered ? .consistent : .differs
    }

    struct History: Decodable {
        let ip: String
        let ports: [Int]
        func parse(ip current: String) -> Lookup<[Int]> {
            guard Client.sameIP(current, ip), ports.allSatisfy({ (1...65535).contains($0) }) else { return .failed }
            return ports.isEmpty ? .absent : .found(Array(Set(ports)).sorted())
        }
    }
}

enum Sharing {
    static func isCarrierRange(_ address: IPv4Address) -> Bool {
        let bytes = address.rawValue
        return bytes[0] == 100 && (64...127).contains(Int(bytes[1]))
    }

    // Check only the presence of a shared IPv4 range on a physical interface.
    // Do not retain interface names or send interface addresses to a lookup service.
    static func hasSharedRange() -> Bool {
        var head: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&head) == 0, let first = head else { return false }
        defer { freeifaddrs(first) }
        var node: UnsafeMutablePointer<ifaddrs>? = first
        while let item = node?.pointee {
            node = item.ifa_next
            guard let addr = item.ifa_addr, Int32(addr.pointee.sa_family) == AF_INET,
                item.ifa_flags & UInt32(IFF_UP) != 0, item.ifa_flags & UInt32(IFF_RUNNING) != 0
            else { continue }
            let name = String(cString: item.ifa_name)
            guard name.hasPrefix("en") || name.hasPrefix("pdp_ip") else { continue }
            let bytes = addr.withMemoryRebound(to: sockaddr_in.self, capacity: 1) { ptr in
                withUnsafeBytes(of: ptr.pointee.sin_addr) { Data($0) }
            }
            if let address = IPv4Address(bytes), isCarrierRange(address) { return true }
        }
        return false
    }

    static func signals(_ exit: ExitInfo, carrierRange: Bool) -> [String] {
        var clues: [String] = []
        if carrierRange && IPv4Address(exit.ip) != nil { clues.append("本机接口使用运营商共享地址段") }
        if exit.flags.contains(where: { $0.id == "tor" && $0.hit && !$0.conflict }) {
            clues.append("Tor 出口标记")
        }
        if exit.flags.contains(where: { ["proxy", "vpn"].contains($0.id) && $0.hit && !$0.conflict }) {
            clues.append("代理或 VPN 标记")
        }
        return clues
    }
}

extension Client {
    // No public address input or port probing. Read the record for this session's exit only.
    private func exposure(_ exit: ExitInfo) async -> Lookup<[Int]> {
        guard let url = URL(string: "https://internetdb.shodan.io/" + exit.ip) else { return .failed }
        do {
            let (body, response) = try await session.data(for: URLRequest(url: url, timeoutInterval: 7))
            guard let http = response as? HTTPURLResponse else { return .failed }
            if http.statusCode == 404 { return .absent }
            guard http.statusCode == 200 else { return .failed }
            return try JSONDecoder().decode(ExitChecks.History.self, from: body).parse(ip: exit.ip)
        } catch { return .failed }
    }

    private func registration(_ exit: ExitInfo) async -> Lookup<String> {
        guard let url = URL(string: "https://stat.ripe.net/data/rir/data.json?resource=" + exit.ip + "&lod=2"),
            let response = try? await json(ExitChecks.Registry.self, url: url, timeout: 8)
        else { return .failed }
        return response.parse(ip: exit.ip)
    }

    private func reverseDNS(_ exit: ExitInfo) async -> Lookup<[String]> {
        guard let ptr = ExitChecks.ptrQuery(exit.ip),
            let url = URL(string: "https://dns.google/resolve?name=" + ptr + "&type=PTR"),
            let reply = try? await json(ExitChecks.DNSResponse.self, url: url, timeout: 6)
        else { return .failed }
        return reply.parse(query: ptr)
    }

    func inspect(_ exit: ExitInfo) async -> ExitChecks? {
        guard Self.sameIP(exit.ip, exit.ip), !exit.ip.contains("%") else { return nil }
        async let registry = registration(exit)
        async let names = reverseDNS(exit)
        async let ports = exposure(exit)
        return await ExitChecks(registration: registry, reverseDNS: names, exposure: ports)
    }
}
