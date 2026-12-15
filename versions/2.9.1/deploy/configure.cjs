'use strict';
const fs = require('node:fs'), path = require('node:path');
const {publicOrigin, port} = require('../server/endpoints.cjs');
function environment(file) {
  const result = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = /^(BZ_PUBLIC_ORIGIN|BZ_ADMIN_ORIGIN|PORT)=(.*)$/.exec(line.trim());
    if (!match) continue;
    if (Object.hasOwn(result, match[1])) throw Error('Duplicate deployment setting: ' + match[1]);
    let value = match[2];
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    result[match[1]] = value;
  }
  return result;
}
function linuxPath(value) {
  if (typeof value !== 'string' || !/^\/[A-Za-z0-9_./-]+$/.test(value) || value.split('/').includes('..'))
    throw Error('Deployment paths must be absolute Linux paths without shell/template syntax');
  return path.posix.normalize(value);
}
function render({origin, adminOrigin = '', root, node, backendPort = 8771}) {
  const game = new URL(publicOrigin(origin, true));
  const admin = adminOrigin ? new URL(publicOrigin(adminOrigin, true)) : null;
  if (!Number.isInteger(Number(backendPort)) || Number(backendPort) < 1 || Number(backendPort) > 65535)
    throw Error('Invalid backend port');
  if (admin && admin.origin === game.origin) throw Error('Use a separate origin for the optional admin site');
  const gameListen = game.hostname.startsWith('[') ? '[::]:' : '';
  const values = {ROOT: linuxPath(root), NODE: linuxPath(node), BACKEND_PORT: String(Number(backendPort)),
    PUBLIC_HOST: game.hostname, PUBLIC_AUTHORITY: game.host, PUBLIC_HTTP_LISTEN: gameListen + '80', PUBLIC_LISTEN: gameListen + port(game), PUBLIC_ORIGIN: game.origin,
    ADMIN_HOST: admin?.hostname || '', ADMIN_PORT: admin ? String(port(admin)) : '', ADMIN_ORIGIN: admin?.origin || '',
    ADMIN_ORIGIN_REGEX: admin ? admin.origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : ''};
  const output = {};
  for (const name of ['nginx-http.conf', 'nginx-https.conf', 'nginx-admin.conf', 'maplebz.service', 'maplebz-backup.service']) {
    if (name === 'nginx-admin.conf' && !admin) continue;
    output[name] = fs.readFileSync(path.join(__dirname, name), 'utf8').replace(/@([A-Z_]+)@/g, (_, key) => {
      if (!Object.hasOwn(values, key)) throw Error('Unknown deployment token: ' + key);
      return values[key];
    });
  }
  if (port(game) !== 80) output['nginx-https.conf'] = output['nginx-http.conf'] + '\n' + output['nginx-https.conf'];
  return output;
}
if (require.main === module) {
  const args = process.argv.slice(2), arg = key => args.includes(key) ? args[args.indexOf(key) + 1] : undefined;
  const env = arg('--env-file') ? environment(arg('--env-file')) : process.env;
  const files = render({origin: env.BZ_PUBLIC_ORIGIN, adminOrigin: env.BZ_ADMIN_ORIGIN,
    root: arg('--root') || path.resolve(__dirname, '..'), node: arg('--node') || process.execPath, backendPort: Number(env.PORT || 8771)});
  if (!args.includes('--check-only')) {
    const folder = path.resolve(arg('--out') || path.join(__dirname, 'generated'));
    fs.mkdirSync(folder, {recursive: true});
    for (const [name, bytes] of Object.entries(files)) fs.writeFileSync(path.join(folder, name), bytes);
  }
  console.log(JSON.stringify({configured: true, templates: Object.keys(files), written: !args.includes('--check-only')}));
}
module.exports = {environment, render};
