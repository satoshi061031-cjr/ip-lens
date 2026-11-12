import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IP Lens · 网络洞察",
  description: "查询公网 IP 的运营商、ASN、国家、省州、城市及近似位置，识别家宽与机房属性，实测主流服务连通性和 HTTPS 延迟。",
  other: { "theme-color": "#070e20", "color-scheme": "dark" },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">{children}</body>
    </html>
  );
}
