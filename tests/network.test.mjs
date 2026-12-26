import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Loading from a data URL also supports checking this standalone module before setup.
const moduleText = await readFile(new URL('../lib/network.js', import.meta.url), 'utf8');
const { validateIP, runDiagnostics, formatLatency, SERVICES } = await import(`data:text/javascript;base64,${Buffer.from(moduleText).toString('base64')}`);
const originalFetch = globalThis.fetch;
const service = SERVICES[0];

test('IP literals reject malformed, ambiguous and non-IP inputs', () => {
  for (const value of ['1.1.1.1', '0.0.0.0', '255.255.255.255', '::', '::1', '2001:db8::1', '2001:db8:0:0:0:0:2:1', '::ffff:192.0.2.128']) {
    assert.equal(validateIP(value), true, value);
  }
  for (const value of ['1.1.1', '256.0.0.1', '01.2.3.4', '1e2.1.1.1', 'example.com', '1.1.1.1:80', ':::', '1:2:3:4:5:6:7', '1:2:3:4:5:6:7:8::', '1::2::3', '[::1]', 'fe80::1%en0', '::ffff:192.168.01.1', '1.2.3.4::']) {
    assert.equal(validateIP(value), false, value);
  }
  assert.equal(formatLatency(null), '—');
  assert.equal(formatLatency(23.6), '24 ms');
});

test('opaque responses prove resource reachability without claiming acceptance', async () => {
  globalThis.fetch = async (url, options) => {
    assert.equal(url, service.probeUrl);
    assert.equal(options.mode, 'no-cors');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.cache, 'no-store');
    return { type: 'opaque', status: 0, body: null };
  };
  try {
    const progress = [];
    const [result] = await runDiagnostics({ services: [service], samples: 3, onProgress: value => progress.push(value.completed) });
    assert.equal(result.status, 'reachable');
    assert.equal(result.acceptance, 'unverified');
    assert.equal(result.successful, 3);
    assert.equal(result.samples[0].httpStatus, null);
    assert.equal(typeof result.latency, 'number');
    assert.match(result.evidence, /不可读取 HTTP 状态/);
    assert.deepEqual(progress, [0, 1]);
  } finally { globalThis.fetch = originalFetch; }
});

test('readable restrictions remain distinct from resource reachability', async () => {
  globalThis.fetch = async () => ({ type: 'cors', status: 403, body: null });
  try {
    const [result] = await runDiagnostics({ services: [service], samples: 1 });
    assert.equal(result.status, 'reachable');
    assert.equal(result.acceptance, 'restricted');
    assert.match(result.evidence, /不能确定是 IP 风控/);
  } finally { globalThis.fetch = originalFetch; }
});

test('timeouts do not invent latency or an IP rejection', async () => {
  globalThis.fetch = (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
  });
  try {
    const [result] = await runDiagnostics({ services: [service], samples: 2, timeout: 5 });
    assert.equal(result.status, 'timeout');
    assert.equal(result.latency, null);
    assert.equal(result.successful, 0);
    assert.equal(result.acceptance, 'unverified');
    assert.match(result.evidence, /超时不等于/);
  } finally { globalThis.fetch = originalFetch; }
});

test('cancellation aborts pending requests and suppresses result callbacks', async () => {
  globalThis.fetch = (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
  });
  try {
    const controller = new AbortController();
    let emitted = false;
    const pending = runDiagnostics({ services: [service], signal: controller.signal, onResult: () => { emitted = true; } });
    controller.abort();
    await assert.rejects(pending, { name: 'AbortError' });
    assert.equal(emitted, false);
  } finally { globalThis.fetch = originalFetch; }
});

test('default service sweep samples each public resource anonymously, including Antigravity', async () => {
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    return { type: 'opaque', status: 0, body: null };
  };
  try {
    const results = await runDiagnostics();
    const antigravity = SERVICES.find(service => service.id === 'antigravity');
    assert.equal(antigravity.category, 'ai');
    assert.equal(new URL(antigravity.probeUrl).origin, 'https://antigravity.google');
    assert.equal(requests.length, SERVICES.length * 3);
    assert.equal(new Set(results.map(result => result.id)).size, SERVICES.length);
    for (const service of SERVICES) {
      assert.equal(requests.filter(request => request.url === service.probeUrl).length, 3);
    }
    for (const { url, options } of requests) {
      assert.equal(new URL(url).protocol, 'https:');
      assert.equal(options.credentials, 'omit');
      assert.equal(options.referrerPolicy, 'no-referrer');
    }
  } finally { globalThis.fetch = originalFetch; }
});
