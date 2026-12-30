"use client";

import { useState } from "react";
import { LanguageProvider, useLanguage } from "@/components/language";
import ExitDiagnostics from "@/components/exit-diagnostics";
import Appearance from "@/components/appearance";
import { SlidingNav } from "@/components/sliding-nav";
import { serviceSummary } from "@/lib/service-summary.js";
import { Info } from "lucide-react";
import SiteHeader, { type NavSection } from "@/components/site-header";
import IPIdentity from "@/components/ip-identity";
import NetworkRisk from "@/components/network-risk";
import IPOwnership from "@/components/ip-ownership";
import SpeedTest from "@/components/speed-test";
import ServiceDiagnostics from "@/components/service-diagnostics";
import LensModals, { type ActiveModal } from "@/components/lens-modals";
import { useIPLens } from "@/hooks/use-ip-lens";

export default function Home() {
  return <LanguageProvider><Dashboard /></LanguageProvider>;
}

function Dashboard() {
  const {tr, en} = useLanguage();
  const [masked, setMasked] = useState(false);
  const [region, setRegion] = useState<"global" | "mainland">("global");
  const lens = useIPLens();
  const [active, setActive] = useState<NavSection>("overview");
  const [category, setCategory] = useState("all");
  const [serviceQuery, setServiceQuery] = useState("");
  const [listView, setListView] = useState(false);
  const [modal, setModal] = useState<ActiveModal>(null);

  const busy = lens.running || lens.speedRunning;
  const measure = (mainland: boolean) => {
    const { total, measured, reached } = serviceSummary(lens.results, mainland);
    if (measured === total) return reached + "/" + total;
    if (!measured && !lens.running) return tr("待检测");
    return (lens.running ? tr("检测中") : (en ? "Tested" : "已测")) + " " + measured + "/" + total;
  };

  function navigate(section: NavSection) {
    setActive(section);
    window.scrollTo({top: 0, behavior: "instant"});
  }

  return (
    <div className="app-shell" id="overview">
      <a className="skip" href="#main">{tr("跳到主要内容")}</a>
      <Appearance />
      <SiteHeader active={active} onNavigate={navigate}
        onHistory={() => setModal({type:"history"})}
        onSettings={() => setModal({type:"settings"})}
        query={lens.query} onChange={lens.setQuery}
        onSubmit={() => {
          if (lens.submitQuery()) navigate("overview");
        }}
      />
      <main id="main" tabIndex={-1} className="wrap">
        {lens.ipError && <div className="notice error" role="alert">
          <Info size={16} aria-hidden="true" />
          <span>{tr(lens.ipError)}</span>
          <button type="button" disabled={busy} onClick={() => void lens.lookup()}>{tr("重新识别")}</button>
        </div>}
        {lens.customIP && <div className="notice" role="status">
          <span>{tr("查询其他 IP 时仅显示归属与风险，连通性和测速需要使用当前出口。")}</span>
          <button type="button" onClick={() => {navigate("overview");void lens.lookup();}}>{tr("返回当前出口")}</button>
        </div>}
        <section className="hero" data-enter="" hidden={active === "speed-test" || active === "services"}>
          <IPIdentity ip={lens.ip} loading={lens.loadingIP} customIP={lens.customIP} busy={busy}
            compact={active === "identity"} masked={masked} onMask={() => setMasked(value => !value)}
            onInspect={() => {
              setActive("identity");
              requestAnimationFrame(() => document.getElementById("exit-checks")?.scrollIntoView({block:"start"}));
            }}
            result={lens.results.claude} running={lens.running}
            onClaude={() => setModal({type:"detail",serviceId:"claude"})}
            onCopy={() => void lens.copyIP()} onRefresh={() => void lens.lookup()}
            onDetails={() => navigate("identity")}/>
        </section>
        {active === "identity" && <div className="detail-pane">
          <NetworkRisk data={lens.ip} loading={lens.loadingIP} />
          {!lens.customIP && lens.ip && <ExitDiagnostics key={lens.ip.ip} data={lens.ip} masked={masked}
            disabled={lens.loadingIP || lens.speedRunning} />}
          <IPOwnership data={lens.loadingIP ? null : masked && lens.ip ? {...lens.ip, network: tr("已隐藏")} : lens.ip} loading={lens.loadingIP}
            onExport={lens.ip && !lens.loadingIP ? lens.exportOwnership : undefined} />
          <button type="button" className="details-link" onClick={() => setModal({type:"help"})}>{tr("查看分类依据与数据来源")}</button>
        </div>}
        <div hidden={active !== "speed-test"} className="speed-pane">
          {lens.running && <div className="notice"><span>{tr("服务检测正在进行，完成后可以测速。")}</span>
            <button type="button" onClick={lens.startDiagnostics}>{tr("停止检测")}</button>
          </div>}
          <SpeedTest disabled={lens.running || lens.loadingIP || lens.customIP || !lens.currentIP}
            onRunningChange={lens.setSpeedRunning} sourceIP={lens.currentIP || undefined} />
        </div>
        {active === "services" && !lens.customIP && <div className="service-pane only-services">
          {lens.speedRunning && <div className="notice"><span>{tr("网络测速进行中")}</span>
            <button type="button" onClick={() => navigate("speed-test")}>{tr("查看测速")}</button>
          </div>}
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
            region={region}
            onRegionChange={value => { setRegion(value); setCategory("all"); setServiceQuery(""); }}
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
        </div>}
        {active === "overview" && !lens.customIP && (
          <button type="button" className="go-services" onClick={() => navigate("services")}>
            <span>{tr("服务连通性")}</span>
            <span>{tr("国际平台")} {measure(false)}</span>
            <span>{tr("中国大陆")} {measure(true)}</span>
            <span aria-hidden="true">›</span>
          </button>
        )}
      </main>
      <SlidingNav active={active} navigate={navigate} />
      <footer className="wrap site-footer">
        <span>IP Lens · MIT</span>
        <a href="/services/icons-credits.json" target="_blank" rel="noreferrer">{tr("服务名称与标志归各自所有")}</a>
        <a href="https://github.com/satoshi061031-cjr/ip-lens" target="_blank" rel="noreferrer">GitHub</a>
        <a href="https://github.com/satoshi061031-cjr/ip-lens/tree/main/apple" target="_blank" rel="noreferrer">{en ? "iOS & macOS source" : "iOS 与 macOS 源码"}</a>
        <button type="button" onClick={() => setModal({type:"help"})}>{tr("方法与隐私")}</button>
      </footer>

      {lens.toast && <div className="toast" role="status">{tr(lens.toast)}</div>}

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
