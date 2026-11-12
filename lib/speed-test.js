/**
 * Bounded browser-to-Cloudflare HTTP measurements; no server proxy or telemetry.
 * Endpoint contract: https://github.com/cloudflare/speedtest/blob/main/README.md
 * Upload/download both include bytes=N, matching the official engine's request contract.
 * https://github.com/cloudflare/speedtest/blob/main/src/engines/BandwidthEngine/BandwidthEngine.ts
 *
 * This deliberately reports conservative payload throughput over complete request
 * durations (including connection/server overhead), not Cloudflare's own score or
 * an ICMP ping. No timing, bytes or failed samples are invented. Protocol headers,
 * CORS preflights and retransmission overhead are outside the payload counters.
 */

const MIB = 1024 * 1024;
const ORIGIN = 'https://speed.cloudflare.com';

export const SPEED_TEST_DOCS = Object.freeze({
  cloudflare: 'https://github.com/cloudflare/speedtest/blob/main/README.md',
  endpoints: 'https://github.com/cloudflare/speedtest/blob/main/src/engines/BandwidthEngine/BandwidthEngine.ts',
  upload: 'https://developer.mozilla.org/en-US/docs/Web/API/XMLHttpRequest/upload',
});

export const SPEED_MODES = Object.freeze({
  quick: Object.freeze({
    label: '快速测速', downloadBytes: 20 * MIB, uploadBytes: 5 * MIB,
    maxDurationMs: 30000, latencySamples: 6,
    latencyDurationMs: 6000, downloadDurationMs: 14000, uploadDurationMs: 10000,
    maxDownloadRequestBytes: 4 * MIB, maxUploadRequestBytes: MIB,
    maxRequestsPerDirection: 16, requestTimeoutMs: 6000,
  }),
  standard: Object.freeze({
    label: '标准测速', downloadBytes: 60 * MIB, uploadBytes: 15 * MIB,
    maxDurationMs: 45000, latencySamples: 6,
    latencyDurationMs: 8000, downloadDurationMs: 22000, uploadDurationMs: 15000,
    maxDownloadRequestBytes: 8 * MIB, maxUploadRequestBytes: 2 * MIB,
    maxRequestsPerDirection: 24, requestTimeoutMs: 10000,
  }),
});

const round = (value, digits = 2) => Number(value.toFixed(digits));
const median = values => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const jitter = values => values.length < 2 ? null : values.slice(1)
  .reduce((sum, value, index) => sum + Math.abs(value - values[index]), 0) / (values.length - 1);
const rate = (bytes, duration) => bytes > 0 && duration > 0 && Number.isFinite(duration)
  ? round(bytes * 8 / duration / 1000) : null;

class MeasurementError extends Error {
  constructor(message, code = 'network') { super(message); this.code = code; }
}

function abortError(partialResult) {
  const error = new DOMException('测速已停止', 'AbortError');
  Object.defineProperty(error, 'partialResult', { value: partialResult, enumerable: true });
  return error;
}

function requestScope(parentSignal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort();
  if (parentSignal.aborted) controller.abort();
  else parentSignal.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, Math.max(1, timeoutMs));
  return {
    signal: controller.signal,
    get timedOut() { return timedOut; },
    check() {
      if (controller.signal.aborted) throw new MeasurementError(timedOut ? '请求超时，未计入速率样本' : '请求已中止', timedOut ? 'timeout' : 'aborted');
    },
    close() {
      clearTimeout(timer);
      parentSignal.removeEventListener('abort', abort);
      // A rejected HTTP response or reader must not keep receiving detached data.
      // Completed requests have already drained/cancelled their bodies.
      controller.abort();
    },
  };
}

function requireReadableSuccess(response) {
  const discardBody = () => {
    if (response.body?.cancel) Promise.resolve(response.body.cancel()).catch(() => {});
  };
  if (response.type === 'opaque' || response.type === 'opaqueredirect' || !response.status) {
    discardBody();
    throw new MeasurementError('跨域响应不可读取，无法确认测速数据', 'cors');
  }
  if (!response.ok) {
    discardBody();
    throw new MeasurementError(`测速端点返回 HTTP ${response.status}`, 'http');
  }
}

async function latencyRequest(url, scope) {
  const started = performance.now();
  const response = await fetch(url, {
    mode: 'cors', credentials: 'omit', cache: 'no-store',
    redirect: 'error', referrerPolicy: 'no-referrer', signal: scope.signal,
  });
  scope.check();
  requireReadableSuccess(response);
  const duration = performance.now() - started;
  // bytes=0 is intentionally not downloaded as a throughput sample.
  if (response.body) await response.body.cancel().catch(() => {});
  scope.check();
  if (!Number.isFinite(duration) || duration <= 0) throw new MeasurementError('浏览器未提供有效的请求耗时', 'timing');
  return duration;
}

async function downloadRequest(url, expectedBytes, scope, onBytes) {
  const started = performance.now();
  const response = await fetch(url, {
    mode: 'cors', credentials: 'omit', cache: 'no-store',
    redirect: 'error', referrerPolicy: 'no-referrer', signal: scope.signal,
  });
  scope.check();
  requireReadableSuccess(response);
  const contentLength = response.headers?.get('content-length');
  if (contentLength && Number(contentLength) > expectedBytes) {
    if (response.body) await response.body.cancel().catch(() => {});
    throw new MeasurementError('端点返回的数据超过本次请求上限，已中止', 'size');
  }
  if (!response.body?.getReader) throw new MeasurementError('浏览器未提供可读取的数据流', 'stream');
  const reader = response.body.getReader();
  const cancelReader = () => { Promise.resolve(reader.cancel()).catch(() => {}); };
  scope.signal.addEventListener('abort', cancelReader, { once: true });
  let bytes = 0;
  try {
    while (true) {
      scope.check();
      const chunk = await reader.read();
      scope.check();
      if (chunk.done) break;
      if (!(chunk.value instanceof Uint8Array)) throw new MeasurementError('端点返回了无效的测速数据流', 'stream');
      bytes += chunk.value.byteLength;
      onBytes(chunk.value.byteLength);
      if (bytes > expectedBytes) {
        await reader.cancel();
        throw new MeasurementError('端点返回的数据超过本次请求上限，已中止', 'size');
      }
    }
  } finally {
    scope.signal.removeEventListener('abort', cancelReader);
    reader.releaseLock();
  }
  scope.check();
  if (bytes !== expectedBytes) throw new MeasurementError('下载数据未完整接收，未计入速率样本', 'incomplete');
  const duration = performance.now() - started;
  if (!Number.isFinite(duration) || duration <= 0) throw new MeasurementError('浏览器未提供有效的传输耗时', 'timing');
  return { bytes, duration };
}

function uploadBody(bytes) {
  const content = new Uint8Array(bytes);
  if (!globalThis.crypto?.getRandomValues) throw new MeasurementError('当前浏览器无法生成测速数据', 'unsupported');
  for (let offset = 0; offset < bytes; offset += 65536) {
    globalThis.crypto.getRandomValues(content.subarray(offset, Math.min(bytes, offset + 65536)));
  }
  // A safelisted content type; no custom authorization or request headers.
  return new Blob([content], { type: 'text/plain' });
}

function uploadRequest(url, body, scope, onBytes) {
  if (typeof XMLHttpRequest === 'undefined') throw new MeasurementError('浏览器不支持上传进度测量', 'unsupported');
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    let observed = 0;
    const started = performance.now();
    const cleanup = () => {
      scope.signal.removeEventListener('abort', abort);
      xhr.onload = xhr.onerror = xhr.ontimeout = xhr.onabort = null;
      xhr.upload.onprogress = null;
    };
    const finish = (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) reject(error);
      else {
        const duration = performance.now() - started;
        if (!Number.isFinite(duration) || duration <= 0) reject(new MeasurementError('浏览器未提供有效的上传耗时', 'timing'));
        else resolve({ bytes: body.size, duration });
      }
    };
    const abort = () => {
      xhr.abort();
      finish(new MeasurementError(scope.timedOut ? '上传超时，未计入速率样本' : '上传已中止', scope.timedOut ? 'timeout' : 'aborted'));
    };
    // Upload listeners cause a CORS preflight. A blocked preflight is a real
    // failure, never replaced with a no-cors request or fabricated upload rate.
    xhr.upload.onprogress = event => {
      if (settled || scope.signal.aborted || !Number.isFinite(event.loaded)) return;
      const bytes = Math.max(observed, Math.min(body.size, Math.floor(event.loaded)));
      if (bytes > observed) { onBytes(bytes - observed); observed = bytes; }
    };
    xhr.onload = () => {
      if (scope.signal.aborted) { abort(); return; }
      if (xhr.status < 200 || xhr.status >= 300) {
        finish(new MeasurementError(xhr.status ? `测速上传返回 HTTP ${xhr.status}` : '上传跨域响应不可读取', xhr.status ? 'http' : 'cors'));
        return;
      }
      // An upload progress event alone does not establish server acceptance.
      // Only a complete, successful HTTP response confirms the remaining bytes.
      if (observed < body.size) onBytes(body.size - observed);
      finish();
    };
    xhr.onerror = () => finish(new MeasurementError('上传连接或跨域预检失败，无法确认速率', 'network'));
    xhr.ontimeout = () => finish(new MeasurementError('上传超时，未计入速率样本', 'timeout'));
    xhr.onabort = () => finish(new MeasurementError(scope.timedOut ? '上传超时，未计入速率样本' : '上传已中止', scope.timedOut ? 'timeout' : 'aborted'));
    scope.signal.addEventListener('abort', abort, { once: true });
    if (scope.signal.aborted) { abort(); return; }
    try {
      xhr.open('POST', url, true);
      xhr.withCredentials = false;
      xhr.send(body);
    } catch { finish(new MeasurementError('浏览器无法发起上传请求', 'unsupported')); }
  });
}

/**
 * A manual, single-route speed test. No network traffic occurs before invocation.
 * Cancelling rejects AbortError with a `.partialResult` containing real evidence.
 * downloadBytes/uploadBytes count observed payload, including failed requests;
 * downloadRequestedBytes/uploadRequestedBytes reserve every attempted payload
 * against the hard mode caps, even if it later fails or is cancelled.
 */
export async function runSpeedTest({ mode = 'quick', signal, onProgress } = {}) {
  if (!Object.hasOwn(SPEED_MODES, mode)) throw new TypeError('不支持的测速模式');
  const config = SPEED_MODES[mode];
  const started = performance.now();
  const startedAt = new Date().toISOString();
  const id = globalThis.crypto?.randomUUID?.() || `speed-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const state = {
    latencySamples: [], downloadBytes: 0, uploadBytes: 0,
    downloadRequestedBytes: 0, uploadRequestedBytes: 0,
    successfulDownloadBytes: 0, successfulUploadBytes: 0,
    downloadDuration: 0, uploadDuration: 0, errors: [],
  };
  let requestNumber = 0;
  let phase = 'latency';
  let currentProgress = 0;
  let totalTimedOut = false;
  const session = new AbortController();
  const cancel = () => session.abort();
  const userCancelled = () => {
    if (signal?.aborted) throw abortError(snapshot('partial'));
  };
  const metrics = () => ({
    latencyMs: state.latencySamples.length ? round(median(state.latencySamples)) : null,
    jitterMs: state.latencySamples.length > 1 ? round(jitter(state.latencySamples)) : null,
    downloadMbps: rate(state.successfulDownloadBytes, state.downloadDuration),
    uploadMbps: rate(state.successfulUploadBytes, state.uploadDuration),
  });
  const snapshot = (status) => ({
    id, startedAt, finishedAt: new Date().toISOString(), elapsedMs: Math.max(0, performance.now() - started),
    server: 'Cloudflare', serverUrl: ORIGIN, mode, ...metrics(),
    downloadBytes: state.downloadBytes, uploadBytes: state.uploadBytes,
    downloadRequestedBytes: state.downloadRequestedBytes, uploadRequestedBytes: state.uploadRequestedBytes,
    latencySamples: state.latencySamples.map(value => round(value)), status, errors: [...state.errors],
  });
  const emit = (value = currentProgress) => {
    userCancelled();
    currentProgress = Math.min(100, Math.max(currentProgress, value));
    onProgress?.({
      phase, progress: currentProgress, ...metrics(), downloadBytes: state.downloadBytes,
      uploadBytes: state.uploadBytes, elapsedMs: Math.max(0, performance.now() - started),
    });
  };
  const url = (path, bytes) => `${ORIGIN}/${path}?bytes=${bytes}&_ip_lens=${encodeURIComponent(`${id}-${requestNumber++}`)}`;
  const deadline = started + config.maxDurationMs;
  const remaining = phaseDeadline => Math.max(0, Math.min(config.requestTimeoutMs, deadline - performance.now(), phaseDeadline - performance.now()));
  const reportError = (label, error, scope) => {
    userCancelled();
    const message = totalTimedOut ? '已达到本次测速总时限' : scope?.timedOut ? '请求超时，未计入速率样本'
      : error instanceof MeasurementError ? error.message : '连接、跨域或数据读取失败';
    state.errors.push(`${label}：${message}`);
  };

  userCancelled();
  signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => { totalTimedOut = true; session.abort(); }, config.maxDurationMs);

  async function measureLatency() {
    phase = 'latency';
    emit(0);
    const phaseDeadline = Math.min(deadline, performance.now() + config.latencyDurationMs);
    for (let index = 0; index <= config.latencySamples; index += 1) {
      userCancelled();
      const timeout = remaining(phaseDeadline);
      if (timeout <= 0 || session.signal.aborted) { state.errors.push('延迟：已达到采样时限'); break; }
      const scope = requestScope(session.signal, timeout);
      try {
        const duration = await latencyRequest(url('__down', 0), scope);
        userCancelled();
        // The first request warms DNS/TLS/connection; it is never a latency sample.
        if (index > 0) state.latencySamples.push(duration);
        emit(index / config.latencySamples * 18);
      } catch (error) { reportError('延迟', error, scope); break; }
      finally { scope.close(); }
    }
  }

  async function measureBandwidth(direction) {
    phase = direction;
    const download = direction === 'download';
    const startProgress = download ? 18 : 68;
    const span = download ? 50 : 32;
    const budget = download ? config.downloadBytes : config.uploadBytes;
    const reservation = download ? 'downloadRequestedBytes' : 'uploadRequestedBytes';
    const counter = download ? 'downloadBytes' : 'uploadBytes';
    const maxRequest = download ? config.maxDownloadRequestBytes : config.maxUploadRequestBytes;
    const phaseDuration = download ? config.downloadDurationMs : config.uploadDurationMs;
    const phaseDeadline = Math.min(deadline, performance.now() + phaseDuration);
    let requestBytes = download ? MIB / 4 : MIB / 8;
    emit(startProgress);
    for (let index = 0; index < config.maxRequestsPerDirection && state[reservation] < budget; index += 1) {
      userCancelled();
      const timeout = remaining(phaseDeadline);
      if (timeout <= 0 || session.signal.aborted) break;
      const bytes = Math.min(requestBytes, maxRequest, budget - state[reservation]);
      // Reserve before constructing or sending a request. Failures never restore it.
      state[reservation] += bytes;
      const scope = requestScope(session.signal, timeout);
      try {
        const countBytes = amount => {
          state[counter] += amount;
          emit(startProgress + Math.min(1, state[counter] / budget) * span);
        };
        const result = download
          ? await downloadRequest(url('__down', bytes), bytes, scope, countBytes)
          : await uploadRequest(url('__up', bytes), uploadBody(bytes), scope, countBytes);
        scope.check();
        userCancelled();
        if (download) { state.successfulDownloadBytes += result.bytes; state.downloadDuration += result.duration; }
        else { state.successfulUploadBytes += result.bytes; state.uploadDuration += result.duration; }
        emit();
        // Adapt only from completed measurements; limit both request size/count.
        requestBytes = result.duration < 350 ? bytes * 4 : result.duration < 1000 ? bytes * 2 : bytes;
        requestBytes = Math.min(maxRequest, Math.max(download ? MIB / 4 : MIB / 8, requestBytes));
      } catch (error) { reportError(download ? '下载' : '上传', error, scope); break; }
      finally { scope.close(); }
    }
    const successful = download ? state.successfulDownloadBytes : state.successfulUploadBytes;
    if (!successful && !state.errors.some(error => error.startsWith(download ? '下载：' : '上传：'))) {
      state.errors.push(`${download ? '下载' : '上传'}：未取得完整有效的速率样本`);
    }
  }

  try {
    await measureLatency();
    userCancelled();
    await measureBandwidth('download');
    userCancelled();
    await measureBandwidth('upload');
    userCancelled();
    const measured = metrics();
    const complete = !state.errors.length && Object.values(measured).every(value => value !== null);
    const result = snapshot(complete ? 'complete' : 'partial');
    phase = 'complete';
    emit(100);
    return result;
  } catch (error) {
    if (signal?.aborted || error?.name === 'AbortError') throw abortError(snapshot('partial'));
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
    session.abort();
  }
}
