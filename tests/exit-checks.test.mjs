import { test } from "node:test";
import assert from "node:assert/strict";
import { inspectExit, reverseName, parsePTR, parsePorts, parseRegistration } from "../lib/exit-checks.js";
import { comparePeer, originClue, sharingClues } from "../lib/exit-signals.js";
import { SERVICES, landingType, runDiagnostics } from "../lib/network.js";

const ip = "1.1.1.1";
const ptr = "1.1.1.1.in-addr.arpa";
const question = {Question:[{name:ptr + ".",type:12}]};
const registry = {status:"ok", data:{resource:ip+"/32", rirs:[{country:"AU"}]}};

test("edge mismatch, untrusted input and non-public addresses never trigger lookups", async () => {
  let calls = 0;
  const fetcher = () => { calls++; throw new Error(); };
  for (const [edge,expected] of [[ip, "8.8.8.8"], [ip,"127.0.0.1"], [null, ip], ["10.0.0.1","10.0.0.1"], [ip,ip+"/foo"]]) {
    assert.equal(await inspectExit(edge, expected, {fetcher}), null);
  }
  assert.equal(calls, 0);
});

test("reverse lookup normalizes IPv6 and distinguishes missing records, errors and unrelated replies", () => {
  assert.equal(reverseName("8.8.4.4"),"4.4.8.8.in-addr.arpa");
  assert.equal(reverseName("2001:4860:4860::8888"),"20014860486000000000000000008888".split("").reverse().join(".")+".ip6.arpa");
  assert.equal(reverseName("invalid"),null);
  assert.equal(parsePTR({...question,Status:3},ptr).status,"absent");
  assert.equal(parsePTR({...question,Status:2},ptr).status,"failed");
  assert.equal(parsePTR({...question,Status:0,TC:true},ptr).status,"failed");
  assert.equal(parsePTR({...question,Status:0},"wrong").status,"failed");
  assert.deepEqual(parsePTR({...question,Status:0,Answer:[{type:12,data:"demo.example."}]},ptr).value,["demo.example"]);
});

test("only matching allocations and validated historical ports count", () => {
  assert.equal(parseRegistration(registry,ip).value,"AU");
  assert.equal(parseRegistration(registry,"8.8.8.8").status,"failed");
  assert.equal(parseRegistration({status:"ok",data:{resource:ip,rirs:[{country:"AU"},{country:"DE"}]}},ip).status,"failed");
  assert.equal(parsePorts({ip,ports:[0]},ip).status,"failed");
  assert.equal(parsePorts({ip,ports:[444]},"8.8.8.8").status,"failed");
  assert.deepEqual(parsePorts({ip,ports:[443,80,80]},ip).value,[80,443]);
});

test("passive provider failures are independent and use fixed endpoints", async () => {
  const hosts = [];
  const result = await inspectExit(ip,ip,{fetcher: async (url,init) => {
    assert.equal(init.credentials,"omit");
    assert.equal(init.redirect,"manual");
    const host = new URL(url).hostname;
    hosts.push(host);
    if (host === "stat.ripe.net") return Response.json(registry);
    if (host === "dns.google") throw new Error("Offline");
    return new Response(null,{status:404});
  }});
  assert.deepEqual(hosts.sort(),["dns.google","internetdb.shodan.io","stat.ripe.net"]);
  assert.equal(result.ptr.status,"failed");
  assert.equal(result.ports.status,"absent");
  assert.equal(result.registration.value,"AU");
});

test("sharing and origin comparisons never infer exclusivity from no data", () => {
  assert.equal(comparePeer("2001:4860::1","2001:4860:0:0:0:0:0:1"),"same");
  assert.equal(comparePeer(ip,"1.2.3.4"),"different");
  assert.equal(comparePeer(ip,"invalid"),"invalid");
  assert.equal(originClue("NL",null),"unknown");
  assert.equal(originClue("nl","NL"),"match");
  assert.equal(originClue("AU","NL"),"different");
  assert.deepEqual(sharingClues([{hit:true,key:"proxy",conflict:true},{hit:true,key:"datacenter"}]),[]);
  assert.deepEqual(sharingClues([{hit:true,key:"vpn",label:"VPN"}]),["VPN"]);
});

test("mainland sites use public entry pages. Cross-origin responses never invent a sign-in redirect", async () => {
  const mainland = SERVICES.filter(s => s.category === "mainland");
  assert.deepEqual(mainland.map(s => s.id),["weixin","qq","weibo","rednote","douyin","bilibili","zhihu","kuaishou"]);
  assert.equal(SERVICES.length,21);
  assert.equal(landingType({url:"https://www.zhihu.com/signin",type:"opaque"}),"hidden");
  assert.equal(landingType({url:"https://www.zhihu.com/signin",type:"cors"}),"visitor");
  const prev = globalThis.fetch;
  globalThis.fetch = async () => ({url:"https://passport.weibo.com/visitor/visitor",type:"cors",status:200});
  try {
    const [result] = await runDiagnostics({services:[mainland[2]]});
    assert.equal(result.samples[0].landing,"visitor");
    assert.equal(result.successful,3);
    assert.equal(typeof result.latency,"number");
    assert.equal(result.acceptance,"unverified");
  } finally { globalThis.fetch = prev; }
});
