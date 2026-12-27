import type { Metadata } from "next";
import "./globals.css";

const title = "IP Lens · Claude 连接与 IP 纯净度检测";
const description = "检查公网 IP 的通用风险、VPN 和代理标记，比较设备与出口 IP 的时区，测量 Claude 等服务的公开资源响应与延迟。";
export const metadata: Metadata = {
  title, description,
  other: { "page-type": "software", "site-kind": "software", "theme-color": "#090e17", "color-scheme": "dark" },
  icons: { icon: "/favicon.svg" },
  openGraph: { type: "website", title, description },
};

export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) {
  return (
    <html lang="zh-CN" className="dark" data-type="software" data-radius="sharp">
      <body className="antialiased">
        <a className="skip" href="#main">跳到主要内容</a>
        {children}
      </body>
    </html>
  );
}
