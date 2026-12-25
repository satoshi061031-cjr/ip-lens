import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IP Lens · 网络洞察",
  description:
    "查询公网 IP 的运营商、ASN 和近似地区，识别家宽与机房属性，测量下载速度、上传速度、HTTPS 延迟及主流服务连通性。",
  other: { "theme-color": "#09090b", "color-scheme": "dark" },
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
    <html lang="zh-CN" className="dark">
      <body className="antialiased">{children}</body>
    </html>
  );
}
