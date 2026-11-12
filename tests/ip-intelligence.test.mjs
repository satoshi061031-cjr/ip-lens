import test from 'node:test';
import assert from 'node:assert/strict';
import { lookupIP, validatePublicIP, IPIntelligenceError } from '../lib/ip-intelligence.js';

const response = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test('validates public IPv4 and canonicalizes IPv6 without accepting URL payloads', () => {
  assert.deepEqual(validatePublicIP('8.8.8.8'), { ip: '8.8.8.8', version: 'IPv4' });
  assert.deepEqual(validatePublicIP('192.0.0.9'), { ip: '192.0.0.9', version: 'IPv4' });
  assert.deepEqual(validatePublicIP('2001:4860:4860:0000:0000:0000:0000:8888'), { ip: '2001:4860:4860::8888', version: 'IPv6' });
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.31.255.254', '169.254.0.1', '100.64.0.1', '192.0.2.1', '198.19.0.1', '203.0.113.1', '224.0.0.1', '255.255.255.255', '1.01.1.1', '::1', '::ffff:8.8.8.8', 'fc00::1', 'fe80::1', '2001:db8::1', '3fff::1', '2002:0808:0808::1', '1.1.1.1/path', '[2001:4860::1]', '2001:4860::1%en0', '8.8.8.8@localhost', ' 8.8.8.8', 'example.com']) {
    assert.equal(validatePublicIP(ip), null, ip);
  }
});

test('invalid addresses cannot trigger an external request', async () => {
  await assert.rejects(lookupIP('127.0.0.1', { fetcher: async () => assert.fail('fetch must not run') }), (error) => error instanceof IPIntelligenceError && error.code === 'invalid_ip' && error.status === 400);
});

test('explicit hosting evidence retains provenance, false and unknown flags', async () => {
  const result = await lookupIP('8.8.8.8', { fetcher: async (url) => {
    if (url.includes('ipwho.is')) return response({}, 503);
    assert.equal(url, 'https://api.ipapi.is/?q=8.8.8.8');
    return response({ ip: '8.8.8.8', is_datacenter: true, is_proxy: false, asn: { asn: 15169, org: 'Google LLC', type: 'hosting', route: '8.8.8.0/24' }, location: { country: 'United States', country_code: 'US', state: 'California', city: 'Mountain View', latitude: 37, longitude: -122, timezone: 'America/Los_Angeles' } });
  } });
  assert.equal(result.type, 'datacenter');
  assert.equal(result.confidence, 'high');
  assert.equal(result.asn, 'AS15169');
  assert.equal(result.network, '8.8.8.0/24');
  assert.equal(result.signals.proxy, false);
  assert.equal(result.signals.vpn, null);
  assert.equal(result.source, 'ipapi.is');
});

test('anonymous tier never treats absent security fields as negative findings', async () => {
  const result = await lookupIP('1.1.1.1', { fetcher: async () => response({ ip: '1.1.1.1', company: 'Unknown Networks', asn: 'AS13335 Unknown Networks', city: 'Sydney', region: 'New South Wales', country: 'Australia', lat: -33, lon: 151, docs: 'https://ipapi.is/free-tier.html' }) });
  assert.equal(result.type, 'unknown');
  assert.equal(result.tier, 'anonymous');
  assert.equal(result.organization, 'Unknown Networks');
  assert.equal(result.asn, 'AS13335');
  assert.ok(Object.values(result.signals).every((value) => value === null));
});

test('name-based inference is clearly uncertain and does not become a database flag', async () => {
  const result = await lookupIP('8.8.8.8', { fetcher: async () => response({ ip: '8.8.8.8', company: 'Google LLC', asn: 'AS15169 Google LLC' }) });
  assert.equal(result.typeLabel, '疑似机房');
  assert.equal(result.confidence, 'low');
  assert.equal(result.signals.datacenter, null);
  assert.match(result.classificationEvidence[0], /名称推断/);
});

test('ISP type is only a residential candidate, while mobile is a separate class', async () => {
  const residential = await lookupIP('8.8.8.8', { fetcher: async () => response({ ip: '8.8.8.8', asn: { asn: 12345, type: 'isp' } }) });
  assert.equal(residential.typeLabel, '疑似家宽');
  assert.equal(residential.confidence, 'medium');
  const mobile = await lookupIP('8.8.8.8', { fetcher: async () => response({ ip: '8.8.8.8', is_mobile: true }) });
  assert.equal(mobile.type, 'mobile');
});

test('API key stays in server POST body rather than the request URL', async () => {
  let calls = 0;
  const result = await lookupIP('8.8.8.8', { apiKey: 'test-secret', fetcher: async (url, options) => {
    calls++;
    if (url.includes('ipwho.is')) {
      assert.equal(options.body, undefined);
      assert.equal(options.method, undefined);
      return response({ ip: '8.8.8.8', success: true, connection: { asn: 15169, org: 'Google LLC', isp: 'Google LLC' } });
    }
    assert.equal(url, 'https://api.ipapi.is/');
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), { q: '8.8.8.8', key: 'test-secret' });
    return response({ ip: '8.8.8.8', is_datacenter: true, asn: { asn: 15169, org: 'Google LLC' }, location: { country: 'United States', state: 'California', city: 'Mountain View' } });
  } });
  assert.equal(calls, 2);
  assert.equal(result.signals.datacenter, true);
});

test('rate limit falls back without claiming missing security fields are clean', async () => {
  let count = 0;
  const result = await lookupIP('8.8.8.8', { fetcher: async (url) => {
    count++;
    if (url.includes('ipapi.is')) return response({}, 429);
    assert.equal(url, 'https://ipwho.is/8.8.8.8');
    return response({ ip: '8.8.8.8', success: true, country: 'United States', connection: { asn: 15169, org: 'Google LLC', isp: 'Google LLC' }, timezone: { id: 'America/Los_Angeles' } });
  } });
  assert.equal(count, 2);
  assert.equal(result.source, 'ipwho.is');
  assert.equal(result.fallbackReason, 'rate_limited');
  assert.equal(result.signals.vpn, null);
});

test('mismatched primary address is rejected and fallback is checked independently', async () => {
  const result = await lookupIP('8.8.8.8', { fetcher: async (url) => response(url.includes('ipapi.is') ? { ip: '1.1.1.1', is_datacenter: true } : { ip: '8.8.8.8', success: true, country: 'United States' }) });
  assert.equal(result.source, 'ipwho.is');
  assert.equal(result.signals.datacenter, null);
});

test('abort prevents retries and preserves a safe cancellation error', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(lookupIP('8.8.8.8', { signal: controller.signal, fetcher: async () => assert.fail('fetch must not run') }), (error) => error.code === 'aborted');
});

test('provider failure messages never leak their raw errors', async () => {
  await assert.rejects(lookupIP('8.8.8.8', { fetcher: async () => response({ error: 'secret-internal-value' }, 503) }), (error) => error.code === 'lookup_failed' && !error.message.includes('secret'));
});

test('detailed primary data separates allocated holder, ASN operator and registration country', async () => {
  let calls = 0;
  const result = await lookupIP('8.8.8.8', { fetcher: async () => {
    calls++;
    return response({
      ip: '8.8.8.8', company: { name: 'Allocated Customer Ltd', network: '8.8.8.0 - 8.8.8.255' },
      asn: { asn: 15169, org: 'Carrier Backbone Ltd', country: 'ca', route: '8.8.8.0/24' },
      location: { continent: 'NA', country: 'United States', country_code: 'US', state: 'California', city: 'San Jose', zip: '09513', latitude: 0, longitude: 0, timezone: 'America/Los_Angeles' },
    });
  } });
  assert.equal(calls, 2);
  assert.equal(result.organization, 'Allocated Customer Ltd');
  assert.equal(result.asnOrganization, 'Carrier Backbone Ltd');
  assert.equal(result.isp, 'Carrier Backbone Ltd');
  assert.equal(result.ispBasis, 'asn');
  assert.equal(result.asnCountry, 'CA');
  assert.equal(result.countryCode, 'US');
  assert.equal(result.continent, 'North America');
  assert.equal(result.continentCode, 'NA');
  assert.equal(result.postalCode, '09513');
  assert.equal(result.regionCode, null);
  assert.deepEqual([result.latitude, result.longitude], [0, 0]);
  assert.equal(result.fieldSources.postalCode, 'ipapi.is');
  assert.equal(result.locationSource, 'ipapi.is');
  assert.equal(result.operatorSource, 'ipapi.is');
  assert.equal(result.supplementalSource, null);
});

test('anonymous ASN operator remains distinct when one ISP supplement has no additional data', async () => {
  let calls = 0;
  const result = await lookupIP('8.8.8.8', { fetcher: async () => {
    calls++;
    return response({ ip: '8.8.8.8', company: 'Customer Assignment Ltd', asn: 'AS15169 Carrier Backbone Ltd', country: 'United States', region: 'California', city: 'San Jose', lat: 37.3, lon: -121.9, timezone: 'America/Los_Angeles', docs: 'https://ipapi.is/free-tier.html' });
  } });
  assert.equal(calls, 2);
  assert.equal(result.organization, 'Customer Assignment Ltd');
  assert.equal(result.asnOrganization, 'Carrier Backbone Ltd');
  assert.equal(result.isp, 'Carrier Backbone Ltd');
  assert.equal(result.postalCode, null);
  assert.equal(result.countryCode, null);
  assert.equal(result.continent, null);
});

test('supplements missing ISP and city with attributable fields without replacing primary values', async () => {
  const urls = [];
  const result = await lookupIP('8.8.8.8', { fetcher: async (url) => {
    urls.push(url);
    return response(url.includes('ipapi.is')
      ? { ip: '8.8.8.8', company: 'Allocated Customer Ltd', asn: { asn: 15169 }, location: { country: 'United States', state: 'California', latitude: 37.4, longitude: -122.1, timezone: 'America/Los_Angeles' } }
      : { ip: '8.8.8.8', success: true, country: 'United States', country_code: 'US', region: 'California', region_code: 'CA', city: 'San Jose', postal: '95113', continent: 'North America', continent_code: 'NA', latitude: 37.3, longitude: -121.9, timezone: { id: 'America/Los_Angeles' }, connection: { asn: 15169, org: 'Carrier Backbone Ltd', isp: 'Local Access ISP' } });
  } });
  assert.equal(urls.length, 2);
  assert.equal(result.source, 'ipapi.is');
  assert.equal(result.supplementalSource, 'ipwho.is');
  assert.equal(result.country, 'United States');
  assert.equal(result.city, 'San Jose');
  assert.equal(result.regionCode, 'CA');
  assert.equal(result.postalCode, '95113');
  assert.equal(result.isp, 'Local Access ISP');
  assert.equal(result.ispBasis, 'explicit');
  assert.equal(result.asnOrganization, 'Carrier Backbone Ltd');
  assert.equal(result.organization, 'Allocated Customer Ltd');
  assert.deepEqual([result.latitude, result.longitude], [37.4, -122.1]);
  assert.equal(result.fieldSources.country, 'ipapi.is');
  assert.equal(result.fieldSources.city, 'ipwho.is');
  assert.equal(result.fieldSources.isp, 'ipwho.is');
  assert.equal(result.fieldSources.latitude, 'ipapi.is');
  assert.equal(result.locationSource, 'ipapi.is + ipwho.is');
  assert.equal(result.operatorSource, 'ipapi.is + ipwho.is');
  assert.equal(result.signals.vpn, null);
});

test('conflicting secondary location cannot supply a postal code, country code or coordinates', async () => {
  const result = await lookupIP('8.8.8.8', { fetcher: async (url) => response(url.includes('ipapi.is')
    ? { ip: '8.8.8.8', asn: { asn: 15169 }, company: 'Assigned Customer Ltd', country: 'Malaysia', region: 'Selangor', city: 'Petaling Jaya' }
    : { ip: '8.8.8.8', success: true, country: 'United States', country_code: 'US', region: 'California', city: 'San Jose', postal: '95113', latitude: 37.3, longitude: -121.9, connection: { asn: 15169, org: 'Carrier Backbone Ltd', isp: 'Access ISP' } }) });
  assert.equal(result.country, 'Malaysia');
  assert.equal(result.region, 'Selangor');
  assert.equal(result.city, 'Petaling Jaya');
  assert.equal(result.countryCode, null);
  assert.equal(result.postalCode, null);
  assert.deepEqual([result.latitude, result.longitude], [null, null]);
  assert.equal(result.isp, 'Access ISP');
  assert.equal(result.locationSource, 'ipapi.is');
  assert.equal(result.fieldSources.postalCode, undefined);
});

test('same country with conflicting cities also blocks finer geographic supplementation', async () => {
  const result = await lookupIP('8.8.8.8', { fetcher: async (url) => response(url.includes('ipapi.is')
    ? { ip: '8.8.8.8', asn: { asn: 15169 }, country: 'United States', region: 'California', city: 'Los Angeles' }
    : { ip: '8.8.8.8', success: true, country: 'United States', region: 'California', city: 'San Jose', postal: '95113', latitude: 37.3, longitude: -121.9, connection: { asn: 15169, isp: 'Access ISP' } }) });
  assert.equal(result.city, 'Los Angeles');
  assert.equal(result.postalCode, null);
  assert.equal(result.latitude, null);
});

test('conflicting secondary ASN cannot be attached as the primary ISP', async () => {
  const result = await lookupIP('8.8.8.8', { fetcher: async (url) => response(url.includes('ipapi.is')
    ? { ip: '8.8.8.8', asn: { asn: 15169 }, country: 'United States', region: 'California' }
    : { ip: '8.8.8.8', success: true, country: 'United States', region: 'California', city: 'San Jose', connection: { asn: 12345, org: 'Other Carrier', isp: 'Other ISP' } }) });
  assert.equal(result.asn, 'AS15169');
  assert.equal(result.asnOrganization, null);
  assert.equal(result.isp, null);
  assert.equal(result.city, 'San Jose');
  assert.equal(result.fieldSources.isp, undefined);
});

test('invalid or incomplete coordinate pairs stay unknown and can be replaced only as a pair', async () => {
  const result = await lookupIP('8.8.8.8', { fetcher: async (url) => response(url.includes('ipapi.is')
    ? { ip: '8.8.8.8', asn: { asn: 15169 }, country: 'United States', region: 'California', lat: 91, lon: -120 }
    : { ip: '8.8.8.8', success: true, country: 'United States', region: 'California', city: 'San Jose', latitude: 37.3, longitude: -121.9, connection: { asn: 15169, isp: 'Access ISP' } }) });
  assert.deepEqual([result.latitude, result.longitude], [37.3, -121.9]);
  assert.equal(result.fieldSources.latitude, 'ipwho.is');
  assert.equal(result.fieldSources.longitude, 'ipwho.is');
  const incomplete = await lookupIP('1.1.1.1', { fetcher: async () => response({ ip: '1.1.1.1', company: 'Assignment', asn: 'AS13335 Network', country: 'Australia', region: 'New South Wales', city: 'Sydney', lat: -33, lon: 181 }) });
  assert.deepEqual([incomplete.latitude, incomplete.longitude], [null, null]);
});

test('an allocated holder is never used as ISP when optional supplementation fails', async () => {
  let calls = 0;
  const result = await lookupIP('8.8.8.8', { fetcher: async (url) => {
    calls++;
    return url.includes('ipapi.is') ? response({ ip: '8.8.8.8', company: 'Allocated Customer Ltd', country: 'United States', region: 'California', city: 'San Jose' }) : response({}, 503);
  } });
  assert.equal(calls, 2);
  assert.equal(result.organization, 'Allocated Customer Ltd');
  assert.equal(result.isp, null);
  assert.equal(result.asnOrganization, null);
  assert.equal(result.supplementalSource, null);
  assert.equal(result.country, 'United States');
});

test('full fallback keeps explicit ISP separate from ASN holder and adds documented location details', async () => {
  const result = await lookupIP('8.8.8.8', { fetcher: async (url) => url.includes('ipapi.is') ? response({}, 429) : response({ ip: '8.8.8.8', success: true, country: 'United States', country_code: 'US', region: 'California', region_code: 'CA', city: 'San Jose', postal: '95113', continent: 'North America', continent_code: 'NA', latitude: 37.3, longitude: -121.9, timezone: { id: 'America/Los_Angeles' }, connection: { asn: 15169, org: 'ASN Holding Ltd', isp: 'Customer Access ISP' } }) });
  assert.equal(result.organization, null);
  assert.equal(result.asnOrganization, 'ASN Holding Ltd');
  assert.equal(result.isp, 'Customer Access ISP');
  assert.equal(result.ispBasis, 'explicit');
  assert.equal(result.postalCode, '95113');
  assert.equal(result.regionCode, 'CA');
  assert.equal(result.fieldSources.country, 'ipwho.is');
  assert.equal(result.locationSource, 'ipwho.is');
  assert.equal(result.operatorSource, 'ipwho.is');
});

test('matching explicit ISP upgrades an ASN-derived ISP while preserving holder and ASN organization', async () => {
  let calls = 0;
  const result = await lookupIP('8.8.8.8', { fetcher: async (url) => {
    calls++;
    return response(url.includes('ipapi.is')
      ? { ip: '8.8.8.8', company: 'Allocated Customer Ltd', asn: 'AS15169 ASN Backbone Ltd', country: 'United States', region: 'California', city: 'San Jose', lat: 37.4, lon: -122.1 }
      : { ip: '8.8.8.8', success: true, country: 'United States', country_code: 'US', region: 'California', region_code: 'CA', city: 'San Jose', postal: '95113', connection: { asn: 15169, org: 'ASN Backbone Ltd', isp: 'Retail Broadband ISP' } });
  } });
  assert.equal(calls, 2);
  assert.equal(result.organization, 'Allocated Customer Ltd');
  assert.equal(result.asnOrganization, 'ASN Backbone Ltd');
  assert.equal(result.isp, 'Retail Broadband ISP');
  assert.equal(result.ispBasis, 'explicit');
  assert.equal(result.fieldSources.isp, 'ipwho.is');
  assert.equal(result.fieldSources.asnOrganization, 'ipapi.is');
  assert.equal(result.postalCode, '95113');
  assert.equal(result.supplementalSource, 'ipwho.is');
});

test('explicit secondary ISP cannot replace an ASN-derived ISP without a matching ASN', async () => {
  const result = await lookupIP('8.8.8.8', { fetcher: async (url) => response(url.includes('ipapi.is')
    ? { ip: '8.8.8.8', company: 'Allocated Customer Ltd', asn: 'AS15169 Primary Backbone', country: 'United States', region: 'California', city: 'San Jose' }
    : { ip: '8.8.8.8', success: true, country: 'United States', region: 'California', city: 'San Jose', connection: { isp: 'Unmatched Access ISP' } }) });
  assert.equal(result.isp, 'Primary Backbone');
  assert.equal(result.ispBasis, 'asn');
  assert.equal(result.fieldSources.isp, 'ipapi.is');
});
