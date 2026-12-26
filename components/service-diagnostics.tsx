"use client";

import type { CSSProperties } from "react";
import {
  ArrowDownToLine,
  ArrowUpRight,
  Clock3,
  Info,
  LayoutDashboard,
  List,
  Network,
  Play,
  Search,
  Square,
  Wifi,
  Zap,
} from "lucide-react";
import { SERVICES } from "@/lib/network.js";
import type { DiagnosticResult } from "@/hooks/use-ip-lens";

export interface ServiceDiagnosticsProps {
  readonly onRun: () => void;
  readonly disabled: boolean;
  readonly results: Record<string, DiagnosticResult>;
  readonly done: DiagnosticResult[];
  readonly running: boolean;
  readonly progress: number;
  readonly lastRun: string;
  readonly samples: number;
  readonly manual: Record<string, string>;
  readonly category: string;
  readonly onCategoryChange: (category: string) => void;
  readonly serviceQuery: string;
  readonly onServiceQueryChange: (query: string) => void;
  readonly listView: boolean;
  readonly onToggleListView: () => void;
  readonly onSelectService: (id: string) => void;
  readonly onExport: () => void;
  readonly onOpenHelp: () => void;
}

const CATEGORIES = [
  { id: "all", label: "全部服务" },
  { id: "ai", label: "AI 工具" },
  { id: "video", label: "影音娱乐" },
  { id: "dev", label: "开发工具" },
  { id: "social", label: "社交平台" },
  { id: "search", label: "搜索引擎" },
] as const;

const fmt = (v: number | null | undefined) =>
  v == null ? "—" : String(Math.round(v));

export default function ServiceDiagnostics({
  onRun,
  disabled,
  results,
  done,
  running,
  progress,
  lastRun,
  samples,
  manual,
  category,
  onCategoryChange,
  serviceQuery,
  onServiceQueryChange,
  listView,
  onToggleListView,
  onSelectService,
  onExport,
  onOpenHelp,
}: ServiceDiagnosticsProps) {
  const reachable = done.filter((r) => r.status === "reachable").length;
  const latencies = done
    .map((r) => r.latency)
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);
  const median = latencies.length
    ? (latencies[Math.floor((latencies.length - 1) / 2)] +
        latencies[Math.ceil((latencies.length - 1) / 2)]) /
      2
    : null;

  const serviceList = SERVICES.filter(
    (s) =>
      (category === "all" || s.category === category) &&
      `${s.name} ${s.domain}`
        .toLowerCase()
        .includes(serviceQuery.toLowerCase())
  );

  return (
    <section className="services-section" id="services">
      <div className="section-heading">
        <div>
          <span className="section-eyebrow">SERVICE REACHABILITY</span>
          <h2>
            主流服务连通性 <span className="count-badge">{SERVICES.length}</span>
          </h2>
          <p>识别公网 IP 后，浏览器自动检测所有服务的公开资源和响应时间，无需登录。</p>
        </div>
        <div className="service-actions">
          <button
            type="button"
            className={running ? "primary-btn stop-btn" : "primary-btn"}
            onClick={onRun}
            disabled={!running && disabled}
          >
            {running ? <Square size={15} aria-hidden="true" /> : <Zap size={16} aria-hidden="true" />}
            {running ? "停止检测" : lastRun ? "重新检测全部" : "免登录检测全部"}
          </button>
          <button
            type="button"
            className="outline-btn"
            onClick={onExport}
            disabled={!done.length}
          >
            <ArrowDownToLine size={15} aria-hidden="true" />
            <span>导出报告</span>
          </button>
        </div>
      </div>

      <div className="service-summary" aria-label="服务连通性统计">
        <div className="stat-card">
          <div className="stat-card-top">
            <span>服务可达</span>
            <span className="stat-icon">
              <Wifi size={16} aria-hidden="true" />
            </span>
          </div>
          <strong>
            {done.length ? reachable : "—"}
            <small>/ {SERVICES.length}</small>
          </strong>
          <span className="stat-note">
            {running ? `测试进行中 · ${progress}/${SERVICES.length}` : "个主流服务"}
          </span>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <span>响应中位数</span>
            <span className="stat-icon">
              <Zap size={16} aria-hidden="true" />
            </span>
          </div>
          <strong>
            {fmt(median)}
            <small>ms</small>
          </strong>
          <span className="stat-note">HTTPS 成功采样中位数</span>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <span>最近检测</span>
            <span className="stat-icon">
              <Clock3 size={16} aria-hidden="true" />
            </span>
          </div>
          <strong className="stat-word">
            {running
              ? "进行中"
              : lastRun
                ? new Date(lastRun).toLocaleTimeString("zh-CN", {
                    hour12: false,
                  })
                : "尚未开始"}
          </strong>
          <span className="stat-note">{samples} 次采样 / 服务</span>
        </div>
      </div>

      <div className="service-toolbar">
        <div className="tabs" role="tablist" aria-label="服务分类">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={category === c.id}
              className={category === c.id ? "selected" : ""}
              onClick={() => onCategoryChange(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="filter-tools">
          <div className="service-search">
            <Search size={15} aria-hidden="true" />
            <input
              value={serviceQuery}
              onChange={(e) => onServiceQueryChange(e.target.value)}
              placeholder="搜索服务或域名"
              aria-label="搜索服务"
            />
          </div>
          <button
            type="button"
            className={`icon-btn ${listView ? "selected" : ""}`}
            onClick={onToggleListView}
            aria-label={listView ? "切换卡片视图" : "切换列表视图"}
          >
            {listView ? (
              <LayoutDashboard size={16} aria-hidden="true" />
            ) : (
              <List size={16} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {running && (
        <div
          className="test-progress"
          role="progressbar"
          aria-label="检测进度"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={SERVICES.length}
        >
          <i style={{ width: `${(progress / SERVICES.length) * 100}%` }} />
        </div>
      )}

      <div className={`service-grid ${listView ? "list-view" : ""}`}>
        {serviceList.map((service) => {
          const r = results[service.id];
          const good = r?.status === "reachable";
          const probing = running && !r;
          const logoColor = ["github", "x", "wikipedia"].includes(service.id)
            ? "#e4e4e7"
            : service.color;

          return (
            <button
              type="button"
              className="service-card"
              key={service.id}
              onClick={() => onSelectService(service.id)}
            >
              <div className="service-card-top">
                <span
                  className={`service-logo logo-${service.id}`}
                  style={{ "--logo-color": logoColor } as CSSProperties}
                >
                  {service.id === "youtube" ? (
                    <Play size={16} fill="currentColor" aria-hidden="true" />
                  ) : service.id === "chatgpt" ? (
                    <Network size={18} aria-hidden="true" />
                  ) : service.id === "github" ? (
                    <svg
                      width="19"
                      height="19"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.86c-2.78.6-3.37-1.18-3.37-1.18-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.64-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03A9.6 9.6 0 0 1 12 6.82a9.6 9.6 0 0 1 2.5.34c1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.85-2.34 4.69-4.57 4.94.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2z" />
                    </svg>
                  ) : (
                    service.initials
                  )}
                </span>
                <div className="service-name">
                  <h3>{service.name}</h3>
                  <span>{service.domain}</span>
                </div>
                <ArrowUpRight size={15} className="card-arrow" aria-hidden="true" />
              </div>

              <div className="service-result">
                {probing ? (
                  <>
                    <span
                      className="skeleton-block"
                      style={{ width: "74px", height: "18px" }}
                    />
                    <span
                      className="skeleton-block"
                      style={{ width: "52px", height: "22px" }}
                    />
                  </>
                ) : (
                  <>
                    <span
                      className={`service-status ${
                        good ? "good" : r ? "uncertain" : ""
                      }`}
                    >
                      <i />
                      {r
                        ? good
                          ? "资源可达"
                          : r.status === "timeout"
                            ? "请求超时"
                            : "连接未确认"
                        : "等待检测"}
                    </span>
                    <span className={`latency ${good ? "good" : ""}`}>
                      {fmt(r?.latency)}
                      <small>ms</small>
                    </span>
                  </>
                )}
              </div>

              <div className="service-card-bottom">
                <span>
                  {manual[service.id] === "accepted"
                    ? "已手动确认可用"
                    : manual[service.id] === "restricted"
                      ? "已手动确认受限"
                      : r?.acceptance === "restricted"
                        ? "服务返回限制响应"
                        : r
                          ? `收到 ${r.successful}/${r.total} 次响应`
                          : probing ? "正在采样…" : "免登录检测"}
                </span>
                <span className="sparkline">
                  {r ? (
                    r.samples.map((s, i) => (
                      <i
                        key={i}
                        className={s.status === "responded" ? "ok" : ""}
                        style={{
                          height: s.latency
                            ? Math.max(4, Math.min(18, s.latency / 60))
                            : 4,
                        }}
                      />
                    ))
                  ) : (
                    <span className="idle-line" />
                  )}
                </span>
              </div>
            </button>
          );
        })}

        {!serviceList.length && (
          <div className="empty-state">
            <Search size={24} aria-hidden="true" />
            <h3>没有找到匹配的服务</h3>
            <p>尝试调整关键词或切回全部分类。</p>
            <button
              type="button"
              className="outline-btn"
              onClick={() => {
                onServiceQueryChange("");
                onCategoryChange("all");
              }}
            >
              重置筛选
            </button>
          </div>
        )}
      </div>

      <div className="measurement-note">
        <Info size={16} aria-hidden="true" />
        <p>
          <b>读懂检测结果</b> ·
          资源可达不代表登录、播放或 AI 服务已解锁。延迟为 HTTPS
          请求耗时，取成功采样的中位数。
          <button type="button" onClick={onOpenHelp}>
            了解检测方法 <ArrowUpRight size={13} aria-hidden="true" />
          </button>
        </p>
      </div>
    </section>
  );
}
