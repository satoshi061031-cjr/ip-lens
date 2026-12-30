import { validateIP } from './network.js';

function normalize(input) {
  if (!validateIP(input)) return '';
  const value = input.trim();
  try { return value.includes(':') ? new URL('https://[' + value + ']/').hostname : value; }
  catch { return ''; }
}

export function comparePeer(address, peer) {
  const value = normalize(peer);
  if (!value || !normalize(address)) return 'invalid';
  return value === normalize(address) ? 'same' : 'different';
}

export function originClue(registered, located) {
  const valid = code => typeof code === 'string' && /^[A-Z]{2}$/i.test(code) && !/^(ZZ|XX|EU|AP)$/i.test(code);
  if (!valid(registered) || !valid(located)) return 'unknown';
  return registered.toUpperCase() === located.toUpperCase() ? 'match' : 'different';
}

export function sharingClues(checks) {
  return checks.filter(check => check.hit && !check.conflict && ['proxy', 'vpn', 'tor'].includes(check.key)).map(check => check.label);
}
