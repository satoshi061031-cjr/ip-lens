"use client";

import { useLanguage } from "./language";

import { ShieldCheck, ExternalLink } from "lucide-react";
import { assessPurity, assessReputation } from "@/lib/reputation.js";
import styles from "./network-risk.module.css";

export type RiskData = {
  ip?: string;
  riskScore?: number | null;
  proxyCheck?: { status: string };
  fraud?: {
    source: "FFraud" | "IPPure";
    status: string;
    score: number | null;
    signals?: Record<string, boolean | null>;
  };
  classificationSource?: string | null;
  signals?: Record<string, boolean | null>;
  signalSources?: Record<string, string>;
  conflicts?: string[];
  source?: string | null;
};

const notices: Record<string, string> = {
  rate_limited: "查询额度已用完", timeout: "查询超时", no_data: "缺少有效数据",
  mismatch: "出口不一致，未采用评分", unavailable: "暂时无法查询",
};

function Score({ name, source, score, level, status, loading, tone }: {
  name: string; source: string; score: number | null; level: string;
  status?: string; loading: boolean; tone: string;
}) {
  const {tr} = useLanguage();
  return <div className={styles.score}>
    <h3>{name}<small>{source}</small></h3>
    {loading ? <span className="skeleton-block" style={{ width: "100%", height: 36 }} /> : <>
      <div className={styles.value}>
        <strong className={tone}>{score ?? "—"}</strong>
        <span>/ 100</span>
        <span className={tone}>{tr(score == null ? notices[status ?? ""] ?? "暂无评分" : level)}</span>
      </div>
      {score != null && <meter aria-label={source + " " + name} min="0" max="100" value={score} className={tone} />}
    </>}
  </div>;
}

export default function NetworkRisk({ data, loading }: { data: RiskData | null; loading: boolean }) {
  const {tr, en} = useLanguage();
  const current = loading ? null : data;
  const risk = assessReputation(current);
  const purity = assessPurity(current);
  const fallback = current?.fraud?.source === "IPPure";
  const score = purity.fraud;
  const level = fallback ? tr("仅供参考") : tr(purity.level) + (en ? " risk" : "风险");
  const fraudTone = score == null || fallback ? "" : score <= 30 ? styles.clear : score <= 60 ? styles.caution : styles.alert;
  const tone = risk.score == null ? "" : risk.score <= 25 ? styles.clear : risk.score <= 50 ? styles.caution : styles.alert;
  const ip = current?.ip;
  return (
    <section className={styles.panel} aria-label={tr("IP 纯净度与欺诈评分")} aria-busy={loading}>
      <div className={styles.row} aria-live="polite">
        <div className={styles.verdict}>
          <h2><ShieldCheck size={17} aria-hidden="true" />{tr("IP 纯净度")}</h2>
          <strong className={purity.tone}>{loading ? tr("检测中…") : tr(purity.summary)}</strong>
          {!loading && <small>{en ? `${purity.checks.length - purity.missing} / ${purity.checks.length} checked · ${purity.missing} unknown` : `已检查 ${purity.checks.length - purity.missing} / ${purity.checks.length} 项 · ${purity.missing} 项未知`}</small>}
        </div>
        <Score name={tr("欺诈评分")} source={current?.fraud?.source ?? "FFraud"} score={score} level={level}
          status={current?.fraud?.status} loading={loading} tone={fraudTone} />
        <Score name={tr("通用风险")} source="ProxyCheck" score={risk.score} level={risk.level}
          status={current?.proxyCheck?.status} loading={loading} tone={tone} />
      </div>
      <dl className={styles.flags}>
        {purity.checks.map(item => <div key={item.key}>
          <dt>{tr(item.label)}</dt>
          <dd className={item.conflict || item.hit ? styles.caution : item.observations.length ? styles.clear : ""}>
            {loading ? tr("检测中…") : tr(item.status)}
          </dd>
          <small>{item.observations.map(([name, hit]) => tr(name || "未知") + (item.conflict ? (hit ? tr(" 是") : tr(" 否")) : "")).join(" · ")}</small>
        </div>)}
      </dl>
      {!loading && purity.conflict && <p className={styles.conflict}>
        {tr("数据源判断不一致，请逐项核对。")}{current?.conflicts?.length ? (en ? "Disputed fields include " : "ProxyCheck 与归属来源的分歧涉及") + current.conflicts.map(tr).join(en ? ", " : "、") + (en ? "." : "。") : ""}
      </p>}
      <div className={styles.note}>
        <span>{tr("两项分数越低风险越低。机房标记只说明网络用途，未检出也不能保证账号可用。")}
          {fallback && score != null && tr(" FFraud 暂不可用，改用与当前 IP 匹配的 IPPure 评分。")}</span>
        {ip && <a href={"https://scamalytics.com/ip/" + ip} target="_blank" rel="noreferrer">{tr("在 Scamalytics 复核")} <ExternalLink size={13}/></a>}
      </div>
    </section>
  );
}
