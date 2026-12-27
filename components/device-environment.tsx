"use client";

import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { describeDifference, readEnvironment } from "@/lib/device-environment.js";
import styles from "./device-environment.module.css";

type Environment = ReturnType<typeof readEnvironment>;

function ClockRow({ label, zone, loading = false }: {
  label: string;
  zone: Environment["device"];
  loading?: boolean;
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={styles.zone}>{loading ? "查询中…" : zone?.name ?? "未知"}
        {!loading && zone && <small>{zone.offset}</small>}
      </dd>
    </div>
  );
}

export default function DeviceEnvironment({ ipZone, loading }: {
  ipZone?: string | null;
  loading: boolean;
}) {
  // Keep this snapshot out of IP lookups, history and exports. Do not read the server's clock.
  const [info, setInfo] = useState<Environment | null>(null);
  useEffect(() => {
    const update = () => setInfo(readEnvironment(loading ? null : ipZone));
    update();
    window.addEventListener("languagechange", update);
    window.addEventListener("focus", update);
    window.addEventListener("pageshow", update);
    const timer = window.setInterval(update, 60_000);
    return () => {
      window.removeEventListener("languagechange", update);
      window.removeEventListener("focus", update);
      window.removeEventListener("pageshow", update);
      window.clearInterval(timer);
    };
  }, [ipZone, loading]);

  const difference = (directional: boolean) =>
    !info || loading ? "时差检测中…" : describeDifference(info.delta, directional);
  return (
    <Dialog onOpenChange={open => { if (open) setInfo(readEnvironment(loading ? null : ipZone)); }}>
      <DialogTrigger className={styles.trigger}>
        <span>设备环境</span>
        <span>{difference(false)}</span>
        <small>{info ? info.language || "语言未知" : "—"}</small>
        <ChevronRight size={15} aria-hidden="true" />
      </DialogTrigger>
      <DialogContent className={`lens-dialog ${styles.panel}`}>
        <DialogHeader className="text-left">
          <DialogTitle className="modal-title">设备环境</DialogTitle>
          <DialogDescription className="modal-intro">
            仅在本页检测，不存入历史或报告。
          </DialogDescription>
        </DialogHeader>
        <dl className={styles.entries}>
          <ClockRow label="设备时区" zone={info?.device} />
          <ClockRow label="出口 IP 时区" zone={info?.ip} loading={loading} />
          <div><dt>当前时差</dt><dd className={styles.difference}>{difference(true)}</dd></div>
          <div>
            <dt>首选语言</dt>
            <dd>{info?.languageName || info?.language || "未知"}
              {info?.languageName && info.languageName !== info.language && <small>{info.language}</small>}
            </dd>
          </div>
          <div><dt>操作系统</dt><dd>{info?.system || "未知"}</dd></div>
          <div><dt>浏览器</dt><dd>{info?.browser || "未知"}</dd></div>
        </dl>
        <p className={styles.note}>
          时差已考虑夏令时。时区和语言不计入风险评分。浏览器可能只显示主版本号。
        </p>
      </DialogContent>
    </Dialog>
  );
}
