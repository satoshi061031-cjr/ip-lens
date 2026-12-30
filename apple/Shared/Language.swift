import Foundation

enum Language: String, CaseIterable {
    case system, chinese, english

    var title: String {
        switch self {
        case .system: return "跟随系统 / System"
        case .chinese: return "简体中文"
        case .english: return "English"
        }
    }

    func resolvesToEnglish(preferences: [String] = Locale.preferredLanguages) -> Bool {
        switch self {
        case .system:
            for code in preferences {
                switch Locale(identifier: code).language.languageCode?.identifier {
                case "zh": return false
                case "en": return true
                default: continue
                }
            }
            return true
        case .chinese: return false
        case .english: return true
        }
    }

    var locale: Locale {
        Locale(identifier: resolvesToEnglish() ? "en_US" : "zh_Hans_CN")
    }

    // Translate presentation only. Keep signal keys, provider names and network results intact.
    func callAsFunction(_ key: String) -> String {
        guard resolvesToEnglish() else { return key }
        return Self.translations[key] ?? key
    }

    private static let translations: [String: String] = [
        "微信": "WeChat", "微博": "Weibo", "小红书": "RedNote", "抖音": "Douyin", "哔哩哔哩": "Bilibili",
        "知乎": "Zhihu", "快手": "Kuaishou", "国际平台": "Global", "中国大陆": "Mainland China",
        "访客或登录页": "Guest / sign-in", "检测范围": "Service region",
        "从当前设备请求各平台公开网页，记录三次响应。访客页和登录页单独标注。无法据此确认发帖、私信、播放或地区版权。":
            "This device requests each public website three times. Known guest and sign-in redirects are marked. Posting, messaging, playback and geographic rights remain unverified.",
        "仅计入 HTTP 2xx，延迟为成功响应头的中位数。存在代理分流时，不同平台可能走不同出口。":
            "Latency is the median time to HTTP 2xx headers. Split routing may use a different exit for each platform.",
        "概览": "Overview", "出口诊断": "Exit diagnostics", "原生 IP · rDNS · 端口 · 共享": "Origin · PTR · Ports · Sharing",
        "请等待出口诊断完成": "Waiting for exit checks", "登记与定位一致": "Registration matches", "登记与定位不同": "Different countries",
        "无法确认": "Unconfirmed", "运营商 IP 类型": "ISP network type", "原生 IP 线索": "IP origin",
        "IP 登记地": "IP registration", "IP 定位": "IP location", "公网端口记录": "Public port history",
        "未查到记录": "No record found", "未查到 PTR": "No PTR record", "查询失败": "Lookup failed", "未查询": "Not checked",
        "出口共享": "Shared exit", "有共享线索": "Possible sharing",
        "本机接口使用运营商共享地址段": "A local interface uses shared IPv4 space",
        "代理或 VPN 标记": "Proxy or VPN flag", "Tor 出口标记": "Tor exit flag",
        "查询当前出口": "Check this exit", "重新查询": "Check again", "两台设备出口相同": "Same public address",
        "两台设备出口不同": "Different public addresses", "地址格式无效": "Invalid address",
        "另一台设备的公网 IP": "Other device’s public IP",
        "本机比对": "Compare locally", "反向解析": "Reverse DNS", "连通性": "Services", "测速": "Speed", "小组件": "Widgets",
        "方法与隐私": "Methods & privacy", "停止检测": "Stop checks", "重新检测": "Check again",
        "当前公网 IP": "Public IP", "查询中…": "Looking up…", "暂未识别": "Unavailable",
        "地址已隐藏": "Address hidden", "查询中": "Checking", "显示 IP": "Show IP", "隐藏 IP": "Hide IP",
        "复制 IP": "Copy IP", "已复制": "Copied", "通用风险": "IP risk", "欺诈评分": "Fraud score",
        "类型待确认": "Unknown type", "类型未知": "Unknown type", "运营商未知": "Unknown ISP",
        "地区未知": "Unknown location", "（ASN 参考）": " (from ASN)", "家庭宽带": "Residential",
        "商业宽带": "Business", "机房 / 数据中心": "Data center", "无线 / 移动网络": "Wireless",
        "移动网络": "Mobile", "疑似家宽": "Likely residential", "疑似机房": "Likely hosting",
        "企业 / 机构网络": "Organization", "有滥用或失陷记录": "Abuse or compromise",
        "IP 纯净度": "IP reputation", "风险偏高": "Elevated risk", "来源有分歧": "Conflicting data",
        "存在风险标记": "Risk flags", "机房网络": "Data center", "中等风险": "Moderate risk",
        "数据不完整": "Partial data", "风险较低": "Lower risk", "待确认": "Unconfirmed",
        "Claude 连接": "Claude", "设备环境": "Device", "服务连通性": "Services",
        "分数来自第三方。公开资源可达，仍需单独确认 Claude 登录和对话权限。":
            "Scores come from third parties. A response from Claude’s public site cannot confirm sign-in or chat access.",
        "更新于 ": "Updated ", "待检测": "Pending", "检测中": "Checking", "已测": "Checked",
        "全部": "All", "AI 工具": "AI", "影音": "Media", "开发": "Dev", "社交": "Social", "搜索": "Search",
        "从本机匿名请求公开资源，每项三次。点按服务查看 HTTP 状态和每次响应时间。":
            "This device requests each public resource three times without signing in. Select a service for HTTP codes and timings.",
        "网络测速": "Speed test", "下载": "Download", "上传": "Upload", "延迟": "Latency", "抖动": "Jitter",
        "停止服务检测": "Stop service checks", "停止测速": "Stop test", "开始测速": "Start test",
        "准备测速": "Ready", "测量延迟": "Measuring latency", "测试下载": "Testing download",
        "测试上传": "Testing upload", "测速完成": "Test complete", "测速已停止": "Test stopped",
        "测速中断，请检查网络后重试": "Test interrupted. Check your connection and try again.",
        "使用 Cloudflare 测量 HTTPS 传输速度。一次最多请求下载 8 MiB、上传 2 MiB，另有协议开销。蜂窝网络可能产生流量费用。":
            "Cloudflare measures HTTPS speed. Each test requests up to 8 MiB down and 2 MiB up, plus protocol overhead. Mobile data charges may apply.",
        "本次检测已停止": "Checks stopped", "出口归属信息暂不可用。": "Network details could not be retrieved.",
        "出口查询失败，仍可检测本机连通性。": "Public IP lookup failed. Service checks can still run.",
        "完成": "Done", "IP 详情": "IP details",
        "通用风险和欺诈评分来自不同数据源。分值越高，报告的风险越高。缺失项保留为未知。":
            "Different providers report IP risk and fraud scores. Higher scores mean higher reported risk. Missing values remain unknown.",
        "归属与地区": "Network & location", "网络类型": "Network type", "分类来源": "Source",
        "运营商": "ISP", "自治系统": "ASN", "ASN 组织": "ASN organization", "地址段持有者": "Range holder",
        "网段": "IP range", "已隐藏": "Hidden", "地区": "Location", "邮编": "Postal code", "IP 时区": "IP time zone",
        "地区为数据库估计，无法确定设备的实际位置。": "IP location is a database estimate and cannot pinpoint this device.",
        "正在查询当前出口…": "Looking up your public IP…",
        "没有获取到 IP 信息，请返回概览重试。": "No IP information. Try again from Overview.",
        "设备时区": "Device time zone", "当前时差": "Offset difference", "首选语言": "Preferred language",
        "系统": "System", "客户端": "App", "时差未知": "Unknown offset", "当前无时差": "Same offset",
        "以同一时刻的时区偏移量计算，包含夏令时。环境信息仅在本机显示，不计入 IP 评分。":
            "Offsets use the same instant and include daylight saving time. Device details stay on this device and do not affect IP scores.",
        "资源": "Resource", "连接": "Status", "响应中位数": "Median response", "正在采样…": "Sampling…",
        "暂无结果，返回概览重新检测。": "No results yet. Run the checks again from Overview.",
        "仅计入 HTTP 2xx 响应，耗时截至收到响应头。代理分流可能使不同服务走不同出口。公开资源响应无法验证账号登录或对话权限。":
            "Only HTTP 2xx responses count. Timing ends when headers arrive. Proxies may route services through different exits. This check cannot verify sign-in or chat access.",
        "出口 IP 与风险": "Public IP & risk",
        "启动时向 IP Lens 查询当前出口。网站通过 ProxyCheck、FFraud、ipapi.is 和 ipwho.is 获取归属与风险。查询失败时使用 ipify，缺少欺诈评分时向 IPPure 获取同一出口的评分。":
            "At launch the app asks IP Lens for the public IP. The site uses ProxyCheck, FFraud, ipapi.is and ipwho.is for network and risk details. The app falls back to ipify if lookup fails and to IPPure for a missing fraud score on the same IP.",
        "连通性与隐私": "Connectivity & privacy",
        "应用在前台向 21 个服务的公开资源发起匿名请求，对方可见出口 IP。检测不使用登录凭证。本机不保存检测历史。测速仅在手动开始后联系 Cloudflare。":
            "The app checks public resources from 21 services without login credentials. Each service sees your public IP. No test history is saved in the app. Speed tests contact Cloudflare only when started manually.",
        "IP Lens 与 Anthropic 无关联。没有任何评分代表 Claude 的内部评估。":
            "IP Lens is independent of Anthropic. These scores do not reflect Claude’s internal assessments.",
        "打开 IP Lens 网页版": "Open IP Lens on the web", "查看开源项目": "Website source code",
        "地图数据来自 Natural Earth。服务标志归各自所有。": "Map data by Natural Earth. Logos belong to their respective owners.",
        "代理": "Proxy", "机房托管": "Hosting", "滥用记录": "Abuse", "近 30 天滥用": "Abuse in 30 days",
        "设备失陷": "Compromise", "爬虫": "Scraper", "有分歧": "Disputed", "已标记": "Flagged", "未检出": "Not detected",
        "未知": "Unknown",
        "资源可达": "Reachable", "部分响应": "Partial", "请求受限": "Restricted", "响应异常": "HTTP error",
        "未确认": "Unconfirmed", "未响应": "No response", "超时": "Timeout", "网络错误": "Network error",
        "点击打开检测": "Tap to test", "等待更新": "Update pending",
        "数据源明确标记为托管 / 机房 IP。": "The provider flags this IP as hosted.",
        "数据源将所属组织或 ASN 类型标记为 hosting。": "The organization or ASN is classified as hosting.",
        "分类反映地址段用途，可能与实际使用者不同。": "Range allocation may differ from actual use.",
        "数据源明确标记为移动运营商网络。": "The provider identifies a mobile carrier.",
        "移动网络可能通过运营商级 NAT 共用出口。": "Mobile subscribers can share a public IP through carrier-grade NAT.",
        "数据源将所属组织或 ASN 类型标记为 ISP。": "The organization or ASN is classified as an ISP.",
        "ISP 地址也可用于企业宽带或转售代理，不能据此确认真实家庭用户。":
            "ISPs can also serve businesses and resold proxies. Residential use is unconfirmed.",
        "数据源将所属组织标记为企业、教育或其他机构网络。": "The provider identifies a business, school or other institution.",
        "运营商名称推断，待核验：名称与已知云服务 / 托管运营商相符。": "The name resembles a cloud or hosting provider. This is an estimate.",
        "未取得明确的地址段用途字段，推断可能受集团多种业务影响。": "Allocation is unknown. This operator may offer several services.",
        "运营商名称推断，待核验：名称与已知互联网接入运营商相符。": "The name resembles a known internet provider. This is an estimate.",
        "同一运营商可提供家宽、移动、企业线路及代理出口，无法确认实际接入用途。": "The operator may serve homes, businesses, mobile users or proxies.",
        "当前数据源未提供明确的家宽 / 机房分类依据。": "Residential or hosting use could not be established.",
        "无机房标记不等于家宽；缺失的安全标记也不等于检测阴性。": "Missing hosting or security flags cannot establish residential use or safety.",
        "ProxyCheck 检测到机房托管特征。": "ProxyCheck detected hosting characteristics.",
        "地址分配用途和 VPN、代理标记独立判断，无法据此确认设备所在场所。":
            "Allocation, VPN and proxy flags are independent. They cannot identify a physical location.",
    ]
}
