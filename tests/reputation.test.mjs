import test from "node:test";
import assert from "node:assert/strict";
import { assessReputation, describeClaude } from "../lib/reputation.js";
import { SERVICES } from "../lib/network.js";

const flags = { proxy: false, vpn: false, tor: false, datacenter: false };
const base = { riskScore: 0, signals: flags };

test("Claude is measured first and only once per pass", () => {
  assert.equal(SERVICES[0].id, "claude");
  assert.equal(SERVICES.filter(s => s.id === "claude").length, 1);
});

test("missing or conflicting risk evidence never yields a clean verdict", () => {
  assert.equal(assessReputation(base).tone, "clear");
  for (const data of [null, { riskScore: 0 }, { ...base, conflicts: ["代理"] },
    { ...base, signals: { ...flags, tor: null } }, { ...base, type: "datacenter" },
    ...[null, "0", NaN, -1, 101].map(riskScore => ({ ...base, riskScore }))]) {
    assert.notEqual(assessReputation(data).tone, "clear");
  }
});
test("score, hosting, abuse and proxy flags stay independent", () => {
  for (const key of [...Object.keys(flags), "abuser"]) {
    const risk = assessReputation({ ...base, signals: { ...flags, [key]: true } });
    assert.equal(risk.tone, "warn");
    assert.equal(risk.score, 0);
    assert.equal(risk.reasons.length, 1);
  }
  assert.deepEqual([25, 26, 50, 51, 75, 76].map(riskScore => assessReputation({ ...base, riskScore }).level),
    ["低风险", "中等风险", "中等风险", "较高风险", "较高风险", "高风险"]);
});
test("Claude resource results preserve partial replies, failures and readable restrictions", () => {
  assert.equal(describeClaude(null, true), "检测中");
  assert.equal(describeClaude({successful:3,total:3}), "资源可达");
  assert.equal(describeClaude({successful:2,total:3}), "部分响应");
  assert.equal(describeClaude({successful:0,total:3,status:"timeout"}), "连接超时");
  assert.equal(describeClaude({successful:3,total:3,acceptance:"restricted"}), "资源请求受限");
});
