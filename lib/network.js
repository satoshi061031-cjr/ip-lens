/** Browser-side HTTPS measurements. An opaque response is NOT an access decision. */
export const SERVICES = Object.freeze([
  { id: 'claude', name: 'Claude', domain: 'claude.ai', url: 'https://claude.ai/', probeUrl: 'https://claude.ai/favicon.ico', category: 'ai', color: '#c87959', initials: '✳', description: 'Anthropic 对话服务' },
  { id: 'google', name: 'Google', domain: 'www.google.com', url: 'https://www.google.com/', probeUrl: 'https://www.google.com/generate_204', category: 'search', color: '#4285f4', initials: 'G', description: '搜索与 Google 服务' },
  { id: 'youtube', name: 'YouTube', domain: 'www.youtube.com', url: 'https://www.youtube.com/', probeUrl: 'https://www.youtube.com/favicon.ico', category: 'video', color: '#ff3645', initials: '▶', description: '视频与内容服务' },
  { id: 'chatgpt', name: 'ChatGPT', domain: 'chatgpt.com', url: 'https://chatgpt.com/', probeUrl: 'https://chatgpt.com/robots.txt', category: 'ai', color: '#10a37f', initials: '◎', description: 'OpenAI 对话服务' },
  { id: 'antigravity', name: 'Antigravity', domain: 'antigravity.google', url: 'https://antigravity.google/', probeUrl: 'https://antigravity.google/favicon.svg', category: 'ai', color: '#79a9ff', initials: 'A', description: 'Google AI 开发工具' },
  { id: 'github', name: 'GitHub', domain: 'github.com', url: 'https://github.com/', probeUrl: 'https://github.com/favicon.ico', category: 'dev', color: '#e4e7ed', initials: '⌘', description: '代码托管与开发协作' },
  { id: 'netflix', name: 'Netflix', domain: 'www.netflix.com', url: 'https://www.netflix.com/', probeUrl: 'https://www.netflix.com/favicon.ico', category: 'video', color: '#e50914', initials: 'N', description: '影视流媒体；片库需手动确认' },
  { id: 'spotify', name: 'Spotify', domain: 'open.spotify.com', url: 'https://open.spotify.com/', probeUrl: 'https://open.spotify.com/favicon.ico', category: 'video', color: '#1db954', initials: '≋', description: '音乐流媒体服务' },
  { id: 'x', name: 'X', domain: 'x.com', url: 'https://x.com/', probeUrl: 'https://x.com/favicon.ico', category: 'social', color: '#e4e7ed', initials: '𝕏', description: '社交与实时资讯' },
  { id: 'reddit', name: 'Reddit', domain: 'www.reddit.com', url: 'https://www.reddit.com/', probeUrl: 'https://www.reddit.com/favicon.ico', category: 'social', color: '#ff4500', initials: '●', description: '社区与讨论' },
  { id: 'wikipedia', name: 'Wikipedia', domain: 'www.wikipedia.org', url: 'https://www.wikipedia.org/', probeUrl: 'https://www.wikipedia.org/static/favicon/wikipedia.ico', category: 'search', color: '#a8b1c2', initials: 'W', description: '开放百科服务' },
  { id: 'bing', name: 'Bing', domain: 'www.bing.com', url: 'https://www.bing.com/', probeUrl: 'https://www.bing.com/favicon.ico', category: 'search', color: '#31a8c9', initials: 'b', description: 'Microsoft 搜索服务' },
  { id: 'tiktok', name: 'TikTok', domain: 'www.tiktok.com', url: 'https://www.tiktok.com/', probeUrl: 'https://www.tiktok.com/favicon.ico', category: 'social', color: '#25d9df', initials: '♪', description: '短视频；内容可用性需手动确认' },
  ...[
    ['weixin', '微信', 'WeChat', 'weixin.qq.com'],
    ['qq', 'QQ', 'QQ', 'im.qq.com'],
    ['weibo', '微博', 'Weibo', 'weibo.com'],
    ['rednote', '小红书', 'RedNote', 'www.xiaohongshu.com'],
    ['douyin', '抖音', 'Douyin', 'www.douyin.com'],
    ['bilibili', '哔哩哔哩', 'Bilibili', 'www.bilibili.com'],
    ['zhihu', '知乎', 'Zhihu', 'www.zhihu.com'],
    ['kuaishou', '快手', 'Kuaishou', 'www.kuaishou.com'],
  ].map(([id, name, english, domain]) => ({
    id, name, english, domain, category: 'mainland', color: '#f29b73', initials: name[0],
    url: 'https://' + domain + '/', probeUrl: 'https://' + domain + '/', description: '中国大陆公开网页',
  })),
].map(Object.freeze));

export function landingType(response) {
  if (!response?.url || ['opaque','opaqueredirect'].includes(response.type)) return 'hidden';
  try {
    const url = new URL(response.url);
    return /^(passport|login)\./i.test(url.hostname) || /\/(login|signin|visitor|passport)(\/|$)/i.test(url.pathname)
      ? 'visitor' : 'public';
  } catch { return 'hidden'; }
}

function abortError() {
  return new DOMException('检测已取消', 'AbortError');
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw abortError();
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const midpoint = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[midpoint] : (sorted[midpoint - 1] + sorted[midpoint]) / 2;
}

async function measure(service, signal, timeout) {
  throwIfAborted(signal);
  const controller = new AbortController();
  let timedOut = false;
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeout);
  const started = performance.now();
  try {
    const response = await fetch(service.probeUrl, {
      method: 'GET', mode: 'no-cors', credentials: 'omit', cache: 'no-store',
      redirect: 'follow', referrerPolicy: 'no-referrer', signal: controller.signal,
    });
    throwIfAborted(signal);
    const elapsed = Math.max(0, performance.now() - started);
    // Opaque bodies are inaccessible; readable bodies are not needed for this measurement.
    if (response.body) response.body.cancel().catch(() => {});
    return {
      status: 'responded', landing: landingType(response), latency: Math.round(elapsed), responseType: response.type,
      httpStatus: response.type === 'opaque' || response.type === 'opaqueredirect' ? null : response.status,
      error: null,
    };
  } catch {
    throwIfAborted(signal);
    return {
      status: timedOut ? 'timeout' : 'error', latency: null, responseType: null,
      httpStatus: null, error: timedOut ? `超过 ${timeout} ms 未收到响应` : '请求失败，可能受网络、跨域或浏览器策略影响',
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

async function measureService(service, signal, sampleCount, timeout) {
  const attempts = [];
  for (let index = 0; index < sampleCount; index += 1) {
    attempts.push(await measure(service, signal, timeout));
  }
  const replies = attempts.filter(attempt => attempt.status === 'responded');
  const times = replies.map(attempt => attempt.latency);
  const restricted = replies.some(attempt => [401, 403, 429].includes(attempt.httpStatus));
  const timeoutCount = attempts.filter(attempt => attempt.status === 'timeout').length;
  const status = replies.length ? 'reachable' : timeoutCount === sampleCount ? 'timeout' : timeoutCount ? 'uncertain' : 'error';
  let evidence;
  if (restricted) {
    evidence = '已收到可读取的 HTTP 401/403/429 响应；此端点存在身份、访问或速率限制，不能确定是 IP 风控。';
  } else if (replies.length) {
    const opaque = replies.some(attempt => ['opaque', 'opaqueredirect'].includes(attempt.responseType));
    evidence = `浏览器收到 ${replies.length}/${sampleCount} 次 HTTPS 资源响应。${opaque ? '跨域响应不可读取 HTTP 状态，' : ''}仅证明探测资源可达；账号登录、地区限制与 IP 接受情况需打开网站确认。`;
  } else if (status === 'timeout') {
    evidence = `${sampleCount} 次请求均超过 ${timeout} ms；未确认可达，超时不等于网站拒绝该 IP。`;
  } else {
    evidence = '未获得可确认的资源响应。网络、重定向、浏览器策略或服务限制均可能导致失败，不能据此判断 IP 被封禁。';
  }
  return {
    id: service.id, status, latency: times.length ? Math.round(median(times)) : null,
    jitter: times.length > 1 ? Math.max(...times) - Math.min(...times) : null,
    samples: attempts, successful: replies.length, total: sampleCount,
    acceptance: restricted ? 'restricted' : 'unverified', evidence,
    measuredAt: new Date().toISOString(),
  };
}

/**
 * Measure from this browser's current route, not from the website's server.
 * onProgress({completed,total,serviceId}) and onResult(result) are optional.
 * Abort rejects with AbortError; already-emitted results remain usable.
 */
export async function runDiagnostics({
  services = SERVICES, signal, onResult, onProgress,
  samples = 3, timeout = 6000, concurrency = 4,
} = {}) {
  throwIfAborted(signal);
  const sampleCount = Math.max(1, Math.min(5, Math.floor(Number(samples) || 3)));
  const timeoutMs = Math.max(1, Math.min(30000, Number(timeout) || 6000));
  const workers = Math.max(1, Math.min(6, Math.floor(Number(concurrency) || 4), services.length));
  const results = new Array(services.length);
  // Interleave regions so both tabs get measurements quickly. Preserve report order.
  const indices = services.map((_, index) => index);
  const mainland = indices.filter(i => services[i].category === 'mainland');
  const global = indices.filter(i => services[i].category !== 'mainland');
  const order = Array.from({length: Math.max(global.length, mainland.length)},
    (_, i) => [global[i], mainland[i]].filter(index => index !== undefined)).flat();
  let cursor = 0;
  let completed = 0;
  onProgress?.({ completed, total: services.length, serviceId: null });
  await Promise.all(Array.from({ length: workers }, async () => {
    while (cursor < services.length) {
      throwIfAborted(signal);
      const index = order[cursor++];
      const result = await measureService(services[index], signal, sampleCount, timeoutMs);
      throwIfAborted(signal);
      results[index] = result;
      completed += 1;
      onResult?.(result);
      onProgress?.({ completed, total: services.length, serviceId: result.id });
    }
  }));
  throwIfAborted(signal);
  return results;
}

function validIPv4(value) {
  const parts = value.split('.');
  return parts.length === 4 && parts.every(part => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);
}

/** Strict IPv4 or IPv6 literal. Hostnames, CIDR, ports and zone IDs are rejected. */
export function validateIP(input) {
  if (typeof input !== 'string') return false;
  const value = input.trim();
  if (!value || value.length > 45 || /[\s%\[\]/]/.test(value)) return false;
  if (!value.includes(':')) return validIPv4(value);
  if (!/^[0-9a-f:.]+$/i.test(value) || value.includes(':::')) return false;
  if ((value.match(/::/g) || []).length > 1) return false;
  const compressed = value.includes('::');
  if (!compressed && (value.startsWith(':') || value.endsWith(':'))) return false;
  const groups = value.split(':').filter(Boolean);
  let count = 0;
  for (let index = 0; index < groups.length; index += 1) {
    const group = groups[index];
    if (group.includes('.')) {
      if (index !== groups.length - 1 || !value.endsWith(group) || !validIPv4(group)) return false;
      count += 2;
    } else {
      if (!/^[0-9a-f]{1,4}$/i.test(group)) return false;
      count += 1;
    }
  }
  return compressed ? count < 8 : count === 8;
}

export function formatLatency(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? `${Math.round(value)} ms` : '—';
}
