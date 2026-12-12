const store = require("./store.cjs"),
  T = require("./config/tables.json"),
  S = require("./config/systems.json");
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
    const id = Number(p.itemID),
      eq = getEquip(r, id),
      q = Number(p.quality);
    if (
      !eq ||
      !eq.item.canwash ||
      ![3, 4, 5].includes(q) ||
      (r.equipLocks || []).includes(id) ||
      Object.values(r.equipments).includes(id)
    )
      return fail("请选择未穿戴、未锁定的可重铸装备");
    if (eq.row[0] === 2 && Object.keys(eq.row[2]).length >= q)
      return fail("请选择更高的重铸品质");
    const essence = [0, 0, 0, 4252, 4253, 4254][q],
      cost = 3 * Number(eq.item.decomposition);
    if ((r.itemObj[essence] || 0) < cost) return fail("重铸精华不足");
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
      role.itemObj[essence] -= cost;
      role.forging = job;
    });
    return { eRet: 1, sTime: bTime, ...job };
  }
  const job = r.forging;
  if (!job) return fail("没有正在重铸的装备");
  const remaining = Math.max(0, job.bTime + job.needTime * 1000 - Date.now());
  if (Number(p.flag) === 1 && remaining > 0)
    return fail("重铸尚未完成，可选择立即完成");
  if (![1, 2].includes(Number(p.flag))) return fail("重铸参数无效");
  const cost =
    Number(p.flag) === 2
      ? Math.ceil(remaining / 60000) *
        S.luckywash[{ 3: "b", 4: "a", 5: "s" }[job.quality]].c
      : 0;
  if (r.curGold < cost) return fail("金条不足");
  const eq = getEquip(r, job.sourceID);
  if (!eq) return fail("重铸装备不存在");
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
      eq.row[0] === 2 ? eq.row[4] || 0 : 0,
    ];
  store.update((role) => {
    role.curGold -= cost;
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
