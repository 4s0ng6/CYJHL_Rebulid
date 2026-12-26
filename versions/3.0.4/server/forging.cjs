const store = require("./store.cjs"),
  T = require("./config/tables.json"),
  S = require("./config/systems.json");
const {integer}=require('./consumable-quantity.cjs');
const inventory=require('./gameplay-inventory.cjs');
function eligible(role,id,eq) {
  return eq?.item?.canwash===1 && eq.item.EquipType>=1 && eq.item.EquipType<=7 &&
    S.random_attribute[eq.item.equiplevel] && require('./equipment-id.cjs').removable(role,id) &&
    (eq.row[0]!==2 || require('./washing.cjs').validAttrs(eq.row[2])) &&
    !(role.equipLocks||[]).map(Number).includes(id) && !Object.values(role.equipments).map(Number).includes(id);
}
const fail = (message) => ({ eRet: 0, localUnsupported: true, message });
function rpc(method, p) {
  if (!["checkLive", "beginCast", "endCast"].includes(method)) return null;
  const craftingRefund = require('./crafting.cjs').cancelPending();
  const r = store.get(),
    { getEquip } = require("./systems.cjs");
  if(method!=='checkLive')try{require('./equipment-id.cjs').assertUnambiguous(r,method==='beginCast'?p.itemID:r.forging?.sourceID);}catch(error){return fail(error.message);}
  if (method === "checkLive")
    return {
      eRet: r.forging || r.crafting ? 2 : 1,
      formulaArr: r.formulaArr || [],
      ...(craftingRefund ? {craftingRefund} : {}),
      ...(r.forging || r.crafting || {}),
    };
  if (method === "beginCast") {
    if (r.forging || r.crafting) return fail("请先完成当前制作或重铸");
    const id = integer(p.itemID),
      eq = getEquip(r,id),
      q = integer(p.quality);
    if (!eligible(r,id,eq) || ![3,4,5].includes(q))
      return fail("请选择未穿戴、未锁定、未打孔且配置完整的可重铸装备");
    if (eq.row[0] === 2 && Object.keys(eq.row[2]).length >= q)
      return fail("请选择更高的重铸品质");
    const essence = [0, 0, 0, 4252, 4253, 4254][q],
      cost = 3 * Number(eq.item.decomposition);
    if (!inventory.canPay(r,{[essence]:cost})) return fail("重铸精华不足或余额异常");
    const bTime = Date.now(),
      needTime =
        Math.max(1, Number(eq.item.equiplevel) || 1) *
        S.luckywash[{ 3: "b", 4: "a", 5: "s" }[q]].k;
    const job = {
      type: 1,
      itemID: eq.item.ID,
      sourceID: id,
      quality: q,
      bTime,
      needTime,
      ...(r.inheritObj?.[id] ? { inherit: [id, r.inheritObj[id][0]] } : {}),
    };
    store.update((role) => {
      if (cost) inventory.change(role,essence,-cost);
      role.forging = job;
    });
    return { eRet: 1, sTime: bTime, ...job };
  }
  const job = r.forging;
  if (!job) return fail("没有正在重铸的装备");
  const eq=getEquip(r,job.sourceID),now=Date.now();
  if (!eligible(r,job.sourceID,eq) || eq.item.ID!==job.itemID || job.type!==1 ||
      ![3,4,5].includes(job.quality) || !Number.isSafeInteger(job.bTime) || job.bTime<=0 || job.bTime>now ||
      !Number.isSafeInteger(job.needTime) || job.needTime<=0 || !Number.isSafeInteger(job.bTime+job.needTime*1000) ||
      eq.row[0]===2 && Object.keys(eq.row[2]).length>=job.quality)
    return fail('重铸记录或源装备已变化，已保留原数据');
  const remaining = Math.max(0, job.bTime + job.needTime * 1000 - now);
  if (integer(p.flag) === 1 && remaining > 0)
    return fail("重铸尚未完成，可选择立即完成");
  if (![1, 2].includes(integer(p.flag))) return fail("重铸参数无效");
  const cost =
    integer(p.flag) === 2
      ? Math.ceil(remaining / 60000) *
        S.luckywash[{ 3: "b", 4: "a", 5: "s" }[job.quality]].c
      : 0;
  if (!inventory.canPay(r,{1:cost})) return fail("金条不足或余额异常");
  const attrs = eq.row[0] === 2 ? structuredClone(eq.row[2]) : {};
  Object.assign(
    attrs,
    require("./washing.cjs").generate(eq.item, job.quality, attrs),
  );
  const uid =
      eq.row[0] === 2
        ? job.sourceID
        : require('./equipment-id.cjs').allocator(r)(),
    row = [
      2,
      eq.item.ID,
      attrs,
      eq.row[0] === 2 ? eq.row[3] || {} : {},
      eq.row[0] === 2 ? eq.row[4] || 0 : eq.row[2] || 0,
    ];
  store.update((role) => {
    if (cost) inventory.change(role,1,-cost);
    if (eq.row[0] === 1) {
      if (--role.PlayerEquip[job.sourceID][1] === 0)
        delete role.PlayerEquip[job.sourceID];
    }
    role.PlayerEquip[uid] = row;
    delete role.forging;
  });
  return {
    eRet: 1,
    equipObj: { [uid]: row },
    ...(r.inheritObj?.[uid] ? { inherit: [uid, r.inheritObj[uid][0]] } : {}),
  };
}
module.exports = { rpc };
