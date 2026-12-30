import Foundation

// Used only if the website returns incomplete results. Never mix two proxy exits.
struct GeoReply: Decodable {
    struct Connection: Decodable {
        let isp: String?
        let org: String?
        let asn: Int?
    }
    struct Zone: Decodable { let id: String? }
    let success: Bool
    let ip: String
    let country: String?, country_code: String?, region: String?, city: String?, postal: String?
    let latitude: Double?, longitude: Double?
    let connection: Connection?
    let timezone: Zone?
}

struct ProxyReply: Decodable {
    struct Key: CodingKey {
        let stringValue: String
        var intValue: Int? { nil }
        init(stringValue: String) { self.stringValue = stringValue }
        init?(intValue: Int) { return nil }
    }
    struct Network: Decodable {
        let type: String?, provider: String?, asn: String?, range: String?
    }
    struct Detections: Decodable {
        let risk: Int?
        let vpn: Bool?, proxy: Bool?, hosting: Bool?, tor: Bool?, compromised: Bool?, scraper: Bool?
    }
    struct Entry: Decodable {
        let network: Network?
        let detections: Detections?
    }
    let ip: String
    let value: Entry

    init(from decoder: Decoder) throws {
        let data = try decoder.container(keyedBy: Key.self)
        let status = try data.decode(String.self, forKey: Key(stringValue: "status"))
        guard ["ok", "warning"].contains(status),
            let key = data.allKeys.first(where: { Client.sameIP($0.stringValue, $0.stringValue) })
        else { throw URLError(.cannotParseResponse) }
        ip = key.stringValue
        value = try data.decode(Entry.self, forKey: key)
    }
}

extension ExitInfo {
    mutating func merge(geo: GeoReply) {
        guard geo.success, Client.sameIP(geo.ip, ip) else { return }
        if let code = countryCode, code != geo.country_code { return }
        if city == nil, let city = geo.city {
            self.city = city
            country = geo.country ?? country
            countryCode = geo.country_code ?? countryCode
            region = geo.region ?? region
            postalCode = geo.postal ?? postalCode
            timezone = geo.timezone?.id ?? timezone
            if let lat = geo.latitude, let lon = geo.longitude,
                abs(lat) <= 90, abs(lon) <= 180
            {
                latitude = lat
                longitude = lon
            }
        }
        if let connection = geo.connection {
            if let number = connection.asn {
                let newASN = "AS" + String(number)
                if let asn, asn != newASN { return }
                asn = newASN
            }
            if let provider = connection.isp, !provider.isEmpty, isp == nil || ispBasis == "asn" {
                isp = provider
                ispBasis = "explicit"
            }
            asnOrganization = asnOrganization ?? connection.org
        }
        if source == nil || source == "ipify" { source = "ipwho.is" }
    }

    mutating func merge(proxy reply: ProxyReply) {
        guard Client.sameIP(ip, reply.ip) else { return }
        let check = reply.value.detections
        if let value = check?.risk, (0...100).contains(value), risk == nil { riskScore = value }
        let facts: [String: Bool?] = [
            "vpn": check?.vpn, "proxy": check?.proxy, "tor": check?.tor,
            "datacenter": check?.hosting, "compromised": check?.compromised, "scraper": check?.scraper,
        ]
        var merged = signals ?? [:]
        var disputed = conflicts ?? []
        for (key, name) in Flag.fields {
            guard let incoming = facts[key] ?? nil else { continue }
            if let previous = merged[key] ?? nil, previous != incoming, !disputed.contains(name) {
                disputed.append(name)
            }
            merged[key] = incoming
        }
        signals = merged
        let net = reply.value.network
        if isp == nil, let provider = net?.provider {
            isp = provider
            ispBasis = "asn"
        }
        asn = asn ?? net?.asn
        network = network ?? net?.range
        let types = [
            "Residential": ("residential", "家庭宽带"), "Business": ("business", "商业宽带"),
            "Hosting": ("datacenter", "机房 / 数据中心"), "Wireless": ("wireless", "无线 / 移动网络"),
        ]
        if let allocation = types[net?.type ?? ""] ?? (check?.hosting == true ? types["Hosting"] : nil) {
            if let type, type != "unknown", type != allocation.0,
                !(type == "mobile" && allocation.0 == "wireless"), !disputed.contains("网络类型")
            {
                disputed.append("网络类型")
            }
            type = allocation.0
            typeLabel = allocation.1
            classificationSource = "ProxyCheck"
            classificationEvidence = ["地址分配用途和 VPN、代理标记独立判断，无法据此确认设备所在场所。"]
        }
        conflicts = disputed
    }
}

extension Client {
    func supplement(_ base: ExitInfo) async throws -> ExitInfo {
        let needsGeo = base.city == nil || base.isp == nil
        let needsRisk = base.risk == nil && base.classificationSource != "ProxyCheck"
        guard needsGeo || needsRisk else { return base }
        let address = base.ip
        guard Self.sameIP(address, address) else { throw URLError(.cannotParseResponse) }
        async let geo: GeoReply? =
            needsGeo
            ? try? await json(GeoReply.self, url: URL(string: "https://ipwho.is/")!, timeout: 4) : nil
        async let proxy: ProxyReply? =
            needsRisk
            ? try? await json(
                ProxyReply.self, url: URL(string: "https://proxycheck.io/v3/" + address + "?tag=0")!, timeout: 4) : nil
        var result = base
        if let extra = await geo { result.merge(geo: extra) }
        if let extra = await proxy { result.merge(proxy: extra) }
        try Task.checkCancellation()
        return result
    }
}
