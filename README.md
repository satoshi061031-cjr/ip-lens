# <picture><source media="(prefers-color-scheme: dark)" srcset="public/focus-dark.svg"><img src="public/focus.svg" width="36" height="36" alt=""></picture> IP Lens · 网络洞察

中英文 IP 诊断工具，支持网页、iPhone、Mac 和桌面小组件。查看公网 IP、运营商、ASN、近似地区和家宽 / 机房线索，用当前设备测量主流服务的连通性与 HTTPS 响应时间。

IP Lens checks IP ownership, network type, approximate location and HTTPS response times. The bilingual web app uses React, Vinext and Cloudflare Workers. The [iPhone, Mac and WidgetKit targets](apple/README.md) use SwiftUI. Licensed under MIT.

**[在线体验](https://ip-lens-jr-1113.ipbgp-llc-6836.chatgpt.site)** · [检测方法](#检测结果的含义) · [贡献指南](CONTRIBUTING.md) · [MIT 许可证](LICENSE)

## 图标

「焦点」以 [focus.svg](public/focus.svg) 为母版。网站页眉和 Apple 应用内标志跟随界面外观，小组件与浏览器标签跟随系统。iPhone 桌面提供浅色和深色图标，Mac 程序坞使用浅底图标。

在已安装项目依赖且可使用 `sharp@0.35.4` 的 Mac 上运行 `node scripts/render-icons.mjs apple` 可重新导出网页与 Apple 资源。省略 `apple` 时仅生成网页资源。常规构建直接使用已提交的文件，无需再次渲染。

## iPhone、Mac 和小组件

用 Xcode 打开 [apple/IPLens.xcodeproj](apple/IPLens.xcodeproj)，选择 `IPLens` 或 `IPLensMac`。最低系统版本为 iOS 17 和 macOS 14。两端均附带 WidgetKit 扩展。参见 [Apple 端运行、签名和离线测试说明](apple/README.md)。仅部署网页无需安装 Xcode。

## Claude 连接与 IP 纯净度

首页优先检测 Claude。浏览器匿名请求 claude.ai 的公开图标，显示响应次数及耗时中位数。点开「Claude 连接」可查看具体风险信号。IP Lens 独立提供检测，与 Anthropic 无关联。

- ProxyCheck 的通用风险评分为 0–100，分数越低，通用风险越低。本站分别显示 VPN、代理、Tor、托管和可用的滥用记录。数据缺失、来源冲突与未检出分开显示。
- 当前出口下，点击「设备环境」可查看浏览器报告的设备时区、首选语言、操作系统与浏览器版本。时差按同一时刻的 UTC 偏移计算，包含夏令时。时区缺失或无法识别时显示未知。部分浏览器会隐藏或简化版本。设备检测结果只在页面内存中使用，不额外上传，不计入评分、历史或导出报告。
- 公开资源响应不能验证 Claude 登录、模型权限或账号风控。代理分流时，IP 查询与 Claude 可能走不同出口。地区要求参见 [Anthropic 支持地区政策](https://www.anthropic.com/legal/supported-regions)。
- 构建前自动生成 `public/version.json`。对比它的 `revision` 即可核对两个发布版本的应用源码。更新共享文件后可执行 `node scripts/app-version.mjs`，随后用 `npm run version:check` 校验。

## 功能

- 自动识别当前公网出口，也可查询指定的公网 IPv4 / IPv6。
- 区分 ISP、ASN 运营组织、ASN 注册国家、地址段分配持有者与 CIDR 网段。
- 展示国家、省州、城市、邮编、洲、时区及近似经纬度；地图按需打开。
- 自动显示家庭宽带、商业宽带、机房或无线网络类型，以及 VPN、代理、Tor 和风险评分。
- 识别当前公网 IP 后自动测量 21 个平台，无需登录。国际平台包括 Google、YouTube、ChatGPT、Claude、Antigravity、GitHub、Netflix、Spotify、X、Reddit、Wikipedia、Bing 和 TikTok。中国大陆平台包括微信、QQ、微博、小红书、抖音、哔哩哔哩、知乎和快手。
- 在 IP 详情中按需查询登记地、rDNS 与历史端口记录，或在本机比较另一台设备的公网地址。
- 网页、iOS 和 macOS 共用极简风格。顶栏可选浅色、深色或跟随系统，界面支持简体中文和 English。偏好仅保存在本机，切换时保留当前结果。小组件跟随系统外观。
- 点按或拖动底部导航栏，在概览、连通性和测速间切换。网页支持键盘左右键，Mac 宽窗口保留分栏。概览按国际和中国大陆平台汇总实际响应数。
- 支持多次采样、并发、取消、服务筛选、手动可用性记录、浏览器历史及 JSON 导出。
- 响应式界面，无需数据库或用户账户即可自行部署。

## 快速开始

需要 Node.js **22.13 或更新版本**和 npm。

```sh
npm ci
npm run dev
```

打开终端打印的本地地址。无需 API Key 即可查询基础数据；数据源缺失的字段会显示为“未知”。项目不依赖 ChatGPT 登录、Sites 插件或任何个人站点配置。

```sh
npm test             # 核心测量、校验、归属与来源合并测试
npm run typecheck    # TypeScript 检查
npm run build        # 构建浏览器资源与 Cloudflare Worker
npm start            # 在本地运行构建产物
```

## 可选 API Key

查询使用 [ipapi.is](https://ipapi.is/developers.html)，并在需要时向 [ipwho.is](https://ipwhois.io/documentation) 请求补充数据。匿名套餐可能缺少网络类型和风险字段，具体字段与额度以[数据源说明](https://ipapi.is/free-tier.html)为准。

本地配置：

```sh
cp .dev.vars.example .dev.vars
```

在未提交的 `.dev.vars` 中设置 `IPAPI_IS_KEY`。也可以在页面“检测设置”中输入本次页面会话使用的 Key。会话 Key 优先于部署级 Key，不会写入浏览器历史或导出报告。源码中的查询逻辑不主动记录 Key；第三方与托管平台的日志政策由各平台决定。

## 部署到 Cloudflare Workers

1. 在 `wrangler.jsonc` 中设置自己的 Worker 名称。
2. 登录自己的 Cloudflare 账户：`npx wrangler login`。
3. 运行 `npm run deploy`。
4. 如需部署级 API Key，在该 Worker 的控制台设置 `IPAPI_IS_KEY` secret，并重新部署生效。

构建输出位于 `dist/client` 和 `dist/server`。发布命令使用构建自动生成的 `dist/server/wrangler.json`，而非直接发布源码入口。`.dev.vars` 只用于本地，不会自动成为线上 secret。

公开服务可以先不配置共享 Key，使用基础数据。配置共享 Key 时，所有访客会共享其额度；实际开放流量前应在托管层配置请求限流。接口的 Origin 校验仅约束浏览器来源，不是身份验证或可靠的防刷机制。

## 检测结果的含义

### 运营商和网络类型

`organization` 是地址段分配持有者，可能是客户或转售商；`asnOrganization` 是 ASN 运营组织。数据源明确提供 ISP 时使用该字段，否则以 ASN 组织作参考并标注 `ispBasis: "asn"`，不会用地址持有者冒充 ISP。

分类依据包含机房 / 移动标记及 ASN 类型。只靠名称推断时标为“疑似”并附低置信度。ISP 地址也可能用于企业宽带或代理，不能据此证明真实家庭接入。缺失的代理、VPN 等风险标记保留 `null`，不等于未被标记。

### 地区与来源

IP 地区是数据库对地址段的近似定位，可能是运营商节点或登记地址，不是设备或个人住址定位。仅返回有效的成对经纬度；缺失的区县、邮编和网段不会推测补全。ASN 注册国与 IP 使用地区单独展示。

主来源与补充来源的共同地区层级冲突时，不混合其地理字段；ASN 不一致时不拼接运营商信息。明确 ISP 只会在非空 ASN 匹配时替换 ASN 推断值。`fieldSources` 记录逐字段来源，`locationSource`、`operatorSource` 汇总来源。

### 出口诊断

点击「查询当前出口」后，网页向同源 `POST /api/ip` 提交 `{"action":"inspect-exit","ip":"页面当前地址"}`。服务端只在该地址与 Cloudflare 边缘确认的出口一致时查询下列来源。没有可信出口头、使用本地开发服务器或代理分流造成地址不一致时，接口返回 409，跳过第三方查询。自行部署时应确保入口覆盖并验证 `CF-Connecting-IP`。

- [RIPEstat](https://stat.ripe.net/docs/data-api/api-endpoints/rir) 提供地址分配登记地。与 IP 定位国家或地区一致仅是一条线索，不能证明 IP 原生性。
- [Google Public DNS](https://developers.google.com/speed/public-dns/docs/doh/json) 通过 IPv4 或 IPv6 的反向域名查询 PTR 记录。
- [Shodan InternetDB](https://internetdb.shodan.io/) 提供曾观测到的公网端口记录。应用不主动扫描端口，记录缺失也不能推断当前端口均已关闭。部署前请查看该服务的使用条件。

共享提示参考代理、VPN、Tor 标记。另一台设备同时测得的 IP 只在本机比对，不发往服务器。结果无法确定共享人数或证明出口独享。

### 连通性、延迟与接受情况

探测由**访问者浏览器直接发出**，反映当前浏览器的出口与网络路径。查询任意其他 IP 只能查询其属性，无法借此测量该远程 IP 访问网站的能力。

延迟取收到 HTTPS 响应的样本中位数，受 DNS、TCP、TLS、重定向、缓存、连接复用、代理分流和浏览器策略影响。点开平台可看每次耗时。请求跳到访客页或登录页时也能计时，只有浏览器允许读取最终网址时才能标识页面类型。失败与超时不会填成 0 ms 或模拟数据。

`no-cors` 跨域响应通常无法读取 HTTP 状态和页面内容。“资源可达”不证明登录、地区、风控、AI 服务或流媒体解锁。失败也不证明 IP 被封禁。页面提供打开官网及手动记录入口；记录只代表使用者当时的实际观察。

## API

同源 `POST /api/ip`，请求体为 JSON：

```json
{"ip":"8.8.8.8","key":"optional-session-key"}
```

省略 `ip` 时，接口只读取 Cloudflare 的 `CF-Connecting-IP`，不会信任 `X-Forwarded-For`，也不会用服务器出口代替访问者 IP。本地若没有有效出口头，浏览器会先尝试 ipify；也可手动输入地址。

拒绝内网、回环、保留地址及超过 4 KiB 的请求体。成功结果含 IP、地理、组织、分类、来源与查询时间。无 Key 结果只在 Worker 内存中按 IP 短暂缓存，最多 5 分钟、256 条；响应标为 `Cache-Control: no-store`。

## 数据与隐私

- 打开页面会联系 ipify 以识别浏览器公网 IP；被查询的 IP 会发送到 IP 数据服务。
- 识别或刷新当前公网 IP 后，浏览器会自动请求所列服务的公开资源。各服务可以看到对应的出口 IP。请求省略登录凭证和 Referer，默认每项采样 3 次，可随时停止或重新检测。上传和下载测速仍需手动启动。
- 最近 10 次完整检测可包含 IP、归属与测量结果，仅保存在当前浏览器的 `localStorage`。
- 导出的 JSON 包含被检测 IP 和归属信息。不要将自己的检测报告、Key 或 `.dev.vars` 提交到仓库。
- 无需设备定位权限，不会请求 GPS 或浏览器精确位置。

## 目录

```text
app/                     中文界面与 /api/ip
components/              运营商、地区详情组件
lib/ip-intelligence.js   公网地址校验、归属归一化与来源合并
lib/network.js           21 个服务的浏览器测量逻辑
lib/exit-checks.js       当前出口的登记、反向解析与端口记录查询
apple/                   iOS、macOS、WidgetKit 工程和测试
tests/                   不依赖在线服务的核心测试
worker/                  Cloudflare Worker 入口
wrangler.jsonc           自行部署配置
```

## 许可证

项目原创代码使用 [MIT](LICENSE)。依赖保留各自许可证，参见 [第三方声明](THIRD_PARTY_NOTICES.md)。第三方 IP 数据、服务名称与品牌标识不因本项目许可证而获得额外授权。

## ProxyCheck 自动检测

打开页面或提交公网 IP 时，服务端将该地址发送到 [ProxyCheck v3](https://proxycheck.io/api/) 并行查询，使用 `tag=0` 关闭其控制台的正向检测记录。只返回诊断需要的字段。归属查询和风险查询可独立降级，结果及 JSON 导出包含 `classificationSource`、`proxyCheck`、`riskScore` 和可用的信号来源。

- 按地址分配用途区分家庭宽带、商业宽带、机房和无线网络。VPN、代理、机房托管和 Tor 是独立标记。数据库分类不能证明设备物理位置或保证某个网站可用。
- 采用 ProxyCheck 已提供的分类和标记，缺项保留其他来源的证据。标记冲突时显示提示。风险评分只取 ProxyCheck 的 0–100 数值，按 25、50、75 分界显示等级。超时、拒绝或限额时不伪造 0 分。
- 默认使用匿名额度，按服务端请求来源计算，可能由多个用户共享。可选配置服务端密钥 `PROXYCHECK_API_KEY`，本地使用未跟踪的 `.dev.vars`，线上使用托管平台的运行时密钥。该密钥仅用于发往 ProxyCheck 的 HTTPS 查询参数，请勿在日志中记录完整请求 URL。它和 ipapi.is 的密钥互相独立。

## Network speed test

Download/upload throughput, HTTPS latency, jitter, manual start/stop, bounded data budgets and local history: [method and privacy](docs/network-speed-test.md).

## IP 纯净度与欺诈评分

当前出口和自定义公网地址都会在服务端并行查询 [FFraud](https://ffraud.com/docs/ip-intelligence)。只向其提供待查 IP，不提供用户密钥或设备数据。保留独立的 ProxyCheck 通用风险分。FFraud 欺诈分范围为 0–100，分界为 10、30、60、85。当前出口缺少有效欺诈分时，浏览器会直接查询 [IPPure](https://ippure.com/MyIP-Info-API)，只有返回地址一致才显示其分数。自定义地址不使用浏览器出口补分。Scamalytics 只在点击复核链接后打开。

点击「查看纯净度与 IP 详情」可核对 8 项证据，包括近 30 天滥用、设备失陷和机房属性。摘要优先提示滥用、失陷、高风险分与来源分歧。未获取到的数据保持未知。评分不表示平台账号封禁概率。JSON 中的 fraud 对象包含来源、状态、分数及可用标记。
