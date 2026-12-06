const fs = require('node:fs');
const path = require('node:path');
const files = require('./backup-files.cjs');

// On the deployment filesystem a directory fsync orders renames across files.
// Windows does not support opening a directory as an fsync file descriptor.
function syncDirectory(dir) {
  if (process.platform === 'win32') return;
  const fd = fs.openSync(dir, 'r');
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}

// Each cold replay has an immutable snapshot and a small index entry.
// Listing replays and recovering settlement IDs only read index entries.
module.exports = function openArchive(dir, hotIDs) {
  const folder = path.join(dir, 'cross-pvp-replays');
  const byID = new Map(), byBattle = new Map();
  let highestID = 0;
  function location(id, suffix) {
    if (!Number.isSafeInteger(id) || id <= 0) throw Error('跨服归档录像编号无效');
    return path.join(folder, id + suffix);
  }
  function read(id, suffix) {
    return JSON.parse(fs.readFileSync(location(id, suffix), 'utf8'));
  }
  function validate(info, id) {
    if (info.version !== 1 || info.id !== id || info.kind !== 'cross-ranked' ||
        !['offline','robot','live'].includes(info.source) || !Array.isArray(info.ids) || info.ids.length !== 2 ||
        !Number.isSafeInteger(info.commentCount) || info.commentCount < 0) throw Error('跨服归档录像索引无效');
  }
  function register(summary) {
    byID.set(summary.id, summary);
    if (summary.battleID != null) byBattle.set(summary.battleID, summary);
    highestID = Math.max(highestID, summary.id);
  }
  if (fs.existsSync(folder)) for (const name of fs.readdirSync(folder)) {
    const match = /^([1-9]\d*)\.index\.json$/.exec(name);
    if (!match) continue;
    const id = Number(match[1]);
    // A crash before the hot file's commit leaves an extra copy. The hot row
    // still owns that ID and may receive comments before the next eviction.
    if (hotIDs.has(id)) continue;
    const info = read(id, '.index.json');
    validate(info, id);
    register(info);
  }
  function stage(row, summary) {
    validate(summary, row.id);
    if (fs.mkdirSync(folder, {recursive:true})) syncDirectory(dir);
    files.write(location(row.id, '.json'), row);
    files.write(location(row.id, '.index.json'), summary);
    syncDirectory(folder);
  }
  function appended(summary) {
    if (summary.chatSlot == null) return [];
    if (summary.chatSlot !== 0 && summary.chatSlot !== 1) throw Error('跨服归档弹幕版本无效');
    return read(summary.id, '.chat' + summary.chatSlot + '.json');
  }
  function detail(summary) {
    const row = read(summary.id, '.json');
    if (row.id !== summary.id || row.battleID !== summary.battleID ||
        row.ids.some((id, i) => id !== summary.ids[i])) throw Error('跨服归档录像与索引不一致');
    row.comments = row.comments.concat(appended(summary));
    if (row.comments.length !== summary.commentCount) throw Error('跨服归档弹幕与索引不一致');
    return row;
  }
  function comment(summary, item) {
    const additions = appended(summary);
    additions.push(item);
    // The index rename commits both the hot-list count and the new comments.
    // A failed index write leaves the previously committed slot untouched.
    const chatSlot = summary.chatSlot === 0 ? 1 : 0;
    const next = {...summary, chatSlot, commentCount: summary.commentCount + 1};
    files.write(location(summary.id, '.chat' + chatSlot + '.json'), additions);
    syncDirectory(folder);
    files.write(location(summary.id, '.index.json'), next);
    // The rename already committed the comment. A subsequent sync error
    // must not make the caller retry an already visible chat message.
    register(next);
    try { syncDirectory(folder); }
    catch (error) { console.error('跨服归档弹幕目录同步延期', error.message); }
    return next.commentCount;
  }
  return {byID, byBattle, get highestID() { return highestID; }, stage, register, detail, comment};
};
