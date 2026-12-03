const store = require("./store.cjs"),
  T = require("./config/tables.json"),
  E = require("./config/equipment-extra.json");
const fail = (message) => ({ eRet: 0, localUnsupported: true, message });
E.weaponskin[7762]=require('./config/battle-config.json').tables.weaponskin[7762]={id:7762,WeaponType:2,rare:4,pic:'1101',equip:1101,wq_place:'1',weaponFightSkin:'2',unlock:[],cost:[],order:100,name:T.item[7762].Name,des:T.item[7762].Description,effect:0,rolebone:'0',multibone:'0',singlebone:'0'};
const pairs = (value) =>
  String(value || "0")
    .split("|")
    .map((s) => s.split(",").map(Number))
    .filter(([id, n]) => id > 0 && n > 0);
function costsAvailable(r, costs) {
  return costs.every(
    ([id, n]) =>
      (id === 4001
        ? r.baseValueAy[35]
        : id === 4002
          ? r.baseValueAy[18]
          : id === 4003
            ? r.baseValueAy[34]
            : r.itemObj[id] || 0) >= n,
  );
}
function pay(r, costs) {
  for (const [id, n] of costs) {
    const idx = { 4001: 35, 4002: 18, 4003: 34 }[id];
    if (idx !== undefined) r.baseValueAy[idx] -= n;
    else r.itemObj[id] -= n;
  }
}
function rpc(method, p) {
  if (
    ![
      "getWeaponSkinData",
      "unlockWeaponSkin",
      "equipWeaponSkin",
      "clearEquipWeaponSkin",
      "equipPunch",
      "gemInlay",
    ].includes(method)
  )
    return null;
  const r = store.get(),
    all = Object.keys(E.weaponskin).map(Number);
  if (method === "getWeaponSkinData" || method === "unlockWeaponSkin")
    return { eRet: 1, weaponSkins: all, weaponSkinShows: all };
  const id = Number(p.equipId || p.id),
    eq = require("./systems.cjs").getEquip(r, id);
  try{require('./equipment-id.cjs').assertUnambiguous(r,id);}catch(error){return fail(error.message);}
  if (!eq) return fail("装备不存在");
  if (["equipWeaponSkin", "clearEquipWeaponSkin"].includes(method)) {
    const skin = method === "clearEquipWeaponSkin" ? 0 : Number(p.skinId),
      config = E.weaponskin[skin];
    if (
      eq.item.EquipType !== 1 ||
      (skin && (!config || config.WeaponType !== eq.item.WeaponType))
    )
      return fail("拓印与武器类型不符");
    store.update((role) => {
      const row = role.PlayerEquip[id];
      row[row[0] === 1 ? 2 : 4] = skin;
    });
    return { eRet: 1, equipId: id, skinId: skin };
  }
  const effectiveItemID = r.inheritObj?.[id]?.[0] || eq.item.ID,
    cfg = E.equip_punch[effectiveItemID];
  if (!cfg) return fail("该装备不支持魂晶");
  if (
    Object.values(r.equipments).some((x) => Number(x) === id) &&
    !(method === "equipPunch" && eq.row[0] === 1 && eq.row[1] > 1)
  )
    return fail("请先卸下装备");
  if ((r.equipLocks || []).some((x) => Number(x) === id))
    return fail("请先解除装备锁定");
  const slots = cfg.gem.split("|").map((s) => s.split(",").map(Number));
  if (method === "equipPunch") {
    if (eq.row[0] === 2 && Array.isArray(eq.row[3])) return fail("装备已魔化");
    const costs = pairs(cfg.material);
    if (!costsAvailable(r, costs)) return fail("魔化材料不足");
    let uid = id;
    store.update((role) => {
      pay(role, costs);
      if (eq.row[0] === 1) {
        uid = require('./equipment-id.cjs').allocator(role)();
        role.PlayerEquip[id][1]--;
        if (!role.PlayerEquip[id][1]) delete role.PlayerEquip[id];
        role.PlayerEquip[uid] = [
          2,
          eq.item.ID,
          {},
          Array(slots.length).fill(0),
          eq.row[2] || 0,
        ];
      } else role.PlayerEquip[id][3] = Array(slots.length).fill(0);
    });
    return {
      eRet: 1,
      equipId: uid,
      equipObj: { [uid]: store.get().PlayerEquip[uid] },
      rewardArray: {},
    };
  }
  if (eq.row[0] !== 2 || !Array.isArray(eq.row[3])) return fail("装备尚未魔化");
  if (
    !Array.isArray(p.ids) ||
    p.ids.length > slots.length ||
    p.ids.some((x) => !Number.isSafeInteger(x) || x < 0)
  )
    return fail("魂晶孔位参数无效");
  const ids = Array.from({ length: slots.length }, (_, i) => p.ids[i] || 0),
    needed = {};
  for (const [i, gemId] of ids.entries()) {
    if (!gemId) continue;
    const gem = r.gemData?.[gemId],
      gen = gem && E.gemgenerate[T.item[gem[0]]?.Data1];
    if (!gem || !gen || !gen.type.some((t) => slots[i].includes(t)))
      return fail("魂晶类型与孔位不符");
    needed[gemId] = (needed[gemId] || 0) + 1;
  }
  for (const [gemId, n] of Object.entries(needed)) {
    const gem = r.gemData[gemId],
      elsewhere = (gem[3] || []).filter((x) => Number(x) !== id).length,
      old = eq.row[3].filter((x) => Number(x) === Number(gemId)).length;
    if (n > (gem[5] || 1) - elsewhere || (gem[4] && n > old))
      return fail("魂晶数量不足或已锁定");
  }
  const removed = {};
  for (const old of eq.row[3]) if (old) removed[old] = (removed[old] || 0) + 1;
  const costMap = {};
  for (const [gemId, n] of Object.entries(removed)) {
    const take = Math.max(0, n - (needed[gemId] || 0)),
      gem = r.gemData?.[gemId];
    if (!take || !gem) continue;
    const price = Object.values(E.gemsprice).find(
      (x) => x.quality === T.item[gem[0]]?.quality,
    );
    for (const [item, n] of pairs(price?.remove))
      costMap[item] = (costMap[item] || 0) + n * take;
  }
  const costs = Object.entries(costMap).map(([k, v]) => [Number(k), v]);
  if (!costsAvailable(r, costs)) return fail("卸下魂晶费用不足");
  store.update((role) => {
    pay(role, costs);
    for (const gem of Object.values(role.gemData || {}))
      if (Array.isArray(gem) && Array.isArray(gem[3]))
        gem[3] = gem[3].filter((x) => Number(x) !== id);
    for (const gemId of ids) if (gemId) role.gemData[gemId][3].push(id);
    role.PlayerEquip[id][3] = ids;
  });
  return { eRet: 1, equipId: id };
}
function normalizeSockets(role) {
  let changed = false;
  for (const row of Object.values(role.PlayerEquip || {}))
    if (row[0] === 2 && row[3] && !Array.isArray(row[3])) {
      row[3] = 0;
      changed = true;
    }
  return changed;
}
function migrate(role) {
  const changed = normalizeSockets(role);
  if (role.equipmentFeaturesVersion === 3) return changed;
  role.weaponSkins = Object.keys(E.weaponskin).map(Number);
  if (role.profile && role.equipmentFeaturesVersion !== 2 && T.item[9985])
    role.itemObj[9985] = Math.max(10000, role.itemObj[9985] || 0);
  role.equipmentFeaturesVersion = 3;
  return true;
}
module.exports = { rpc, migrate, normalizeSockets };

