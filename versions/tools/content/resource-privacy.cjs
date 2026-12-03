'use strict';
// Source-maintenance policy. Runtime responses and package writers do not apply it.
const ABSOLUTE = /^(?:[A-Za-z]:[\\/]|\/(?:Users|home|build|builds|workspace)\/)/;
const NETWORK = new Set([
  'ori/web/assets/donttouchme/import/95/9517e715-598a-4f59-8340-0a3ef228fb55.95e8e.json',
  'ori/fallback-assets/assets/donttouchme/import/95/9517e715-598a-4f59-8340-0a3ef228fb55.json',
]);
function serviceURL(value) {
  let url;
  try {url = new URL(value);} catch {return value;}
  if (!/^https?:$/.test(url.protocol) || !(/(?:^|\.)(?:maple-game\.com|maple-game\.co\.nz|gmmaple\.com)$/.test(url.hostname) ||
      ['h5xf.fy-game.com', 'wo.webgame138.com'].includes(url.hostname))) return value;
  if (['announcement.maple-game.com', 'notice.maple-game.com', 'notice-server.maple-game.com'].includes(url.hostname))
    return '/notice' + url.search;
  return '/disabled-original-services' + (url.pathname === '/' ? '' : url.pathname) + url.search + url.hash;
}
function clean(value, counts) {
  if (Array.isArray(value)) return value.map(item => clean(item, counts));
  if (value && typeof value === 'object') {
    const skeleton = value.skeleton;
    if (skeleton && typeof skeleton === 'object') {
      for (const [key, replacement] of [['audio', ''], ['images', './images/']]) {
        if (typeof skeleton[key] === 'string' && ABSOLUTE.test(skeleton[key])) {
          skeleton[key] = replacement; counts.spine++;
        }
      }
    }
    for (const key of Object.keys(value)) value[key] = clean(value[key], counts);
  } else if (typeof value === 'string' && value.includes('"skeleton"')) {
    let embedded;
    try { embedded = JSON.parse(value); } catch { return value; }
    const before = counts.spine;
    embedded = clean(embedded, counts);
    if (counts.spine !== before) return JSON.stringify(embedded);
  }
  return value;
}
function resource(name, input) {
  if (!name.startsWith('ori/') || !/\.(json|js)$/.test(name)) return {bytes: input, kinds: []};
  let text = input.toString('utf8'), kinds = [];
  if (name.endsWith('.json') && name.includes('/import/')) {
    if (!NETWORK.has(name) && !/[A-Za-z]:[\\/]|\/(?:Users|home|build|builds|workspace)\//.test(text))
      return {bytes: input, kinds};
    const counts = {spine: 0}, value = clean(JSON.parse(text), counts);
    if (counts.spine) kinds.push('spine-export-directories');
    if (NETWORK.has(name)) {
      const originalSettings = value?.[5]?.[0]?.[2];
      const settings = originalSettings?.svrsettings, hotfixurls = originalSettings?.hotfixurls;
      if (!settings || Object.keys(settings.cfglist || {}).length !== 11 ||
          Object.keys(hotfixurls || {}).length !== 10)
        throw Error('Original network settings changed; review privacy policy');
      let changed = false;
      for (const row of Object.values(settings.cfglist)) {
        if (typeof row.url !== 'string') throw Error('Invalid original server-list settings');
        changed ||= row.url !== '/server-list.json';
        row.url = '/server-list.json';
      }
      for (const rows of Object.values(hotfixurls)) {
        if (!Array.isArray(rows) || rows.length !== 1 || typeof rows[0] !== 'string')
          throw Error('Invalid original hotfix settings');
        changed ||= rows[0] !== '/disabled-original-update/';
        rows[0] = '/disabled-original-update/';
      }
      if (changed) kinds.push('unused-original-network-settings');
    }
    if (kinds.length) text = JSON.stringify(value);
  } else if (name.endsWith('.js')) {
    text = text.replace(/((?:"_where"|_where)\s*:\s*)(["'])([^"'\r\n]+)\2/g,
      (match, prefix, quote, directory) => {
        if (!ABSOLUTE.test(directory)) return match;
        kinds.push('dependency-export-directory');
        return prefix + quote + './vendor/' + quote;
      });
    text = text.replace(/(["'])(https?:\/\/[^"'\\\r\n]+)\1/g, (match, quote, value) => {
      const replacement = serviceURL(value);
      if (replacement === value) return match;
      kinds.push('original-service-endpoints');
      return quote + replacement + quote;
    });
  }
  return {bytes: kinds.length ? Buffer.from(text) : input, kinds: [...new Set(kinds)]};
}
function logical(name) {
  if (!/^(assets|bootstrap|runtime|patch|apk)\//.test(name) || name.includes('\\') ||
      name.split('/').some(part => !part || part === '.' || part === '..'))
    throw Error('Invalid source resource path');
  if (name.startsWith('assets/')) return 'ori/web/' + name;
  if (name.startsWith('bootstrap/')) return 'ori/web/' + name.slice(10);
  if (name.startsWith('runtime/')) return 'ori/' + name;
  return 'ori/fallback-assets/assets/' + name.slice(name.indexOf('/') + 1);
}
module.exports = {resource, logical, NETWORK, serviceURL};
if (require.main === module) {
  if (process.argv[2] !== '--check-inventory') throw Error('Use --check-inventory for read-only validation');
  const fs = require('node:fs');
  const rows = JSON.parse(fs.readFileSync(0, 'utf8'));
  for (const {name, source} of rows) {
    const bytes = fs.readFileSync(source);
    if (!resource(name, bytes).bytes.equals(bytes))
      throw Error('Resource source needs explicit sanitization: ' + name);
  }
  console.log(JSON.stringify({passed: true, checked: rows.length, transformed: false}));
}
