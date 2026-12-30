"use client";

import { useEffect, useRef, useState } from "react";
import { Globe2, LoaderCircle, Network, ShieldCheck, Users } from "lucide-react";
import type { IPData } from "@/hooks/use-ip-lens";
import { assessPurity } from "@/lib/reputation.js";
import { comparePeer, originClue, sharingClues } from "@/lib/exit-signals.js";
import { useLanguage } from "./language";
import styles from "./exit-diagnostics.module.css";

type Field<T> = { status: "found"; value: T } | { status: "failed" | "absent" };
type Report = { ip: string; registration: Field<string>; ptr: Field<string[]>; ports: Field<number[]> };

export default function ExitDiagnostics({ data, masked, disabled }: { data: IPData; masked: boolean; disabled: boolean }) {
  const { en, locale, tr } = useLanguage();
  const [peer, setPeer] = useState("");
  const [report, setReport] = useState<Report>();
  const [state, setState] = useState<"idle" | "loading" | "done" | "error" | "mismatch">("idle");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const busy = state === "loading";
  async function inspect() {
    if (busy || disabled) return;
    controller.current?.abort();
    const ctrl = new AbortController();
    controller.current = ctrl;
    setReport(undefined);
    setState("loading");
    try {
      const response = await fetch("/api/ip", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "inspect-exit", ip: data.ip }),
        cache: "no-store", signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(11000)]),
      });
      if (response.status === 409) { setState("mismatch"); return; }
      if (!response.ok) throw new Error();
      const result: Report = await response.json();
      if (comparePeer(data.ip, result.ip) !== "same" || !result.ptr || !result.registration || !result.ports) throw new Error();
      if (!ctrl.signal.aborted) { setReport(result); setState("done"); }
    } catch { if (!ctrl.signal.aborted) setState("error"); }
  }
  const label = (zh: string, english: string) => en ? english : zh;
  const country = (code: string) => {
    try { return new Intl.DisplayNames([locale], {type:"region"}).of(code) || code; }
    catch { return code; }
  };
  const value = (field?: Field<string | string[] | number[]>, empty = "未查到记录") => {
    if (!field) return tr(busy ? "查询中" : state === "error" ? "查询失败" : "未查询");
    if (field.status !== "found") return tr(field.status === "absent" ? empty : "查询失败");
    if (typeof field.value === "string") return country(field.value);
    return masked ? tr("已隐藏") : field.value.join(", ");
  };
  const registered = report?.registration.status === "found" ? report.registration.value : null;
  const origin = originClue(registered, data.countryCode);
  const clues = sharingClues(assessPurity(data).checks).map(tr);
  const peerResult = !masked && peer.trim() ? comparePeer(data.ip, peer) : null;
  const clue = peerResult === "same" ? "两台设备出口相同" : clues.length ? "有共享线索" : "无法确认";
  const comparison = peerResult === "invalid" ? "地址格式无效" : peerResult === "same" ? "两台设备出口相同" : "两台设备出口不同";
  return (
    <section id="exit-checks" className={styles.panel} aria-labelledby="exit-heading">
      <header>
        <div>
          <h2 id="exit-heading"><Network size={18} />{tr("出口诊断")}</h2>
          <p>{label("仅在点击后向 RIPEstat、Google 公共 DNS 和 Shodan InternetDB 提交当前出口 IP。",
            "Only when you run this check, your current IP is sent to RIPEstat, Google Public DNS and Shodan InternetDB.")}</p>
        </div>
        <button type="button" onClick={inspect} disabled={busy || disabled}>
          {busy && <LoaderCircle className="animate-spin" size={15} />}{tr(busy ? "查询中" : report ? "重新查询" : "查询当前出口")}
        </button>
      </header>
      {state === "mismatch" && <p className={styles.alert} role="alert">{label("当前请求的出口和页面地址不一致，或服务器未能确认出口。请刷新 IP 并检查代理分流。未提交查询。","The server could not match your current exit. Refresh the IP and check split routing. No lookup was submitted.")}</p>}
      {state === "error" && <p className={styles.alert} role="alert">{label("查询超时或接口暂不可用，请重试。","The lookup timed out or is unavailable. Try again.")}</p>}
      <div className={styles.grid} aria-live="polite" aria-busy={busy}>
        <article>
          <h3><Globe2 size={16}/>{tr("原生 IP 线索")}</h3>
          <dl>
            <div><dt>{tr("运营商 IP 类型")}</dt><dd>{tr(data.typeLabel || "类型待确认")}</dd></div>
            <div><dt>{tr("分类来源")}</dt><dd>{tr(data.classificationSource || data.source || "未知")}</dd></div>
            <div><dt>{tr("IP 登记地")}</dt><dd>{value(report?.registration)}</dd></div>
            <div><dt>{tr("IP 定位")}</dt><dd>{data.countryCode ? country(data.countryCode) : data.country || tr("未知")}</dd></div>
          </dl>
          <p>{origin === "unknown" ? tr("无法确认") : tr(origin === "match" ? "登记与定位一致" : "登记与定位不同")} · {label("仅比较国家或地区，无法证明原生性或物理位置。","Country comparison alone cannot establish IP origin or physical location.")}</p>
        </article>
        <article>
          <h3><ShieldCheck size={16}/>{label("反向解析与公网端口","Reverse DNS & ports")}</h3>
          <dl>
            <div><dt>rDNS / PTR</dt><dd>{value(report?.ptr, "未查到 PTR")}</dd></div>
            <div><dt>{tr("公网端口记录")}</dt><dd>{value(report?.ports)}</dd></div>
          </dl>
          <p>{label("InternetDB 每周更新，只显示曾观测到的端口。历史记录无法确认当前开放情况，未查到也无法证明端口已关闭。","InternetDB updates weekly. Historical observations cannot establish whether ports are open or closed now.")}</p>
        </article>
        <article>
          <h3><Users size={16}/>{tr("出口共享")}</h3>
          <strong>{tr(clue)}</strong>
          <p>{clues.length ? clues.join(" · ") + " · " : ""}{label("代理、VPN 和 Tor 标记仅供参考。输入另一台设备同时测得的公网 IP，在本机比对，不上传。","Proxy, VPN and Tor flags are clues only. Compare a simultaneous measurement from a second device locally. The input stays here.")}</p>
          {!masked && <input value={peer} onChange={e => setPeer(e.target.value)} maxLength={45}
            aria-label={tr("另一台设备的公网 IP")} placeholder={tr("另一台设备的公网 IP")} autoComplete="off" spellCheck={false} />}
          {peerResult && <p role="status">{tr(comparison)}</p>}
        </article>
      </div>
    </section>
  );
}
