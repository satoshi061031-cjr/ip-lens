"use client";

import { ArrowUpRight, CircleHelp, Globe2, Settings2 } from "lucide-react";

import { SERVICES } from "@/lib/network.js";

export type NavSection = "overview" | "identity" | "speed-test" | "services" | "history";

export interface SiteHeaderProps {
  readonly active: NavSection;
  readonly onNavigate: (section: NavSection) => void;
  readonly onOpenHelp: () => void;
  readonly onOpenSettings: () => void;
}

const NAV_ITEMS: ReadonlyArray<{ id: NavSection; name: string; count?: number }> = [
  { id: "overview", name: "网络概览" },
  { id: "identity", name: "IP 归属" },
  { id: "speed-test", name: "网络测速" },
  { id: "services", name: "服务测试", count: SERVICES.length },
  { id: "history", name: "检测记录" },
];

export default function SiteHeader({
  active,
  onNavigate,
  onOpenHelp,
  onOpenSettings,
}: SiteHeaderProps) {
  return (
    <header className="site-header">
      <div className="header-inner">
        <a
          className="brand"
          href="#overview"
          aria-label="IP Lens 首页"
          onClick={(e) => {
            e.preventDefault();
            onNavigate("overview");
          }}
        >
          <span className="brand-icon">
            <Globe2 size={18} aria-hidden="true" />
          </span>
          <span>
            IP<span className="brand-light">LENS</span>
          </span>
        </a>

        <nav className="header-nav" aria-label="主导航">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={active === item.id ? "nav-item active" : "nav-item"}
              onClick={() => onNavigate(item.id)}
              aria-current={active === item.id ? "page" : undefined}
            >
              <span>{item.name}</span>
              {item.count !== undefined && (
                <span className="nav-count">{item.count}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="header-tools">
          <a
            className="header-source"
            href="https://github.com/satoshi061031-cjr/ip-lens"
            target="_blank"
            rel="noreferrer"
          >
            GitHub <ArrowUpRight size={14} aria-hidden="true" />
          </a>
          <button
            type="button"
            className="icon-btn"
            aria-label="查看检测说明"
            onClick={onOpenHelp}
          >
            <CircleHelp size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="打开检测设置"
            onClick={onOpenSettings}
          >
            <Settings2 size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
