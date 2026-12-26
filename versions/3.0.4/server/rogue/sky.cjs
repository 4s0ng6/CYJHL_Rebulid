// The weekly rogue_buff is independent of the player's per-floor rogue_floorbuff.
const fs = require('node:fs');
const path = require('node:path');
const {tables:B} = require('../config/battle-config.json');
const {season} = require('../exploration/config.cjs');
const text = require('../config/skills-extra.json').text;
const rows = Object.values(B.rogue_buff).filter(row => row.season === season).sort((a,b) => a.order-b.order);
// A run stores the ID it started with. Only map a pinned setting to the
// current season when the original ordering, wording and full effect match.
const available = new Set(rows.map(row => row.id));
const previous = new Map();
for (const row of Object.values(B.rogue_buff)) {
  if (row.season !== 11 && row.season !== 12) continue;
  const match = rows.find(next => ['order','type','effect','content','des'].every(key => next[key] === row[key]));
  if (match) previous.set(row.id, match.id);
}
const numbers = line => line.split(',').map(Number);
const effects = new Map(rows.map(row => {
  const [kind, ids] = row.type.split('|');
  const programs = row.effect.split('|').map(numbers);
  const [op,value] = programs[0];
  return [row.id, {kind:Number(kind), targets:ids ? numbers(ids) : [], op, value,
    weights:new Map(programs.map(([,amount,type])=>[type,amount])),
    floors:new Map(row.content.split('|').map(numbers))}];
}));

// null follows the weekly schedule, 0 explicitly disables it. A saved run always
// keeps its original numeric ID, including zero for runs predating this setting.
const file = path.join(require('../paths.cjs').dataDir, 'rogue-sky.json');
let cached;
const valid = id => id === null || id === 0 || available.has(id);
function settings() {
  if (cached) return cached;
  const saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : {version:1,revision:0,id:null};
  if (previous.has(saved?.id)) saved.id = previous.get(saved.id);
  if (saved?.version!==1 || !valid(saved.id) || !Number.isSafeInteger(saved.revision) || saved.revision<0 ||
      Object.keys(saved).some(k=>!['version','revision','id'].includes(k)))
    throw Error('无量天象设置无效，已保留原文件');
  return cached=saved;
}
function current(now=Date.now()) {
  const {id} = settings();
  if (id!==null) return id;
  const {week} = require('./honor.cjs').calendar(now);
  return rows[week % rows.length].id;
}
function editor() {
  const {id,revision} = settings();
  return {id,revision,season,active:current(),options:rows.map(row=>({
    id:row.id,order:row.order,name:text[row.des].replace(/^本周天象：/,'')
      .replace('【海底一万里】及以上难度','【海底一万里】至【海底三万里】难度'),
  }))};
}
function configure(input) {
  const old = settings();
  if (!valid(input?.id) || !Number.isSafeInteger(input.revision) || input.revision<0 ||
      Object.keys(input).some(k=>!['revision','id'].includes(k))) throw Error('无量天象设置无效');
  if (old.revision!==input.revision)
    throw Object.assign(Error('天象设置已更新，请重新读取后再保存'),{code:'STALE_SKY'});
  if (old.id!==input.id) {
    const next={version:1,revision:old.revision+1,id:input.id};
    if (!Number.isSafeInteger(next.revision)) throw Error('天象修订号无效');
    fs.mkdirSync(path.dirname(file),{recursive:true});
    require('../backup-files.cjs').write(file,next);
    cached=next;
  }
  return editor();
}

const findEffect=id=>effects.get(previous.get(id) ?? id);
function treasure(id) {
  const effect=findEffect(id);
  return effect?.op===1 ? effect.value : 0;
}
function bookWeight(id,book,base) {
  const effect=findEffect(id);
  return base>0 && effect?.op===1002 ? base+(effect.weights.get(book.type)||0) : base;
}
function specialBook(run,book,floor) {
  const effect=findEffect(run.rgTXId);
  return effect?.op===1003 && effect.value===book.id && effect.targets.includes(run.levelId)
    ? effect.floors.get(floor) || 0 : 0;
}
function bonus(run,kind,target) {
  const effect=findEffect(run.rgTXId);
  return effect?.op===1001 && effect.kind===kind && effect.targets.includes(target) ? effect.value : 0;
}
function suitBonus(run,suit,members) {
  const amount=bonus(run,4,suit.id);
  if (!amount || !members.length) return 0;
  // Winning with the complete set purifies its pieces before the score is
  // computed. Only count a replacement if the player acquired its source.
  const {treasure,acquiredTreasures}=run.role;
  return members.every(item=>treasure[item.id]>0 || (acquiredTreasures?.includes(item.id) &&
    item.buff.split('|').map(numbers).some(([op,,,next])=>op===11 && treasure[next]>0))) ? amount : 0;
}
function winRate(run,win) {
  const effect=findEffect(run.rgTXId);
  return win && effect?.op===1000 && effect.targets.includes(run.placeId) ? effect.value : 1;
}
module.exports={current,editor,configure,treasure,bookWeight,specialBook,bonus,suitBonus,winRate};
