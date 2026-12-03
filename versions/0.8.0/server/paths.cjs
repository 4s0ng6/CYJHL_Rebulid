const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
// Android embeds the original public paths; desktop sources use the flat ori layout.
const embedded = fs.existsSync(path.join(root, "ori"));
const oriRoot = embedded ? path.join(root, "ori") : path.resolve(root, "../../ori");
const webRoot = path.join(oriRoot, embedded ? "web" : "bootstrap");
const assetRoot = path.join(oriRoot, embedded ? "web/assets" : "assets");
const patchRoot = path.join(oriRoot, embedded ? "hotfix/assets" : "patch");
const apkRoot = path.join(oriRoot, embedded ? "apk-assets/assets" : "apk");
const fallbackRoot = path.join(oriRoot, "fallback-assets/assets");
// Cloud archives contain only two flat, named runtime files, without ori/ or browser assets.
const cloudRuntime = fs.existsSync(path.join(root, "runtime/battle.js"));
const content = require('./content.cjs');
const contentRoots = { runtime: path.join(oriRoot, 'runtime'), assets: assetRoot, bootstrap: webRoot };
const battleFile = cloudRuntime ? path.join(root, "runtime/battle.js") : content.resolve('battle', contentRoots);
const protocolFile = cloudRuntime ? path.join(root, "runtime/protocol.js") : content.resolve('protocol', contentRoots);
const engineFile = content.resolve('engine', contentRoots);
module.exports = { root, oriRoot, webRoot, assetRoot, patchRoot, apkRoot, fallbackRoot, battleFile, protocolFile, engineFile };
