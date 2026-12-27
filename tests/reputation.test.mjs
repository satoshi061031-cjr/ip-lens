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

import { assessPurity, matchedExitScore } from "../lib/reputation.js";
const healthy = {
  ...base, signals: {...flags, compromised:false, scraper:false},
  fraud: {source:"FFraud", score:0, signals:{abuser:false,recentAbuse:false}}
};
test("purity requires complete evidence and surfaces conflicts and abuse separately", () => {
  assert.equal(assessPurity(healthy).tone, "clear");
  assert.equal(assessPurity(base).missing, 4);
  assert.equal(assessPurity(null).tone, "");
  assert.equal(assessPurity({...healthy, fraud:{score:0,signals:{vpn:true}}}).conflict, true);
  assert.equal(assessPurity({...healthy, fraud:{score:0,signals:{recentAbuse:true}}}).tone, "alert");
  assert.equal(assessPurity({...healthy, signals:{...flags,datacenter:true}}).summary, "机房网络");
  assert.deepEqual([0,10,11,30,31,60,61,85,86,100].map(score => assessPurity({fraud:{score}}).level),
    ["极低","极低","低","低","中等","中等","高","高","极高","极高"]);
});
test("only attach IPPure scores to a matching browser exit", () => {
  assert.equal(matchedExitScore({ip:"1.1.1.1",fraudScore:0},"8.8.8.8").status,"mismatch");
  assert.equal(matchedExitScore({ip:"2606:4700:4700:0:0:0:0:1111",fraudScore:0},"2606:4700:4700::1111").score,0);
  assert.equal(matchedExitScore({ip:"8.8.8.8",fraudScore:"0"},"8.8.8.8"),null);
});
