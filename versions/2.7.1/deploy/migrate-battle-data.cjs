'use strict';
// Run against a stopped instance's full data directory, or its complete backup.
// Only publish the new directory after verifying the copy and the migrated state.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const assert = require('node:assert/strict');
const {isDeepStrictEqual} = require('node:util');
const createStorage = require('../server/role-storage.cjs');
const files = require('../server/backup-files.cjs');
const {validateStored} = require('../server/solo-state.cjs');
const {VERSION} = require('../client/rules/shengyuan-artifacts.js');
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
function read(file) {
  const source = fs.readFileSync(file, 'utf8');
  try { return JSON.parse(source); }
  catch { throw Error(path.basename(file) + ' 不是完整的 JSON，保留源存档'); }
}

function digestTree(root) {
  const hash = createHash('sha256'), buffer = Buffer.alloc(1024 * 1024);
  function walk(relative) {
    const dir = path.join(root, relative);
    for (const name of fs.readdirSync(dir).sort()) {
      const entry = path.join(relative, name), file = path.join(root, entry), stat = fs.lstatSync(file);
      if (stat.isDirectory()) {
        hash.update(JSON.stringify(['dir',entry]));
        walk(entry);
      } else if (stat.isFile()) {
        hash.update(JSON.stringify(['file',entry,stat.size]));
        const fd = fs.openSync(file, 'r');
        try {
          let length;
          while ((length = fs.readSync(fd, buffer, 0, buffer.length, null))) hash.update(buffer.subarray(0, length));
        } finally { fs.closeSync(fd); }
      } else throw Error('数据目录含链接或特殊文件，请核对备份');
    }
  }
  walk('');
  return hash.digest('hex');
}

function obsolete(version) {
  if (version === VERSION) return false;
  if (version === undefined) return true; // Recognized legacy recording, before tags.
  const previous = /^shengyuan-artifacts-v([1-9]\d*)$/.exec(version);
  const current = /^shengyuan-artifacts-v([1-9]\d*)$/.exec(VERSION);
  if (previous && current && Number(previous[1]) < Number(current[1])) return true;
  throw Error('发现未知战斗计算标记，保留源目录并中止迁移');
}

function validateRoles(roles) {
  assert(object(roles), '角色存档或事务结构无效');
  for (const [id, role] of Object.entries(roles)) {
    assert(/^[1-9]\d*$/.test(id) && String(role?.roleID) === id && Array.isArray(role.baseValueAy), '角色存档身份无效');
  }
}

function checkAccountLinks(accounts, roles) {
  assert(object(accounts.users) && accounts.admin?.account === 'admin', '缺少账号库');
  for (const [name, user] of Object.entries(accounts.users)) {
    assert(user.account === name, '账号记录身份无效');
    for (const [server, id] of Object.entries(user.roles || {1:user.roleID})) {
      assert(roles[id]?.baseValueAy[0] === name && String(roles[id].serverID || 1) === server, '账号与区服角色映射无效');
    }
  }
  for (const role of Object.values(roles)) {
    const user = accounts.users[role.baseValueAy[0]];
    assert(user && Number((user.roles || {1:user.roleID})[role.serverID || 1]) === Number(role.roleID), '角色缺少账号映射');
  }
}

function cleanCopy(dir) {
  const filename = name => path.join(dir, name);
  // import-pending.json, when present, is the committed replacement for both
  // accounts and the checkpoint. Recover it through the same path as startup.
  if (fs.existsSync(filename('import-pending.json'))) {
    const pending = read(filename('import-pending.json'));
    validateRoles(pending.roles?.roles);
    checkAccountLinks(pending.accounts, pending.roles.roles);
    files.recover(dir);
  }
  const journal = filename('role-journal');
  const checkpoint = read(filename('roles.json'));
  validateRoles(checkpoint.roles);
  if (fs.existsSync(journal)) {
    for (const name of fs.readdirSync(journal).filter(name => /^\d{16}\.json$/.test(name))) {
      if (Number(name.slice(0, -5)) > (checkpoint.roleJournalSequence || 0)) validateRoles(read(path.join(journal, name)).roles);
    }
  }
  const storage = createStorage(dir, () => { throw Error('缺少角色检查点'); });
  const db = storage.load(), accounts = read(filename('accounts.json'));
  checkAccountLinks(accounts, db.roles);
  const report = {accounts:Object.keys(accounts.users).length, roles:Object.keys(db.roles).length,
    removedReplays:0, abandonedSoloBattles:0, removedReplayOutboxes:0, clearedTournamentReplayLinks:0};

  for (const role of Object.values(db.roles)) {
    const solo = validateStored(role);
    if (solo?.status === 'active' && obsolete(solo.input.calculationVersion)) {
      delete role.soloBattle;
      report.abandonedSoloBattles++;
    }
    const pending = role.crossPvpPending;
    if (pending !== undefined) {
      assert(pending?.version === 1 && typeof pending.battleID === 'string' && pending.battleID &&
        pending.scope?.battleID === pending.battleID && pending.scope.kind === 'cross-ranked' &&
        Number(pending.data?.AttckData?.roleID) === Number(role.roleID) &&
        object(pending.data?.EnemyData) && Array.isArray(pending.actions), '待存录像数据无效');
      if (obsolete(pending.data.localArtifactRules)) {
        delete role.crossPvpPending; // The rating transaction has already committed.
        report.removedReplayOutboxes++;
      }
    }
  }

  const recordsFile = filename('pvp-records.json'), removed = new Set();
  if (fs.existsSync(recordsFile)) {
    const records = read(recordsFile);
    assert(Array.isArray(records), '比武录像列表无效');
    const ids = new Set();
    const retained = records.filter(row => {
      assert(Number.isSafeInteger(row?.id) && row.id > 0 && !ids.has(row.id) &&
        object(row.data?.AttckData) && object(row.data?.EnemyData) && Array.isArray(row.actions), '比武录像身份或格式无效');
      ids.add(row.id);
      if (!obsolete(row.data.localArtifactRules)) return true;
      removed.add(row.id);
      return false;
    });
    report.removedReplays = removed.size;
    if (removed.size) {
      files.write(recordsFile, retained);
      assert(isDeepStrictEqual(read(recordsFile), retained), '清理后的录像回读不一致');
    }
  }
  const tournamentFile = filename('tournament.json');
  if (removed.size && fs.existsSync(tournamentFile)) {
    const tournament = read(tournamentFile);
    assert(Array.isArray(tournament.matches), '大会赛程无效');
    for (const match of tournament.matches) if (removed.has(match.recordID)) {
      match.recordID = 0;
      report.clearedTournamentReplayLinks++;
    }
    if (report.clearedTournamentReplayLinks) {
      files.write(tournamentFile, tournament);
      assert(isDeepStrictEqual(read(tournamentFile), tournament), '大会赛程回读不一致');
    }
  }
  if (report.abandonedSoloBattles || report.removedReplayOutboxes) {
    const expected = storage.checkpointData(db);
    storage.checkpoint(db);
    assert(isDeepStrictEqual(storage.load(), expected), '清理后的角色存档与 WAL 回读不一致');
  }
  return report;
}

function migrate(source, destination) {
  const original = fs.realpathSync(source);
  const parent = fs.realpathSync(path.dirname(path.resolve(destination)));
  const target = path.join(parent, path.basename(path.resolve(destination)));
  const relative = path.relative(original, target);
  if (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep)) throw Error('目标必须位于源目录之外');
  if (fs.existsSync(target)) throw Error('目标目录已存在，请为副本选择新的路径');
  const before = digestTree(original);
  const staging = fs.mkdtempSync(path.join(parent, '.battle-migration-'));
  try {
    fs.cpSync(original, staging, {recursive:true, verbatimSymlinks:true});
    fs.chmodSync(staging, 0o700);
    assert.equal(digestTree(staging), before, '存档复制校验失败');
    const result = cleanCopy(staging);
    assert.equal(digestTree(original), before, '迁移期间源数据已变化，请停服后重试');
    fs.renameSync(staging, target);
    return {targetVersion:require('../package.json').version, calculationVersion:VERSION, ...result, sourceSha256:before};
  } finally {
    if (fs.existsSync(staging) && path.dirname(staging) === parent && path.basename(staging).startsWith('.battle-migration-')) {
      fs.rmSync(staging, {recursive:true, force:true});
    }
  }
}

if (require.main === module) {
  process.umask(0o077);
  if (process.argv.length !== 4) throw Error('用法：node deploy/migrate-battle-data.cjs <已停写的完整数据目录> <新数据目录>');
  console.log(JSON.stringify(migrate(process.argv[2], process.argv[3])));
}
module.exports = {migrate};
