import { validatePublicIP } from './ip-intelligence.js';

export function reverseName(input) {
  const address = validatePublicIP(input);
  if (!address) return null;
  if (address.version === 'IPv4') return address.ip.split('.').reverse().join('.') + '.in-addr.arpa';
  const [left, right] = address.ip.split('::');
  const a = left ? left.split(':') : [];
  const b = right ? right.split(':') : [];
  const words = [...a, ...Array(8 - a.length - b.length).fill('0'), ...b];
  return words.map(word => word.padStart(4, '0')).join('').split('').reverse().join('.') + '.ip6.arpa';
}

const absent = { status: 'absent' };
const failed = { status: 'failed' };
const found = value => ({ status: 'found', value });
const canonical = name => typeof name === 'string' ? name.toLowerCase().replace(/\.$/, '') : '';

export function parsePTR(data, query) {
  if (data?.Question?.[0]?.type !== 12 || canonical(data.Question[0].name) !== query || data.TC === true) return failed;
  if (data.Status === 3) return absent;
  if (data.Status !== 0) return failed;
  const answers = data.Answer ?? [];
  if (!Array.isArray(answers)) return failed;
  const names = answers.filter(entry => entry?.type === 12).map(entry => canonical(entry.data))
    .filter(name => name.length <= 253 && /^[a-z0-9_.-]+$/.test(name));
  if (names.length) return found([...new Set(names)].slice(0, 10));
  return answers.length ? failed : absent;
}

export function parseRegistration(data, ip) {
  const address = data?.data?.resource?.split('/')?.[0];
  if (data?.status !== 'ok' || validatePublicIP(address)?.ip !== ip || !Array.isArray(data.data.rirs)) return failed;
  const codes = [...new Set(data.data.rirs.map(entry => entry?.country?.toUpperCase())
    .filter(code => /^[A-Z]{2}$/.test(code) && !['ZZ','EU','AP','XX'].includes(code)))];
  return codes.length === 1 ? found(codes[0]) : codes.length ? failed : absent;
}

export function parsePorts(data, ip) {
  if (validatePublicIP(data?.ip)?.ip !== ip || !Array.isArray(data.ports) ||
      !data.ports.every(p => Number.isInteger(p) && p > 0 && p <= 65535)) return failed;
  return data.ports.length ? found([...new Set(data.ports)].sort((a,b) => a-b)) : absent;
}

// The edge independently identifies the caller. No arbitrary target, scan or persistent storage.
/** @param {{fetcher?: typeof fetch, signal?: AbortSignal}} [options] */
export async function inspectExit(edgeAddress, expected, options = {}) {
  const {fetcher = fetch, signal} = options;
  const address = validatePublicIP(edgeAddress);
  if (!address || address.ip !== validatePublicIP(expected)?.ip) return null;
  const ip = address.ip;
  const name = reverseName(ip);
  async function read(url, parse, handle404 = false) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    const timer = setTimeout(abort, 7500);
    signal?.addEventListener('abort', abort, {once: true});
    try {
      if (signal?.aborted) return failed;
      const res = await fetcher(url, { signal: controller.signal, redirect: 'manual',
        headers: {Accept: 'application/json'}, credentials: 'omit' });
      if (handle404 && res.status === 404) return absent;
      if (res.status !== 200) return failed;
      return parse(await res.json());
    } catch { return failed; }
    finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }
  const [registration, ptr, ports] = await Promise.all([
    read('https://stat.ripe.net/data/rir/data.json?resource=' + encodeURIComponent(ip) + '&lod=2', data => parseRegistration(data, ip)),
    read('https://dns.google/resolve?name=' + name + '&type=PTR', data => parsePTR(data, name)),
    read('https://internetdb.shodan.io/' + ip, data => parsePorts(data, ip), true),
  ]);
  return { ip, registration, ptr, ports };
}
