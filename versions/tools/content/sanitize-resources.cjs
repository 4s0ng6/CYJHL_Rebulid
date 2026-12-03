'use strict';
// Explicit, in-place source maintenance. No signing, save access or release build.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const {resource, logical} = require('./resource-privacy.cjs');
const workspace = path.resolve(__dirname, '../../..');
const sourceRoot = path.join(workspace, 'ori');
const manifestFile = path.join(sourceRoot, 'privacy-manifest.json');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
function resolve(name) {
  logical(name);
  const file = path.join(sourceRoot, name);
  if (!fs.realpathSync(file).startsWith(fs.realpathSync(sourceRoot) + path.sep))
    throw Error('Source path escapes ori/');
  return file;
}
function *candidates(folder) {
  for (const entry of fs.readdirSync(folder, {withFileTypes: true})) {
    if (entry.isSymbolicLink()) throw Error('Linked resource directory is not supported');
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) yield *candidates(file);
    else if (entry.isFile() && /\.(js|json)$/.test(entry.name)) yield file;
  }
}
function plan() {
  const files = {};
  let checked = 0;
  for (const folder of ['assets', 'bootstrap', 'runtime', 'patch', 'apk']) {
    for (const file of candidates(path.join(sourceRoot, folder))) {
      const name = path.relative(sourceRoot, file).split(path.sep).join('/');
      const before = fs.readFileSync(file), result = resource(logical(name), before);
      checked++;
      if (!result.bytes.equals(before)) files[name] = {
        sourceSha256: hash(before), sha256: hash(result.bytes), bytes: result.bytes.length,
        kinds: result.kinds, data: result.bytes.toString('base64'),
      };
    }
  }
  return {schemaVersion: 1, policyVersion: 2, mode: 'source', checked, files};
}
function atomic(file, data) {
  const temporary = file + '.privacy-tmp';
  fs.writeFileSync(temporary, data, {flag: 'wx'});
  try {fs.renameSync(temporary, file);} finally {if (fs.existsSync(temporary)) fs.unlinkSync(temporary);}
}
function apply(input) {
  if (input.schemaVersion !== 1 || input.policyVersion !== 2 || input.mode !== 'source')
    throw Error('Invalid source privacy plan');
  const pending = [];
  for (const [name, record] of Object.entries(input.files)) {
    const file = resolve(name), before = fs.readFileSync(file), bytes = Buffer.from(record.data, 'base64');
    if (hash(bytes) !== record.sha256 || bytes.length !== record.bytes)
      throw Error('Invalid planned bytes: ' + name);
    const current = hash(before);
    if (current === record.sha256) continue; // Resume a reviewed, partially applied plan.
    if (current !== record.sourceSha256 || !resource(logical(name), before).bytes.equals(bytes))
      throw Error('Source changed after review: ' + name);
    pending.push({file, bytes});
  }
  // All files are checked before the first mutation. The manifest allows a safe retry.
  const previous = fs.existsSync(manifestFile) ? read(manifestFile) : {files: {}};
  const records = {...previous.files};
  for (const [name, {data, ...record}] of Object.entries(input.files)) records[name] = record;
  const manifest = {schemaVersion: 1, policyVersion: 2, mode: 'source',
    originalInputsModified: true, status: 'applying', files: records};
  syncProfiles(manifest, false);
  atomic(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
  for (const {file, bytes} of pending) atomic(file, bytes);
  syncProfiles(manifest);
  manifest.status = 'complete';
  atomic(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
  return {written: pending.length, registered: Object.keys(records).length};
}
function syncProfiles(manifest, write = true) {
  const registry = read(path.join(workspace, 'versions/manifest.json'));
  for (const edition of registry.versions) {
    const file = path.join(workspace, 'versions', edition.directory, 'client/content-profile.json');
    const profile = read(file);
    let changed = false;
    for (const entry of Object.values(profile.files)) {
      const record = manifest.files[entry.base + '/' + entry.path];
      if (!record) continue;
      if (![record.sourceSha256, record.sha256].includes(entry.sha256))
        throw Error('Content profile has a different source: ' + edition.version);
      entry.sha256 = record.sha256; entry.bytes = record.bytes; changed = true;
    }
    if (changed && write) atomic(file, JSON.stringify(profile, null, 2) + '\n');
  }
}
function check() {
  const manifest = read(manifestFile);
  if (manifest.schemaVersion !== 1 || manifest.policyVersion !== 2 || manifest.mode !== 'source' ||
      !manifest.originalInputsModified || manifest.status !== 'complete') throw Error('Incomplete source privacy maintenance');
  for (const [name, record] of Object.entries(manifest.files)) {
    const bytes = fs.readFileSync(resolve(name));
    if (hash(bytes) !== record.sha256 || bytes.length !== record.bytes)
      throw Error('Sanitized source checksum mismatch: ' + name);
  }
  return manifest;
}
if (require.main === module) {
  const [action, file] = process.argv.slice(2);
  if (action === 'plan' && file) {
    const report = plan(); fs.writeFileSync(file, JSON.stringify(report));
    console.log(JSON.stringify({checked: report.checked, changes: Object.keys(report.files).length, written: false}));
  } else if (action === 'apply' && file) console.log(JSON.stringify(apply(read(file))));
  else if (action === 'check') console.log(JSON.stringify({passed: true, sourceFiles: Object.keys(check().files).length}));
  else throw Error('Use plan <temporary.json>, apply <reviewed-plan.json>, or check');
}
module.exports = {plan, apply, check};
