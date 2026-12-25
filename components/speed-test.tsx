"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import {
  Activity,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  Clock3,
  Globe2,
  History,
  Info,
  Play,
  Square,
  Waves,
} from "lucide-react";
import { runSpeedTest, SPEED_MODES } from "@/lib/speed-test.js";
import styles from "./speed-test.module.css";

type SpeedMode = "quick" | "standard";
type Phase = "latency" | "download" | "upload" | "complete";
type RunState = "idle" | "running" | "complete" | "partial" | "stopped" | "failed";
type Measurements = {
  downloadMbps: number | null;
  uploadMbps: number | null;
  latencyMs: number | null;
  jitterMs: number | null;
  downloadBytes: number;
  uploadBytes: number;
};
type SpeedProgress = Measurements & { phase: Phase; progress: number; elapsedMs: number };
type SpeedResult = Measurements & {
  id: string;
  startedAt: string;
  finishedAt: string;
  elapsedMs: number;
  server: "Cloudflare";
  serverUrl: "https://speed.cloudflare.com";
  mode: SpeedMode;
  downloadRequestedBytes: number;
  uploadRequestedBytes: number;
  latencySamples: number[];
  status: "complete" | "partial";
  errors: string[];
};
type SpeedReport = {
  schemaVersion: 1;
  sourceIP: string | null;
  status: "complete" | "partial" | "stopped";
  result: SpeedResult;
};

export interface SpeedTestProps {
  readonly disabled?: boolean;
  readonly onRunningChange?: (running: boolean) => void;
  readonly sourceIP?: string;
}

const STORAGE_KEY = "iplens-speed-reports-v1";
const STORAGE_EVENT = "iplens-speed-reports-updated";
const EMPTY_SPEED_REPORTS: SpeedReport[] = [];
const metricKeys = ["downloadMbps", "uploadMbps", "latencyMs", "jitterMs"] as const;
const phaseNames: Record<Phase, string> = {
  latency: "延迟采样",
  download: "下载测速",
  upload: "上传测速",
  complete: "整理结果",
};
const stateNames: Record<RunState, string> = {
  idle: "准备就绪",
  running: "正在测速",
  complete: "测速完成",
  partial: "部分结果",
  stopped: "已停止",
  failed: "未能完成",
};

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;
const validDate = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 40 && Number.isFinite(Date.parse(value));

function cleanResult(value: unknown): SpeedResult | null {
  const data = record(value);
  if (
    !data ||
    typeof data.id !== "string" ||
    !data.id ||
    data.id.length > 120 ||
    !validDate(data.startedAt) ||
    !validDate(data.finishedAt) ||
    data.server !== "Cloudflare" ||
    data.serverUrl !== "https://speed.cloudflare.com" ||
    (data.mode !== "quick" && data.mode !== "standard") ||
    (data.status !== "complete" && data.status !== "partial") ||
    !metricKeys.every((key) => data[key] === null || finite(data[key])) ||
    !finite(data.downloadBytes) ||
    !finite(data.uploadBytes) ||
    !finite(data.elapsedMs) ||
    !finite(data.downloadRequestedBytes) ||
    !finite(data.uploadRequestedBytes) ||
    !Array.isArray(data.latencySamples) ||
    data.latencySamples.length > 50 ||
    !data.latencySamples.every(finite) ||
    !Array.isArray(data.errors) ||
    data.errors.length > 20 ||
    !data.errors.every((error) => typeof error === "string" && error.length <= 500)
  ) {
    return null;
  }
  return {
    id: data.id,
    startedAt: data.startedAt,
    finishedAt: data.finishedAt,
    elapsedMs: data.elapsedMs,
    server: "Cloudflare",
    serverUrl: "https://speed.cloudflare.com",
    mode: data.mode,
    downloadMbps: data.downloadMbps as number | null,
    uploadMbps: data.uploadMbps as number | null,
    latencyMs: data.latencyMs as number | null,
    jitterMs: data.jitterMs as number | null,
    downloadBytes: data.downloadBytes,
    uploadBytes: data.uploadBytes,
    downloadRequestedBytes: data.downloadRequestedBytes,
    uploadRequestedBytes: data.uploadRequestedBytes,
    latencySamples: [...data.latencySamples] as number[],
    status: data.status,
    errors: [...data.errors] as string[],
  };
}

function cleanReport(value: unknown): SpeedReport | null {
  const report = record(value);
  if (
    !report ||
    report.schemaVersion !== 1 ||
    !["complete", "partial", "stopped"].includes(String(report.status))
  ) {
    return null;
  }
  const result = cleanResult(report.result);
  if (!result || (report.status === "complete" && result.status !== "complete")) {
    return null;
  }
  const ip = report.sourceIP;
  if (ip !== null && (typeof ip !== "string" || ip.length > 45 || !/^[\da-f:.]+$/i.test(ip))) {
    return null;
  }
  return {
    schemaVersion: 1,
    sourceIP: ip as string | null,
    status: report.status as SpeedReport["status"],
    result,
  };
}

let cachedSpeedRaw: string | null = null;
let cachedSpeedReports: SpeedReport[] = EMPTY_SPEED_REPORTS;

function readSpeedReports(): SpeedReport[] {
  if (typeof window === "undefined") return EMPTY_SPEED_REPORTS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedSpeedRaw) return cachedSpeedReports;
    cachedSpeedRaw = raw;
    if (!raw) {
      cachedSpeedReports = EMPTY_SPEED_REPORTS;
      return cachedSpeedReports;
    }
    const saved: unknown = JSON.parse(raw);
    if (!Array.isArray(saved)) {
      cachedSpeedReports = EMPTY_SPEED_REPORTS;
      return cachedSpeedReports;
    }
    const seen = new Set<string>();
    cachedSpeedReports = saved
      .map(cleanReport)
      .filter((item): item is SpeedReport => {
        if (!item || seen.has(item.result.id)) return false;
        seen.add(item.result.id);
        return true;
      })
      .slice(0, 5);
    return cachedSpeedReports;
  } catch {
    cachedSpeedRaw = null;
    cachedSpeedReports = EMPTY_SPEED_REPORTS;
    return EMPTY_SPEED_REPORTS;
  }
}

function subscribeSpeedReports(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(STORAGE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(STORAGE_EVENT, handler);
  };
}

function saveSpeedReports(updated: SpeedReport[]): void {
  const limited = updated.slice(0, 5);
  try {
    const serialized = JSON.stringify(limited);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    cachedSpeedRaw = serialized;
    cachedSpeedReports = limited;
  } catch {
    cachedSpeedReports = limited;
  }
  window.dispatchEvent(new Event(STORAGE_EVENT));
}

function numberLabel(value: number | null | undefined) {
  return finite(value) ? (value >= 100 ? value.toFixed(0) : value.toFixed(1)) : "—";
}

function byteLabel(bytes: number) {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MiB`
    : `${(Math.max(0, bytes) / 1024).toFixed(0)} KiB`;
}

function elapsedLabel(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60)
    .toString()
    .padStart(2, "0")}`;
}

function dateLabel(date: string) {
  return new Date(date).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function Metric({
  label,
  value,
  unit,
  hint,
  icon,
}: {
  readonly label: string;
  readonly value: number | null | undefined;
  readonly unit: string;
  readonly hint: string;
  readonly icon: ReactNode;
}) {
  return (
    <div className={styles.metric}>
      <div className={styles.metricLabel}>
        {icon}
        <span>{label}</span>
      </div>
      <div className={styles.metricValue}>
        <strong>{numberLabel(value)}</strong>
        <span>{unit}</span>
      </div>
      <p>{hint}</p>
    </div>
  );
}

export default function SpeedTest({
  disabled = false,
  onRunningChange,
  sourceIP,
}: SpeedTestProps) {
  const [mode, setMode] = useState<SpeedMode>("quick");
  const [state, setState] = useState<RunState>("idle");
  const [progress, setProgress] = useState<SpeedProgress | null>(null);
  const [currentReport, setCurrentReport] = useState<SpeedReport | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState("");
  const [restored, setRestored] = useState(false);

  const reports = useSyncExternalStore(
    subscribeSpeedReports,
    readSpeedReports,
    () => EMPTY_SPEED_REPORTS
  );

  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const runningRef = useRef(false);
  const started = useRef(0);
  const callback = useRef(onRunningChange);
  const running = state === "running";
  const values = currentReport?.result || progress;
  const budget = SPEED_MODES[mode];
  const budgetMiB = Math.round((budget.downloadBytes + budget.uploadBytes) / (1024 * 1024));
  const visibleMode = currentReport?.result.mode || mode;
  const phase = progress?.phase || "latency";
  const percent = Math.min(100, Math.max(0, progress?.progress || 0));

  useEffect(() => {
    callback.current = onRunningChange;
  }, [onRunningChange]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
      if (runningRef.current) callback.current?.(false);
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(
      () => setElapsedMs(Math.max(0, performance.now() - started.current)),
      250
    );
    return () => clearInterval(timer);
  }, [running]);

  function retain(result: SpeedResult, status: SpeedReport["status"], ipSnapshot: string | null) {
    const next: SpeedReport = { schemaVersion: 1, sourceIP: ipSnapshot, status, result };
    setCurrentReport(next);
    setState(status);
    setElapsedMs(result.elapsedMs);
    if (
      metricKeys.some((key) => result[key] !== null) ||
      result.downloadBytes + result.uploadBytes > 0
    ) {
      const updated = [
        next,
        ...readSpeedReports().filter((item) => item.result.id !== next.result.id),
      ].slice(0, 5);
      saveSpeedReports(updated);
    }
  }

  async function start() {
    if (disabled || runningRef.current) return;
    const abort = new AbortController();
    const ipSnapshot =
      typeof sourceIP === "string" && sourceIP.length <= 45 && /^[\da-f:.]+$/i.test(sourceIP)
        ? sourceIP
        : null;
    controller.current = abort;
    runningRef.current = true;
    started.current = performance.now();
    setState("running");
    setStopping(false);
    setError("");
    setRestored(false);
    setCurrentReport(null);
    setProgress(null);
    setElapsedMs(0);
    callback.current?.(true);
    try {
      const received = await runSpeedTest({
        mode,
        signal: abort.signal,
        onProgress: (value: SpeedProgress) => {
          if (mounted.current) setProgress(value);
        },
      });
      if (!mounted.current) return;
      const result = cleanResult(received);
      if (!result) throw new Error("Invalid measurement");
      retain(result, abort.signal.aborted ? "stopped" : result.status, ipSnapshot);
    } catch (caught: unknown) {
      if (!mounted.current) return;
      const issue = record(caught);
      const partial = cleanResult(issue?.partialResult);
      if (partial) retain(partial, abort.signal.aborted ? "stopped" : "partial", ipSnapshot);
      else setState(abort.signal.aborted ? "stopped" : "failed");
      if (!abort.signal.aborted) {
        setError("测速未能完整完成，请查看已获得的结果，或稍后重新测速。");
      }
    } finally {
      runningRef.current = false;
      controller.current = null;
      if (mounted.current) {
        setStopping(false);
        callback.current?.(false);
      }
    }
  }

  function stop() {
    setStopping(true);
    controller.current?.abort();
  }

  function restore(report: SpeedReport) {
    if (disabled || runningRef.current) return;
    setCurrentReport(report);
    setMode(report.result.mode);
    setState(report.status);
    setProgress(null);
    setRestored(true);
    setError("");
    setElapsedMs(report.result.elapsedMs);
  }

  function exportReport(report: SpeedReport) {
    const payload = {
      ...report,
      exportedAt: new Date().toISOString(),
      method:
        "Browser HTTPS requests to Cloudflare. Mbps is decimal megabits per second; latency is the median warmed HTTP request duration. Jitter is the mean absolute difference of successive successful latency samples. Payload byte counters exclude protocol overhead. The source IP is a starting snapshot and may differ with proxy routing.",
    };
    const objectURL = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })
    );
    const link = document.createElement("a");
    link.href = objectURL;
    link.download = `ip-lens-speed-${report.result.finishedAt.slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(objectURL);
  }

  return (
    <section
      className={styles.section}
      id="speed-test"
      aria-labelledby="speed-test-heading"
      aria-busy={running}
    >
      <div className={styles.heading}>
        <div>
          <span className={styles.eyebrow}>NETWORK PERFORMANCE</span>
          <h2 id="speed-test-heading">网络测速</h2>
          <p>从当前浏览器出发，实测与 Cloudflare 节点之间的传输表现。</p>
        </div>
        <button
          type="button"
          className={styles.export}
          disabled={!currentReport || running}
          onClick={() => currentReport && exportReport(currentReport)}
        >
          <ArrowDownToLine size={15} aria-hidden="true" />
          导出测速报告
        </button>
      </div>

      <div className={styles.panel}>
        <div className={styles.toolbar}>
          <div className={styles.server}>
            <span className={styles.serverIcon}>
              <Globe2 size={18} aria-hidden="true" />
            </span>
            <div>
              <strong>Cloudflare 节点</strong>
              <span>当前浏览器 · HTTPS 测量</span>
            </div>
          </div>

          <div className={styles.controls}>
            <div className={styles.mode} role="group" aria-label="测速模式">
              {(["quick", "standard"] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={mode === item}
                  disabled={running || disabled}
                  className={mode === item ? styles.selected : ""}
                  onClick={() => setMode(item)}
                >
                  {item === "quick" ? "快速" : "标准"}
                </button>
              ))}
            </div>
            {running ? (
              <button
                type="button"
                className={styles.stop}
                disabled={stopping}
                onClick={stop}
              >
                <Square size={14} aria-hidden="true" />
                {stopping ? "正在停止" : "停止测速"}
              </button>
            ) : (
              <button
                type="button"
                className={styles.start}
                disabled={disabled}
                onClick={start}
              >
                <Play size={14} aria-hidden="true" />
                {state === "idle" ? "开始测速" : "重新测速"}
              </button>
            )}
          </div>
        </div>

        <div className={styles.allowance}>
          <Info size={14} aria-hidden="true" />
          <p>
            {mode === "quick" ? "快速" : "标准"}模式请求数据量上限为{" "}
            <b>{budgetMiB} MiB</b>，实际流量另含协议开销；使用移动网络时请留意流量。
          </p>
          <span>{Math.round(budget.maxDurationMs / 1000)} 秒时限</span>
        </div>

        <div className={styles.metrics}>
          <Metric
            label="下载速度"
            value={values?.downloadMbps}
            unit="Mbps"
            hint="已完成下载采样"
            icon={<ArrowDown size={15} aria-hidden="true" />}
          />
          <Metric
            label="上传速度"
            value={values?.uploadMbps}
            unit="Mbps"
            hint="服务器确认后计入"
            icon={<ArrowUp size={15} aria-hidden="true" />}
          />
          <Metric
            label="HTTPS 延迟"
            value={values?.latencyMs}
            unit="ms"
            hint="成功采样中位数"
            icon={<Activity size={15} aria-hidden="true" />}
          />
          <Metric
            label="抖动"
            value={values?.jitterMs}
            unit="ms"
            hint="相邻延迟变化"
            icon={<Waves size={15} aria-hidden="true" />}
          />
        </div>

        <div className={styles.progressArea}>
          <div className={styles.progressTop}>
            <div className={styles.phase} aria-live="polite">
              <span className={running ? styles.pulse : styles.statusDot} />
              <strong>{stateNames[state]}</strong>
              <span>
                {running
                  ? phaseNames[phase]
                  : restored
                    ? "正在查看本地记录"
                    : state === "partial" || state === "stopped"
                      ? "已保留实际测得的数据"
                      : state === "complete"
                        ? `${visibleMode === "quick" ? "快速" : "标准"}模式 · 本次测量结束`
                        : "手动开始后测量"}
              </span>
            </div>
            <span className={styles.elapsed}>
              <Clock3 size={13} aria-hidden="true" />
              {state === "idle" ? "尚未开始" : elapsedLabel(elapsedMs)}
            </span>
          </div>

          {(!restored || state === "complete") && (
            <div
              className={styles.progressTrack}
              role="progressbar"
              aria-label="测速流程进度"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(
                currentReport && state === "complete" ? 100 : percent
              )}
            >
              <span
                style={{
                  width: `${currentReport && state === "complete" ? 100 : percent}%`,
                }}
              />
            </div>
          )}

          <div className={styles.transfer}>
            <span>
              下载有效载荷 <b>{byteLabel(values?.downloadBytes || 0)}</b>
            </span>
            <span>
              上传有效载荷 <b>{byteLabel(values?.uploadBytes || 0)}</b>
            </span>
            <span>
              {currentReport?.sourceIP
                ? `起始出口 ${currentReport.sourceIP}`
                : sourceIP
                  ? `当前出口 ${sourceIP}`
                  : "当前浏览器网络"}
            </span>
          </div>
        </div>

        {error || currentReport?.result.errors.length || (disabled && !running) ? (
          <div className={styles.message} role="status">
            <Info size={15} aria-hidden="true" />
            <p>
              {disabled && !running
                ? "另一项网络检测正在进行，完成后可开始测速。"
                : error || currentReport?.result.errors.join("；")}
            </p>
          </div>
        ) : null}

        <div className={styles.method}>
          <p>
            测速反映当前浏览器到 Cloudflare 的路径，代理 / VPN
            及网络负载会影响结果。查询其他 IP
            不会切换测速出口，结果也不代表运营商承诺带宽。
          </p>
          <p>
            Mbps 为兆比特 / 秒（8 Mbps = 1 MB/s）；延迟为 HTTPS 请求耗时，非 ICMP
            Ping。抖动取相邻成功延迟采样差的平均绝对值。失败的项目显示「—」。
          </p>
          <p>
            Cloudflare 会接收测速请求的 IP 与连接元数据。本工具不调用其 __results
            结果上报接口；最近 5 次记录仅保存在此浏览器，不含 API Key。
          </p>
        </div>
      </div>

      {reports.length > 0 && (
        <details className={styles.history}>
          <summary>
            <History size={14} aria-hidden="true" />
            <span>最近测速记录</span>
            <small>{reports.length} / 5 · 仅保存在此浏览器</small>
          </summary>
          <div className={styles.historyList}>
            {reports.map((report) => (
              <div className={styles.historyRow} key={report.result.id}>
                <button
                  type="button"
                  className={styles.restore}
                  disabled={running || disabled}
                  onClick={() => restore(report)}
                  aria-label={`查看 ${dateLabel(report.result.finishedAt)} 的测速记录`}
                >
                  <time dateTime={report.result.finishedAt}>
                    {dateLabel(report.result.finishedAt)}
                  </time>
                  <span
                    className={
                      report.status === "complete"
                        ? styles.historyComplete
                        : styles.historyPartial
                    }
                  >
                    {report.status === "complete"
                      ? "完成"
                      : report.status === "stopped"
                        ? "已停止"
                        : "部分结果"}
                  </span>
                  <span className={styles.historyRates}>
                    ↓ {numberLabel(report.result.downloadMbps)}
                    <i> / </i>↑ {numberLabel(report.result.uploadMbps)}
                    <small> Mbps</small>
                  </span>
                </button>
                <button
                  type="button"
                  className={styles.historyExport}
                  onClick={() => exportReport(report)}
                  aria-label={`导出 ${dateLabel(report.result.finishedAt)} 的测速报告`}
                >
                  <ArrowDownToLine size={15} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
