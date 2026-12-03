const net = require('node:net');
const production = process.env.BZ_PUBLIC === '1';
const origin = process.env.BZ_PUBLIC_ORIGIN || 'https://127.0.0.1:18766';
if (production && (new URL(origin).protocol !== 'https:' || new URL(origin).origin !== origin))
  throw Error('BZ_PUBLIC_ORIGIN must be an HTTPS origin without a path');
const counters = new Map();
function take(key, limit, window = 60000) {
  const now = Date.now();
  let row = counters.get(key);
  if (!row || row.until <= now) {
    if (counters.size >= 4096) for (const [id, value] of counters) if (value.until <= now) counters.delete(id);
    if (counters.size >= 4096 && !row) return false;
    row = { until: now + window, count: 0 }; counters.set(key, row);
  }
  return ++row.count <= limit;
}
function privateRequest(req) {
  return !production;
}
function sameOrigin(req) {
  return !req.headers.origin || req.headers.origin === (production && !privateRequest(req) ? origin : 'http://' + req.headers.host);
}
function clientIP(req) {
  // Only trust the single address overwritten by the local nginx proxy.
  const peer = req.socket.remoteAddress;
  const forwarded = req.headers['x-real-ip'];
  return production && (peer === '127.0.0.1' || peer === '::1') && net.isIP(forwarded || '') ? forwarded : peer;
}
function jsonSafe(value, depth = 0) {
  if (depth > 32) throw Error('Request nesting limit exceeded');
  if (value && typeof value === 'object') for (const [key, item] of Object.entries(value)) {
    if (['__proto__', 'prototype', 'constructor'].includes(key)) throw Error('Invalid object key');
    jsonSafe(item, depth + 1);
  }
  return value;
}
function prepare(req, res, pathname) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const adminPage=['/manage','/admin','/accounts','/items','/notices','/tournament','/notice'].includes(pathname);
  res.setHeader('X-Frame-Options', adminPage?'SAMEORIGIN':'DENY');
  if (!production) return 0;
  res.setHeader('Content-Security-Policy', "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' " + origin.replace('https:', 'wss:') + (adminPage?"; frame-src 'self'; frame-ancestors 'self'":"; frame-src 'none'; frame-ancestors 'none'")+"; object-src 'none'; base-uri 'self'");
  const ip = clientIP(req);
  const auth = ['/local/account-login','/local/session','/local/remember/check','/api/admin/login','/api/notices/login'].includes(pathname);
  if (auth && !take('auth:' + ip, 30)) return 429;
  if (!['GET','HEAD'].includes(req.method) && !take('write:' + ip, 360)) return 429;
  return 0;
}
module.exports = { production, origin, take, privateRequest, sameOrigin, clientIP, jsonSafe, prepare };
