# IP Lens · Apple

iPhone 和 Mac 共用一套 SwiftUI 界面与检测逻辑。首页以 Claude 公开资源响应和第三方 IP 风险为主。支持 iOS 17、macOS 14 及以上版本，含两套 WidgetKit 扩展，采用 MIT 许可。网站源码位于 [ip-lens](https://github.com/satoshi061031-cjr/ip-lens)。

## 运行

用完整 Xcode 打开 `IPLens.xcodeproj`。建议使用 Xcode 16 或更新版本，无需安装第三方 Swift 依赖。

| Scheme | 运行目标 | 自动嵌入 |
| --- | --- | --- |
| IPLens | iPhone 模拟器或 iPhone | IPLensWidget iOS |
| IPLensMac | My Mac | IPLensWidget macOS |

真机运行时，在相应 App 与 Widget 两个目标的 Signing & Capabilities 里选择同一开发团队。如果示例标识被占用，请改为自己的唯一 Bundle ID，并保留扩展的 `.widget` 后缀。Mac 目标启用了应用沙盒和出站网络权限。工程没有内置签名身份、证书、API 密钥或 App Group。

App 首次启动自动检测。右上角地球菜单可选择界面语言和外观。默认跟随系统，也可手动选浅色或深色。偏好只保存在本机，小组件跟随系统外观。设备信息显示系统提供的首选语言。iPhone 和窄窗口的 Mac 上，点按或沿底栏滑动即可在概览、连通性、测速间切换。宽窗口保留左右分栏。点击眼睛隐藏地址、网段、PTR、端口结果和另一设备的地址输入框。演示时请留意地区和运营商仍可见。

在系统小组件库搜索 IP Lens，分别选择「IP Lens · 中文」或「IP Lens · English」。桌面语言与应用独立。小号单次测 Claude 公开资源，中号另查出口类型和两项评分。点击组件通过 `iplens://refresh` 打开主程序，空闲时重新检测。组件不显示 IP，不读取应用历史，不运行测速或额外的出口诊断。组件申请约 30 分钟后再更新，实际时间由 [WidgetKit 调度](https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date)。应用的「信息 → 小组件」用当前结果预览两种尺寸，桌面组件可能因为检测时间与采样数不同而显示不同值。

## 怎么读结果

- 设备直接匿名请求 13 个国际服务的公开资源和 8 个中国大陆平台的网页。每项三次，最多四项并发。使用临时网络会话，不带账号凭据、不保存 Cookie 和本机检测历史。请求会让服务看到连接的出口地址。VPN、分流代理、双栈和 CDN 可能导致各项请求走不同出口。
- 「中国大陆」覆盖微信、QQ、微博、小红书、抖音、哔哩哔哩、知乎、快手。记录每次 HTTP 状态和收到响应头所需时间，包含自动跳转。延迟中位数只计入 2xx，至少一次成功计入可达数。识别已知访客和登录网址，不分析网页正文，原地址直接返回的登录页、验证码或地区限制仍可能显示为可达。未验证发帖、登录、聊天、视频版权或账号权限。
- IP Lens 网站提供当前地址、地理归属、运营商、ASN、分配类型、ProxyCheck 与 FFraud 结果。数据缺失时，应用可能通过 ipify、ipwho.is、ProxyCheck 和 IPPure 补查，仅合并地址相符的数据。运营商、家庭宽带、商业宽带、机房、移动网络和 VPN 是不同的维度。两种评分均来自第三方，不能代表 Anthropic 内部风控。
- 「出口诊断」先展示 ISP 和网络类型。点「查询当前出口」才会向 [RIPEstat](https://stat.ripe.net/docs/data-api/api-endpoints/rir) 查询当前 IP 登记国家，向 [Google 公共 DNS](https://developers.google.com/speed/public-dns/docs/doh/json) 发起 IPv4 或 IPv6 PTR 反查，向 [Shodan InternetDB](https://internetdb.shodan.io/) 读取该 IP 的历史公开端口。部分地区可能无法访问这些服务。没有记录、未查询和查询失败分别显示。
- 原生线索仅比较登记国家与定位国家。登记一致不能证明物理位置或家宽属性。InternetDB 每周更新，历史端口可能属于其他设备或之前的地址持有人，不能说明当前开放或关闭。没有任意目标输入或主动端口扫描。InternetDB 免费使用条款限非商业场景，商业使用前请确认相应许可。
- 共享出口参考当前接口的 [共享 IPv4 地址段](https://www.rfc-editor.org/rfc/rfc6598.html) 以及未冲突的 Tor、VPN、代理标记，证据不足保留未知。可以粘贴另一设备同一时刻的出口做本地比对，该输入不会提交到网络。相同比对只说明两次观测的出口地址相同，不能推算共用人数或长期独享。
- 手动测速通过 Cloudflare HTTPS 进行。每轮请求 8 MiB 下载、2 MiB 上传和五个空载样本，另有协议开销。可中止，蜂窝网络可能计费。

## 开发检查

在装有 Swift 与 macOS SDK 的 Mac 上进入本目录执行 `./Tests/check.sh`。默认离线验证 IP 匹配、归属与冲突、双栈 PTR、登记地、历史端口、共享线索、跳转耗时、语言持久化、组件摘要、模拟测速与中止，并检查 Mac 组件类型。加 `--live` 会实际访问出口服务和 21 个平台，不自动运行公开端口查询或带宽测速。

```sh
xcodebuild -project IPLens.xcodeproj -scheme IPLens -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
xcodebuild -project IPLens.xcodeproj -scheme IPLensMac -destination 'platform=macOS' build
```

地图基于 Natural Earth 公有领域数据。国际服务图标由网站的 SVG 渲染，详见 `icons-credits.json`。大陆平台使用 SF Symbols 通用符号。各服务名称和商标归其所有者。

## English

Open `IPLens.xcodeproj` with Xcode. Choose **IPLens** for iPhone or **IPLensMac** for Mac. Select the same signing team for the application and its embedded extension. Use the globe menu to change language. Choose an English or Chinese widget independently in the system gallery.

Checks measure public HTTP responses including visitor and sign-in redirects. They cannot establish account access. Registration and sharing are indicators only. Optional exit checks send the current IP to RIPEstat, Google Public DNS and Shodan InternetDB. Port history is passive and may be stale. Speed tests require an explicit tap. Use `./Tests/check.sh` for the offline tests and `./Tests/check.sh --live` to include real service checks.
