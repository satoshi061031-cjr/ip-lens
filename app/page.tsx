"use client";

import { useState } from "react";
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
  const lens = useIPLens();
  const [active, setActive] = useState<NavSection>("overview");
  const [category, setCategory] = useState("all");
  const [serviceQuery, setServiceQuery] = useState("");
  const [listView, setListView] = useState(false);
  const [modal, setModal] = useState<ActiveModal>(null);

  const busy = lens.running || lens.speedRunning;

  function navigate(section: NavSection) {
    setActive(section);
    window.scrollTo({top: 0, behavior: "instant"});
  }

  return (
    <div className="app-shell" id="overview">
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
          <span>{lens.ipError}</span>
          <button type="button" disabled={busy} onClick={() => void lens.lookup()}>重新识别</button>
        </div>}
        {lens.customIP && <div className="notice" role="status">
          <span>查询其他 IP 时仅显示归属与风险，连通性和测速需要使用当前出口。</span>
          <button type="button" onClick={() => {navigate("overview");void lens.lookup();}}>返回当前出口</button>
        </div>}
        <section className="hero" data-enter="" hidden={active === "speed-test"}>
          <IPIdentity ip={lens.ip} loading={lens.loadingIP} customIP={lens.customIP} busy={busy}
            compact={active === "identity"}
            result={lens.results.claude} running={lens.running}
            onClaude={() => setModal({type:"detail",serviceId:"claude"})}
            onCopy={() => void lens.copyIP()} onRefresh={() => void lens.lookup()}
            onDetails={() => navigate("identity")}/>
        </section>
        {active === "identity" && <div className="detail-pane">
          <NetworkRisk data={lens.ip} loading={lens.loadingIP} />
          <IPOwnership data={lens.loadingIP ? null : lens.ip} loading={lens.loadingIP}
            onExport={lens.ip && !lens.loadingIP ? lens.exportOwnership : undefined} />
          <button type="button" className="details-link" onClick={() => setModal({type:"help"})}>查看分类依据与数据来源</button>
        </div>}
        <div hidden={active !== "speed-test"} className="speed-pane">
          {lens.running && <div className="notice"><span>服务检测正在进行，完成后可以测速。</span>
            <button type="button" onClick={lens.startDiagnostics}>停止检测</button>
          </div>}
          <SpeedTest disabled={lens.running || lens.loadingIP || lens.customIP || !lens.currentIP}
            onRunningChange={lens.setSpeedRunning} sourceIP={lens.currentIP || undefined} />
        </div>
        {active === "overview" && !lens.customIP && <div className="service-pane">
          {lens.speedRunning && <div className="notice"><span>网络测速进行中</span>
            <button type="button" onClick={() => navigate("speed-test")}>查看测速</button>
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
      </main>
      <footer className="wrap site-footer">
        <span>IP Lens · MIT</span>
        <a href="/services/icons-credits.json" target="_blank" rel="noreferrer">服务名称与标志归各自所有</a>
        <a href="https://github.com/satoshi061031-cjr/ip-lens" target="_blank" rel="noreferrer">GitHub</a>
        <button type="button" onClick={() => setModal({type:"help"})}>方法与隐私</button>
      </footer>

      {lens.toast && <div className="toast" role="status">{lens.toast}</div>}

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
