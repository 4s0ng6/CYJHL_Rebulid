const store = require("./store.cjs"),
  T = require("./config/tables.json"),
  E = require("./config/equipment-extra.json");
const fail = (message) => ({ eRet: 0, localUnsupported: true, message });
const inventory = require('./gameplay-inventory.cjs');
const {integer} = require('./consumable-quantity.cjs');
const {stackSize, bindings} = require('./role-gems.cjs');
const skins = Object.values(E.weaponskin);
const owned = (role, skin) => !skin.unlock.length || role.weaponSkins?.includes(skin.id);
const available = (skin, now) => (!skin.begintime || skin.begintime <= now) && (!skin.endtime || now < skin.endtime);

function appearances(role, now) {
  const weaponSkins = [], weaponSkinShows = [];
  for (const skin of skins) {
    if (owned(role,skin)) {
      weaponSkins.push(skin.id);
      weaponSkinShows.push(skin.id);
    } else if (available(skin,now)) weaponSkinShows.push([skin.id,skin.endtime]);
  }
  return {eRet:1, weaponSkins, weaponSkinShows};
}

// The captured unlock and imprint prices use gold bars (currency 2).
function weaponSkin(method,p,role,equip) {
  const now = Date.now();
  if (role.weaponSkins !== undefined && !Array.isArray(role.weaponSkins))
    return fail('武器图纸记录异常，已保留原存档');
  if (method === 'getWeaponSkinData') return appearances(role,now);
  const unlock = method === 'unlockWeaponSkin', clear = method === 'clearEquipWeaponSkin';
  const skinId = clear ? 0 : integer(p.skinId), skin = E.weaponskin[skinId];
  if (!clear && !skin) return fail('找不到武器外观');
  if (unlock) {
    if (owned(role,skin)) return appearances(role,now);
    if (!available(skin,now)) return fail('图纸不在开放期');
  } else {
    if (equip.item.EquipType !== 1 || (!clear && skin.WeaponType !== equip.item.WeaponType))
      return fail('拓印与武器类型不符');
    if (!clear && !owned(role,skin)) return {eRet:7};
    const current = equip.row[equip.row[0] === 1 ? 2 : 4] || 0;
    if (current === skinId) return {eRet:1,equipId:equip.id,skinId};
    const item = T.item[role.inheritObj?.[equip.id]?.[0]] || equip.item;
    if (!clear && skin.equip === item.equip) return fail('已是武器原外观');
  }
  const price = clear ? [] : unlock ? skin.unlock : skin.cost;
  if (price.length && (price[0] !== 2 || !Number.isSafeInteger(price[1]) || price[1] <= 0))
    return fail('拓印价格无法核实');
  const gold = price[1] || 0;
  if (gold && (!Number.isSafeInteger(role.curGold) || role.curGold < gold))
    return fail('金条不足');
  store.update(next => {
    if (gold) next.curGold -= gold;
    if (unlock) (next.weaponSkins ||= []).push(skinId);
    else {
      const row = next.PlayerEquip[equip.id];
      row[row[0] === 1 ? 2 : 4] = skinId;
    }
  });
  return unlock ? appearances(store.get(),now) : {eRet:1,equipId:equip.id,skinId};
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
  const r = store.get();
  if (method === 'getWeaponSkinData' || method === 'unlockWeaponSkin') return weaponSkin(method,p,r);
  const id = integer(p.equipId ?? p.id), eq = require('./systems.cjs').getEquip(r,id);
  try{require('./equipment-id.cjs').assertUnambiguous(r,id);}catch(error){return fail(error.message);}
  if (!eq?.item) return fail('装备不存在');
  if (method === 'equipWeaponSkin' || method === 'clearEquipWeaponSkin')
    return weaponSkin(method,p,r,{...eq,id});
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
    if (eq.row[0] === 2 && eq.row[3]) return fail('魂晶孔位记录异常，已保留原存档');
    const costs = inventory.costs(inventory.parse(cfg.material));
    if (!inventory.canPay(r,costs)) return fail("魔化材料不足");
    let uid = id;
    store.update((role) => {
      for (const [key,n] of Object.entries(costs)) inventory.change(role,key,-n);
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
    if (!stackSize(gem) || T.item[gem[0]]?.Type !== 25 || !gen || !gen.type.some((t) => slots[i].includes(t)))
      return fail("魂晶类型与孔位不符");
    needed[gemId] = (needed[gemId] || 0) + 1;
  }
  for (const [gemId, n] of Object.entries(needed)) {
    const gem = r.gemData[gemId],
      elsewhere = bindings(gem).filter(x => x !== id).length,
      old = eq.row[3].filter((x) => Number(x) === Number(gemId)).length;
    const reserved = Number(Object.hasOwn(r.gemPending || {},gemId));
    if (n > stackSize(gem) - elsewhere - reserved || (gem[4] && n > old))
      return fail("魂晶数量不足、已锁定或有待替换的精炼属性");
  }
  const removed = {};
  for (const old of eq.row[3]) if (old) removed[old] = (removed[old] || 0) + 1;
  const costMap = {};
  for (const [gemId, n] of Object.entries(removed)) {
    const take = Math.max(0, n - (needed[gemId] || 0)),
      gem = r.gemData?.[gemId];
    if (!take) continue;
    if (!stackSize(gem)) return fail('魂晶孔位记录异常，已保留原存档');
    const price = Object.values(E.gemsprice).find(
      (x) => x.quality === T.item[gem[0]]?.quality,
    );
    if (!price || T.item[gem[0]]?.Type !== 25) return fail('魂晶拆卸费用无法核实');
    for (const [item, n] of inventory.parse(price.remove))
      costMap[item] = (costMap[item] || 0) + n * take;
  }
  if (!inventory.canPay(r,costMap)) return fail("卸下魂晶费用不足");
  store.update((role) => {
    for (const [key,n] of Object.entries(costMap)) inventory.change(role,key,-n);
    for (const gemId of new Set([...Object.keys(removed),...Object.keys(needed)])) {
      const gem = role.gemData[gemId];
      gem[3] = bindings(gem).filter(x => x !== id);
      for (let i = 0; i < (needed[gemId] || 0); i++) gem[3].push(id);
    }
    role.PlayerEquip[id][3] = ids;
  });
  return { eRet: 1, equipId: id };
}
module.exports = {rpc};
