const { crc32, gzipSync, inflateRawSync } = require('node:zlib');

const MAX_PACKAGE_BYTES = 256 * 1024;
const limits = new Map([['module.json', 4096], ['content.json', 128 * 1024]]);

function invalid(message) {
  throw Object.assign(new Error('模块 ZIP 无效：' + message), {status: 400});
}

function checksum(bytes) {
  if (crc32) return crc32(bytes);
  // Node 22.0/22.1 expose the same CRC in the trailer of a stored gzip stream.
  const gzip = gzipSync(bytes, {level: 0});
  return gzip.readUInt32LE(gzip.length - 8);
}

function checkExtra(bytes, start, end) {
  while (start < end) {
    if (start + 4 > end) invalid('扩展头不完整');
    if (bytes.readUInt16LE(start) === 1) invalid('不支持 ZIP64');
    start += 4 + bytes.readUInt16LE(start + 2);
  }
  if (start !== end) invalid('扩展头长度不符');
}

function endOffset(bytes) {
  // A ZIP comment may itself contain the signature, so check its declared end.
  const first = Math.max(0, bytes.length - 22 - 65535);
  for (let offset = bytes.length - 22; offset >= first; offset--) {
    if (bytes.readUInt32LE(offset) === 0x06054b50 &&
        offset + 22 + bytes.readUInt16LE(offset + 20) === bytes.length) return offset;
  }
  invalid('缺少中央目录结束记录');
}

function directory(bytes) {
  const end = endOffset(bytes);
  const start = bytes.readUInt32LE(end + 16);
  if (bytes.readUInt32LE(end + 4) !== 0 || bytes.readUInt16LE(end + 8) !== limits.size ||
      bytes.readUInt16LE(end + 10) !== limits.size || start + bytes.readUInt32LE(end + 12) !== end)
    invalid('根目录须包含 module.json 和 content.json 两个文件');
  const entries = new Map();
  let position = start;
  while (position < end) {
    if (position + 46 > end || bytes.readUInt32LE(position) !== 0x02014b50) invalid('中央目录损坏');
    const flags = bytes.readUInt16LE(position + 8);
    const method = bytes.readUInt16LE(position + 10);
    const nameStart = position + 46;
    const nameEnd = nameStart + bytes.readUInt16LE(position + 28);
    const extraEnd = nameEnd + bytes.readUInt16LE(position + 30);
    const next = extraEnd + bytes.readUInt16LE(position + 32);
    if (next > end) invalid('中央目录长度不符');
    const name = bytes.toString('latin1', nameStart, nameEnd);
    if (!limits.has(name) || entries.has(name)) invalid('文件名不符或重复');
    const attributes = bytes.readUInt32LE(position + 38);
    const type = attributes >>> 28;
    if ((type !== 0 && type !== 8) || (attributes & 0x418) || bytes.readUInt16LE(position + 34) !== 0)
      invalid('只接受单卷普通文件');
    const allowedFlags = method === 8 ? 0x080e : 0x0808;
    if ((method !== 0 && method !== 8) || (flags & ~allowedFlags)) invalid('仅支持未加密的 store 或 deflate');
    const size = bytes.readUInt32LE(position + 24);
    if (!size || size > limits.get(name)) invalid(name + ' 解压大小超出范围');
    checkExtra(bytes, nameEnd, extraEnd);
    entries.set(name, {
      name, size, flags, method, crc: bytes.readUInt32LE(position + 16),
      compressed: bytes.readUInt32LE(position + 20), offset: bytes.readUInt32LE(position + 42),
    });
    position = next;
  }
  if (entries.size !== limits.size) invalid('文件数量不符');
  const ordered = [...entries.values()].sort((a, b) => a.offset - b.offset);
  if (ordered[0].offset !== 0) invalid('存在未登记的前缀');
  return {ordered, start};
}

function decodeEntry(bytes, entry, next) {
  const {offset, name, flags, method, crc, compressed, size} = entry;
  if (offset + 30 > next || next > bytes.length || bytes.readUInt32LE(offset) !== 0x04034b50)
    invalid('文件记录次序或边界不符');
  const nameStart = offset + 30;
  const nameEnd = nameStart + bytes.readUInt16LE(offset + 26);
  const payload = nameEnd + bytes.readUInt16LE(offset + 28);
  const end = payload + compressed;
  if (end > next || bytes.toString('latin1', nameStart, nameEnd) !== name ||
      bytes.readUInt16LE(offset + 6) !== flags || bytes.readUInt16LE(offset + 8) !== method)
    invalid('本地文件头与中央目录不符');
  checkExtra(bytes, nameEnd, payload);
  const descriptor = !!(flags & 8);
  for (const [field, expected] of [[14, crc], [18, compressed], [22, size]]) {
    const value = bytes.readUInt32LE(offset + field);
    if (value !== expected && !(descriptor && value === 0)) invalid('本地校验值或大小不符');
  }
  if (descriptor) {
    const signed = next - end === 16 && bytes.readUInt32LE(end) === 0x08074b50;
    const at = signed ? end + 4 : end;
    if (at + 12 !== next || bytes.readUInt32LE(at) !== crc ||
        bytes.readUInt32LE(at + 4) !== compressed || bytes.readUInt32LE(at + 8) !== size)
      invalid('数据描述符不符');
  } else if (end !== next) invalid('存在未登记的文件或尾部数据');

  const raw = bytes.subarray(payload, end);
  let decoded = raw;
  if (method === 8) {
    let inflated;
    try { inflated = inflateRawSync(raw, {info: true, maxOutputLength: size}); }
    catch { invalid(name + ' 解压失败'); }
    if (inflated.engine.bytesWritten !== compressed) invalid(name + ' 压缩流长度不符');
    decoded = inflated.buffer;
  }
  if (decoded.length !== size || checksum(decoded) !== crc) invalid(name + ' 大小或 CRC32 不符');
  return decoded;
}

function readPackage(bytes) {
  if (!Buffer.isBuffer(bytes)) invalid('需要 ZIP 文件字节');
  if (bytes.length > MAX_PACKAGE_BYTES) throw Object.assign(new Error('模块 ZIP 超过 256 KiB'), {status: 413});
  const {ordered, start} = directory(bytes);
  const files = {};
  for (let i = 0; i < ordered.length; i++) {
    files[ordered[i].name] = decodeEntry(bytes, ordered[i], ordered[i + 1]?.offset ?? start);
  }
  return files;
}

module.exports = { MAX_PACKAGE_BYTES, readPackage };
