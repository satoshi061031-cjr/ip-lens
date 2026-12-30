import assert from "node:assert/strict";
import test from "node:test";
import { SERVICES } from "../lib/network.js";
import { serviceSummary } from "../lib/service-summary.js";

test("empty and partial runs never count untested or failed services as responses", () => {
  const global = SERVICES.filter(service => service.category !== "mainland");
  assert.deepEqual(serviceSummary({}, false), {total: global.length, measured: 0, reached: 0});
  const results = {
    claude: {status: "reachable"}, google: {status: "timeout"},
    weibo: {status: "uncertain"}, other: {status: "reachable"},
  };
  assert.deepEqual(serviceSummary(results, false), {total: global.length, measured: 2, reached: 1});
  assert.deepEqual(serviceSummary(results, true), {total: SERVICES.length - global.length, measured: 1, reached: 0});
});

test("only matching services count for each region", () => {
  const results = Object.fromEntries(SERVICES.map(s => [s.id, {
    status: s.category === "mainland" ? "reachable" : "error"
  }]));
  const cn = serviceSummary(results, true);
  const global = serviceSummary(results, false);
  assert.equal(cn.total + global.total, SERVICES.length);
  assert.equal(cn.reached, cn.total);
  assert.equal(global.reached, 0);
  assert.equal(global.measured, global.total);
});
