import { ShieldCheck } from "lucide-react";
import styles from "./network-risk.module.css";

export type RiskData = {
  riskScore?: number | null;
  proxyCheck?: { status: string };
  classificationSource?: string | null;
  signals?: Record<string, boolean | null>;
  signalSources?: Record<string, string>;
  conflicts?: string[];
  source?: string | null;
};

export interface NetworkRiskProps {
  readonly data: RiskData | null;
  readonly loading: boolean;
}

const fields = [
  ["vpn", "VPN"],
  ["proxy", "代理"],
  ["datacenter", "机房托管"],
  ["tor", "Tor"],
] as const;

const notices: Record<string, string> = {
  rate_limited: "ProxyCheck 查询额度已达上限，暂时无法更新评分。",
  timeout: "ProxyCheck 响应超时，请稍后重试。",
  no_data: "ProxyCheck 暂无此 IP 的检测数据。",
  unavailable: "ProxyCheck 暂时不可用，请稍后重试。",
};

export default function NetworkRisk({ data, loading }: NetworkRiskProps) {
  const current = loading ? null : data;
  const score = current?.riskScore;
  const status = current?.proxyCheck?.status ?? "unavailable";
  const level =
    score == null
      ? ""
      : score <= 25
        ? "低"
        : score <= 50
          ? "中等"
          : score <= 75
            ? "较高"
            : "高";
  const tone =
    score == null
      ? ""
      : score <= 25
        ? styles.clear
        : score <= 50
          ? styles.caution
          : styles.alert;

  return (
    <section className={styles.panel} aria-label="网络风险检测" aria-busy={loading}>
      <div className={styles.row} aria-live="polite">
        <div className={styles.score}>
          <h2>
            <ShieldCheck size={16} aria-hidden="true" />
            风险评分
          </h2>
          {loading ? (
            <div className={styles.value}>
              <span
                className="skeleton-block"
                style={{ width: "100%", height: "34px" }}
              />
            </div>
          ) : (
            <>
              <div className={styles.value}>
                <strong className={tone}>{score ?? "—"}</strong>
                <span>/ 100</span>
                <span className={tone}>{level ? `${level}风险` : "暂无评分"}</span>
              </div>
              {score != null && (
                <meter
                  aria-label="ProxyCheck 风险评分"
                  min="0"
                  max="100"
                  value={score}
                  className={tone}
                />
              )}
            </>
          )}
        </div>

        <dl className={styles.flags}>
          {fields.map(([key, label]) => {
            const flag = current?.signals?.[key];
            const source = current?.signalSources?.[key] || current?.source;
            return (
              <div key={key}>
                <dt>{label}</dt>
                <dd
                  className={
                    flag == null ? "" : flag ? styles.caution : styles.clear
                  }
                >
                  {loading ? (
                    <span
                      className="skeleton-block"
                      style={{ width: "64px", height: "22px" }}
                    />
                  ) : flag == null ? (
                    "待确认"
                  ) : flag ? (
                    "已标记"
                  ) : (
                    "未检出"
                  )}
                </dd>
                {!loading && flag != null && source && source !== "ProxyCheck" && (
                  <small>{source}</small>
                )}
              </div>
            );
          })}
        </dl>
      </div>

      <div className={styles.note}>
        <a href="https://proxycheck.io/api/" target="_blank" rel="noreferrer">
          ProxyCheck
        </a>
        <span>
          {loading
            ? "正在查询网络类型和风险标记…"
            : notices[status] ||
              "分数越高，风险越高。未检出表示数据库当前未标记。"}
        </span>
      </div>

      {!!current?.conflicts?.length && (
        <p className={styles.conflict}>
          各数据源对{current.conflicts.join("、")}的判断不同，此处采用 ProxyCheck
          的结果。
        </p>
      )}
    </section>
  );
}
