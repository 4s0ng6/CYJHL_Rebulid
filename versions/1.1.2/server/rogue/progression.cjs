const { tables,properties } = require("../config/battle-config.json");
const nodes = properties.rogueTalentMap2;
// RogueTalentUI checks unlock[0] for the whole floor. The flattened map
// only carries that value on the first node.
const unlocked = node => (tables.rogue_talent[node.floor].unlock[0] || 0) <= season;
const {season} = require('../exploration/config.cjs');
function gains(data = {}) {
  const result = {
    startBookNum: 0,
    secretNum: 0,
    storeRefreshNum: 0,
    freeRefreshNum: 0,
    initialLoot: 0,
  };
  for (const [id, level] of Object.entries(data)) {
    const [type, amount] = properties.rogueTalentMap[id] || [];
    const key = {
      7: "storeRefreshNum",
      8: "freeRefreshNum",
      10: "secretNum",
      11: "startBookNum",
      12: "initialLoot",
    }[type];
    if (key) result[key] += level * (Number(amount) || 1);
  }
  return result;
}
const BOOK = 9630;
const RESET_PRICE = require('../config/constants.json')[540];
const inventory = require('../gameplay-inventory.cjs');
const {amount} = require('../fixed-gift-transaction.cjs');
const {integer} = require('../consumable-quantity.cjs');
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const natural = value => Number.isSafeInteger(value) && value >= 0;
const fail = message => ({eRet:0, localUnsupported:true, message});

// The native page calls the book balance "points". Old saves can also have
// unspent points from the former reset handler. Do not convert them on read.
function account(role) {
  const talent = role.rogueTalent === undefined ? {data:{}} : role.rogueTalent;
  if (!record(talent) || !record(talent.data)) return null;
  const books = amount(role,BOOK), credit = talent.points === undefined ? 0 : talent.points;
  if (!natural(books) || !natural(credit) || !natural(books+credit)) return null;
  const complete = new Set([0]);
  let spent = 0;
  for (const [id,level] of Object.entries(talent.data)) {
    const node = nodes[id];
    if (!node || String(node.id)!==id || !natural(level) || level>node.maxlv || !unlocked(node))
      return null;
    spent += node.price*level;
    if (level===node.maxlv) complete.add(node.floor);
  }
  if (!natural(spent)) return null;
  const eligible = node => node && unlocked(node) && complete.has(node.floor-1) &&
    (talent.data[node.id]||0)<node.maxlv;
  return {data:talent.data,books,credit,spent,points:books+credit,eligible};
}
function canUpgrade(role) {
  const a = account(role);
  return !!a && Object.values(nodes).some(n=>a.eligible(n) && n.price<=a.points);
}
function rpc(method, p) {
  if (!['rgGetTalentData','rgTalentUpLv','rgTalentResetting'].includes(method)) return null;
  const store = require('../store.cjs'), role = store.get(), a = account(role);
  if (!a) return fail('天赋或天赋书记录异常，已保留原数据');
  const key = r => store.roleID()+'-'+r.revision;
  const current = (r,view) => ({
    eRet:1,rgSeason:season,isInMap:!!r.rogueRun,points:view.points,data:view.data,
    isTalentUpLv:canUpgrade(r),localTalentKey:key(r),
  });
  if (method==='rgGetTalentData') return current(role,a);
  if (role.rogueRun) return fail('请先结束当前探索再调整天赋');
  if (p.localTalentKey!==key(role)) return fail('天赋页已过期，请重新查看');
  const reset = method==='rgTalentResetting', node = nodes[integer(p.talentId)];
  if (reset) {
    if (!a.spent) return fail('当前没有可重置的天赋');
    if (!natural(role.curGold) || role.curGold<RESET_PRICE) return fail('重置天赋的金条不足或余额异常');
    if (!natural(a.points+a.spent) || !inventory.canHold(BOOK,a.books+a.spent))
      return fail('天赋书数量超过上限');
  } else {
    if (!node || !unlocked(node)) return fail('天赋尚未开放');
    if (!a.eligible(node)) return fail('天赋已满级或前一层尚未点满任一项');
    if (a.points<node.price) return fail('无量天赋书不足');
  }
  const after = store.update(r => {
    const talent = r.rogueTalent ||= {points:0,data:{}};
    if (reset) {
      r.curGold -= RESET_PRICE;
      inventory.change(r,BOOK,a.spent);
      talent.data = {};
    } else {
      const legacy = Math.min(node.price,a.credit);
      if (legacy) talent.points -= legacy;
      if (legacy<node.price) inventory.change(r,BOOK,legacy-node.price);
      talent.data[node.id] = (a.data[node.id]||0)+1;
    }
  });
  return {...current(after,account(after)),localTalentOrderKey:p.localTalentKey};
}
module.exports = { rpc, season, nodes, gains, canUpgrade };
