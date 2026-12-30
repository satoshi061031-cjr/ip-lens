"use client";

import { useLanguage } from "./language";
import { useRef, useState } from "react";
import {
  Antenna, BookOpen, CircleHelp, Film, MessageCircle, MessagesSquare, Music2, Tv, type LucideIcon,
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
  readonly region: "global" | "mainland";
  readonly onRegionChange: (region: "global" | "mainland") => void;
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

const SYMBOLS: Record<string, LucideIcon> = {
  weixin: MessageCircle, qq: MessagesSquare, weibo: Antenna, rednote: BookOpen,
  douyin: Music2, bilibili: Tv, zhihu: CircleHelp, kuaishou: Film,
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
  region, onRegionChange, category,
  onCategoryChange,
  serviceQuery,
  onServiceQueryChange,
  listView,
  onToggleListView,
  onSelectService,
  onExport,
  onOpenHelp,
}: ServiceDiagnosticsProps) {
  const {tr,en,locale} = useLanguage();
  const search = useRef<HTMLInputElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const mainland = region === "mainland";
  const inRegion = SERVICES.filter(s => (s.category === "mainland") === mainland);
  const measured = inRegion.flatMap(s => results[s.id] ? [results[s.id]] : []);
  const reachable = measured.filter(r => r.status === "reachable").length;
  const latencies = measured
    .map((r) => r.latency)
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);
  const middle = (latencies.length - 1) / 2;
  const median = latencies.length
    ? Math.round((latencies[Math.floor(middle)] + latencies[Math.ceil(middle)]) / 2)
    : null;
  const keyword = serviceQuery.trim().toLowerCase();
  const serviceList = inRegion.filter(
    (s) =>
      (category === "all" || s.category === category) &&
      `${s.name} ${s.english || ""} ${s.domain}`.toLowerCase().includes(keyword)
  );

  function closeSearch() {
    onServiceQueryChange("");
    setSearchOpen(false);
  }

  return (
    <section className={styles.section} id="services" aria-labelledby="service-heading">
      <div className={styles.head}>
        <div className={styles.title}>
          <h2 id="service-heading">{tr("服务连通性")}</h2>
          <span className={styles.summary} role="status">
            {running && measured.length < inRegion.length
              ? `${tr("检测中")} ${measured.length} / ${inRegion.length}`
              : measured.length
                ? `${reachable} / ${measured.length} ${tr("有响应")}`
                : `${inRegion.length} ${tr("项服务")}`}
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
            {running ? tr("停止检测") : lastRun || done.length ? tr("重新检测") : tr("开始检测")}
          </button>
          <button
            type="button"
            className={styles.layout}
            onClick={onToggleListView}
            aria-label={listView ? tr("切换为双列") : tr("切换为单列")}
            title={listView ? tr("切换为双列") : tr("切换为单列")}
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
            aria-label={tr("导出报告")}
            title={tr("导出报告")}
          >
            <ArrowDownToLine size={17} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className={styles.regions} role="group" aria-label={tr("检测范围")}>
        {(["global", "mainland"] as const).map(area => {
          const list = SERVICES.filter(s => (s.category === "mainland") === (area === "mainland"));
          const count = list.filter(s => results[s.id]?.status === "reachable").length;
          return <button key={area} type="button" aria-pressed={region === area}
            onClick={() => { closeSearch(); onRegionChange(area); }}>
            {tr(area === "mainland" ? "中国大陆" : "国际平台")}
            <span>{done.length ? count + "/" : ""}{list.length}</span>
          </button>;
        })}
      </div>
      <div className={styles.toolbar} data-search={searchOpen || !!serviceQuery}>
        {mainland ? <p className={styles.regionHint}>
          {en ? "Public web entry points, including redirects. The browser may hide the final page and status."
              : "测量公开网页入口，包含跳转耗时。跨域时可能无法识别登录页或读取状态码。"}
        </p> : <div className={styles.filters} role="group" aria-label={tr("服务分类")}>
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={category === c.id}
              onClick={() => onCategoryChange(c.id)}
            >
              {tr(c.label)}
            </button>
          ))}
        </div>}
        <div className={styles.search}>
          <button
            type="button"
            className={styles.searchButton}
            onClick={() => {
              setSearchOpen(true);
              requestAnimationFrame(() => search.current?.focus());
            }}
            aria-label={tr("展开搜索")}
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
            placeholder={tr("搜索服务")}
            aria-label={tr("搜索服务或域名")}
            autoComplete="off"
            spellCheck={false}
          />
          {(searchOpen || !!serviceQuery) && (
            <button
              type="button"
              className={styles.iconButton}
              onClick={closeSearch}
              aria-label={tr("清除搜索")}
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
            ? tr("已确认可用")
            : manual[service.id] === "restricted" ? tr("已确认受限") : "";
          const count = r ? `${r.successful}/${r.total}` : "";
          const metric = r?.latency == null ? "—" : Math.round(r.latency);
          const icon = ICONS[service.id];
          const Symbol = SYMBOLS[service.id];
          const name = en && service.english ? service.english : service.name;
          const visitor = r?.samples?.some(sample => sample.landing === "visitor");
          return (
            <button
              type="button"
              className={`service-card ${styles.row}`}
              key={service.id}
              onClick={() => onSelectService(service.id)}
              aria-haspopup="dialog"
              aria-label={[
                name, tr(status), count && (en ? count + " responses" : `收到 ${count} 次响应`),
                r?.latency != null && `${metric} ms`, tr(note),
              ].filter(Boolean).join(en ? ", " : "，")}
              title={[service.domain, tr(status), count].filter(Boolean).join(" · ")}
            >
              {Symbol && <Symbol size={21} className={styles.symbol} aria-hidden />}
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
                {name}
                {listView && <span className={styles.domain}>{service.domain}</span>}
              </span>
              <span className={styles.sample}>
                {note || (visitor ? tr("访客或登录页") : r?.status === "reachable" && r.acceptance !== "restricted"
                  ? count : tr(status))}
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
          {tr("没有匹配的服务")}
          <button type="button" onClick={() => { closeSearch(); onCategoryChange("all"); }}>
            {tr("重置筛选")}
          </button>
        </div>
      )}
      <div className={styles.note}>
        <span>
          {lastRun && `${new Date(lastRun).toLocaleTimeString(locale, { hour12: false })} · `}
          {en ? `${done[0]?.total ?? samples} samples per site` : `每项 ${done[0]?.total ?? samples} 次采样`}
          {median !== null && ` · ${tr("响应中位数")} ${median} ms`}
        </span>
        <button type="button" onClick={onOpenHelp}>{tr("检测方法")}</button>
      </div>
    </section>
  );
}
