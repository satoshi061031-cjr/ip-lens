// Read only the information displayed by the UI. No high-entropy client hints.
function read(getter) {
  try { return getter() ?? null; } catch { return null; }
}

function browserLabel(ua, brands) {
  // Chromium-based browsers also advertise Chrome. Check more specific names first.
  const variants = [
    ["Edge", /(?:Edg(?:e|A|iOS)?)\/([\d.]+)/i, "Microsoft Edge"],
    ["Opera", /(?:OPR|OPiOS)\/([\d.]+)/i, "Opera"],
    ["Samsung Internet", /SamsungBrowser\/([\d.]+)/i],
    ["Firefox", /(?:Firefox|FxiOS)\/([\d.]+)/i],
    ["微信", /MicroMessenger\/([\d.]+)/i],
    ["Android WebView", /; wv\).*Chrome\/([\d.]+)/i],
    ["Chrome", /(?:Chrome|CriOS)\/([\d.]+)/i, "Google Chrome"],
    ["Safari", /Version\/([\d.]+).*Safari\//i],
  ];
  for (const [name, pattern, brand] of variants) {
    const version = (brand && brands?.find(b => b.brand === brand)?.version)
      || ua.match(pattern)?.[1];
    if (version) return name + " " + version.replace(/\.0\.0\.0$/, "");
  }
  const chromium = brands?.find(b => b.brand === "Chromium");
  return chromium?.version ? "Chromium " + chromium.version : null;
}

function systemLabel(ua, platform, touchPoints) {
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return "iPadOS";
  if (/iPhone|iPod/.test(ua)) return "iOS";
  if (/Android/.test(ua)) return "Android";
  if (/CrOS/.test(ua)) return "ChromeOS";
  if (platform) return platform;
  if (/Windows/.test(ua)) return "Windows";
  if (/Macintosh|Mac OS X/.test(ua)) return "macOS";
  if (/Linux/.test(ua)) return "Linux";
  return null;
}

export function clientInfo(nav, locale = "zh-CN") {
  const ua = read(() => nav.userAgent) || "";
  const hints = read(() => nav.userAgentData);
  const language = read(() => nav.languages[0]) || read(() => nav.language) || null;
  return {
    language,
    languageName: language && read(() => new Intl.DisplayNames([locale], { type: "language" }).of(language)),
    browser: read(() => browserLabel(ua, read(() => hints?.brands))),
    system: systemLabel(ua, read(() => hints?.platform), read(() => nav.maxTouchPoints)),
  };
}

// Compare both clocks at the same instant, including DST and date-line crossings.
// Never pass a missing IP zone as undefined to Intl (it would use the local zone).
function zoneAt(zone, instant) {
  if (typeof zone !== "string" || !zone.trim()) return null;
  return read(() => {
    const name = zone.trim();
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: name, hourCycle: "h23", year: "numeric", month: "numeric",
      day: "numeric", hour: "numeric", minute: "numeric",
    });
    const parts = Object.fromEntries(formatter.formatToParts(instant).map(p => [p.type, Number(p.value)]));
    const local = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
    const minutes = local / 60000 - Math.floor(instant.getTime() / 60000);
    if (!Number.isFinite(minutes)) return null;
    const abs = Math.abs(minutes);
    const pad = n => String(n).padStart(2, "0");
    const offset = "UTC" + (minutes < 0 ? "−" : "+") + pad(Math.floor(abs / 60)) + ":" + pad(abs % 60);
    return { name, offset, minutes };
  });
}

export function compareZones(deviceZone, ipZone, instant = new Date()) {
  const device = zoneAt(deviceZone, instant);
  const ip = zoneAt(ipZone, instant);
  const delta = device && ip ? device.minutes - ip.minutes : null;
  return { device, ip, delta };
}

export function describeDifference(delta, directional = true, en = false) {
  if (!Number.isFinite(delta)) return en ? "Unknown offset" : "时差未知";
  if (delta === 0) return en ? "Same offset" : "当前无时差";
  const hours = Math.floor(Math.abs(delta) / 60);
  const minutes = Math.abs(delta) % 60;
  if (en) {
    const duration = [hours && hours + "h", minutes && minutes + "m"].filter(Boolean).join(" ");
    return duration + (!directional ? " difference" : delta > 0 ? " ahead" : " behind");
  }
  const label = directional ? (delta > 0 ? "设备快" : "设备慢") : "时差";
  return [label, hours && hours + " 小时", minutes && minutes + " 分钟"]
    .filter(Boolean).join(" ");
}

export function readEnvironment(ipZone, locale = "zh-CN") {
  const deviceZone = read(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  return { ...clientInfo(navigator, locale), ...compareZones(deviceZone, ipZone) };
}
