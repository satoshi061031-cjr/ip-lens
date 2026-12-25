"use client";

import {
  Check,
  Copy,
  Globe2,
  House,
  Info,
  MapPin,
  Network,
  Radio,
  RotateCw,
  Server,
} from "lucide-react";
import type { IPData } from "@/hooks/use-ip-lens";

export interface IPIdentityProps {
  readonly ip: IPData | null;
  readonly loading: boolean;
  readonly customIP: boolean;
  readonly busy: boolean;
  readonly onCopy: () => void;
  readonly onRefresh: () => void;
  readonly onOpenHelp: () => void;
}

function localizedCountry(name?: string | null, code?: string | null): string | null {
  const regionCode = code?.trim().toUpperCase();
  if (regionCode && /^[A-Z]{2}$/.test(regionCode)) {
    try {
      const translated = new Intl.DisplayNames(["zh-CN"], { type: "region" }).of(regionCode);
      if (translated && translated !== regionCode) return translated;
    } catch {
      // Fall back to provider name when Intl.DisplayNames is unavailable.
    }
  }
  return name?.trim() || regionCode || null;
}

function WorldMap() {
  return (
    <svg className="world-map" viewBox="0 0 440 220" aria-hidden="true">
      <defs>
        <pattern id="dots" width="6" height="6" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.3" fill="currentColor" />
        </pattern>
        <mask id="land">
          <path
            fill="white"
            d="M32 49l33-22 31 3 15 19 35 5 10 18-22 19-25 2-10 27-20 3-9-21-27-13-5-21zm68 77 23 2 22 23-3 31-17 31-13-20-1-24-15-22zm44-103 25-9 14 13-14 25-19-8zm54 31 17-14 33 5 14 12 34-23 47 9 17 13 35 1 20 26-15 27-31-1-15 16-29-3-9 21-20-12-13-27-21-3-14-18-23 9-27-5zm25 44 34 5 19 22-12 40-17 25-20-12-4-33-15-27zm96 37 22 8 5 17-12 8-11-16zm26 38 37-13 29 19-6 23-39 1-17-16z"
          />
        </mask>
      </defs>
      <rect width="440" height="220" fill="url(#dots)" mask="url(#land)" />
    </svg>
  );
}

export default function IPIdentity({
  ip,
  loading,
  customIP,
  busy,
  onCopy,
  onRefresh,
  onOpenHelp,
}: IPIdentityProps) {
  const identity = loading ? null : ip;
  const typeIcon =
    identity?.type === "datacenter" ? (
      <Server size={22} aria-hidden="true" />
    ) : identity?.type === "residential" ? (
      <House size={22} aria-hidden="true" />
    ) : identity?.type === "mobile" || identity?.type === "wireless" ? (
      <Radio size={22} aria-hidden="true" />
    ) : (
      <Network size={22} aria-hidden="true" />
    );

  const locationLabel = identity
    ? [
        localizedCountry(identity.country, identity.countryCode),
        identity.region,
        identity.city,
      ]
        .filter((v, i, arr): v is string => Boolean(v) && arr.indexOf(v) === i)
        .join(" · ") || "位置信息暂不可用"
    : null;

  const asnDisplay = identity?.asn
    ? String(identity.asn).startsWith("AS")
      ? String(identity.asn)
      : `AS${identity.asn}`
    : "—";

  return (
    <section className="identity-grid" id="identity" aria-busy={loading}>
      <div className="panel ip-card">
        <div className="panel-top">
          <span className="card-label">
            <Globe2 size={16} aria-hidden="true" />
            {customIP ? "IP 地址查询" : "当前公网 IP"}
          </span>
          <span className="pill neutral">{identity?.version || "AUTO"}</span>
        </div>

        <div className="ip-main">
          {loading ? (
            <div className="ip-address" aria-label="正在识别公网 IP">
              <span
                className="skeleton-block"
                style={{ width: "260px", height: "38px" }}
              />
            </div>
          ) : (
            <div
              className={`ip-address ${identity?.ip?.includes(":") ? "ipv6" : ""}`}
            >
              <span>{identity?.ip || "暂未识别"}</span>
              <button
                type="button"
                className="copy-btn"
                aria-label="复制 IP 地址"
                onClick={onCopy}
                disabled={!identity}
              >
                <Copy size={16} aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="ip-location">
            <MapPin size={15} aria-hidden="true" />
            {loading ? (
              <span
                className="skeleton-block"
                style={{ width: "220px", height: "18px" }}
              />
            ) : (
              <>
                <span>{locationLabel}</span>
                {identity && (
                  <>
                    <span className="location-dot" />
                    <span className="muted">{identity.detectionSource}</span>
                  </>
                )}
              </>
            )}
          </div>
        </div>

        <div className="ip-details">
          <div>
            <span>
              {identity?.ispBasis === "asn"
                ? "运营商参考（ASN）"
                : "网络运营商（ISP）"}
            </span>
            {loading ? (
              <span
                className="skeleton-block"
                style={{ width: "160px", height: "20px", marginTop: "2px" }}
              />
            ) : (
              <strong title={identity?.isp || undefined}>
                {identity?.isp || "未知"}
              </strong>
            )}
          </div>
          <div>
            <span>自治系统 ASN</span>
            {loading ? (
              <span
                className="skeleton-block"
                style={{ width: "86px", height: "20px", marginTop: "2px" }}
              />
            ) : (
              <strong className="mono-val">{asnDisplay}</strong>
            )}
          </div>
          <div>
            <span>所在时区</span>
            {loading ? (
              <span
                className="skeleton-block"
                style={{ width: "130px", height: "20px", marginTop: "2px" }}
              />
            ) : (
              <strong className="mono-val">{identity?.timezone || "—"}</strong>
            )}
          </div>
        </div>

        <WorldMap />

        <div className="ip-source">
          <span className="tiny-dot" />
          <span>
            {identity
              ? `数据来源 ${identity.source || "IP 数据库"}`
              : "连接公开 IP 数据源"}
          </span>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading || busy}
            aria-label="刷新当前 IP"
          >
            <RotateCw size={13} aria-hidden="true" />
            <span>刷新</span>
          </button>
        </div>
      </div>

      <div className="panel type-card">
        <div className="panel-top">
          <span className="card-label">网络身份</span>
          <button
            type="button"
            className="icon-btn ghost"
            onClick={onOpenHelp}
            aria-label="查看网络分类说明"
          >
            <Info size={16} aria-hidden="true" />
          </button>
        </div>

        <div
          className={`type-symbol ${identity?.type === "datacenter" ? "server" : ""}`}
        >
          {typeIcon}
          <span className="symbol-check">
            {identity?.confidence === "low" ||
            identity?.type === "unknown" ||
            !identity ? (
              <Info size={10} aria-hidden="true" />
            ) : (
              <Check size={10} aria-hidden="true" />
            )}
          </span>
        </div>

        {loading ? (
          <>
            <span
              className="skeleton-block"
              style={{ width: "120px", height: "28px", marginTop: "16px" }}
            />
            <span
              className="skeleton-block"
              style={{ width: "92px", height: "24px", marginTop: "10px" }}
            />
            <span
              className="skeleton-block"
              style={{ width: "100%", height: "42px", marginTop: "12px" }}
            />
          </>
        ) : (
          <>
            <h2>{identity?.typeLabel || "类型待确认"}</h2>
            <span
              className={`pill ${
                !identity ||
                identity.type === "unknown" ||
                identity.confidence === "low"
                  ? "neutral"
                  : "green"
              }`}
            >
              {!identity || identity.type === "unknown"
                ? "等待数据支持"
                : identity.confidence === "low"
                  ? "名称推断 · 待核验"
                  : identity.classificationSource || "数据库分类参考"}
            </span>
            <p>
              {identity?.classificationEvidence?.[0] ||
                "暂无足够的网络类型数据。"}
            </p>
          </>
        )}

        <button type="button" className="text-link" onClick={onOpenHelp}>
          查看判断依据
        </button>
      </div>
    </section>
  );
}
