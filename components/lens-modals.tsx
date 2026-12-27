"use client";

import { assessReputation, describeClaude } from "@/lib/reputation.js";
import { useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  Check,
  ExternalLink,
  History,
  House,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SERVICES } from "@/lib/network.js";
import type {
  DiagnosticReport,
  DiagnosticResult,
  IPData,
} from "@/hooks/use-ip-lens";

export type ActiveModal =
  | { type: "settings" }
  | { type: "help" }
  | { type: "history" }
  | { type: "detail"; serviceId: string }
  | null;

export interface LensModalsProps {
  readonly modal: ActiveModal;
  readonly onClose: () => void;
  readonly ip: IPData | null;
  readonly samples: number;
  readonly onSamplesChange: (value: number) => void;
  readonly timeoutValue: number;
  readonly onTimeoutChange: (value: number) => void;
  readonly apiKey: string;
  readonly onApiKeyChange: (value: string) => void;
  readonly busy: boolean;
  readonly running: boolean;
  readonly onApplySettings: () => void;
  readonly reports: DiagnosticReport[];
  readonly onExportReport: (report: DiagnosticReport) => void;
  readonly results: Record<string, DiagnosticResult>;
  readonly manual: Record<string, string>;
  readonly onRecordManual: (id: string, value: string) => void;
}

const fmt = (v: number | null | undefined) =>
  v == null ? "—" : String(Math.round(v));
const stamp = (value: string) =>
  new Date(value).toLocaleString("zh-CN", { hour12: false });

type HelpTab = "classification" | "ownership" | "connectivity" | "privacy";

const HELP_TABS: ReadonlyArray<{ id: HelpTab; label: string }> = [
  { id: "classification", label: "分类与风险" },
  { id: "ownership", label: "运营商与地区" },
  { id: "connectivity", label: "连通与延迟" },
  { id: "privacy", label: "数据与隐私" },
];

export default function LensModals({
  modal,
  onClose,
  ip,
  samples,
  onSamplesChange,
  timeoutValue,
  onTimeoutChange,
  apiKey,
  onApiKeyChange,
  busy,
  running,
  onApplySettings,
  reports,
  onExportReport,
  results,
  manual,
  onRecordManual,
}: LensModalsProps) {
  const [helpTab, setHelpTab] = useState<HelpTab>("classification");

  const risk = assessReputation(ip);
  const selectedService =
    modal?.type === "detail"
      ? SERVICES.find((s) => s.id === modal.serviceId) ?? null
      : null;
  const selectedResult =
    modal?.type === "detail" ? results[modal.serviceId] ?? null : null;

  return (
    <Dialog open={modal !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="lens-dialog">
        {modal?.type === "settings" && (
          <>
            <DialogHeader className="text-left">
              <DialogTitle className="modal-title">检测设置</DialogTitle>
              <DialogDescription className="modal-intro">
                设置服务检测的采样次数和等待时间。
              </DialogDescription>
            </DialogHeader>

            <label className="field-label">
              每个服务采样次数
              <select
                value={samples}
                onChange={(e) => onSamplesChange(Number(e.target.value))}
                disabled={running}
              >
                <option value={1}>1 次 · 快速检测</option>
                <option value={3}>3 次 · 推荐</option>
                <option value={5}>5 次 · 更充分的样本</option>
              </select>
            </label>

            <label className="field-label">
              单次请求超时
              <select
                value={timeoutValue}
                onChange={(e) => onTimeoutChange(Number(e.target.value))}
                disabled={running}
              >
                <option value={4000}>4 秒</option>
                <option value={6000}>6 秒 · 推荐</option>
                <option value={10000}>10 秒</option>
              </select>
            </label>

            <label className="field-label">
              ipapi.is API Key
              <span>可选，仅在本次页面会话内使用</span>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => onApiKeyChange(e.target.value)}
                placeholder="可选，用于补充 ipapi.is 数据"
                autoComplete="off"
                maxLength={200}
              />
            </label>

            <p className="field-help">
              ProxyCheck 已自动启用，无需填写此项。可在{" "}
              <a href="https://ipapi.is/" target="_blank" rel="noreferrer">
                ipapi.is <ExternalLink size={12} aria-hidden="true" />
              </a>{" "}
              获取 Key。Key 仅发送至本站查询接口及该数据源，不写入浏览器存储或报告。
            </p>

            <button
              type="button"
              className="primary-btn modal-primary"
              disabled={busy}
              onClick={onApplySettings}
            >
              <Check size={16} aria-hidden="true" />
              <span>应用设置</span>
            </button>
          </>
        )}

        {modal?.type === "help" && (
          <>
            <DialogHeader className="text-left">
              <DialogTitle className="modal-title">
                每一个结果，都有依据。
              </DialogTitle>
              <DialogDescription className="modal-intro">
                查看 IP 分类依据、检测方法和数据使用说明。
              </DialogDescription>
            </DialogHeader>

            <div className="help-tabs" role="tablist" aria-label="说明主题">
              {HELP_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={helpTab === t.id}
                  className={helpTab === t.id ? "selected" : ""}
                  onClick={() => setHelpTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="explanation">
              {helpTab === "classification" && (
                <>
                  <h3>
                    <House size={16} aria-hidden="true" /> 网络类型与风险评分
                  </h3>
                  <p>
                    优先使用 ProxyCheck 的住宅、商业、机房和无线网络分类。VPN、代理和机房托管标记分别检测。风险分数为
                    0 到 100，0–25 为低风险，26–50 为中等风险，51–75
                    为较高风险，76–100 为高风险。分数不代表被其他网站封禁的概率。
                  </p>
                  <p>
                    纯净度综合两项独立评分和 8 项标记。滥用或失陷记录优先提示，其次看高分、来源分歧和其他标记。仅识别到机房时单独说明。缺失的检测项不会按未检出处理。
                  </p>
                  <p>
                    <a href="https://ffraud.com/docs/ip-intelligence" target="_blank" rel="noreferrer">FFraud 欺诈评分</a>分为极低（0–10）、低（11–30）、中等（31–60）、高（61–85）和极高（86–100）。备用来源 IPPure 只展示与当前出口一致的原始分数。
                  </p>
                  <p>
                    缺少分类时参考其他数据源的机房、移动网络及 ASN
                    类型字段。名称推断会标注「疑似」和较低置信度。运营商网络也可能用于企业或代理，不能单凭分类证明「纯净家宽」。字段缺失时显示待确认。
                  </p>
                  {ip && (
                    <div className="evidence-box">
                      <b>当前 IP 的依据</b>
                      <p>
                        {ip.classificationEvidence?.join("；") ||
                          "数据源尚未提供足够的网络类型证据。"}
                      </p>
                      <small>
                        分类来源：{ip.classificationSource || ip.source} ·{" "}
                        {ip.fetchedAt ? stamp(ip.fetchedAt) : "本次查询"}
                      </small>
                    </div>
                  )}
                </>
              )}

              {helpTab === "ownership" && (
                <>
                  <h3>
                    <MapPin size={16} aria-hidden="true" /> 运营商与地区详情
                  </h3>
                  <p>
                    优先展示数据源提供的 ISP；只有 ASN
                    运营方时会明确标注参考依据，地址分配组织单独列出。ASN
                    注册国家与 IP 使用地区可能不同。
                  </p>
                  <p>
                    国家、省州、城市、邮编、时区和近似坐标依赖 IP
                    数据库，缺失字段显示未知；这些信息可能指向运营商节点或登记地址，不能定位设备或具体住址。
                  </p>
                </>
              )}

              {helpTab === "connectivity" && (
                <>
                  <h3>
                    <Activity size={16} aria-hidden="true" /> 连通性、延迟与接受程度
                  </h3>
                  <p>
                    浏览器直接请求各服务的小型资源，未携带登录凭证。响应可达说明收到资源响应；跨域响应通常不可读取
                    HTTP 状态，因此不代表账号、地区或风控接受。点击服务卡片可打开官网并手动记录可用情况。
                  </p>
                  <p>
                    耗时包含 DNS、建连、TLS 和资源响应，不是 ICMP
                    Ping。使用成功采样的中位数；失败不会计成 0ms。扩展、缓存、代理分流和网络变化都可能影响结果。
                  </p>
                </>
              )}

              {helpTab === "privacy" && (
                <>
                  <h3>
                    <ShieldCheck size={16} aria-hidden="true" /> 数据与隐私
                  </h3>
                  <p>
                    浏览器通过 ipify 识别出口。本站会将查询的公网 IP 提交给
                    FFraud、ProxyCheck、ipapi.is 和 ipwho.is
                    以识别网络类型、风险与归属。若 FFraud 无评分，浏览器仅在检测当前出口时访问 IPPure。点击外部复核链接会向 Scamalytics 提交该地址。识别当前出口后，浏览器会自动联系所列网站，各网站可看到访问它的出口 IP。
                  </p>
                  <p>
                    设备时区、首选语言、操作系统和浏览器版本由当前浏览器提供。本站只在本页计算时差，不额外上传设备检测结果，也不将其写入历史或导出报告。
                  </p>
                  <p>
                    最近 10 次检测仅保存在当前浏览器。导出报告不包含 API
                    Key，查询接口仅短暂缓存 IP 归属结果，不保存长期查询历史。
                  </p>
                </>
              )}

              <div className="source-links">
                <a
                  href="https://ipapi.is/developers.html"
                  target="_blank"
                  rel="noreferrer"
                >
                  IP 数据说明 <ExternalLink size={13} aria-hidden="true" />
                </a>
                <a
                  href="https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch"
                  target="_blank"
                  rel="noreferrer"
                >
                  浏览器测量限制 <ExternalLink size={13} aria-hidden="true" />
                </a>
              </div>
            </div>
          </>
        )}

        {modal?.type === "history" && (
          <>
            <DialogHeader className="text-left">
              <DialogTitle className="modal-title">检测记录</DialogTitle>
              <DialogDescription className="modal-intro">
                最近 10 次完整检测，仅保存在当前浏览器。
              </DialogDescription>
            </DialogHeader>

            {reports.length ? (
              <div className="history-list">
                {reports.map((report) => (
                  <div className="history-item" key={report.id}>
                    <span className="stat-icon">
                      <Activity size={16} aria-hidden="true" />
                    </span>
                    <div>
                      <strong>{report.ip}</strong>
                      <small>
                        {stamp(report.date)} ·{" "}
                        {
                          report.results.filter((r) => r.status === "reachable")
                            .length
                        }
                        /{report.results.length} 服务可达
                      </small>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`导出 ${stamp(report.date)} 的报告`}
                      onClick={() => onExportReport(report)}
                    >
                      <ArrowDownToLine size={16} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state" style={{ marginTop: "16px" }}>
                <History size={28} aria-hidden="true" />
                <h3>还没有检测记录</h3>
                <p>完成一次服务连通性检测后，结果会保存在这里。</p>
              </div>
            )}
          </>
        )}

        {modal?.type === "detail" && selectedService && (
          <>
            <DialogHeader className="text-left">
              <DialogTitle className="modal-title">
                {selectedService.name}{selectedService.id === "claude" && " · IP 纯净度依据"}
              </DialogTitle>
              <DialogDescription className="modal-intro">
                {selectedService.domain} · 当前浏览器网络
              </DialogDescription>
            </DialogHeader>

            <div className="detail-stats">
              <div>
                <span>资源连通性</span>
                <strong>
                  {selectedService.id === "claude" ? describeClaude(selectedResult, running) : selectedResult
                    ? selectedResult.status === "reachable"
                      ? "资源可达"
                      : "连接未确认"
                    : "尚未检测"}
                </strong>
              </div>
              <div>
                <span>响应中位数</span>
                <strong>
                  {fmt(selectedResult?.latency)}
                  <small> ms</small>
                </strong>
              </div>
              <div>
                <span>成功采样</span>
                <strong>
                  {selectedResult
                    ? `${selectedResult.successful} / ${selectedResult.total}`
                    : "—"}
                </strong>
              </div>
            </div>

            {selectedService.id === "claude" && (
              <div className="claude-evidence">
                <h3>出口 IP 风险 <span className={risk.tone}>{risk.summary}</span></h3>
                <p>ProxyCheck 评分 {risk.score ?? "—"} / 100（{risk.level}） · {ip?.typeLabel || "类型待确认"}</p>
                <dl>
                  {Object.entries({vpn: "VPN", proxy:"代理", tor:"Tor", datacenter:"机房托管", abuser:"滥用记录"}).map(([key,label]) => {
                    const flag = ip?.signals?.[key];
                    return <div key={key}><dt>{label}</dt>
                      <dd className={flag == null ? "" : flag ? "warn" : "clear"}>
                        {flag == null ? "未知" : flag ? "已标记" : "未检出"}
                      </dd></div>;
                  })}
                </dl>
                {risk.reasons.map(reason => <p key={reason}>{reason}</p>)}
                <p>评分来自第三方，无法判断 Anthropic 的账号风控。分流时，Claude 和 IP 查询可能使用不同出口。</p>
                <a href="https://www.anthropic.com/legal/supported-regions" target="_blank" rel="noreferrer">查看 Anthropic 支持的地区</a>
              </div>
            )}
            <div className="evidence-box">
              <b>{selectedService.id === "claude" ? "claude.ai 公开图标响应" : "测量依据"}</b>
              <p>
                {selectedResult?.evidence ||
                  "识别当前公网 IP 后自动检测，完成后将在此显示结果。"}
              </p>
              {selectedResult?.measuredAt && (
                <small>{stamp(selectedResult.measuredAt)}</small>
              )}
            </div>

            <div className="explanation">
              <h3>实际使用记录（可选）</h3>
              <p>
                连通性检测无需登录。如需确认账号权限、播放或 AI 功能，可另行打开官网，记录实际体验。
              </p>
              <a
                className="outline-btn service-open"
                href={selectedService.url}
                target="_blank"
                rel="noreferrer"
              >
                打开 {selectedService.name}{" "}
                <ExternalLink size={14} aria-hidden="true" />
              </a>

              <label className="field-label">
                使用情况
                <select
                  disabled={running}
                  value={manual[selectedService.id] || "unverified"}
                  onChange={(e) =>
                    onRecordManual(selectedService.id, e.target.value)
                  }
                >
                  <option value="unverified">未记录</option>
                  <option value="accepted">已实际使用，服务可用</option>
                  <option value="restricted">遇到地区 / 风控 / 访问限制</option>
                </select>
              </label>
              <p className="field-help">
                手动结果仅代表你本次的实际观察，不代表服务的永久策略。
              </p>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
