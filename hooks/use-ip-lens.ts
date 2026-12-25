"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SERVICES, runDiagnostics, validateIP } from "@/lib/network.js";
import type { IPOwnershipData } from "@/components/ip-ownership";
import type { RiskData } from "@/components/network-risk";

export type IPData = IPOwnershipData &
  RiskData & {
    ip: string;
    version?: string;
    type?: string;
    typeLabel?: string;
    confidence?: string;
    classificationEvidence?: string[];
    detectionSource?: string;
  };

export type ProbeSample = {
  status: string;
  latency: number | null;
  responseType: string | null;
  httpStatus: number | null;
  error: string | null;
};

export type DiagnosticResult = {
  id: string;
  status: string;
  latency: number | null;
  jitter: number | null;
  samples: ProbeSample[];
  successful: number;
  total: number;
  acceptance: string;
  evidence: string;
  measuredAt: string;
};

export type DiagnosticReport = {
  id: string;
  date: string;
  ip: string;
  lookup?: IPData | null;
  results: DiagnosticResult[];
  manual: Record<string, string>;
};

const REPORTS_KEY = "iplens-reports";
const REPORTS_EVENT = "iplens-reports-updated";
const EMPTY_REPORTS: DiagnosticReport[] = [];

let cachedRaw: string | null = null;
let cachedParsed: DiagnosticReport[] = EMPTY_REPORTS;

function readReportsSnapshot(): DiagnosticReport[] {
  if (typeof window === "undefined") return EMPTY_REPORTS;
  try {
    const raw = window.localStorage.getItem(REPORTS_KEY);
    if (raw === cachedRaw) return cachedParsed;
    cachedRaw = raw;
    if (!raw) {
      cachedParsed = EMPTY_REPORTS;
      return cachedParsed;
    }
    const parsed: unknown = JSON.parse(raw);
    cachedParsed = Array.isArray(parsed)
      ? (parsed.slice(0, 10) as DiagnosticReport[])
      : EMPTY_REPORTS;
    return cachedParsed;
  } catch {
    cachedRaw = null;
    cachedParsed = EMPTY_REPORTS;
    return EMPTY_REPORTS;
  }
}

function getServerReportsSnapshot(): DiagnosticReport[] {
  return EMPTY_REPORTS;
}

function subscribeReports(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(REPORTS_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(REPORTS_EVENT, handler);
  };
}

function writeReports(next: DiagnosticReport[]): void {
  const limited = next.slice(0, 10);
  try {
    const serialized = JSON.stringify(limited);
    window.localStorage.setItem(REPORTS_KEY, serialized);
    cachedRaw = serialized;
    cachedParsed = limited;
  } catch {
    cachedParsed = limited;
  }
  window.dispatchEvent(new Event(REPORTS_EVENT));
}

type FetchIPOutcome =
  | { ok: true; data: IPData; requested: string; detectedBy: string }
  | { ok: false; message: string; requested: string; detectedBy: string };

async function fetchIPData(
  target: string,
  key: string,
  signal: AbortSignal
): Promise<FetchIPOutcome> {
  let requested = target;
  let detectedBy = "服务请求出口";

  if (!requested) {
    try {
      const response = await fetch("https://api64.ipify.org?format=json", {
        cache: "no-store",
        signal: AbortSignal.any([signal, AbortSignal.timeout(4500)]),
      });
      const data = (await response.json()) as { ip: string };
      if (validateIP(data.ip)) {
        requested = data.ip;
        detectedBy = "浏览器公网出口";
      }
    } catch {
      if (signal.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
    }
  }

  const response = await fetch("/api/ip", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ip: requested, key }),
    signal,
  });
  const data = (await response.json()) as IPData & { error?: string };
  if (!response.ok) {
    return {
      ok: false,
      message: data.error || "IP 查询暂时不可用",
      requested,
      detectedBy,
    };
  }
  return {
    ok: true,
    data: {
      ...data,
      detectionSource: target ? "自定义 IP 查询" : detectedBy,
    },
    requested,
    detectedBy,
  };
}

export function useIPLens() {
  const [ip, setIP] = useState<IPData | null>(null);
  const [currentIP, setCurrentIP] = useState("");
  const [loadingIP, setLoadingIP] = useState(true);
  const [ipError, setIPError] = useState("");
  const [query, setQuery] = useState("");
  const [customIP, setCustomIP] = useState(false);

  const [results, setResults] = useState<Record<string, DiagnosticResult>>({});
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [lastRun, setLastRun] = useState("");
  const [speedRunning, setSpeedRunning] = useState(false);

  const [samples, setSamples] = useState(3);
  const [timeoutValue, setTimeoutValue] = useState(6000);
  const [apiKey, setApiKey] = useState("");
  const [manual, setManual] = useState<Record<string, string>>({});
  const [toast, setToast] = useState("");

  const reports = useSyncExternalStore(
    subscribeReports,
    readReportsSnapshot,
    getServerReportsSnapshot
  );

  const diagController = useRef<AbortController | null>(null);
  const lookupController = useRef<AbortController | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((text: string) => {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3200);
  }, []);

  const applyOutcome = useCallback((target: string, outcome: FetchIPOutcome) => {
    if (outcome.ok) {
      if (!target) setCurrentIP(outcome.data.ip);
      setCustomIP(Boolean(target));
      setResults({});
      setManual({});
      setLastRun("");
      setIP(outcome.data);
      setIPError("");
      setQuery("");
      return;
    }

    setIPError(outcome.message);
    if (!target && outcome.requested) {
      setCurrentIP(outcome.requested);
      setCustomIP(false);
      setIP({
        ip: outcome.requested,
        version: outcome.requested.includes(":") ? "IPv6" : "IPv4",
        type: "unknown",
        typeLabel: "类型待确认",
        source: "ipify（仅公网地址）",
        detectionSource: outcome.detectedBy,
        classificationEvidence: ["IP 归属数据暂不可用，连通性测试仍可运行。"],
      });
    } else {
      setIP(null);
    }
  }, []);

  const lookup = useCallback(
    async (target = "", key = apiKey) => {
      if (running || speedRunning) {
        notify("请先停止正在进行的网络检测，再切换 IP");
        return;
      }
      lookupController.current?.abort();
      const ctrl = new AbortController();
      lookupController.current = ctrl;

      setLoadingIP(true);
      setIPError("");
      setResults({});
      setManual({});
      setLastRun("");

      try {
        const outcome = await fetchIPData(target, key, ctrl.signal);
        if (ctrl.signal.aborted) return;
        applyOutcome(target, outcome);
      } catch (err: unknown) {
        if (ctrl.signal.aborted) return;
        const message =
          err instanceof Error && err.message
            ? err.message
            : "网络连接失败，请重试";
        setIP(null);
        setIPError(message);
      } finally {
        if (!ctrl.signal.aborted) setLoadingIP(false);
      }
    },
    [apiKey, applyOutcome, notify, running, speedRunning]
  );

  useEffect(() => {
    const ctrl = new AbortController();
    lookupController.current = ctrl;

    void (async () => {
      try {
        const outcome = await fetchIPData("", "", ctrl.signal);
        if (ctrl.signal.aborted) return;
        applyOutcome("", outcome);
      } catch (err: unknown) {
        if (ctrl.signal.aborted) return;
        const message =
          err instanceof Error && err.message
            ? err.message
            : "网络连接失败，请重试";
        setIP(null);
        setIPError(message);
      } finally {
        if (!ctrl.signal.aborted) setLoadingIP(false);
      }
    })();

    return () => {
      diagController.current?.abort();
      ctrl.abort();
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [applyOutcome]);

  const startDiagnostics = useCallback(async () => {
    if (running) {
      diagController.current?.abort();
      return;
    }
    if (speedRunning) {
      notify("网络测速进行中，请完成或停止后再测试服务连通性");
      return;
    }
    if (customIP) {
      notify("请先返回当前出口，再测试当前浏览器网络");
      return;
    }
    if (!currentIP) {
      notify("先识别当前公网 IP，再开始检测");
      return;
    }

    const ctrl = new AbortController();
    diagController.current = ctrl;
    setRunning(true);
    setResults({});
    setManual({});
    setProgress(0);
    setLastRun("");

    try {
      const all = (await runDiagnostics({
        signal: ctrl.signal,
        samples,
        timeout: timeoutValue,
        concurrency: 4,
        onResult: (r: DiagnosticResult) =>
          setResults((prev) => ({ ...prev, [r.id]: r })),
        onProgress: ({ completed }: { completed: number }) =>
          setProgress(completed),
      })) as DiagnosticResult[];

      const date = new Date().toISOString();
      setLastRun(date);
      const report: DiagnosticReport = {
        id: date,
        date,
        ip: currentIP,
        lookup: ip,
        results: all,
        manual: {},
      };
      writeReports([report, ...readReportsSnapshot()]);
      notify("检测完成，结果已保存在此浏览器");
    } catch (err: unknown) {
      const aborted = err instanceof DOMException && err.name === "AbortError";
      notify(aborted ? "已停止，保留已完成的测量" : "检测中断，请检查网络后重试");
    } finally {
      setRunning(false);
    }
  }, [customIP, currentIP, ip, notify, running, samples, speedRunning, timeoutValue]);

  const copyIP = useCallback(async () => {
    if (!ip?.ip) return;
    try {
      await navigator.clipboard.writeText(ip.ip);
      notify("IP 地址已复制");
    } catch {
      notify("复制失败，可选中 IP 地址手动复制");
    }
  }, [ip, notify]);

  const done = Object.values(results);

  const exportReport = useCallback(
    (report?: DiagnosticReport) => {
      const payload = report || {
        date: lastRun || new Date().toISOString(),
        ip: currentIP,
        lookup: ip,
        complete: done.length === SERVICES.length,
        results: done,
        manual,
        method:
          "Browser HTTPS fetch; opaque response does not verify service acceptance; latency is request duration, not ICMP RTT.",
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ip-lens-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify("检测报告已导出");
    },
    [currentIP, done, ip, lastRun, manual, notify]
  );

  const exportOwnership = useCallback(() => {
    if (!ip) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      lookup: ip,
      note: "IP 地区为数据库近似位置，可能对应运营商节点或登记地址，不代表设备精确位置。",
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ip-ownership-${ip.ip.replaceAll(":", "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify("运营商与地区详情已导出");
  }, [ip, notify]);

  const recordManual = useCallback(
    (id: string, value: string) => {
      setManual((prev) => ({ ...prev, [id]: value }));
      if (lastRun) {
        const next = readReportsSnapshot().map((r) =>
          r.id === lastRun ? { ...r, manual: { ...r.manual, [id]: value } } : r
        );
        writeReports(next);
      }
    },
    [lastRun]
  );

  const submitQuery = useCallback(
    (target?: string) => {
      const value = (target ?? query).trim();
      if (!validateIP(value)) {
        notify("请输入有效的 IPv4 或 IPv6 地址");
        return;
      }
      void lookup(value);
    },
    [lookup, notify, query]
  );

  return {
    ip,
    currentIP,
    loadingIP,
    ipError,
    query,
    setQuery,
    customIP,
    results,
    done,
    running,
    progress,
    lastRun,
    speedRunning,
    setSpeedRunning,
    samples,
    setSamples,
    timeoutValue,
    setTimeoutValue,
    apiKey,
    setApiKey,
    manual,
    reports,
    toast,
    notify,
    lookup,
    submitQuery,
    startDiagnostics,
    copyIP,
    exportReport,
    exportOwnership,
    recordManual,
  };
}
