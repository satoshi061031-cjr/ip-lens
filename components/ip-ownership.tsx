"use client";

import { useLanguage } from "./language";

import { useId } from "react";
import { ArrowDownToLine, ArrowUpRight, Globe2, Info, MapPin, Network } from "lucide-react";
import styles from "./ip-ownership.module.css";

export type IPOwnershipData = {
  ip?: string | null;
  country?: string | null;
  countryCode?: string | null;
  region?: string | null;
  regionCode?: string | null;
  city?: string | null;
  postalCode?: string | null;
  continent?: string | null;
  continentCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  timezone?: string | null;
  asn?: string | number | null;
  asnOrganization?: string | null;
  asnCountry?: string | null;
  organization?: string | null;
  isp?: string | null;
  ispBasis?: "explicit" | "asn" | null;
  network?: string | null;
  locationSource?: string | null;
  operatorSource?: string | null;
  source?: string | null;
  supplementalSource?: string | null;
  fieldSources?: Record<string, string> | null;
  fetchedAt?: string | null;
};

export interface IPOwnershipProps {
  readonly data: IPOwnershipData | null;
  readonly loading: boolean;
  readonly onExport?: () => void;
}

const clean = (value: unknown): string | null => typeof value === "string" && value.trim() ? value.trim() : null;
const continentNames: Record<string, string> = { AF: "非洲", AN: "南极洲", AS: "亚洲", EU: "欧洲", NA: "北美洲", OC: "大洋洲", SA: "南美洲" };

function countryName(locale: string, name?: string | null, code?: string | null) {
  const regionCode = clean(code)?.toUpperCase();
  if (regionCode && /^[A-Z]{2}$/.test(regionCode)) {
    try {
      const translated = new Intl.DisplayNames([locale], { type: "region" }).of(regionCode);
      if (translated && translated !== regionCode) return translated;
    } catch { /* Keep the provider's original value if region display names are unavailable. */ }
  }
  return clean(name) || regionCode || null;
}

function asnLabel(value: IPOwnershipData["asn"]) {
  if (typeof value === "number") return Number.isInteger(value) && value > 0 ? `AS${value}` : null;
  const text = clean(value);
  return text ? /^\d+$/.test(text) ? `AS${text}` : text : null;
}

function coordinates(data: IPOwnershipData | null) {
  const latitude = data?.latitude;
  const longitude = data?.longitude;
  if (typeof latitude !== "number" || typeof longitude !== "number"
    || !Number.isFinite(latitude) || !Number.isFinite(longitude)
    || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude, label: `${latitude.toFixed(3)}, ${longitude.toFixed(3)}` };
}

export default function IPOwnership({ data, loading, onExport }: IPOwnershipProps) {
  const {tr, en, locale} = useLanguage();
  const id = useId();
  const operatorFields = ["isp", "asn", "asnOrganization", "asnCountry", "organization", "network"];
  const locationFields = ["country", "countryCode", "region", "city", "postalCode", "continent", "timezone", "latitude", "longitude"];
  const available = (field: string) => {
    const value = data?.[field as keyof IPOwnershipData];
    return typeof value === "number" ? Number.isFinite(value) : !!clean(value);
  };
  const groupSource = (fields: string[], explicit: string | null | undefined) => {
    if (!fields.some(available)) return null;
    return clean(explicit) || fields.map(field => clean(data?.fieldSources?.[field])).find(Boolean) || clean(data?.source);
  };
  const operatorSource = groupSource(operatorFields, data?.operatorSource);
  const locationSource = groupSource(locationFields, data?.locationSource);
  const supplementary = clean(data?.supplementalSource);
  const hasSupplement = (fields: string[], source: string | null) => !!supplementary &&
    (source?.includes(supplementary) || fields.some(field => available(field) && data?.fieldSources?.[field]?.includes(supplementary)));
  const display = (value: string | null | undefined) => loading ? tr("查询中") : clean(value) || tr("未知");
  const evidence = (field: string, value: string | null | undefined, fallback: string | null, extra?: string) => {
    if (loading) return tr("正在查询此字段");
    if (!clean(value)) return tr("数据源未提供此字段");
    const source = clean(data?.fieldSources?.[field]) || fallback;
    return [source ? tr("数据来源：") + tr(source) : tr("数据来源：未知"), extra].filter(Boolean).join(en ? ". " : "；");
  };
  const isp = clean(data?.isp);
  const country = countryName(locale, data?.country, data?.countryCode);
  const asnCountryRaw = clean(data?.asnCountry);
  const asnCountry = countryName(locale, asnCountryRaw, asnCountryRaw && /^[a-z]{2}$/i.test(asnCountryRaw) ? asnCountryRaw : null);
  const continent = continentNames[clean(data?.continentCode)?.toUpperCase() || ""] || clean(data?.continent);
  const position = coordinates(data);
  const fetchedDate = data?.fetchedAt ? new Date(data.fetchedAt) : null;
  const fetchedAt = fetchedDate && !Number.isNaN(fetchedDate.getTime())
    ? fetchedDate.toLocaleString(locale, { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    : null;

  const field = (label: string, value: string | null | undefined, key: string, options?: { full?: boolean; mono?: boolean; hint?: string }) => (
    <div className={`${styles.field} ${options?.full ? styles.full : ""}`} key={key}>
      <dt>{label}{options?.hint && <Info size={12} aria-hidden="true" />}</dt>
      <dd className={`${options?.mono ? styles.mono : ""} ${!loading && !clean(value) ? styles.unknown : ""}`}
        title={evidence(key, value, operatorFields.includes(key) ? operatorSource : locationSource, options?.hint)}>
        {loading ? <span className="skeleton-block" style={{ width: options?.full ? "72%" : "68%", height: "18px" }} /> : tr(display(value))}
      </dd>
    </div>
  );

  return (
    <section className={styles.grid} aria-label={tr("IP 运营商与地区详细信息")} aria-busy={loading}>
      <article className={styles.card} aria-labelledby={`${id}-operator`}>
        <header className={styles.header}>
          <div className={styles.heading}><span className={styles.icon}><Network size={16} aria-hidden="true" /></span><h2 id={`${id}-operator`}>{tr("运营商与网络归属")}</h2></div>
          {onExport && <button className={styles.export} onClick={onExport} disabled={loading || !data?.ip} aria-label={tr("导出当前 IP 的归属详情")}><ArrowDownToLine size={12} aria-hidden="true" /><span>{tr("导出归属")}</span></button>}
        </header>
        <dl className={styles.hero}>
          <dt>{tr("网络运营商 / ISP")}</dt>
          <dd className={`${styles.heroName} ${!loading && !isp ? styles.unknown : ""}`} title={evidence("isp", isp, operatorSource, data?.ispBasis === "asn" ? tr("由 ASN 运营方作为参考，不代表实际接入服务商") : undefined)}>{display(isp)}
            {!loading && isp && data?.ispBasis && <span className={`${styles.badge} ${data.ispBasis === "asn" ? styles.reference : ""}`}>{data.ispBasis === "asn" ? tr("ASN 运营方参考") : tr("ISP 数据库字段")}</span>}
          </dd>
        </dl>
        <dl className={styles.fields}>
          {field(tr("自治系统编号"), asnLabel(data?.asn), "asn", { mono: true })}
          {field(tr("ASN 注册国家 / 地区"), asnCountry, "asnCountry", { hint: tr("ASN 的注册信息，不代表此 IP 或设备的所在地") })}
          {field(tr("ASN 运营组织"), data?.asnOrganization, "asnOrganization", { full: true })}
          {field(tr("地址段分配持有者"), data?.organization, "organization", { full: true, hint: tr("地址段在数据源记录中的组织，可能与实际接入服务商不同") })}
          {field(tr("所属网段 / CIDR"), data?.network, "network", { full: true, mono: true })}
        </dl>
        <p className={styles.note}><Info size={11} aria-hidden="true" /><span>{tr("ASN 运营方、地址段持有者与实际接入服务商可能不同。")}</span></p>
        <footer className={styles.source}>
          <span title={operatorSource || tr("运营商字段来源未知")}><i />{tr("运营商来源：")}{loading ? tr("查询中") : tr(operatorSource || tr("未知"))}</span>
          {!loading && hasSupplement(operatorFields, operatorSource) && <span className={styles.supplement}>{tr("补充：")}{supplementary}</span>}
          {!loading && fetchedAt && <time dateTime={data?.fetchedAt || undefined} title={tr("本次归属查询时间：") + fetchedDate?.toLocaleString(locale, { hour12: false })}>{fetchedAt}</time>}
        </footer>
      </article>

      <article className={styles.card} aria-labelledby={`${id}-location`}>
        <header className={styles.header}>
          <div className={styles.heading}><span className={`${styles.icon} ${styles.geoIcon}`}><MapPin size={16} aria-hidden="true" /></span><h2 id={`${id}-location`}>{tr("地区详情")}</h2></div>
          <span className={styles.locationBadge}><Globe2 size={11} aria-hidden="true" />{tr("数据库位置")}</span>
        </header>
        <dl className={styles.hero}>
          <dt>{tr("国家 / 地区")}</dt>
          <dd className={`${styles.country} ${!loading && !country ? styles.unknown : ""}`} title={evidence("country", country, locationSource)}>{display(country)}{!loading && clean(data?.countryCode) && <span className={styles.countryCode}>{data?.countryCode?.toUpperCase()}</span>}</dd>
        </dl>
        <dl className={styles.fields}>
          {field(tr("省 / 州 / 区域"), data?.region, "region")}
          {field(tr("城市"), data?.city, "city")}
          {field(tr("邮政编码"), data?.postalCode, "postalCode", { mono: true })}
          {field(tr("所属大洲"), continent, "continent")}
          {field(tr("时区"), data?.timezone, "timezone", { full: true, mono: true })}
          <div className={`${styles.field} ${styles.full}`}>
            <dt>{tr("近似坐标")}</dt>
            <dd className={`${styles.coordinate} ${!loading && !position ? styles.unknown : ""}`} title={evidence("latitude", position?.label, locationSource, tr("IP 数据库近似位置，不是设备定位"))}>
              <span className={styles.mono}>{loading ? tr("查询中") : position?.label || tr("未知")}</span>
              {!loading && position && <a href={`https://www.openstreetmap.org/?mlat=${position.latitude}&mlon=${position.longitude}#map=10/${position.latitude}/${position.longitude}`} target="_blank" rel="noreferrer" aria-label={tr("在 OpenStreetMap 查看数据库近似坐标（新窗口）")}>{tr("查看地图")}<ArrowUpRight size={11} aria-hidden="true" /></a>}
            </dd>
          </div>
        </dl>
        <p className={styles.note}><Info size={11} aria-hidden="true" /><span>{tr("IP 数据库位置可能为运营商节点或登记地址，不代表设备精确位置。")}</span></p>
        <footer className={styles.source}>
          <span title={locationSource || tr("地区字段来源未知")}><i />{tr("地区来源：")}{loading ? tr("查询中") : tr(locationSource || tr("未知"))}</span>
          {!loading && hasSupplement(locationFields, locationSource) && <span className={styles.supplement}>{tr("补充：")}{supplementary}</span>}
          {!loading && fetchedAt && <time dateTime={data?.fetchedAt || undefined} title={tr("本次归属查询时间：") + fetchedDate?.toLocaleString(locale, { hour12: false })}>{fetchedAt}</time>}
        </footer>
      </article>
    </section>
  );
}
