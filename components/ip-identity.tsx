"use client";

import { useLanguage } from "./language";
import { Building2, ChevronRight, Copy, Eye, EyeOff, House, MapPin, Network, RotateCw, Server, ShieldCheck } from "lucide-react";
import { assessReputation, assessPurity, describeClaude } from "@/lib/reputation.js";
import type { IPData, DiagnosticResult } from "@/hooks/use-ip-lens";
import NetworkGlobe from "./network-globe";
import DeviceEnvironment from "./device-environment";

export interface IPIdentityProps {
  readonly ip: IPData | null;
  readonly loading: boolean;
  readonly customIP: boolean;
  readonly busy: boolean;
  readonly onCopy: () => void;
  readonly onRefresh: () => void;
  readonly onDetails: () => void;
  readonly onClaude: () => void;
  readonly result?: DiagnosticResult;
  readonly running: boolean;
  readonly compact?: boolean;
  readonly masked: boolean;
  readonly onMask: () => void;
  readonly onInspect: () => void;
}

function localizedCountry(locale: string, name?: string | null, code?: string | null): string | null {
  const regionCode = code?.trim().toUpperCase();
  if (regionCode && /^[A-Z]{2}$/.test(regionCode)) {
    try {
      const translated = new Intl.DisplayNames([locale], { type: "region" }).of(regionCode);
      if (translated && translated !== regionCode) return translated;
    } catch {
      // Fall back to provider name when Intl.DisplayNames is unavailable.
    }
  }
  return name?.trim() || regionCode || null;
}

export default function IPIdentity({ip, loading, customIP, busy, onCopy, onRefresh, onDetails, onClaude, compact, result, running, masked, onMask, onInspect}: IPIdentityProps) {
  const {tr, locale, en} = useLanguage();
  const country = localizedCountry(locale, ip?.country, ip?.countryCode);
  const location = [country, ip?.region, ip?.city]
    .filter((part, index, all) => part && all.indexOf(part) === index).join(" · ");
  const asn = ip?.asn ? "AS" + String(ip.asn).replace(/^AS/i,"") : null;
  const risk = assessReputation(ip);
  const purity = assessPurity(ip);
  const connection = describeClaude(result, running);
  const TypeIcon = ip?.type === "residential" ? House : ip?.type === "datacenter" ? Server : Network;
  const address = ip?.ip;
  const addressText = masked ? (address?.includes(":") ? "••••:••••:••••" : "•••.•••.•••.•••") : address;

  return (
    <div className={compact ? "identity compact" : "identity"} aria-busy={loading}>
      <div className="identity-copy">
        <div className="address-label">
          {!compact && !customIP && <img src="/services/claude.svg" width="24" height="24" alt="" />}
          <h1>{customIP ? tr("查询的 IP 地址") : compact ? tr("当前公网 IP") : tr("Claude · IP 纯净度检测")}</h1>
          {address && <span className="ip-family">{address.includes(":") ? "IPv6" : "IPv4"}</span>}
        </div>
        <div className="address-line" aria-label={customIP ? tr("查询地址") : tr("当前公网 IP")}>
          <strong className={addressText?.includes(":") ? "address long" : "address"} aria-live="polite">
            {addressText || (loading ? <span className="skeleton-block" aria-label={tr("正在识别公网 IP")}/> : tr("暂未识别"))}
          </strong>
          {address && <div className="address-tools">
            <button className="icon-btn" aria-label={tr("复制 IP 地址")} title={tr("复制 IP 地址")} onClick={onCopy}><Copy size={18}/></button>
            <button className="icon-btn" aria-label={masked ? tr("显示 IP") : tr("隐藏 IP")} title={masked ? tr("显示 IP") : tr("隐藏 IP")} onClick={onMask}>
              {masked ? <EyeOff size={19}/> : <Eye size={19}/>}
            </button>
          </div>}
        </div>
        {!compact && <>
          <div className="facts">
            <div><MapPin size={17}/>{loading ? <span className="skeleton-block"/> : <span>{location || tr("地区未知")}</span>}</div>
            <div><Building2 size={17}/>{loading ? <span className="skeleton-block"/> : <span>
              {ip?.isp || tr("运营商未知")}{ip?.ispBasis === "asn" && tr("（ASN 参考）")}
              {asn && <small>{asn}</small>}
            </span>}</div>
          </div>
          <div className="signals">
            {loading ? <span className="skeleton-block"/> : <>
              <span><TypeIcon size={16}/>{tr(ip?.typeLabel || "类型待确认")}</span>
              <span className={purity.tone}><ShieldCheck size={16}/>{tr(purity.summary)}</span>
              <span>{tr("欺诈评分")} <b>{purity.fraud ?? "—"}</b><small>/ 100</small></span>
              <span>{tr("通用风险")} <b>{risk.score ?? "—"}</b><small>/ 100</small></span>
            </>}
          </div>
          {!customIP && <button type="button" className="claude-check" onClick={onClaude}>
            <span>{tr("Claude 连接")}</span>
            <span className={!result ? "" : connection === "资源可达" ? "clear" : "warn"}>{tr(connection)}</span>
            {result && <small>{result.successful}/{result.total}{result.latency != null ? " · " + result.latency + " ms" : ""}</small>}
            <ChevronRight size={15}/>
          </button>}
          {!customIP && <DeviceEnvironment ipZone={ip?.timezone} loading={loading} />}
          {!loading && <p className="scope-note">{en
            ? (purity.fraud == null ? "Fraud score unavailable" : "Fraud score by " + ip?.fraud?.source) + ". IP risk by ProxyCheck. Scores cannot verify account access."
            : (purity.fraud == null ? "欺诈评分暂不可用" : "欺诈评分来自 " + ip?.fraud?.source) + "，通用风险来自 ProxyCheck。分数不代表账号可用性。"}</p>}
        </>}
        <div className="identity-actions">
          {!compact && <button type="button" className="details-link" onClick={onDetails}>{tr("查看纯净度与 IP 详情")}<ChevronRight size={15}/></button>}
          {!compact && !customIP && address && <button type="button" className="details-link" onClick={onInspect}>
            <Network size={15}/>{tr("出口诊断")}
          </button>}
          {!customIP && <button type="button" className="refresh" onClick={onRefresh} disabled={loading || busy}><RotateCw size={14}/>{tr("刷新 IP")}</button>}
        </div>
      </div>
      {!compact && <div className="globe" aria-hidden="true">
        <NetworkGlobe latitude={ip?.latitude} longitude={ip?.longitude}/>
      </div>}
    </div>
  );
}
