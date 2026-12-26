"use client";

import { useRef, useState } from "react";
import {
  ArrowDownToLine,
  Columns2,
  List,
  RefreshCw,
  Search,
  Square,
  X,
} from "lucide-react";
import styles from "./service-diagnostics.module.css";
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
  { id: "all", label: "全部" },
  { id: "ai", label: "AI 工具" },
  { id: "video", label: "影音" },
  { id: "dev", label: "开发" },
  { id: "social", label: "社交" },
  { id: "search", label: "搜索" },
] as const;

const ICONS: Record<string, string> = {
  google: "google-icon", youtube: "youtube", chatgpt: "openai",
  claude: "claude", antigravity: "antigravity", github: "github",
  netflix: "netflix", spotify: "spotify", x: "x", reddit: "reddit",
  wikipedia: "wikipedia", bing: "bing", tiktok: "tiktok",
};

function describeResult(result: DiagnosticResult | undefined, running: boolean) {
  if (!result) return running ? "检测中" : "待检测";
  if (result.status === "timeout") return "超时";
  if (result.status !== "reachable") return "未确认";
  if (result.acceptance === "restricted") return "访问受限";
  return result.successful === result.total ? "可达" : "部分响应";
}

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
  const search = useRef<HTMLInputElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const reachable = done.filter((r) => r.status === "reachable").length;
  const latencies = done
    .map((r) => r.latency)
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);
  const middle = (latencies.length - 1) / 2;
  const median = latencies.length
    ? Math.round((latencies[Math.floor(middle)] + latencies[Math.ceil(middle)]) / 2)
    : null;
  const keyword = serviceQuery.trim().toLowerCase();
  const serviceList = SERVICES.filter(
    (s) =>
      (category === "all" || s.category === category) &&
      `${s.name} ${s.domain}`.toLowerCase().includes(keyword)
  );

  function closeSearch() {
    onServiceQueryChange("");
    setSearchOpen(false);
  }

  return (
    <section className={styles.section} id="services" aria-labelledby="service-heading">
      <div className={styles.head}>
        <div className={styles.title}>
          <h2 id="service-heading">服务连通性</h2>
          <span className={styles.summary} role="status">
            {running
              ? `检测中 ${progress} / ${SERVICES.length}`
              : done.length
                ? `${reachable} / ${done.length} 可达`
                : `${SERVICES.length} 项服务`}
          </span>
        </div>
        <div className={`service-actions ${styles.actions}`}>
          <button
            type="button"
            className={styles.run}
            onClick={onRun}
            disabled={!running && disabled}
          >
            {running
              ? <Square size={12} fill="currentColor" aria-hidden="true" />
              : <RefreshCw size={15} aria-hidden="true" />}
            {running ? "停止检测" : lastRun || done.length ? "重新检测" : "开始检测"}
          </button>
          <button
            type="button"
            className={styles.layout}
            onClick={onToggleListView}
            aria-label={listView ? "切换为双列" : "切换为单列"}
            title={listView ? "切换为双列" : "切换为单列"}
          >
            {listView
              ? <Columns2 size={17} aria-hidden="true" />
              : <List size={19} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className={styles.iconButton}
            onClick={onExport}
            disabled={!done.length}
            aria-label="导出报告"
            title="导出报告"
          >
            <ArrowDownToLine size={17} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className={styles.toolbar} data-search={searchOpen || !!serviceQuery}>
        <div className={styles.filters} role="group" aria-label="服务分类">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={category === c.id}
              onClick={() => onCategoryChange(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className={styles.search}>
          <button
            type="button"
            className={styles.searchButton}
            onClick={() => {
              setSearchOpen(true);
              requestAnimationFrame(() => search.current?.focus());
            }}
            aria-label="展开搜索"
            aria-expanded={searchOpen || !!serviceQuery}
          >
            <Search size={17} aria-hidden="true" />
          </button>
          <Search className={styles.searchIcon} size={16} aria-hidden="true" />
          <input
            ref={search}
            value={serviceQuery}
            onChange={(e) => onServiceQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") closeSearch();
            }}
            placeholder="搜索服务"
            aria-label="搜索服务或域名"
            autoComplete="off"
            spellCheck={false}
          />
          {(searchOpen || !!serviceQuery) && (
            <button
              type="button"
              className={styles.iconButton}
              onClick={closeSearch}
              aria-label="清除搜索"
            >
              <X size={17} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className={`service-grid ${styles.grid} ${listView ? styles.single : ""}`}>
        {serviceList.map((service) => {
          const r = results[service.id];
          const status = describeResult(r, running);
          const note = manual[service.id] === "accepted"
            ? "已确认可用"
            : manual[service.id] === "restricted" ? "已确认受限" : "";
          const count = r ? `${r.successful}/${r.total}` : "";
          const metric = r?.latency == null ? "—" : Math.round(r.latency);
          const icon = ICONS[service.id];
          return (
            <button
              type="button"
              className={`service-card ${styles.row}`}
              key={service.id}
              onClick={() => onSelectService(service.id)}
              aria-haspopup="dialog"
              aria-label={[
                service.name, status, count && `收到 ${count} 次响应`,
                r?.latency != null && `${metric} 毫秒`, note,
              ].filter(Boolean).join("，")}
              title={`${service.domain} · ${status}${count ? ' · 收到 ' + count + ' 次响应' : ''}`}
            >
              {icon && (
                // Local artwork keeps icon requests off the measured network paths.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className={styles.logo}
                  data-brand={service.id}
                  src={`/services/${icon}.svg`}
                  width={21}
                  height={21}
                  alt=""
                />
              )}
              <span className={styles.name}>
                {service.name}
                {listView && <span className={styles.domain}>{service.domain}</span>}
              </span>
              <span className={styles.sample}>
                {note || (r?.status === "reachable" && r.acceptance !== "restricted"
                  ? count : status)}
              </span>
              <span className={styles.latency}>
                {metric}{r?.latency != null && <span> ms</span>}
              </span>
              <span
                className={styles.dot}
                data-state={!r ? (running ? "testing" : "idle") : status === "可达" ? "ok" : "warning"}
              />
            </button>
          );
        })}
      </div>

      {!serviceList.length && (
        <div className={styles.empty}>
          没有匹配的服务
          <button type="button" onClick={() => { closeSearch(); onCategoryChange("all"); }}>
            重置筛选
          </button>
        </div>
      )}
      <div className={styles.note}>
        <span>
          {lastRun && `${new Date(lastRun).toLocaleTimeString("zh-CN", { hour12: false })} · `}
          每项 {done[0]?.total ?? samples} 次采样
          {median !== null && ` · 响应中位数 ${median} ms`}
        </span>
        <button type="button" onClick={onOpenHelp}>检测方法</button>
      </div>
    </section>
  );
}
