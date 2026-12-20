const fs = require("node:fs");
const path = require("node:path");
const content = require("./content.cjs");
const root = path.resolve(__dirname, "..");
// Pure content tools can load this module before a test selects its store.
// Fix the directory once, on the first access by a persistence module.
let dataDir;
// The online APK carries its own browser assets. A flat server installation
// must never borrow a neighbouring checkout's engine, runtime or documentation.
const packaged = require("../package.json").name === "maplebz-server";
const workspace = path.resolve(root, "../..");
const docsRoot = packaged ? root : path.join(workspace, "readme");
const oriRoot = packaged ? null : path.join(workspace, "ori");
const webRoot = oriRoot && path.join(oriRoot, "bootstrap");
const assetRoot = oriRoot && path.join(oriRoot, "assets");
const patchRoot = oriRoot && path.join(oriRoot, "patch");
const apkRoot = oriRoot && path.join(oriRoot, "apk");
const assetRoots = packaged ? [] : [assetRoot, patchRoot, apkRoot];
const roots = { runtime: packaged ? path.join(root, "runtime") : path.join(oriRoot, "runtime"),
  assets: assetRoot, bootstrap: webRoot };
const battleFile = packaged ? path.join(roots.runtime, "battle.js") : content.resolve("battle", roots);
const protocolFile = packaged ? path.join(roots.runtime, "protocol.js") : content.resolve("protocol", roots);
const engineFile = packaged ? null : content.resolve("engine", roots);
module.exports = { root,
  get dataDir() { return dataDir ??= path.resolve(process.env.BZ_DATA_DIR || path.join(root, "data")); },
  docsRoot, oriRoot, webRoot, assetRoot, patchRoot, apkRoot,
  assetRoots, battleFile, protocolFile, engineFile };
