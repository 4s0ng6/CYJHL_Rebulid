const fs = require("fs");
const path = require("path");
const { root, webRoot, assetRoot, assetRoots } = require("./paths.cjs");
const content = require('./content.cjs');
const supplemental = path.join(root, "resources");
let nativeIndex;
function nativeFallback(p) {
  if (!p.includes("/native/")) return;
  if (!nativeIndex) {
    nativeIndex = new Map();
    // UUIDs remain stable when the original build moves a native image into a
    // different bundle. Only native files can be shared this way; serialized
    // import packs must stay in their own bundle.
    for (const assetRoot of assetRoots) {
      if (!fs.existsSync(assetRoot)) continue;
      for (const bundle of fs.readdirSync(assetRoot, { withFileTypes: true })) {
        if (!bundle.isDirectory()) continue;
        const dir = path.join(assetRoot, bundle.name, "native");
        if (!fs.existsSync(dir)) continue;
        for (const shard of fs.readdirSync(dir, { withFileTypes: true })) {
          if (!shard.isDirectory()) continue;
          const folder = path.join(dir, shard.name);
          for (const item of fs.readdirSync(folder, { withFileTypes: true }))
            if (item.isFile()) {
              const file = path.join(folder, item.name),
                bare = item.name.replace(/\.([a-f0-9]{5})(?=\.[^.]+$)/, "");
              if (!nativeIndex.has(item.name)) nativeIndex.set(item.name, file);
              if (!nativeIndex.has(bare)) nativeIndex.set(bare, file);
            }
        }
      }
    }
  }
  const name = path.basename(p);
  return (
    nativeIndex.get(name) ||
    nativeIndex.get(name.replace(/\.([a-f0-9]{5})(?=\.[^.]+$)/, ""))
  );
}
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".css": "text/css",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".ttf": "font/ttf",
};
async function serve(req, res, p) {
  if (p.endsWith(".raw")) p = p.slice(0, -4);
  if (p.includes("..") || p.includes("\\") || p.includes("\0")) {
    res.writeHead(400);
    return res.end();
  }
  let file = path.join(supplemental, p);
  if (!webRoot && !fs.existsSync(file)) {
    res.writeHead(404);
    return res.end();
  }
  if (!fs.existsSync(file)) file = p.startsWith("assets/")
    ? path.join(assetRoot, p.slice(7)) : path.join(webRoot, p);
  if (!fs.existsSync(file)) {
    // Android native resources share UUIDs with the original web build. Web import
    // packs are fetched separately because their serialization differs.
    const bare = p.replace(/\.([a-f0-9]{5})(?=\.[^.]+$)/, "");
    if (p.startsWith("assets/") && (p.includes("/native/") || p.includes("/import/"))) {
      for (const base of assetRoots) {
        const candidate = path.join(base, bare.slice(7));
        if (fs.existsSync(candidate)) {
          file = candidate;
          break;
        }
      }
    }
  }
  if (!fs.existsSync(file)) file = nativeFallback(p) || file;
  if (!fs.existsSync(file)) {
    res.writeHead(404);
    return res.end("Missing original asset: " + p);
  }
  if (fs.statSync(file).isDirectory()) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, {
    "Content-Type": mime[path.extname(file)] || "application/octet-stream",
    "Cache-Control": process.env.BZ_PUBLIC === "1" ? "public, max-age=86400" : "no-cache",
  });
  if (p === content.publicPath('install'))
    return res.end(
      fs.readFileSync(file, "utf8") + "\nwindow.LocalGame.install();",
    );
  if (p === content.publicPath('installMain'))
    return res.end(
      fs.readFileSync(file, "utf8") + "\nwindow.LocalGame.installMain();",
    );
  if ([".png", ".jpg", ".jpeg"].includes(path.extname(file))) {
    const bytes = fs.readFileSync(file);
    // Original native loader restores the PNG signature, zeroed in the APK/cache.
    if (
      bytes.length > 16 &&
      bytes.subarray(0, 8).every((v) => v === 0) &&
      bytes.toString("ascii", 12, 16) === "IHDR"
    ) {
      Buffer.from("89504e470d0a1a0a", "hex").copy(bytes);
      if (bytes.subarray(-12).every(v => v === 0))
        Buffer.from("0000000049454e44ae426082", "hex").copy(bytes, bytes.length - 12);
    }
    if (
      [".jpg", ".jpeg"].includes(path.extname(file)) &&
      bytes.length > 4 &&
      bytes.subarray(0, 3).every((v) => v === 0)
    ) {
      Buffer.from("ffd8ff", "hex").copy(bytes);
      if (bytes.subarray(-2).every((v) => v === 0))
        Buffer.from("ffd9", "hex").copy(bytes, bytes.length - 2);
    }
    return res.end(bytes);
  }
  fs.createReadStream(file).pipe(res);
}
module.exports = { serve };
