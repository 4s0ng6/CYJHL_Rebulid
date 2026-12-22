const fs = require('node:fs');
const path = require('node:path');
const workspace = path.resolve(__dirname, '../..');
const registry = require('../manifest.json');
const version = process.env.BZ_VERSION || registry.active;
if (!registry.versions.some(entry => entry.version === version)) throw Error('Unknown BZ_VERSION');
if (registry.versions.some(r => r.version === version && r.sourceLayout === 'framework')) require('./offline-framework.cjs')(version);
const root = path.join(workspace, 'versions', version);
function reportPath(name) {
  const directory = path.join(workspace, 'test', 'resource-tools');
  fs.mkdirSync(directory, { recursive: true });
  return path.join(directory, name);
}
module.exports = { ...require(path.join(root, 'server/paths.cjs')), workspace, version, reportPath };
