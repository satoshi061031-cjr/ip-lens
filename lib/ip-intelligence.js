/**
 * IP ownership lookup. Never infer a visitor's IP from a server-side lookup
 * without q: the caller must pass the visitor address explicitly.
 * Sources: https://ipapi.is/developers.html and https://ipapi.is/free-tier.html
 * Fallback: https://ipwhois.io/documentation
 */

export class IPIntelligenceError extends Error {
  constructor(message, code = 'lookup_failed', status = 503) {
    super(message);
    this.name = 'IPIntelligenceError';
    this.code = code;
    this.status = status;
  }
}

function ipv4Parts(value) {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(value)) return null;
  const parts = value.split('.');
  if (parts.some((part) => (part.length > 1 && part[0] === '0') || Number(part) > 255)) return null;
  return parts.map(Number);
}

function ipv6Words(value) {
  if (!value.includes(':') || /[%\[\]\s/?#]/.test(value)) return null;
  let normalized;
  try {
    normalized = new URL(`http://[${value}]/`).hostname.slice(1, -1).toLowerCase();
  } catch { return null; }
  const chunks = normalized.split('::');
  if (chunks.length > 2) return null;
  const left = chunks[0] ? chunks[0].split(':') : [];
  const right = chunks[1] ? chunks[1].split(':') : [];
  const words = [...left, ...Array(chunks.length === 2 ? 8 - left.length - right.length : 0).fill('0'), ...right];
  return words.length === 8 ? { normalized, words: words.map((part) => parseInt(part, 16)) } : null;
}

/** Parse an address, rejecting non-public and documentation address ranges. */
export function validatePublicIP(input) {
  if (typeof input !== 'string' || input.length > 45 || input.trim() !== input || !input) return null;
  const v4 = ipv4Parts(input);
  if (v4) {
    const [a, b, c, d] = v4;
    const reserved = a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 100 && b >= 64 && b <= 127)
      || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && (b === 168 || (b === 0 && ((c === 0 && d !== 9 && d !== 10) || c === 2)) || (b === 88 && c === 99)))
      || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100)))
      || (a === 203 && b === 0 && c === 113);
    return reserved ? null : { ip: v4.join('.'), version: 'IPv4' };
  }
  const v6 = ipv6Words(input);
  if (!v6) return null;
  const [a, b, c] = v6.words;
  // Public unicast only. Exclude transition, benchmarking and documentation space.
  if (a < 0x2000 || a > 0x3fff || a === 0x2002
    || (a === 0x2001 && (b === 0 || b === 0xdb8 || (b === 2 && c === 0) || (b >= 0x10 && b <= 0x2f)))
    || (a === 0x3fff && b < 0x1000)) return null;
  return { ip: v6.normalized, version: 'IPv6' };
}

const text = (value) => typeof value === 'string' && value.trim() ? value.trim() : null;
const flag = (value) => typeof value === 'boolean' ? value : null;
const number = (value) => typeof value === 'number' && Number.isFinite(value) ? value : null;
const object = (value) => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const countryCode = (value) => typeof value === 'string' && /^[a-z]{2}$/i.test(value) ? value.toUpperCase() : null;
const CONTINENTS = { AF: 'Africa', AN: 'Antarctica', AS: 'Asia', EU: 'Europe', NA: 'North America', OC: 'Oceania', SA: 'South America' };
const LOCATION_FIELDS = ['country', 'countryCode', 'region', 'regionCode', 'city', 'postalCode', 'continent', 'continentCode', 'latitude', 'longitude', 'timezone'];
const OPERATOR_FIELDS = ['asn', 'asnOrganization', 'asnCountry', 'organization', 'isp', 'network'];

function coordinates(latitude, longitude) {
  const lat = number(latitude);
  const lon = number(longitude);
  return lat !== null && lon !== null && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180
    ? { latitude: lat, longitude: lon }
    : { latitude: null, longitude: null };
}

function sourceSummary(fieldSources, fields) {
  const sources = [...new Set(fields.map((field) => fieldSources[field]).filter(Boolean))].sort();
  return sources.length ? sources.join(' + ') : null;
}

function withProvenance(data) {
  const fieldSources = Object.fromEntries([...LOCATION_FIELDS, ...OPERATOR_FIELDS]
    .filter((field) => data[field] !== null && data[field] !== undefined)
    .map((field) => [field, data.source]));
  return {
    ...data, fieldSources,
    locationSource: sourceSummary(fieldSources, LOCATION_FIELDS),
    operatorSource: sourceSummary(fieldSources, OPERATOR_FIELDS),
    supplementalSource: null,
  };
}

const HOSTING_NAMES = /\b(amazon|aws|google|microsoft|azure|cloudflare|fastly|akamai|digitalocean|hetzner|ovh|vultr|linode|akamai connected cloud|oracle cloud|leaseweb|contabo|hostinger|hosthatch|choopa|m247|datacamp|netcup|scaleway|ionos|alibaba cloud|alicloud|tencent cloud)\b/i;
const ISP_NAMES = /\b(comcast|charter|spectrum|cox communications|verizon|at&t|telekom|singtel|telekom malaysia|tm technology|tm net|maxis|time dotcom|china telecom|china unicom|china mobile|ntt|softbank|kddi|chunghwa|hkt|hkbn|pccw|proxad|free sas|orange|british telecom|virgin media|vodafone|telstra|optus|rogers|bell canada|sky uk|talktalk|sonic|zen internet)\b/i;

function classify(signals, asnType, companyType, name) {
  const types = [asnType, companyType].filter(Boolean).map((value) => value.toLowerCase());
  if (signals.datacenter === true || types.includes('hosting')) {
    return { type: 'datacenter', typeLabel: '机房 / 数据中心', confidence: 'high', classificationEvidence: [signals.datacenter === true ? '数据源明确标记为托管 / 机房 IP。' : '数据源将所属组织或 ASN 类型标记为 hosting。', '分类反映地址段用途，可能与实际使用者不同。'] };
  }
  if (signals.mobile === true) {
    return { type: 'mobile', typeLabel: '移动网络', confidence: 'high', classificationEvidence: ['数据源明确标记为移动运营商网络。', '移动网络可能通过运营商级 NAT 共用出口。'] };
  }
  if (types.includes('isp')) {
    return { type: 'residential', typeLabel: '疑似家宽', confidence: 'medium', classificationEvidence: ['数据源将所属组织或 ASN 类型标记为 ISP。', 'ISP 地址也可用于企业宽带或转售代理，不能据此确认真实家庭用户。'] };
  }
  if (types.some((value) => ['business', 'education', 'government', 'banking'].includes(value))) {
    return { type: 'business', typeLabel: '企业 / 机构网络', confidence: 'medium', classificationEvidence: ['数据源将所属组织标记为企业、教育或其他机构网络。'] };
  }
  if (signals.datacenter === null && HOSTING_NAMES.test(name || '')) {
    return { type: 'datacenter', typeLabel: '疑似机房', confidence: 'low', classificationEvidence: ['运营商名称推断，待核验：名称与已知云服务 / 托管运营商相符。', '未取得明确的地址段用途字段，推断可能受集团多种业务影响。'] };
  }
  if (ISP_NAMES.test(name || '')) {
    return { type: 'residential', typeLabel: '疑似家宽', confidence: 'low', classificationEvidence: ['运营商名称推断，待核验：名称与已知互联网接入运营商相符。', '同一运营商可提供家宽、移动、企业线路及代理出口，无法确认实际接入用途。'] };
  }
  return { type: 'unknown', typeLabel: '类型待确认', confidence: 'unknown', classificationEvidence: ['当前数据源未提供明确的家宽 / 机房分类依据。', '无机房标记不等于家宽；缺失的安全标记也不等于检测阴性。'] };
}

function normalizePrimary(data, address) {
  const asn = object(data.asn);
  const company = object(data.company);
  const location = object(data.location);
  // WHOIS assignment holder and ASN operator are distinct organizations.
  const organization = text(company.name) || text(data.company);
  const asnString = text(data.asn);
  const asnNumber = Number.isInteger(asn.asn) ? `AS${asn.asn}` : asnString?.match(/^AS\d+\b/i)?.[0] || null;
  const asnOrganization = text(asn.org) || (asnString?.match(/^AS\d+\s+(.+)$/i)?.[1] || null);
  const continentCode = countryCode(location.continent);
  const signals = {
    datacenter: flag(data.is_datacenter), proxy: flag(data.is_proxy), vpn: flag(data.is_vpn),
    tor: flag(data.is_tor), mobile: flag(data.is_mobile), abuser: flag(data.is_abuser),
  };
  return withProvenance({
    ...address,
    country: text(location.country) || text(data.country),
    countryCode: countryCode(location.country_code),
    region: text(location.state) || text(data.region), city: text(location.city) || text(data.city),
    regionCode: null, postalCode: text(location.zip),
    continent: CONTINENTS[continentCode] || null, continentCode: CONTINENTS[continentCode] ? continentCode : null,
    ...coordinates(number(location.latitude) ?? number(data.lat), number(location.longitude) ?? number(data.lon)),
    timezone: text(location.timezone) || text(data.timezone),
    asn: asnNumber, asnOrganization, asnCountry: countryCode(asn.country), organization,
    isp: asnOrganization, ispBasis: asnOrganization ? 'asn' : null,
    network: text(asn.route) || text(company.network) || text(object(data.datacenter).network),
    ...classify(signals, text(asn.type), text(company.type), `${organization || ''} ${text(asn.org) || ''} ${asnString || ''}`),
    signals, source: 'ipapi.is', sourceUrl: 'https://ipapi.is/developers.html',
    tier: text(data.docs)?.includes('free-tier') ? 'anonymous' : 'standard',
    fetchedAt: new Date().toISOString(),
  });
}

function normalizeFallback(data, address) {
  const connection = object(data.connection);
  const security = object(data.security);
  const signals = {
    datacenter: flag(security.hosting), proxy: flag(security.proxy), vpn: flag(security.vpn),
    tor: flag(security.tor), mobile: flag(security.mobile), abuser: null,
  };
  const asnOrganization = text(connection.org);
  const isp = text(connection.isp) || asnOrganization;
  return withProvenance({
    ...address, country: text(data.country), countryCode: countryCode(data.country_code),
    region: text(data.region), regionCode: text(data.region_code), city: text(data.city), postalCode: text(data.postal),
    continent: text(data.continent), continentCode: countryCode(data.continent_code),
    ...coordinates(data.latitude, data.longitude),
    timezone: text(object(data.timezone).id),
    asn: Number.isInteger(connection.asn) ? `AS${connection.asn}` : null,
    asnOrganization, asnCountry: null,
    // connection.org owns the ASN, not necessarily the most specific allocation.
    organization: null, isp, ispBasis: text(connection.isp) ? 'explicit' : asnOrganization ? 'asn' : null, network: null,
    ...classify(signals, null, null, `${text(connection.org) || ''} ${text(connection.isp) || ''}`),
    signals, source: 'ipwho.is', sourceUrl: 'https://ipwhois.io/documentation', tier: 'fallback',
    fetchedAt: new Date().toISOString(),
  });
}

const comparable = (value) => typeof value === 'string' ? value.normalize('NFKC').trim().toLocaleLowerCase('en-US') : null;

function mergeSupplement(primary, secondary) {
  const result = { ...primary, fieldSources: { ...primary.fieldSources } };
  let used = false;
  const fill = (field) => {
    if (result[field] === null && secondary[field] !== null && secondary[field] !== undefined) {
      result[field] = secondary[field];
      result.fieldSources[field] = secondary.source;
      used = true;
    }
  };
  const different = (left, right) => left && right && comparable(left) !== comparable(right);
  // If any shared geographic level conflicts, keep the primary location as a
  // unit. Do not attach another city's postal code or coordinates to it.
  const countryConflict = primary.countryCode && secondary.countryCode
    ? primary.countryCode !== secondary.countryCode
    : different(primary.country, secondary.country);
  const geoConflict = countryConflict || different(primary.region, secondary.region) || different(primary.city, secondary.city);
  if (!geoConflict) {
    for (const field of LOCATION_FIELDS.filter((field) => field !== 'latitude' && field !== 'longitude')) fill(field);
    if (result.latitude === null && result.longitude === null && secondary.latitude !== null && secondary.longitude !== null) {
      fill('latitude'); fill('longitude');
    }
  }
  const asnConflict = primary.asn && secondary.asn && primary.asn !== secondary.asn;
  if (!asnConflict) {
    for (const field of ['asn', 'asnOrganization', 'asnCountry', 'isp']) fill(field);
    if (!primary.isp && result.isp) result.ispBasis = secondary.ispBasis;
    // An explicit ISP field is more specific than an ASN operator. Upgrade
    // only when both sources positively identify the same autonomous system.
    if (primary.ispBasis === 'asn' && secondary.ispBasis === 'explicit'
      && primary.asn && primary.asn === secondary.asn && secondary.isp) {
      result.isp = secondary.isp;
      result.ispBasis = 'explicit';
      result.fieldSources.isp = secondary.source;
      used = true;
    }
  }
  result.supplementalSource = used ? secondary.source : null;
  result.locationSource = sourceSummary(result.fieldSources, LOCATION_FIELDS);
  result.operatorSource = sourceSummary(result.fieldSources, OPERATOR_FIELDS);
  return result;
}

async function getJSON(fetcher, url, options, signal) {
  const controller = new AbortController();
  const abort = () => controller.abort(signal?.reason);
  if (signal?.aborted) throw new IPIntelligenceError('检测已取消。', 'aborted', 499);
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetcher(url, { ...options, signal: controller.signal, headers: { Accept: 'application/json', ...options?.headers } });
    if (!response.ok) throw new IPIntelligenceError(response.status === 429 ? 'IP 数据服务今日查询额度已用完，请稍后重试。' : 'IP 数据服务暂时不可用。', response.status === 429 ? 'rate_limited' : 'upstream_error', 503);
    const data = await response.json();
    if (!data || typeof data !== 'object' || Array.isArray(data) || data.error || data.success === false) throw new IPIntelligenceError('IP 数据服务未能返回此地址的信息。', 'no_data', 503);
    return data;
  } catch (error) {
    if (signal?.aborted) throw new IPIntelligenceError('检测已取消。', 'aborted', 499);
    if (error instanceof IPIntelligenceError) throw error;
    throw new IPIntelligenceError(controller.signal.aborted ? 'IP 数据服务响应超时，请重试。' : '无法连接 IP 数据服务，请重试。', controller.signal.aborted ? 'timeout' : 'upstream_error', 503);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

function confirmAddress(data, address) {
  const returned = validatePublicIP(data.ip);
  if (!returned || returned.ip !== address.ip || data.is_bogon === true) throw new IPIntelligenceError('IP 数据服务未能确认此公网地址。', 'no_data', 503);
}

/** Lookup an explicit public address; apiKey is optional and must remain server-side. */
export async function lookupIP(ip, { fetcher = fetch, signal, apiKey } = {}) {
  const address = validatePublicIP(ip);
  if (!address) throw new IPIntelligenceError('请输入有效的公网 IPv4 或 IPv6 地址，暂不支持内网或保留地址。', 'invalid_ip', 400);
  let primaryError;
  try {
    const data = await getJSON(fetcher, apiKey ? 'https://api.ipapi.is/' : `https://api.ipapi.is/?q=${encodeURIComponent(address.ip)}`, apiKey ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: address.ip, key: apiKey }) } : {}, signal);
    confirmAddress(data, address);
    const primary = normalizePrimary(data, address);
    // One supplement can obtain the provider's explicit ISP field, which is
    // distinct from the ASN operator, and fill compatible geographic gaps.
    // Never perform an additional request merely for optional postal details.
    if (primary.country && primary.region && primary.city && primary.isp && primary.ispBasis === 'explicit') return primary;
    try {
      const supplemental = await getJSON(fetcher, `https://ipwho.is/${encodeURIComponent(address.ip)}`, {}, signal);
      confirmAddress(supplemental, address);
      return mergeSupplement(primary, normalizeFallback(supplemental, address));
    } catch (error) {
      if (signal?.aborted || error.code === 'aborted') throw error;
      // A failed optional supplement must not discard a valid primary lookup.
      return primary;
    }
  } catch (error) {
    if (signal?.aborted || error.code === 'aborted') throw error;
    primaryError = error;
  }
  try {
    const data = await getJSON(fetcher, `https://ipwho.is/${encodeURIComponent(address.ip)}`, {}, signal);
    confirmAddress(data, address);
    return { ...normalizeFallback(data, address), fallbackReason: primaryError.code || 'upstream_error' };
  } catch (error) {
    if (error.code === 'aborted') throw error;
    throw new IPIntelligenceError('IP 数据服务暂时不可用或已达到查询限额，请稍后重试。', primaryError.code === 'rate_limited' && error.code === 'rate_limited' ? 'rate_limited' : 'lookup_failed', 503);
  }
}

// ProxyCheck v3 reports allocation type and observed use independently.
// Only return the fields needed for the diagnosis, never a raw upstream payload.
const allocationTypes = new Map([
  ['Residential', ['residential', '家庭宽带']],
  ['Business', ['business', '商业宽带']],
  ['Hosting', ['datacenter', '机房 / 数据中心']],
  ['Wireless', ['wireless', '无线 / 移动网络']],
]);

async function checkProxy(address, fetcher, signal, key) {
  const url = new URL('https://proxycheck.io/v3/' + address.ip);
  url.searchParams.set('tag', '0');
  if (key) url.searchParams.set('key', key);
  // Workers support manual/follow. Reject redirects via the non-2xx check.
  const data = await getJSON(fetcher, url.href, { redirect: 'manual' }, signal);
  if (!['ok', 'warning'].includes(data.status)) throw new IPIntelligenceError('检测服务拒绝了请求。', 'unavailable');
  const matched = Object.keys(data).find(ip => validatePublicIP(ip)?.ip === address.ip);
  if (!matched) throw new IPIntelligenceError('地址未匹配。', 'no_data');
  const entry = object(data[matched]);
  const network = object(entry.network);
  const detections = object(entry.detections);
  const risk = number(detections.risk);
  const check = {
    status: data.status,
    networkType: allocationTypes.has(network.type) ? network.type : null,
    risk: risk !== null && risk >= 0 && risk <= 100 ? risk : null,
    vpn: flag(detections.vpn), proxy: flag(detections.proxy),
    hosting: flag(detections.hosting), tor: flag(detections.tor),
    compromised: flag(detections.compromised), scraper: flag(detections.scraper),
  };
  if (Object.entries(check).every(([k, v]) => k === 'status' || v === null)) {
    throw new IPIntelligenceError('检测数据缺失。', 'no_data');
  }
  // A working detection service can still identify the IP if both geographic
  // services fail. Do not confuse a network operator with a WHOIS assignment.
  const location = object(entry.location);
  const provider = text(network.provider);
  const fallback = withProvenance({
    ...address, country: text(location.country_name), countryCode: countryCode(location.country_code),
    region: text(location.region_name), regionCode: text(location.region_code), city: text(location.city_name),
    postalCode: text(location.postal_code), timezone: text(location.timezone),
    continent: text(location.continent_name), continentCode: countryCode(location.continent_code),
    ...coordinates(location.latitude, location.longitude),
    asn: /^AS\d+$/i.test(text(network.asn) || '') ? text(network.asn) : null,
    asnOrganization: provider, isp: provider, ispBasis: provider ? 'asn' : null,
    organization: null, asnCountry: null, network: text(network.range),
    source: 'ProxyCheck', sourceUrl: 'https://proxycheck.io/api/', tier: 'fallback',
    fetchedAt: new Date().toISOString(),
    signals: { vpn: null, proxy: null, datacenter: null, tor: null, mobile: null, abuser: null },
    ...classify({ datacenter: null }, null, null, ''),
  });
  return { check, fallback };
}

async function lookupBase(address, { fetcher, signal, apiKey, proxyKey }) {
  const [ownership, detection] = await Promise.allSettled([
    lookupIP(address.ip, { fetcher, signal, apiKey }),
    checkProxy(address, fetcher, signal, proxyKey),
  ]);
  if (signal?.aborted) throw new IPIntelligenceError('检测已取消。', 'aborted', 499);
  if (detection.status === 'rejected') {
    if (ownership.status === 'rejected') throw ownership.reason;
    const reason = detection.reason?.code;
    const status = ['rate_limited', 'timeout', 'no_data'].includes(reason) ? reason : 'unavailable';
    return { ...ownership.value, proxyCheck: { status }, riskScore: null, classificationSource: ownership.value.source };
  }
  const { check, fallback } = detection.value;
  const base = ownership.status === 'fulfilled' ? ownership.value : fallback;
  const signals = { ...base.signals };
  const signalSources = {};
  const conflicts = [];
  for (const [field, label] of Object.entries({ vpn: 'VPN', proxy: '代理', datacenter: '机房托管', tor: 'Tor', compromised: '设备失陷', scraper: '爬虫' })) {
    const value = check[field === 'datacenter' ? 'hosting' : field];
    if (value !== null) {
      if (typeof signals[field] === 'boolean' && signals[field] !== value) conflicts.push(label);
      signals[field] = value;
      signalSources[field] = 'ProxyCheck';
    } else if (typeof signals[field] === 'boolean') signalSources[field] = base.source;
  }
  const result = { ...base, signals, signalSources, proxyCheck: check, riskScore: check.risk,
    classificationSource: base.source, conflicts };
  const allocation = allocationTypes.get(check.networkType);
  if (allocation || check.hosting === true) {
    const [type, typeLabel] = allocation || allocationTypes.get('Hosting');
    if (base.confidence === 'high' && base.type !== type && !(base.type === 'mobile' && type === 'wireless')) {
      conflicts.push('网络类型');
    }
    result.type = type;
    result.typeLabel = typeLabel;
    result.classificationSource = 'ProxyCheck';
    result.confidence = 'medium';
    result.classificationEvidence = [
      allocation ? `ProxyCheck 将此 IP 的分配用途标为 ${check.networkType}（${typeLabel}）。` : 'ProxyCheck 检测到机房托管特征。',
      '地址分配用途和 VPN、代理标记独立判断，无法据此确认设备所在场所。',
    ];
  } else if (check.hosting === false && base.type === 'datacenter' && base.confidence === 'low') {
    Object.assign(result, classify({ datacenter: false }, null, null, ''));
    result.classificationSource = null;
  }
  return result;
}

// Keep this public lookup independent of any server or user credentials.
async function checkFraud(address, fetcher, signal) {
  const result = await getJSON(fetcher, 'https://api.ffraud.com/public/ip/' + address.ip, { redirect: 'manual' }, signal);
  confirmAddress(result, address);
  const score = result.fraud_score;
  if (!Number.isInteger(score) || score < 0 || score > 100)
    throw new IPIntelligenceError('欺诈评分缺失。', 'no_data');
  return {
    status: 'ok', source: 'FFraud', score,
    signals: {
      vpn: flag(result.vpn), proxy: flag(result.proxy), tor: flag(result.tor),
      datacenter: flag(result.hosting), abuser: flag(result.is_abuser),
      recentAbuse: flag(result.recent_abuse),
    },
  };
}

export async function lookupNetwork(ip, { fetcher = fetch, signal, apiKey, proxyKey } = {}) {
  const address = validatePublicIP(ip);
  if (!address) throw new IPIntelligenceError('请输入有效的公网 IP。', 'invalid_ip', 400);
  const [base, fraud] = await Promise.allSettled([
    lookupBase(address, { fetcher, signal, apiKey, proxyKey }),
    checkFraud(address, fetcher, signal),
  ]);
  if (signal?.aborted) throw new IPIntelligenceError('检测已取消。', 'aborted', 499);
  if (base.status === 'rejected' && fraud.status === 'rejected') throw base.reason;
  const data = base.status === 'fulfilled' ? base.value : {
    ...address, type: 'unknown', typeLabel: '类型待确认', source: null,
    signals: {}, proxyCheck: { status: 'unavailable' }, riskScore: null,
  };
  if (fraud.status === 'fulfilled') return { ...data, fraud: fraud.value };
  const code = fraud.reason?.code;
  const status = ['rate_limited', 'timeout', 'no_data'].includes(code) ? code : 'unavailable';
  return { ...data, fraud: { status, source: 'FFraud', score: null, signals: {} } };
}
