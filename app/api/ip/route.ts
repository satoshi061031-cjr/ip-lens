import { inspectExit } from '../../../lib/exit-checks.js';
import { IPIntelligenceError, lookupNetwork, validatePublicIP } from '../../../lib/ip-intelligence.js';

export const dynamic = 'force-dynamic';

const BODY_LIMIT = 4096;
const CACHE_TTL = 5 * 60 * 1000;
const anonymousCache = new Map<string, { createdAt: number; data: Awaited<ReturnType<typeof lookupNetwork>> }>();

function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store, max-age=0',
      Pragma: 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      Vary: 'Origin',
    },
  });
}

function failure(error: unknown) {
  if (error instanceof IPIntelligenceError) return json({ error: error.message, code: error.code }, error.status);
  return json({ error: 'IP 检测暂时不可用，请稍后重试。', code: 'lookup_failed' }, 503);
}

function sameOrigin(request: Request) {
  const origin = request.headers.get('Origin');
  if (origin) return origin === new URL(request.url).origin;
  return request.headers.get('Sec-Fetch-Site') === 'same-origin';
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const declaredLength = Number(request.headers.get('Content-Length'));
  if (declaredLength > BODY_LIMIT) throw new IPIntelligenceError('请求内容过长。', 'body_too_large', 413);
  if (!request.body) throw new IPIntelligenceError('请提供 JSON 查询参数。', 'invalid_body', 400);
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > BODY_LIMIT) {
        await reader.cancel();
        throw new IPIntelligenceError('请求内容过长。', 'body_too_large', 413);
      }
      parts.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const part of parts) { bytes.set(part, offset); offset += part.byteLength; }
    const parsed: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid body');
    return parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof IPIntelligenceError) throw error;
    throw new IPIntelligenceError('查询参数必须是有效的 JSON 对象。', 'invalid_body', 400);
  } finally {
    reader.releaseLock();
  }
}

async function runtimeApiKey(name: 'IPAPI_IS_KEY' | 'PROXYCHECK_API_KEY') {
  try {
    const { env } = await import('cloudflare:workers');
    const value = (env as Record<string, unknown>)[name];
    if (typeof value === 'string' && value.trim()) return value.trim();
  } catch {
    // Non-Worker local tools do not implement the cloudflare:workers module.
  }
  return typeof process !== 'undefined' ? process.env[name]?.trim() || undefined : undefined;
}

async function resolve(request: Request, suppliedIP?: string, suppliedKey?: string) {
  const explicitIP = suppliedIP?.trim();
  // Cloudflare overwrites this trusted edge header. Never select X-Forwarded-For
  // and never ask an upstream service to return this server's egress address.
  const rawIP = explicitIP || request.headers.get('CF-Connecting-IP')?.trim();
  if (!rawIP) return json({ error: '暂时无法识别当前出口 IP，请输入公网 IP 后查询。', code: 'ip_unavailable' }, 503);
  const address = validatePublicIP(rawIP);
  if (!address) return json({ error: explicitIP ? '请输入有效的公网 IPv4 或 IPv6 地址。' : '当前请求未提供有效的公网出口地址，请手动输入公网 IP。', code: explicitIP ? 'invalid_ip' : 'ip_unavailable' }, explicitIP ? 400 : 503);

  const apiKey = suppliedKey || await runtimeApiKey('IPAPI_IS_KEY');
  const proxyKey = await runtimeApiKey('PROXYCHECK_API_KEY');
  const now = Date.now();
  const cached = !apiKey ? anonymousCache.get(address.ip) : undefined;
  if (cached && now - cached.createdAt < CACHE_TTL) return json({ ...cached.data, resolvedFrom: explicitIP ? 'input' : 'request', cached: true });
  if (cached) anonymousCache.delete(address.ip);

  const options = { apiKey, proxyKey, signal: request.signal, fetcher: fetch };
  const data = await lookupNetwork(address.ip, options);
  if (!apiKey && data.fraud.status === 'ok' && ['ok', 'warning'].includes(data.proxyCheck.status)) {
    // Bound process-local storage; no keys or browser identity are retained.
    for (const [ip, entry] of anonymousCache) if (now - entry.createdAt >= CACHE_TTL) anonymousCache.delete(ip);
    if (anonymousCache.size >= 256) {
      const oldest = anonymousCache.keys().next().value;
      if (oldest) anonymousCache.delete(oldest);
    }
    anonymousCache.set(address.ip, { createdAt: now, data });
  }
  return json({ ...data, resolvedFrom: explicitIP ? 'input' : 'request', cached: false });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: '只允许从本站发起查询。', code: 'origin_not_allowed' }, 403);
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return json({ error: '请使用 application/json 格式提交。', code: 'unsupported_media_type' }, 415);
  try {
    const body = await readBody(request);
    if (body.ip !== undefined && typeof body.ip !== 'string') throw new IPIntelligenceError('IP 地址必须是字符串。', 'invalid_ip', 400);
    if (body.action === 'inspect-exit') {
      const edge = request.headers.get('CF-Connecting-IP')?.trim();
      const result = await inspectExit(edge, body.ip, { signal: request.signal });
      return result ? json(result) : json({ code: 'exit_mismatch' }, 409);
    }
    if (body.key !== undefined && (typeof body.key !== 'string' || body.key.length > 200)) throw new IPIntelligenceError('API Key 格式不正确。', 'invalid_key', 400);
    return await resolve(request, body.ip as string | undefined, (body.key as string | undefined)?.trim() || undefined);
  } catch (error) {
    return failure(error);
  }
}

export async function GET(request: Request) {
  try { return await resolve(request); }
  catch (error) { return failure(error); }
}
