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
