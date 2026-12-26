"use client";

import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Globe2,
  Info,
  Search,
  Square,
  Zap,
} from "lucide-react";
import SiteHeader, { type NavSection } from "@/components/site-header";
import IPIdentity from "@/components/ip-identity";
import NetworkRisk from "@/components/network-risk";
import IPOwnership from "@/components/ip-ownership";
import SpeedTest from "@/components/speed-test";
import ServiceDiagnostics from "@/components/service-diagnostics";
import LensModals, { type ActiveModal } from "@/components/lens-modals";
import { useIPLens } from "@/hooks/use-ip-lens";
import { SERVICES } from "@/lib/network.js";

const SAMPLE_IPS = ["1.1.1.1", "8.8.8.8", "2606:4700:4700::1111"] as const;

export default function Home() {
  const lens = useIPLens();
  const [active, setActive] = useState<NavSection>("overview");
  const [category, setCategory] = useState("all");
  const [serviceQuery, setServiceQuery] = useState("");
  const [listView, setListView] = useState(false);
  const [modal, setModal] = useState<ActiveModal>(null);

  const busy = lens.running || lens.speedRunning;

  function navigate(section: NavSection) {
    setActive(section);
    if (section === "history") {
      setModal({ type: "history" });
      return;
    }
    document
      .getElementById(section)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="app-shell" id="overview">
      <SiteHeader
        active={active}
        onNavigate={navigate}
        onOpenHelp={() => setModal({ type: "help" })}
        onOpenSettings={() => setModal({ type: "settings" })}
      />

      <div className="main-shell">
        <main>
          <section className="page-heading">
            <div className="hero-copy">
              <div className="hero-wordmark">
                <span className="live-dot" />
                <span>IP LENS · NETWORK INTELLIGENCE</span>
              </div>
              <h1>
                你的 IP，<span>一目了然。</span>
              </h1>
              <p className="hero-description">
                看清网络身份，感知每一次连接。从公网归属、风险画像到吞吐测速与全球服务连通，给出有据可查的实时答案。
              </p>
            </div>

            <div className="hero-actions">
              <button
                type="button"
                className={`primary-btn ${lens.running ? "stop-btn" : ""}`}
                onClick={lens.startDiagnostics}
                disabled={
                  (lens.loadingIP && !lens.running) ||
                  lens.customIP ||
                  !lens.currentIP ||
                  lens.speedRunning
                }
              >
                {lens.running ? (
                  <Square size={15} aria-hidden="true" />
                ) : (
                  <Zap size={16} aria-hidden="true" />
                )}
                <span>
                  {lens.running
                    ? `停止检测 · ${lens.progress}/${SERVICES.length}`
                    : lens.lastRun ? "重新检测服务" : "检测服务连通"}
                </span>
                {!lens.running && <ArrowRight size={16} aria-hidden="true" />}
              </button>
              <p className="hero-caption">
                <span className="live-dot" />
                <span>识别公网 IP 后自动检测 · 无需登录</span>
              </p>
            </div>
          </section>

          <div className="lookup-wrap">
            <form
              className="lookup-bar"
              onSubmit={(e) => {
                e.preventDefault();
                lens.submitQuery();
              }}
            >
              <Search size={18} aria-hidden="true" />
              <input
                aria-label="查询 IP 地址"
                placeholder="输入任意公网 IPv4 / IPv6 地址，查询归属与风险…"
                value={lens.query}
                onChange={(e) => lens.setQuery(e.target.value)}
                maxLength={60}
              />
              <span className="key-hint">IPv4 / IPv6</span>
              <button type="submit" disabled={lens.loadingIP || busy}>
                <span>查询 IP</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </form>

            <div className="sample-ips" aria-label="快捷示例 IP">
              <span>快速查询示例：</span>
              {SAMPLE_IPS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  className="sample-chip"
                  disabled={lens.loadingIP || busy}
                  onClick={() => lens.submitQuery(sample)}
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          {lens.ipError && (
            <div className="notice error" role="alert">
              <Info size={16} aria-hidden="true" />
              <span>{lens.ipError}</span>
              <button type="button" onClick={() => void lens.lookup()}>
                重新识别
              </button>
            </div>
          )}

          {lens.customIP && (
            <div className="notice" role="status">
              <Info size={16} aria-hidden="true" />
              <span>
                当前查看自定义 IP。连通性与测速仅适用于当前浏览器的真实出口。
              </span>
              <button type="button" onClick={() => void lens.lookup()}>
                返回当前出口
              </button>
            </div>
          )}

          <IPIdentity
            ip={lens.ip}
            loading={lens.loadingIP}
            customIP={lens.customIP}
            busy={busy}
            onCopy={() => void lens.copyIP()}
            onRefresh={() => void lens.lookup()}
            onOpenHelp={() => setModal({ type: "help" })}
          />

          <NetworkRisk data={lens.ip} loading={lens.loadingIP} />

          <IPOwnership
            data={lens.loadingIP ? null : lens.ip}
            loading={lens.loadingIP}
            onExport={
              lens.ip && !lens.loadingIP ? lens.exportOwnership : undefined
            }
          />

          <SpeedTest
            disabled={lens.running || lens.loadingIP}
            onRunningChange={lens.setSpeedRunning}
            sourceIP={lens.currentIP || undefined}
          />

          <ServiceDiagnostics
            onRun={lens.startDiagnostics}
            disabled={lens.loadingIP || lens.customIP || !lens.currentIP || lens.speedRunning}
            results={lens.results}
            done={lens.done}
            running={lens.running}
            progress={lens.progress}
            lastRun={lens.lastRun}
            samples={lens.samples}
            manual={lens.manual}
            category={category}
            onCategoryChange={setCategory}
            serviceQuery={serviceQuery}
            onServiceQueryChange={setServiceQuery}
            listView={listView}
            onToggleListView={() => setListView((prev) => !prev)}
            onSelectService={(serviceId) =>
              setModal({ type: "detail", serviceId })
            }
            onExport={() => lens.exportReport()}
            onOpenHelp={() => setModal({ type: "help" })}
          />

          <footer>
            <div className="footer-brand">
              <Globe2 size={16} aria-hidden="true" />
              IP LENS <span>让网络，更透明。</span>
            </div>
            <span className="footer-license">OPEN SOURCE · MIT LICENSE</span>
            <div className="footer-actions">
              <a
                href="https://github.com/satoshi061031-cjr/ip-lens"
                target="_blank"
                rel="noreferrer"
              >
                查看源码 <ArrowUpRight size={13} aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => setModal({ type: "help" })}
              >
                方法与隐私 <ArrowUpRight size={13} aria-hidden="true" />
              </button>
            </div>
          </footer>
        </main>
      </div>

      {lens.toast && (
        <div className="toast" role="status">
          <Check size={16} aria-hidden="true" />
          <span>{lens.toast}</span>
        </div>
      )}

      <LensModals
        modal={modal}
        onClose={() => setModal(null)}
        ip={lens.ip}
        samples={lens.samples}
        onSamplesChange={lens.setSamples}
        timeoutValue={lens.timeoutValue}
        onTimeoutChange={lens.setTimeoutValue}
        apiKey={lens.apiKey}
        onApiKeyChange={lens.setApiKey}
        busy={busy}
        running={lens.running}
        onApplySettings={() => {
          setModal(null);
          void lens.lookup(lens.customIP ? lens.ip?.ip || "" : "");
          lens.notify("设置已应用，正在更新 IP 数据");
        }}
        reports={lens.reports}
        onExportReport={(report) => lens.exportReport(report)}
        results={lens.results}
        manual={lens.manual}
        onRecordManual={lens.recordManual}
      />
    </div>
  );
}
