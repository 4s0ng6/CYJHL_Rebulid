const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { write } = require('./backup-files.cjs');
const { readPackage, MAX_PACKAGE_BYTES } = require('./module-zip.cjs');
const { validateContent, validateActive } = require('./external-content.cjs');

const directory = path.resolve(process.env.BZ_DATA_DIR || path.join(require('./paths.cjs').root, 'data'));
const file = path.join(directory, 'external-modules.json');
const maxPackages = 64;
const maxTotalBytes = 4 * 1024 * 1024;
const maxStateBytes = Math.ceil(maxTotalBytes * 4 / 3) + maxPackages * 256;
let state;

function failure(message, status = 400) {
  return Object.assign(new Error(message), {status});
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function hasFields(object, allowed, required = allowed) {
  return object !== null && typeof object === 'object' && !Array.isArray(object) &&
    Object.keys(object).every(key => allowed.includes(key)) && required.every(key => Object.hasOwn(object, key));
}

function plainText(value, limit) {
  return typeof value === 'string' && value.length <= limit && value.trim() === value &&
    !/[\u0000-\u001f\u007f-\u009f]/u.test(value);
}

function manifestFields(data) {
  const required = ['id', 'version', 'apiVersion', 'name', 'contentSha256'];
  if (!hasFields(data, [...required, 'description'], required) || data.apiVersion !== 1 ||
      !plainText(data.id, 64) || !/^ext\.[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/.test(data.id) ||
      !plainText(data.version, 29) || !/^(0|[1-9]\d{0,8})(\.(0|[1-9]\d{0,8})){2}$/.test(data.version) ||
      !plainText(data.name, 80) || !data.name || !plainText(data.description ?? '', 500) ||
      (Object.hasOwn(data, 'description') && typeof data.description !== 'string') ||
      typeof data.contentSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(data.contentSha256))
    throw failure('module.json 模块标识、名称、版本、接口版本或内容摘要无效');
  return data;
}

function json(bytes, name) {
  try { return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes)); }
  catch { throw failure(name + ' 需要有效的 UTF-8 JSON'); }
}

function deepFreeze(value) {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

function decode(archive, expectedSha256, installed = false) {
  const files = readPackage(archive);
  const digest = sha256(archive);
  if (expectedSha256 !== undefined && expectedSha256 !== digest) throw failure('模块 ZIP SHA-256 不符');
  const metadata = manifestFields(json(files['module.json'], 'module.json'));
  if (sha256(files['content.json']) !== metadata.contentSha256) throw failure('content.json SHA-256 不符');
  const {id, name, version, apiVersion, description = ''} = metadata;
  const declaration = json(files['content.json'], 'content.json');
  const retired = hasFields(declaration, ['equipmentRecipes']) && Array.isArray(declaration.equipmentRecipes);
  if (retired && !installed) throw failure('铁匠工坊已移除，此配方包无法安装');
  let runtime = null;
  if (!retired) {
    try {
      const content = deepFreeze(validateContent(declaration, id));
      runtime = Object.freeze({id, name, version, sha256: digest, content});
    }
    catch (error) { throw failure(error.message); }
  }
  return {
    meta: Object.freeze({id, name, version, apiVersion, description, sha256: digest, ...(retired ? {retired:true} : {})}),
    runtime,
    archive: archive.toString('base64'), bytes: archive.length,
  };
}

function snapshot(revision, entries, previous) {
  const ordered = [...entries.values()].sort((a, b) => a.meta.id < b.meta.id ? -1 : 1);
  const total = ordered.reduce((sum, entry) => sum + entry.bytes, 0);
  if (ordered.length > maxPackages || total > maxTotalBytes) throw failure('最多安装 64 个包，ZIP 总量上限 4 MiB', 413);
  let active = ordered.filter(entry => entry.enabled).map(entry => entry.runtime);
  if (previous && active.length === previous.length && active.every((entry, i) => entry === previous[i])) {
    active = previous;
  } else {
    try { validateActive(active); }
    catch (error) { throw failure(error.message, 409); }
    Object.freeze(active);
  }
  const list = Object.freeze(ordered.map(entry => Object.freeze({...entry.meta, enabled: entry.enabled})));
  return {revision, entries, active, list};
}

function get() {
  if (state) return state;
  let size;
  try { size = fs.statSync(file).size; }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return state = snapshot(0, new Map());
  }
  try {
    if (size > maxStateBytes) throw Error('文件超出容量限制');
    const data = json(fs.readFileSync(file), 'external-modules.json');
    if (!hasFields(data, ['format', 'revision', 'packages']) || data.format !== 1 ||
        !Number.isSafeInteger(data.revision) || data.revision < 0 ||
        !Array.isArray(data.packages) || data.packages.length > maxPackages) throw Error('数据格式不符');
    const entries = new Map();
    for (const row of data.packages) {
      if (!hasFields(row, ['enabled', 'sha256', 'archive']) || typeof row.enabled !== 'boolean' ||
          typeof row.sha256 !== 'string' || typeof row.archive !== 'string' ||
          row.archive.length > Math.ceil(MAX_PACKAGE_BYTES / 3) * 4) throw Error('安装记录无效');
      const pkg = decode(Buffer.from(row.archive, 'base64'), row.sha256, true);
      if (pkg.archive !== row.archive || entries.has(pkg.meta.id)) throw Error('安装记录损坏或模块重复');
      entries.set(pkg.meta.id, {...pkg, enabled: row.enabled && !pkg.meta.retired});
    }
    return state = snapshot(data.revision, entries);
  } catch (error) {
    throw failure('外来模块数据无法读取，已保留原文件。' + error.message, 500);
  }
}

function current(expectedRevision) {
  const data = get();
  if (expectedRevision !== undefined && expectedRevision !== data.revision)
    throw failure('模块清单已更改，请刷新后重试', 409);
  return data;
}

function commit(data, entries) {
  if (data.revision >= Number.MAX_SAFE_INTEGER) throw failure('模块清单修订号超出范围', 409);
  const next = snapshot(data.revision + 1, entries, data.active);
  const packages = [...entries.values()].map(entry => ({
    enabled: entry.enabled, sha256: entry.meta.sha256, archive: entry.archive,
  }));
  fs.mkdirSync(directory, {recursive: true});
  write(file, {format: 1, revision: next.revision, packages});
  state = next;
  return state.list;
}

function install(bytes, expectedSha256, expectedRevision) {
  const data = current(expectedRevision);
  const pkg = decode(bytes, expectedSha256);
  const previous = data.entries.get(pkg.meta.id);
  if (previous) {
    if (previous.meta.sha256 === pkg.meta.sha256) return data.list;
    throw failure('标识已安装，替换前请先禁用并删除旧包', 409);
  }
  const entries = new Map(data.entries);
  entries.set(pkg.meta.id, {...pkg, enabled: false});
  return commit(data, entries);
}

function setEnabled(id, enabled, expectedRevision) {
  if (typeof enabled !== 'boolean') throw failure('模块开关必须为布尔值');
  const data = current(expectedRevision);
  const pkg = data.entries.get(id);
  if (!pkg) throw failure('未找到外来模块', 404);
  if (enabled && pkg.meta.retired) throw failure('铁匠工坊已移除，此配方包无法启用', 409);
  if (pkg.enabled === enabled) return data.list;
  const entries = new Map(data.entries);
  entries.set(id, {...pkg, enabled});
  return commit(data, entries);
}

function remove(id, expectedRevision) {
  const data = current(expectedRevision);
  const pkg = data.entries.get(id);
  if (!pkg) throw failure('未找到外来模块', 404);
  if (pkg.enabled) throw failure('删除前请先禁用模块', 409);
  const entries = new Map(data.entries);
  entries.delete(id);
  return commit(data, entries);
}

module.exports = {
  MAX_PACKAGE_BYTES, inspect: (bytes, expectedSha256) => decode(bytes, expectedSha256).meta,
  list: () => get().list, active: () => get().active,
  revision: () => get().revision, install, setEnabled, remove,
};
