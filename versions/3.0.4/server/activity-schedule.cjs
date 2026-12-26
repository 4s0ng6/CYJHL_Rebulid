const fs = require('node:fs');
const path = require('node:path');
const files = require('./backup-files.cjs');
const {active} = require('./config/battle-config.json').tables;

const DAY = 86400000;
const skillSkinShop = 72;
const periodEnd = start => start + 90 * DAY - 1;
// These original switches control account policy, maintenance or the original inn calendar.
const internal = new Set([18, 38, 41, 45, 47, 48, 88]);
const longTermEnd = active[5].endtime[0];
// The native availability gates run to 2099 for these explicitly time-limited
// offer types; individual eligibility still has its own timer.
const limitedOffers = new Set([11,35]);
const timed = Object.values(active).filter(row => !internal.has(row.id) &&
  row.begintime.length === 1 && row.endtime.length === 1 &&
  (row.endtime[0] !== longTermEnd || limitedOffers.has(row.id)));
const storeShelf = {id:10001,name:'商城限时货架'};
timed.push(storeShelf);
const ids = new Set(timed.map(row => row.id));
const {dataDir: directory} = require('./paths.cjs');
const file = path.join(directory, 'activity-schedule.json');
let current;

function valid(entry) {
  return entry && typeof entry.enabled === 'boolean' &&
    Number.isSafeInteger(entry.start) && entry.start > 0 &&
    Number.isSafeInteger(entry.end) && entry.end >= entry.start && entry.end < 8640000000000000;
}
function nextRevision(previous) {
  if (previous.revision===Number.MAX_SAFE_INTEGER) throw Error('活动排期版本号已达上限，原文件已保留');
  return previous.revision+1;
}
function get(now) {
  if (current) return current;
  let saved;
  try { saved = JSON.parse(fs.readFileSync(file,'utf8')); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const start = now ?? Date.now();
    saved = {version:2, revision:0, start, overrides:{}};
    fs.mkdirSync(directory,{recursive:true});
    files.write(file,saved);
  }
  if (![1,2].includes(saved?.version) || !Number.isSafeInteger(saved.revision) || saved.revision < 0 ||
      !Number.isSafeInteger(saved.start) || saved.start <= 0 || !saved.overrides ||
      typeof saved.overrides !== 'object' || Array.isArray(saved.overrides) ||
      !Object.entries(saved.overrides).every(([key, entry]) => ids.has(Number(key)) && String(Number(key)) === key && valid(entry)))
    throw Error('限时活动排期格式无效，原文件已保留');
  if (saved.version === 1) {
    // Close previous campaigns once. Keep custom dates for the next admin edit.
    const overrides = Object.fromEntries(Object.entries(saved.overrides).map(
      ([id, entry]) => [id, {...entry, enabled:false}]));
    const start = now ?? Date.now();
    overrides[skillSkinShop] = {enabled:true,start,end:periodEnd(start)};
    saved = {...saved,version:2,revision:nextRevision(saved),overrides};
    files.write(file,saved);
  }
  return current = saved;
}
function windowFor(id,now) {
  const row = Number(id) === storeShelf.id ? storeShelf : active[id];
  if (!row || internal.has(row.id) || (!ids.has(row.id) && (!row.begintime.length || !row.endtime.length))) return null;
  const config = ids.has(row.id) ? get(now) : null;
  const entry = config ? config.overrides[id] || {enabled:row.id===skillSkinShop,start:config.start,end:periodEnd(config.start)}
    : {enabled:true,start:row.begintime[0],end:row.endtime[0]};
  now ??= Date.now();
  return {...entry, open:entry.enabled && now >= entry.start && now <= entry.end};
}
function editor(now) {
  const {revision} = get(now);
  now ??= Date.now();
  return {revision, entries:timed.map(row => ({id:row.id,name:row.name,...windowFor(row.id,now)}))};
}
// A campaign can have a final exchange-only period. Keep the original
// offset from the end, as for 月宫拾阶, even when the calendar is moved.
function playWindow(id,now=Date.now()){
  const w=windowFor(id,now),row=active[id];
  const grace=row.activeendtime.length?row.endtime[0]-row.activeendtime[0]:0;
  const playEnd=w.end-(grace>0&&w.end-w.start>=grace?grace:0);
  return {...w,playEnd,playing:w.open&&now<=playEnd};
}
function weatherWindow(now) {
  try {
    const revision=get(now).revision, {enabled,start,end}=windowFor(26,now);
    return {revision,enabled,start,end};
  } catch { return null; }
}
function configure(data) {
  const previous = get();
  if (data?.revision !== previous.revision) throw Object.assign(Error('活动排期已更新，请重新读取'),{status:409});
  if (!Array.isArray(data.changes) || !data.changes.length) throw Error('请选择要调整的限时活动');
  const overrides = {...previous.overrides}, seen = new Set();
  for (const entry of data.changes) {
    if (!ids.has(entry?.id) || seen.has(entry.id) || !valid(entry)) throw Error('限时活动编号、开关或起止时间无效');
    seen.add(entry.id);
    overrides[entry.id] = {enabled:entry.enabled,start:entry.start,end:entry.end};
  }
  const next = {...previous,revision:nextRevision(previous),overrides};
  files.write(file,next);
  current = next;
  return editor();
}
module.exports = {windowFor,playWindow,editor,configure,weatherWindow};
