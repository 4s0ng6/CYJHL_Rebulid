const crypto = require("crypto");
const { lz } = require("./original.cjs");
const key = Buffer.from("120734aa834dea925ca8d2e1bb6811c3");
const iv = Buffer.from("33daee8409834c00");
function encode(value) {
  const cipher = crypto.createCipheriv("aes-256-cbc", key, iv);
  return Buffer.concat([
    cipher.update(lz.compressToBase64(JSON.stringify(value)), "utf8"),
    cipher.final(),
  ]).toString("hex");
}
function decode(hex) {
  hex = decodeURIComponent(hex);
  if (!/^[a-f0-9]+$/i.test(hex) || hex.length % 32)
    throw Error("Invalid encrypted request");
  const cipher = crypto.createDecipheriv("aes-256-cbc", key, iv);
  const text = Buffer.concat([
    cipher.update(Buffer.from(hex, "hex")),
    cipher.final(),
  ]).toString("utf8");
  const json = lz.decompressFromBase64(text);
  if (!json) throw Error("Invalid compressed request");
  return JSON.parse(json);
}
module.exports = { encode, decode };
