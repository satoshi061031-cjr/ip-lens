import type { Metadata } from "next";
import "./globals.css";

const title = "IP Lens · Claude 连接与 IP 纯净度检测";
const description = "检查公网 IP 的通用风险、VPN 和代理标记，比较设备与出口 IP 的时区，测量 Claude 等服务的公开资源响应与延迟。";
export const metadata: Metadata = {
  title, description,
  other: { "page-type": "software", "site-kind": "software", "theme-color": "#f7f8f9", "color-scheme": "light dark" },
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico?v=focus", sizes: "16x16 32x32 48x48", type: "image/x-icon" },
      { url: "/favicon.svg?v=focus", sizes: "any", type: "image/svg+xml" },
    ],
    apple: { url: "/apple-touch-icon.png?v=focus", sizes: "180x180", type: "image/png" },
  },
  openGraph: { type: "website", title, description },
};

export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning data-type="software" data-radius="sharp">
      <head>
        <script dangerouslySetInnerHTML={{__html: `try {
          var choice = localStorage.getItem("iplens-appearance");
          document.documentElement.dataset.appearance =
            choice === "dark" || (choice !== "light" && matchMedia("(prefers-color-scheme: dark)").matches)
              ? "dark" : "light";
        } catch {}`}} />
      </head>
      <body className="antialiased">

        {children}
      </body>
    </html>
  );
}
