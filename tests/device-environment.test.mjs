import test from "node:test";
import assert from "node:assert/strict";
import { clientInfo, compareZones, describeDifference } from "../lib/device-environment.js";

const winter = new Date("2026-01-15T00:00:59.999Z");
const summer = new Date("2026-07-15T22:55:00Z");

test("current offset follows DST on each side of the comparison", () => {
  const zones = ["Asia/Shanghai", "America/Los_Angeles"];
  assert.equal(compareZones(...zones, winter).delta, 16 * 60);
  assert.equal(compareZones(...zones, summer).delta, 15 * 60);
  const transition = ["America/New_York", "UTC"];
  assert.equal(compareZones(...transition, new Date("2026-03-08T06:59Z")).delta, -300);
  assert.equal(compareZones(...transition, new Date("2026-03-08T07:00Z")).delta, -240);
});

test("half-hour, quarter-hour and date-line offsets retain direction", () => {
  const { device, ip, delta } = compareZones("Asia/Kathmandu", "America/St_Johns", winter);
  assert.equal(device.offset, "UTC+05:45");
  assert.equal(ip.offset, "UTC−03:30");
  assert.equal(delta, 555);
  assert.equal(describeDifference(delta), "设备快 9 小时 15 分钟");
  assert.equal(describeDifference(-delta, false), "时差 9 小时 15 分钟");
  assert.equal(describeDifference(-30), "设备慢 30 分钟");
  assert.equal(compareZones("Pacific/Kiritimati", "Pacific/Honolulu", winter).delta, 1440);
});

test("equal offsets only assert no current time difference", () => {
  const result = compareZones("UTC", "Europe/London", winter);
  assert.equal(result.delta, 0);
  assert.notEqual(result.device.name, result.ip.name);
  assert.equal(describeDifference(result.delta), "当前无时差");
  assert.equal(compareZones("UTC", "Europe/London", summer).delta, -60);
});

test("unknown or invalid zones never default to device time", () => {
  for (const bad of [null, undefined, "", " ", "Unknown/Place", 0]) {
    const { ip, delta } = compareZones("UTC", bad, winter);
    assert.equal(ip, null);
    assert.equal(delta, null);
    assert.equal(describeDifference(delta), "时差未知");
    assert.equal(compareZones(bad, "UTC", winter).delta, null);
  }
});

test("prefer browser language and specific client hints without storing the original UA", () => {
  const info = clientInfo({
    languages: ["zh-Hans-CN", "en-US"], language: "en-US",
    userAgent: "Mozilla/5.0 Chrome/123.0.0.0 Safari/537.36",
    userAgentData: { platform: "Windows", brands: [
      { brand: "Chromium", version: "123" }, { brand: "Microsoft Edge", version: "123" },
    ] },
  });
  assert.equal(info.language, "zh-Hans-CN");
  assert.ok(info.languageName);
  assert.equal(info.system, "Windows");
  assert.equal(info.browser, "Edge 123");
  assert.deepEqual(Object.keys(info).sort(), ["browser", "language", "languageName", "system"]);
});

test("distinguish Safari, iPad desktop mode, iOS browser variants and Android WebView", () => {
  for (const [userAgent, browser, system] of [
    ["(iPhone; CPU iPhone OS) Version/18.1 Mobile Safari/604.1", "Safari 18.1", "iOS"],
    ["(Macintosh; Intel Mac OS X) Version/18.2 Safari/605.1", "Safari 18.2", "iPadOS"],
    ["(iPhone) CriOS/121.1 Mobile Safari/604.1", "Chrome 121.1", "iOS"],
    ["(iPhone) FxiOS/132.0 Mobile Safari/605.1", "Firefox 132.0", "iOS"],
    ["(Linux; Android 10; wv) Version/4.0 Chrome/123.0.0.0 Mobile Safari/537.36", "Android WebView 123", "Android"],
    ["(X11; Linux x86_64) Firefox/139.0", "Firefox 139.0", "Linux"],
    ["(Windows NT 10.0) Chrome/123.0.0.0 Safari/537.36 Edg/123.0.0.0", "Edge 123", "Windows"],
    ["(Macintosh) Chrome/123.0.0.0 Safari/537.36 OPR/110.1", "Opera 110.1", "macOS"],
  ]) {
    const info = clientInfo({ userAgent, maxTouchPoints: browser === "Safari 18.2" ? 5 : 0 });
    assert.equal(info.browser, browser);
    assert.equal(info.system, system);
  }
});

test("restricted properties leave unrelated readings available", () => {
  const info = clientInfo({
    get languages() { throw new Error("blocked"); },
    get userAgent() { throw new Error("blocked"); },
    language: "zh-CN",
  });
  assert.equal(info.language, "zh-CN");
  assert.equal(info.browser, null);
  assert.equal(info.system, null);
  assert.deepEqual(clientInfo({}), { language: null, languageName: null, system: null, browser: null });
});
