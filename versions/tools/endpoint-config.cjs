'use strict';
const fs = require('node:fs'), path = require('node:path');
function read(root, supplied = {}, env = process.env) {
  const file = path.join(root, 'deployment.local.json');
  const local = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  if (!local || typeof local !== 'object' || Array.isArray(local) ||
      Object.keys(local).some(key => !['publicOrigin', 'adminOrigin'].includes(key)))
    throw Error('deployment.local.json accepts only publicOrigin and adminOrigin');
  const validate = require(path.join(root, 'server/endpoints.cjs')).publicOrigin;
  return { publicOrigin: validate(supplied.publicOrigin ?? env.BZ_PUBLIC_ORIGIN ?? local.publicOrigin, true),
    adminOrigin: validate(supplied.adminOrigin ?? env.BZ_ADMIN_ORIGIN ?? local.adminOrigin) };
}
function writeLoopbackTrust(origin, certificate, resources) {
  if (new URL(origin).hostname !== 'localhost') throw Error('The test CA is limited to localhost');
  const ca = new (require('node:crypto').X509Certificate)(certificate);
  if (!ca.ca) throw Error('Expected a CA certificate for localhost');
  for (const folder of ['xml', 'raw']) fs.mkdirSync(path.join(resources, folder), {recursive:true});
  fs.writeFileSync(path.join(resources, 'raw/loopback_ca.der'), ca.raw);
  fs.writeFileSync(path.join(resources, 'xml/loopback_trust.xml'), `<network-security-config>
  <domain-config cleartextTrafficPermitted="false">
    <domain includeSubdomains="false">localhost</domain>
    <trust-anchors><certificates src="@raw/loopback_ca"/></trust-anchors>
  </domain-config>
</network-security-config>
`);
}
if (require.main === module) {
  const args = process.argv.slice(2), value = key => args.includes(key) ? args[args.indexOf(key) + 1] : undefined;
  const workspace = path.resolve(__dirname, '../..');
  const row = require('../manifest.json').versions.find(v => v.mode === 'online' && v.version === value('--version'));
  if (!row) throw Error('Specify the registered online --version');
  const root = path.join(workspace, 'versions', row.directory);
  const config = read(root, { publicOrigin: value('--origin') });
  if (!args.includes('--check-only')) {
    const target = path.join(root, 'android/build/server-endpoint.json');
    if (args.includes('--loopback-ca'))
      writeLoopbackTrust(config.publicOrigin, fs.readFileSync(value('--loopback-ca')), path.join(root, 'android/build/loopback-res'));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, JSON.stringify({ schemaVersion: 1, origin: config.publicOrigin }) + '\n');
  }
  console.log(JSON.stringify({ configured: true, written: !args.includes('--check-only') }));
}
module.exports = { read, writeLoopbackTrust };
