# 网络测速

点击“网络测速”的开始按钮，浏览器直接连接 Cloudflare 的公开测速节点，依次测量延迟、下载和上传。页面加载时不会自动发起测速。与服务连通性检测互斥运行，减少两组请求之间的干扰。

| 模式 | 下载测试负载上限 | 上传测试负载上限 | 最长时限 |
| --- | --- | --- | --- |
| 快速 | 20 MiB | 5 MiB | 30 秒 |
| 标准 | 60 MiB | 15 MiB | 45 秒 |

上表为应用层测试负载预算，实际网络流量另含请求、TLS 等协议开销。失败或取消的请求也占用预算，不会无限重试。测量可随时停止；未取得的值显示未知，部分结果明确标记，不会被误记为完整测试。

下载和上传使用 Mbps（每秒一百万比特），表示当前浏览器到测速节点的有效负载速率。延迟为预热后的 HTTPS 请求样本中位数，抖动为相邻样本延迟绝对差的均值，均不是 ICMP Ping。

有限体积和测试时限可能低估高速或高延迟线路。结果受 Wi-Fi、VPN、代理、分流和其他活动流量影响，不代表 ISP 合同带宽的保证。查询其他 IP 也不会切换测速流量的出口。

## 实现与数据来源

实现使用 `https://speed.cloudflare.com/__down?bytes=N` 和 `https://speed.cloudflare.com/__up?bytes=N`，不需要在源码中配置测速 Key。下载按实际读取字节计量，上传仅在主请求成功后确认速率。CORS、超时或节点不可用时会显示失败原因；节点的访问政策与持续可用性由服务方决定。

参见 [Cloudflare 官方项目](https://github.com/cloudflare/speedtest)、[请求实现](https://github.com/cloudflare/speedtest/blob/main/src/engines/BandwidthEngine/BandwidthEngine.ts)和[测量方法](https://speed.cloudflare.com/about)。

## 隐私与记录

开始测速后，Cloudflare 会收到访问者 IP 和请求元数据。本实现不调用 `__results` 结果收集接口。最近 5 次测速记录保存在当前浏览器的 `localStorage`，支持 JSON 导出；报告不包含 IP 查询的 API Key。

不要将自己的测速报告、实际 IP 或凭证提交到公开仓库。测试用例通过模拟网络验证测量、失败、取消和流量预算，不需要在线大流量请求。
