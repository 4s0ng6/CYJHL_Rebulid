'use strict';
// Resource recovery is an explicit maintenance action, never a runtime fallback.
function resourceURL(relative, value = process.env.BZ_ORIGINAL_RESOURCE_ORIGIN) {
  if (!value) throw Error('Set BZ_ORIGINAL_RESOURCE_ORIGIN to the approved resource base URL');
  const base = new URL(value);
  if (typeof value !== 'string' || !value.endsWith('/') || base.href !== value || base.protocol !== 'https:' ||
      base.username || base.password || base.search || base.hash || !base.pathname.endsWith('/'))
    throw Error('Original resource base must be HTTPS, end with /, and contain no credentials or query');
  if (typeof relative !== 'string' || !/^[A-Za-z0-9_./-]+$/.test(relative) ||
      relative.startsWith('/') || relative.split('/').some(part => !part || part === '.' || part === '..'))
    throw Error('Invalid original resource path');
  return new URL(relative, base).href;
}
module.exports = {resourceURL};
