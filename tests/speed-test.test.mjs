import test from 'node:test';
import assert from 'node:assert/strict';
import { runSpeedTest, SPEED_MODES } from '../lib/speed-test.js';

/** All transports and the monotonic clock are mocked; these tests use no network. */
function mockNetwork(options = {}) {
  const originalFetch = globalThis.fetch;
  const originalXHR = globalThis.XMLHttpRequest;
  const performanceDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  let clock = 0;
  let latencyIndex = 0;
  const requests = [];
  const uploads = [];
  const readers = [];
  const responseBodies = [];
  Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => clock } });
  globalThis.fetch = async (input, init) => {
    const url = new URL(input);
    const bytes = Number(url.searchParams.get('bytes'));
    assert.equal(url.origin, 'https://speed.cloudflare.com');
    assert.equal(url.pathname, '/__down');
    assert.equal(init.mode, 'cors');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers, undefined);
    requests.push({ url, bytes, init });
    if (init.signal.aborted) throw new DOMException('Aborted', 'AbortError');
    if (!bytes && options.stallLatency) return new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
      options.onStall?.();
    });
    if (options.corsFailure) throw new TypeError('Failed to fetch');
    if (options.opaque) return { type: 'opaque', status: 0, ok: false };
    const headers = { get: name => name === 'content-length' ? String(bytes) : null };
    if (!bytes) {
      const latencies = options.latencies || [90, 40, 45, 30, 50, 35, 40];
      clock += latencies[latencyIndex++ % latencies.length];
      const body = { cancelled: false, async cancel() { this.cancelled = true; } };
      responseBodies.push(body);
      return { type: 'cors', status: options.httpFailure ? 403 : 200, ok: !options.httpFailure, headers, body };
    }
    const downloadIndex = requests.filter(request => request.bytes > 0).length - 1;
    const duration = options.zeroDuration ? 0 : (options.downloadDurations?.[downloadIndex] || 200);
    clock += duration / 4;
    let delivered = 0;
    let cancelled = false;
    const actualBytes = options.shortDownload ? Math.floor(bytes / 2) : bytes;
    const reader = {
      async read() {
        if (cancelled) return { done: true };
        if (options.readFailure && delivered) throw new TypeError('Connection closed');
        if (delivered >= actualBytes) return { done: true };
        const size = Math.min(65536, actualBytes - delivered);
        delivered += size;
        clock += duration * 3 / 4 * size / actualBytes;
        return { done: false, value: new Uint8Array(size) };
      },
      async cancel() { cancelled = true; },
      releaseLock() {},
      get cancelled() { return cancelled; },
    };
    readers.push(reader);
    const body = { cancelled: false, getReader: () => reader, async cancel() { this.cancelled = true; await reader.cancel(); } };
    responseBodies.push(body);
    return { type: 'cors', status: options.httpFailure ? 403 : 200, ok: !options.httpFailure, headers, body };
  };
  class MockXHR {
    constructor() { this.upload = {}; this.status = 0; this.aborted = false; uploads.push(this); }
    open(method, input, asynchronous) {
      this.url = new URL(input);
      assert.equal(method, 'POST');
      assert.equal(asynchronous, true);
      assert.equal(this.url.origin, 'https://speed.cloudflare.com');
      assert.equal(this.url.pathname, '/__up');
    }
    send(body) {
      this.body = body;
      assert.equal(this.withCredentials, false);
      assert.equal(body.type, 'text/plain');
      assert.equal(Number(this.url.searchParams.get('bytes')), body.size);
      queueMicrotask(() => {
        if (this.aborted) return;
        clock += options.zeroDuration ? 0 : 60;
        this.upload.onprogress?.({ loaded: body.size / 2, total: body.size, lengthComputable: true });
        if (this.aborted) return;
        if (options.uploadFailure === 'cors') { this.onerror?.(); return; }
        clock += options.zeroDuration ? 0 : 40;
        this.upload.onprogress?.({ loaded: body.size, total: body.size, lengthComputable: true });
        if (this.aborted) return;
        this.status = options.uploadFailure === 'http' ? 403 : 200;
        this.onload?.();
      });
    }
    abort() { this.aborted = true; this.onabort?.(); }
  }
  globalThis.XMLHttpRequest = MockXHR;
  return {
    requests, uploads, readers, responseBodies,
    advance(milliseconds) { clock += milliseconds; },
    restore() {
      globalThis.fetch = originalFetch;
      if (originalXHR === undefined) delete globalThis.XMLHttpRequest;
      else globalThis.XMLHttpRequest = originalXHR;
      Object.defineProperty(globalThis, 'performance', performanceDescriptor);
    },
  };
}

test('complete quick measurement uses real payload counts, median, jitter and weighted request durations', async () => {
  const mock = mockNetwork();
  try {
    const events = [];
    const result = await runSpeedTest({ onProgress: event => events.push(event) });
    const downloads = mock.requests.filter(request => request.bytes > 0);
    const downloaded = downloads.reduce((sum, request) => sum + request.bytes, 0);
    const uploaded = mock.uploads.reduce((sum, request) => sum + request.body.size, 0);
    assert.equal(result.status, 'complete');
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.latencySamples, [40, 45, 30, 50, 35, 40]);
    assert.equal(result.latencyMs, 40);
    assert.equal(result.jitterMs, 12);
    assert.equal(result.downloadBytes, downloaded);
    assert.equal(result.uploadBytes, uploaded);
    assert.equal(downloaded, SPEED_MODES.quick.downloadBytes);
    assert.equal(uploaded, SPEED_MODES.quick.uploadBytes);
    assert.equal(result.downloadMbps, Number((downloaded * 8 / (downloads.length * 200) / 1000).toFixed(2)));
    assert.equal(result.uploadMbps, Number((uploaded * 8 / (mock.uploads.length * 100) / 1000).toFixed(2)));
    assert.equal(result.downloadRequestedBytes, downloaded);
    assert.equal(result.uploadRequestedBytes, uploaded);
    assert.ok(events.every((event, index) => event.progress >= 0 && event.progress <= 100 && (!index || event.progress >= events[index - 1].progress)));
    assert.deepEqual([...new Set(events.map(event => event.phase))], ['latency', 'download', 'upload', 'complete']);
    assert.equal(events.at(-1).progress, 100);
    // Upload progress from the first request cannot itself establish throughput.
    assert.ok(events.filter(event => event.phase === 'upload' && event.uploadBytes <= mock.uploads[0].body.size).every(event => event.uploadMbps === null || event.uploadBytes === mock.uploads[0].body.size));
  } finally { mock.restore(); }
});

test('standard mode respects per-request, request-count and total reserved-payload caps', async () => {
  const mock = mockNetwork();
  try {
    const result = await runSpeedTest({ mode: 'standard' });
    const downloads = mock.requests.filter(request => request.bytes);
    const config = SPEED_MODES.standard;
    assert.equal(result.status, 'complete');
    assert.equal(result.downloadRequestedBytes, config.downloadBytes);
    assert.equal(result.uploadRequestedBytes, config.uploadBytes);
    assert.ok(downloads.length <= config.maxRequestsPerDirection);
    assert.ok(mock.uploads.length <= config.maxRequestsPerDirection);
    assert.ok(downloads.every(request => request.bytes <= config.maxDownloadRequestBytes));
    assert.ok(mock.uploads.every(request => request.body.size <= config.maxUploadRequestBytes));
    assert.ok(result.elapsedMs <= config.maxDurationMs);
  } finally { mock.restore(); }
});

test('failed stream counts observed data but discards the incomplete download speed sample', async () => {
  const mock = mockNetwork({ readFailure: true });
  try {
    const result = await runSpeedTest();
    assert.equal(result.status, 'partial');
    assert.equal(result.downloadBytes, 65536);
    assert.equal(result.downloadRequestedBytes, 262144);
    assert.equal(result.downloadMbps, null);
    assert.ok(result.uploadMbps > 0);
    assert.match(result.errors.join(' '), /下载/);
  } finally { mock.restore(); }
});

test('a short successful HTTP response is not treated as a complete throughput sample', async () => {
  const mock = mockNetwork({ shortDownload: true });
  try {
    const result = await runSpeedTest();
    assert.equal(result.downloadBytes, 131072);
    assert.equal(result.downloadMbps, null);
    assert.match(result.errors.join(' '), /未完整接收/);
  } finally { mock.restore(); }
});

for (const failure of ['http', 'cors']) {
  test(`upload ${failure} failure never turns upload progress into accepted throughput`, async () => {
    const mock = mockNetwork({ uploadFailure: failure });
    try {
      const events = [];
      const result = await runSpeedTest({ onProgress: event => events.push(event) });
      assert.equal(result.status, 'partial');
      assert.equal(result.uploadMbps, null);
      assert.ok(result.uploadBytes > 0);
      assert.equal(result.uploadRequestedBytes, 131072);
      assert.ok(events.every(event => event.uploadMbps === null));
      assert.match(result.errors.join(' '), failure === 'http' ? /HTTP 403/ : /跨域预检/);
    } finally { mock.restore(); }
  });
}

test('opaque/CORS download failures remain unknown and do not fall back to no-cors', async () => {
  const mock = mockNetwork({ opaque: true, uploadFailure: 'cors' });
  try {
    const result = await runSpeedTest();
    assert.equal(result.status, 'partial');
    assert.equal(result.latencyMs, null);
    assert.equal(result.jitterMs, null);
    assert.equal(result.downloadMbps, null);
    assert.equal(result.uploadMbps, null);
    assert.deepEqual(result.latencySamples, []);
    assert.equal(result.downloadBytes, 0);
    assert.ok(mock.requests.every(request => request.init.mode === 'cors'));
  } finally { mock.restore(); }
});

test('zero-duration transfers cannot produce invented or infinite Mbps', async () => {
  const mock = mockNetwork({ zeroDuration: true, latencies: [0] });
  try {
    const result = await runSpeedTest();
    assert.equal(result.status, 'partial');
    assert.equal(result.latencyMs, null);
    assert.equal(result.downloadMbps, null);
    assert.equal(result.uploadMbps, null);
    assert.match(result.errors.join(' '), /有效.*耗时/);
  } finally { mock.restore(); }
});

test('rejected unread HTTP bodies are cancelled and all request signals are closed', async () => {
  const mock = mockNetwork({ httpFailure: true });
  try {
    const result = await runSpeedTest();
    assert.equal(result.downloadMbps, null);
    assert.equal(result.downloadBytes, 0);
    assert.equal(result.latencyMs, null);
    assert.ok(mock.responseBodies.length > 0);
    assert.ok(mock.responseBodies.every(body => body.cancelled));
    assert.ok(mock.requests.every(request => request.init.signal.aborted));
  } finally { mock.restore(); }
});

test('cancelling a streaming download aborts it, starts no uploads and attaches real partial evidence', async () => {
  const mock = mockNetwork();
  try {
    const controller = new AbortController();
    let completed = false;
    await assert.rejects(runSpeedTest({
      signal: controller.signal,
      onProgress: event => {
        if (event.phase === 'download' && event.downloadBytes > 0) controller.abort();
        if (event.phase === 'complete') completed = true;
      },
    }), error => {
      assert.equal(error.name, 'AbortError');
      assert.equal(error.partialResult.status, 'partial');
      assert.equal(error.partialResult.downloadBytes, 65536);
      assert.equal(error.partialResult.downloadMbps, null);
      assert.equal(error.partialResult.latencyMs, 40);
      assert.equal(error.partialResult.downloadRequestedBytes, 262144);
      return true;
    });
    assert.equal(completed, false);
    assert.equal(mock.uploads.length, 0);
    assert.ok(mock.readers[0].cancelled);
  } finally { mock.restore(); }
});

test('cancelling an in-flight upload aborts XHR and keeps confirmed download results', async () => {
  const mock = mockNetwork();
  try {
    const controller = new AbortController();
    await assert.rejects(runSpeedTest({
      signal: controller.signal,
      onProgress: event => { if (event.phase === 'upload' && event.uploadBytes > 0) controller.abort(); },
    }), error => {
      assert.equal(error.name, 'AbortError');
      assert.ok(error.partialResult.downloadMbps > 0);
      assert.equal(error.partialResult.uploadMbps, null);
      assert.equal(error.partialResult.uploadBytes, 65536);
      assert.equal(error.partialResult.uploadRequestedBytes, 131072);
      return true;
    });
    assert.equal(mock.uploads.length, 1);
    assert.ok(mock.uploads[0].aborted);
  } finally { mock.restore(); }
});

test('pre-aborted and unsupported-mode calls make no network requests', async () => {
  const mock = mockNetwork();
  try {
    const controller = new AbortController(); controller.abort();
    await assert.rejects(runSpeedTest({ signal: controller.signal }), error => {
      assert.equal(error.name, 'AbortError');
      assert.equal(error.partialResult.downloadBytes, 0);
      return true;
    });
    await assert.rejects(runSpeedTest({ mode: 'unlimited' }), TypeError);
    assert.equal(mock.requests.length, 0);
    assert.equal(mock.uploads.length, 0);
  } finally { mock.restore(); }
});

for (const overall of [false, true]) {
  test(`${overall ? 'overall hard deadline' : 'request timeout'} aborts pending work without waiting real seconds`, async () => {
    const originalSetTimeout = globalThis.setTimeout;
    const originalClearTimeout = globalThis.clearTimeout;
    const timers = [];
    globalThis.setTimeout = (callback, delay) => {
      const timer = { callback, delay, active: true }; timers.push(timer); return timer;
    };
    globalThis.clearTimeout = timer => { timer.active = false; };
    const mock = mockNetwork({
      stallLatency: true,
      onStall: () => queueMicrotask(() => {
        const duration = overall ? SPEED_MODES.quick.maxDurationMs : SPEED_MODES.quick.latencyDurationMs;
        const timer = timers.find(item => item.active && item.delay === duration);
        assert.ok(timer);
        mock.advance(duration);
        timer.callback();
      }),
    });
    try {
      const result = await runSpeedTest();
      assert.equal(result.status, 'partial');
      assert.equal(result.latencyMs, null);
      assert.ok(mock.requests[0].init.signal.aborted);
      assert.ok(timers.every(timer => !timer.active));
      if (overall) {
        assert.equal(result.downloadMbps, null);
        assert.equal(result.uploadMbps, null);
        assert.equal(mock.requests.length, 1);
        assert.equal(mock.uploads.length, 0);
        assert.equal(result.elapsedMs, SPEED_MODES.quick.maxDurationMs);
      } else {
        assert.match(result.errors.join(' '), /请求超时/);
        assert.ok(result.downloadMbps > 0);
        assert.ok(result.uploadMbps > 0);
      }
    } finally {
      mock.restore();
      globalThis.setTimeout = originalSetTimeout;
      globalThis.clearTimeout = originalClearTimeout;
    }
  });
}
