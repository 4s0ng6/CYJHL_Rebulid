const fs = require("node:fs");
const path = require("node:path");
const content = require("./content.cjs");
const root = path.resolve(__dirname, "..");
// Pure content tools can load this module before a test selects its store.
// Fix the directory once, on the first access by a persistence module.
let dataDir;
// Android keeps bootstrap files loose and Cocos payloads in an indexed pack.
const embedded = fs.existsSync(path.join(root, "ori/web"));
const workspace = embedded ? root : path.resolve(root, "../..");
const docsRoot = path.join(workspace, "readme");
const oriRoot = path.join(workspace, "ori");
const packRoot=embedded && fs.existsSync(path.join(oriRoot,'packed')) ? path.join(oriRoot,'packed') : null;
const webRoot = path.join(oriRoot, embedded ? "web" : "bootstrap");
const assetRoot = path.join(oriRoot, embedded ? "web/assets" : "assets");
const patchRoot = path.join(oriRoot, "patch");
const apkRoot = path.join(oriRoot, "apk");
const assetRoots = embedded ? [assetRoot, path.join(oriRoot, "fallback-assets/assets")] : [assetRoot, patchRoot, apkRoot];
const roots = {runtime:path.join(oriRoot,"runtime"), assets:assetRoot, bootstrap:webRoot};
const battleFile = content.resolve("battle", roots);
const protocolFile = content.resolve("protocol", roots);
const engineFile = content.resolve("engine", roots);
module.exports = { root,
  get dataDir() { return dataDir ??= path.resolve(process.env.BZ_DATA_DIR || path.join(root, "data")); },
  docsRoot, oriRoot, webRoot, assetRoot, patchRoot, apkRoot, packRoot,
  assetRoots, battleFile, protocolFile, engineFile };
