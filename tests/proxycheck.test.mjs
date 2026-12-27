import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookupNetwork } from '../lib/ip-intelligence.js';

const ip = '8.8.8.8';
function simulate(entry, { primary = { ip }, status = 'ok', address = ip, code = 200 } = {}) {
  return async url => {
    if (url.includes('proxycheck.io')) return Response.json({ status, [address]: entry }, { status: code });
    if (url.includes('ipapi.is') && primary) return Response.json(primary);
    return Response.json({}, { status: 503 });
  };
}

for (const [kind, label] of [['Residential', '家庭宽带'], ['Hosting', '机房 / 数据中心'], ['Business', '商业宽带'], ['Wireless', '无线 / 移动网络']]) {
  test('ProxyCheck allocation takes precedence over name guesses: ' + kind, async () => {
    const result = await lookupNetwork(ip, { fetcher: simulate({
      network: { type: kind }, detections: { vpn: false, proxy: false, hosting: kind === 'Hosting', risk: 0 },
    }, { primary: { ip, company: 'Google LLC' } }) });
    assert.equal(result.typeLabel, label);
    assert.equal(result.classificationSource, 'ProxyCheck');
    assert.equal(result.riskScore, 0);
    assert.equal(result.signals.vpn, false);
    assert.equal(result.signals.tor, null);
  });
}

test('VPN can coincide with a residential allocation and a high risk score', async () => {
  const result = await lookupNetwork(ip, { fetcher: simulate({
    network: { type: 'Residential' }, detections: { vpn: true, risk: 100 },
  }, { status: 'warning', primary: { ip, is_vpn: false, is_proxy: true } }) });
  assert.equal(result.type, 'residential');
  assert.equal(result.riskScore, 100);
  assert.equal(result.signals.vpn, true);
  assert.equal(result.signals.proxy, true);
  assert.equal(result.signalSources.proxy, 'ipapi.is');
  assert.deepEqual(result.conflicts, ['VPN']);
});

test('missing or invalid fields do not become zero or a negative detection', async () => {
  for (const risk of [null, -1, 101, '0', false]) {
    const result = await lookupNetwork(ip, { fetcher: simulate({ network: { type: 'Business' }, detections: { vpn: 'false', risk } }) });
    assert.equal(result.riskScore, null);
    assert.equal(result.signals.vpn, null);
  }
});

test('refusal, rate limit and mismatched IP preserve independent ownership', async () => {
  for (const [opts, reason] of [[{status:'denied'}, 'unavailable'], [{code:429}, 'rate_limited'], [{address:'1.1.1.1'}, 'no_data']]) {
    const result = await lookupNetwork(ip, { fetcher: simulate({ detections: { risk: 100 } }, { ...opts, primary: { ip, city: 'Sydney' } }) });
    assert.equal(result.proxyCheck.status, reason);
    assert.equal(result.riskScore, null);
    assert.equal(result.city, 'Sydney');
  }
});

test('ProxyCheck alone can serve canonical IPv6 when other providers fail', async () => {
  const address = '2606:4700:4700:0000:0000:0000:0000:1111';
  const result = await lookupNetwork('2606:4700:4700::1111', { fetcher: simulate({
    network: { provider: 'Example ISP', type: null }, detections: { hosting: true, risk: 33 },
    location: { city_name: 'London' },
  }, { primary: null, address }) });
  assert.equal(result.source, 'ProxyCheck');
  assert.equal(result.city, 'London');
  assert.equal(result.type, 'datacenter');
  assert.equal(result.riskScore, 33);
});

test('invalid IP and cancelled lookups do not call external services', async () => {
  let calls = 0;
  const fetcher = async () => { calls++; };
  await assert.rejects(lookupNetwork('127.0.0.1', { fetcher }), { code: 'invalid_ip' });
  await assert.rejects(lookupNetwork(ip, { fetcher, signal: AbortSignal.abort() }), { code: 'aborted' });
  assert.equal(calls, 0);
});

test('only ProxyCheck receives its own key and raw provider data is not exported', async () => {
  const calls = [];
  const result = await lookupNetwork(ip, { apiKey: 'owner-secret', proxyKey: 'proxy-secret', fetcher: async (url, init) => {
    calls.push([url, init.body]);
    return simulate({ network: { type: 'Business' }, operator: { name: 'private-detail' } })(url);
  } });
  const check = calls.find(([url]) => url.startsWith('https://proxycheck.io/v3/'));
  assert.equal(new URL(check[0]).searchParams.get('key'), 'proxy-secret');
  assert.equal(new URL(check[0]).searchParams.get('tag'), '0');
  assert.doesNotMatch(JSON.stringify(check), /owner-secret/);
  assert.doesNotMatch(JSON.stringify(calls.filter(call => call !== check)), /proxy-secret/);
  assert.doesNotMatch(JSON.stringify(result), /secret|private-detail/);
});

test('FFraud score and signal provenance remain independent of ProxyCheck', async () => {
  const base = simulate({ detections: { risk: 33, hosting: true, scraper: false, compromised: true } });
  const result = await lookupNetwork(ip, { fetcher: async (url, init) => {
    if (!url.includes('ffraud')) return base(url);
    assert.equal(url, 'https://api.ffraud.com/public/ip/' + ip);
    assert.equal(init.redirect, 'manual');
    return Response.json({ip, success:true, fraud_score:0, is_abuser:false, recent_abuse:true, hosting:false, extra:'not-public'});
  }});
  assert.equal(result.riskScore, 33);
  assert.equal(result.fraud.score, 0);
  assert.equal(result.fraud.signals.recentAbuse, true);
  assert.equal(result.fraud.signals.tor, null);
  assert.equal(result.signals.compromised, true);
  assert.equal(result.signalSources.scraper, 'ProxyCheck');
  assert.doesNotMatch(JSON.stringify(result), /not-public/);
});

test('malformed, unrelated and unavailable fraud results do not suppress a valid risk score', async () => {
  const base = simulate({detections:{risk:23}});
  for (const [payload, code, status] of [
    [{ip:'1.1.1.1',fraud_score:0},200,'no_data'], [{ip},429,'rate_limited'], [{},503,'unavailable'],
    ...[null, '0', false, -1, 101, 0.5].map(fraud_score => [{ip,fraud_score},200,'no_data'])
  ]) {
    const result = await lookupNetwork(ip, { fetcher: async url => url.includes('ffraud') ? Response.json(payload, {status:code}) : base(url) });
    assert.equal(result.fraud.score, null);
    assert.equal(result.fraud.status, status);
    assert.equal(result.riskScore, 23);
  }
});

test('fraud data alone supports a canonical public IPv6 address', async () => {
  const result = await lookupNetwork('2606:4700:4700::1111', { fetcher: async url => url.includes('ffraud')
    ? Response.json({ip:'2606:4700:4700:0:0:0:0:1111',fraud_score:100}) : Response.json({}, {status:503}) });
  assert.equal(result.fraud.score, 100);
  assert.equal(result.riskScore, null);
});
