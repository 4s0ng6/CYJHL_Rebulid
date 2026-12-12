const { tables: B, properties } = require("../config/battle-config.json");
const nodes = properties.rogueTalentMap2;
const season = Math.max(
  ...Object.values(B.rogue_level).map((r) => r.season || 1),
  ...Object.values(B.rogue_talent).map((r) => r.unlock?.[0] || 1),
);
const careersByName = new Map();
for (const row of Object.values(B.rogue_career)) {
  const latest = Math.max(...row.season.filter(value => value <= season));
  if (latest > (careersByName.get(row.name)?.season ?? -Infinity))
    careersByName.set(row.name, {id:row.id, season:latest});
}
function careerOptions(candidates) {
  const names = candidates ? new Set(candidates.map(id => B.rogue_career[id].name)) : careersByName.keys();
  return Array.from(names, name => careersByName.get(name)?.id).filter(id => id !== undefined);
}
function configure(role) {
  role.rogueTalent = {
    points: 0,
    data: Object.fromEntries(Object.values(nodes).map((n) => [n.id, n.maxlv])),
  };
  role.rogueUnlockedLevels = Object.keys(B.rogue_level).map(Number);
  role.rogueProfileVersion = 1;
  unlockEntry(role);
}
function unlockEntry(role) {
  const id=String(require('../config/constants.json')[504]);
  const legacy=role.finishTaskObj&&!Array.isArray(role.finishTaskObj);
  if(legacy)role.finishTaskObj=Object.entries(role.finishTaskObj).map(([id,value])=>id+','+(Number(value)||0));
  if((role.finishTaskObj||[]).some(row=>String(row).split(',')[0]===id))return !!legacy;
  if(!role.profile&&!role.rogueRun&&!role.rogueUnlockedLevels?.length)return false;
  (role.finishTaskObj||=[]).push(id+',0');return true;
}
function migrate(role) {
  const changed=unlockEntry(role);
  if (!role.profile || role.rogueProfileVersion === 1) return changed;
  configure(role);return true;
}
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
function rpc(method, p) {
  if (
    !["rgGetTalentData", "rgTalentUpLv", "rgTalentResetting"].includes(method)
  )
    return null;
  const store = require("../store.cjs"),
    role = store.get();
  const current = () => ({
    eRet: 1,
    rgSeason: season,
    isInMap: !!store.get().rogueRun,
    points: store.get().rogueTalent?.points || 0,
    data: store.get().rogueTalent?.data || {},
    isTalentUpLv: false,
  });
  if (method === "rgGetTalentData") return current();
  if (role.rogueRun) return { eRet: 0, message: "请先结束当前探索再调整天赋" };
  if (method === "rgTalentResetting") {
    store.update((r) => {
      const talent = (r.rogueTalent ||= { points: 0, data: {} });
      talent.points += Object.entries(talent.data).reduce(
        (sum, [id, lv]) => sum + (nodes[id]?.price || 0) * lv,
        0,
      );
      talent.data = {};
    });
    return current();
  }
  const node = nodes[Number(p.talentId)],
    talent = role.rogueTalent || { points: 0, data: {} };
  if (
    !node ||
    (talent.data[node.id] || 0) >= node.maxlv ||
    talent.points < node.price
  )
    return { eRet: 0, message: "天赋已满级或天赋点不足" };
  if (
    node.floor > 1 &&
    !Object.values(nodes).some(
      (n) => n.floor === node.floor - 1 && talent.data[n.id] >= n.maxlv,
    )
  )
    return { eRet: 0, message: "请先完成前一层天赋" };
  store.update((r) => {
    r.rogueTalent ||= { points: 0, data: {} };
    r.rogueTalent.points -= node.price;
    r.rogueTalent.data[node.id] = (r.rogueTalent.data[node.id] || 0) + 1;
  });
  return current();
}
module.exports = { configure, migrate, rpc, season, nodes, gains, careerOptions };
