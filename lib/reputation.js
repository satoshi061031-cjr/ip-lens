// Keep general IP reputation separate from any site's connection or account policy.
const signals = { vpn: "VPN", proxy: "代理", tor: "Tor", datacenter: "机房托管", abuser: "滥用记录" };

export function assessReputation(data) {
  const score = data?.riskScore;
  const valid = Number.isFinite(score) && score >= 0 && score <= 100;
  const flags = Object.keys(signals).filter(key => data?.signals?.[key] === true);
  const missing = Object.keys(signals).filter(key =>
    key !== "abuser" && typeof data?.signals?.[key] !== "boolean"
  );
  const conflicts = data?.conflicts ?? [];
  const reasons = [];
  if (flags.length) reasons.push("命中标记：" + flags.map(key => signals[key]).join("、"));
  if (data?.type === "datacenter" && !flags.includes("datacenter")) reasons.push("网络类型：" + (data.typeLabel || "机房"));
  if (conflicts.length) reasons.push("数据源判断不一致：" + conflicts.join("、"));
  if (missing.length) reasons.push("缺少标记：" + missing.map(key => signals[key]).join("、"));
  if (!valid) reasons.push("暂无 ProxyCheck 评分");
  const level = !valid ? "暂无评分" : score <= 25 ? "低风险" : score <= 50 ? "中等风险" : score <= 75 ? "较高风险" : "高风险";
  const flagged = flags.length > 0 || data?.type === "datacenter";
  const incomplete = !valid || missing.length > 0;
  const summary = valid && score > 50 ? "IP 风险偏高"
    : flagged ? "存在风险标记"
    : conflicts.length ? "数据源有分歧"
    : incomplete ? "数据不完整"
    : score > 25 ? "IP 风险中等" : "IP 风险较低";
  const tone = valid && score > 50 ? "alert" : flagged || conflicts.length || (valid && score > 25)
    ? "warn" : incomplete ? "" : "clear";
  return { summary, tone, reasons, level, score: valid ? score : null };
}

export function describeClaude(result, running) {
  if (!result) return running ? "检测中" : "待检测";
  if (result.acceptance === "restricted") return "资源请求受限";
  if (!result.successful) return result.status === "timeout" ? "连接超时" : "连接未确认";
  return result.successful === result.total ? "资源可达" : "部分响应";
}

export const purityFields = {
  vpn: "VPN", proxy: "代理", tor: "Tor", datacenter: "机房托管",
  abuser: "滥用记录", recentAbuse: "近 30 天滥用", compromised: "设备失陷", scraper: "爬虫",
};

export function assessPurity(data) {
  const score = data?.fraud?.score;
  const fraud = Number.isInteger(score) && score >= 0 && score <= 100 ? score : null;
  const graded = data?.fraud?.source === "IPPure" ? null : fraud;
  const level = graded === null ? "暂无评分" : fraud <= 10 ? "极低" : fraud <= 30 ? "低" :
    fraud <= 60 ? "中等" : fraud <= 85 ? "高" : "极高";
  const checks = Object.entries(purityFields).map(([key, label]) => {
    const primary = data?.signals?.[key];
    const secondary = data?.fraud?.signals?.[key];
    const observations = [];
    if (typeof primary === "boolean") observations.push([data.signalSources?.[key] || data.source, primary]);
    if (typeof secondary === "boolean") observations.push(["FFraud", secondary]);
    const conflict = data?.conflicts?.includes(label) ||
      (observations.length > 1 && primary !== secondary);
    const hit = primary === true || secondary === true;
    const status = conflict ? "有分歧" : hit ? "已标记" : observations.length ? "未检出" : "未知";
    return { key, label, hit, conflict, status, observations };
  });
  const hits = checks.filter(item => item.hit);
  const missing = checks.filter(item => !item.observations.length);
  const conflict = checks.some(item => item.conflict) || Boolean(data?.conflicts?.length);
  const abuse = hits.some(item => ["abuser", "recentAbuse", "compromised"].includes(item.key));
  const risk = assessReputation(data).score;
  const incomplete = missing.length || risk == null || graded == null;
  const [summary, tone] = abuse ? ["存在滥用或失陷标记", "alert"]
    : graded >= 61 || risk > 50 ? ["风险偏高", "alert"]
    : conflict ? ["来源有分歧", "warn"]
    : hits.some(item => item.key !== "datacenter") ? ["存在风险标记", "warn"]
    : hits.length || data?.type === "datacenter" ? ["机房网络", "warn"]
    : graded > 30 || risk > 25 ? ["中等风险", "warn"]
    : incomplete ? ["数据不完整", ""] : ["风险较低", "clear"];
  return { checks, summary, tone, fraud, level, missing: missing.length,
    hits: hits.map(item => item.label), conflict };
}


// IPPure can only observe the calling browser. Never attach another exit's score.
export function matchedExitScore(data, address) {
  const normalize = ip => {
    if (typeof ip !== "string" || !/^[0-9a-f:.]+$/i.test(ip)) return "";
    try { return ip.includes(":") ? new URL("https://[" + ip + "]/").hostname : ip; }
    catch { return ""; }
  };
  const expected = normalize(address);
  if (!expected || normalize(data?.ip) !== expected) return { source: "IPPure", status: "mismatch", score: null };
  const score = data?.fraudScore;
  return Number.isInteger(score) && score >= 0 && score <= 100
    ? { source: "IPPure", status: "ok", score } : null;
}
