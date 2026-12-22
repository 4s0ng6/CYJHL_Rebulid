const CHILD_YEAR_SECONDS = 96 * 3600;
function upgradeBed(p) {
  const store = require('./store.cjs'), role = store.get();
  const beds = require('./config/battle-config.json').tables.bedlevel;
  const saved=role.marryObj?.bedLevel,level=saved===undefined?0:Number(saved);
  if (!Number.isSafeInteger(level)||level<0||saved!==undefined&&
      (typeof saved!=='number'&&typeof saved!=='string'||String(level)!==String(saved))||level&&!beds[level])
    return {eRet:0,message:'床铺等级记录异常，已保留原存档'};
  if (p?.localBedLevel!==undefined&&p.localBedLevel!==level)
    return {eRet:0,message:'床铺等级已改变，请重新查看'};
  // IceBedNpc buys level 1. SpecialNpcUI checks the current level's house
  // requirement, then quotes the *next* bed's price and capacity.
  const next=beds[level+1];
  if (!next) return {eRet:3};
  const conditions=level?beds[level].conditions:3;
  if (!require('./storage.cjs').canUpgrade(role,{conditions}))
    return {eRet:0,message:'需要符合条件的房屋才能购买或升级床铺'};
  if (!Number.isSafeInteger(role.curGold)||role.curGold<next.price) return {eRet:2};
  store.update(r => {r.marryObj.bedLevel=level+1;r.curGold-=next.price;});
  return {eRet:1,bedLevel:level+1};
}

function rpc(method,p) {
  if (method === "upgradeBed") return upgradeBed(p);
  if (!["isCycleLife", "houseSpecial"].includes(method)) return null;
  const role = require("./store.cjs").get();
  if (method === "houseSpecial") return { eRet: 1, type: 0, eventID: 0 };
  const child = role.marryObj?.childObj;
  const age = Math.floor(
    ((Number(role.baseValueAy[36]) || 0) - child?.age) / CHILD_YEAR_SECONDS,
  );
  return { eRet: child && age >= 8 && !child.foster_point ? 1 : 2 };
}
module.exports = { rpc, CHILD_YEAR_SECONDS };
