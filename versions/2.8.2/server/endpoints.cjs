'use strict';
// A deployment chooses one HTTPS origin. Source trees have no public default.
function publicOrigin(value, required = false) {
  if (value === undefined || value === '') {
    if (required) throw Error('Set BZ_PUBLIC_ORIGIN to the deployment HTTPS origin');
    return '';
  }
  let url;
  try { url = new URL(value); } catch { throw Error('Invalid deployment origin'); }
  if (typeof value !== 'string' || url.protocol !== 'https:' || !url.hostname ||
      url.username || url.password || url.search || url.hash || url.port === '0' || url.origin !== value)
    throw Error('Deployment origin must be canonical HTTPS without credentials, path, query or fragment');
  return url.origin;
}
function port(url) { return Number(url.port) || (url.protocol === 'https:' ? 443 : 80); }
module.exports = { publicOrigin, port };
