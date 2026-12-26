const S = require("./config/systems.json"),
  B = require("./config/battle-config.json").tables,
  T = require("./config/tables.json"),
  C = require("./config/constants.json");
const names = {
  1: "Atk",
  2: "Def",
  3: "BreakDef",
  4: "HP",
  5: "Hit",
  6: "Dodge",
  7: "Wearable",
  8: "PrimaryAttr",
  9: "PrimaryAttr",
  10: "PrimaryAttr",
  11: "PrimaryAttr",
  12: "WeaponCoe",
  13: "WeaponCoe",
  14: "WeaponCoe",
  15: "WeaponCoe",
  16: "WeaponCoe",
  17: "WeaponCoe",
  18: "InterDamRes",
  19: "SkillLv",
};
// EqUtils.txtArr is the original game's random-property label mapping.
function label(key) {
  const id = [
    48, 49, 1079, 2, 46, 47, 1081, 41, 42, 44, 43, 1073, 1074, 1075, 1076, 1077,
    1078, 1080,
  ][Number(key) - 1];
  return require("./config/skills-extra.json").text[id] || "武学等级";
}
function family(k) {
  k = Number(k);
  return k === 3
    ? 11
    : k === 4
      ? 3
      : k === 5
        ? 4
        : k === 6
          ? 5
          : k === 7
            ? 6
            : k >= 8 && k <= 11
              ? 7
              : k >= 12 && k <= 17
                ? 9
                : k === 18
                  ? 10
                  : k === 19
                    ? 8
                    : k;
}
function skills(item, random = B.skill_radom, table = T.skill) {
  return [
    ...new Set(
      [
        ...(random[item.WeaponType]?.Name || []),
        ...random[0].Name,
      ]
        .map(Number)
        .map((id) => Number(table[id]?.Replace) || id),
    ),
  ]
    .filter((id) => table[id])
    .sort((a, b) => a - b);
}
function pool(item, n, random = S.equip_random) {
  const slot = random[item.EquipType],
    quality = random[{ 3: "B", 4: "A", 5: "S" }[n]],
    weaponKey = { 1: 13, 2: 14, 3: 15, 4: 16, 5: 17, 6: 12 }[item.WeaponType];
  return Object.entries(names)
    .filter(([k]) => !(k >= 12 && k <= 17) || Number(k) === weaponKey)
    .map(([k, name]) => ({
      key: k,
      weight: (slot[name] * quality[name]) / (name === "PrimaryAttr" ? 4 : 1),
    }))
    .filter((x) => x.weight > 0);
}
// Original EqUtils subtracts raw * rounded fluctuation step from the configured maximum.
function maxRaw(item, n, key) {
  const cfg = B.random_config[family(key)],
    base = S.random_attribute[item.equiplevel]?.[names[key]] * cfg?.[n],
    step = Math.max(1, Math.floor(base * cfg?.Fluctuate * 0.01 + 0.5));
  return Math.max(0, Math.floor((base - 1) / step));
}
function actualValue(item,n,key,offset,config=B.random_config,attributes=S.random_attribute) {
  const cfg=config[family(key)],base=attributes[item.equiplevel]?.[names[key]]*cfg?.[n];
  const step=Math.max(1,Math.floor(base*cfg?.Fluctuate*.01+.5));
  return Math.max(1,Math.floor(base-step*offset));
}
function actualOffset(item,n,key,value) {
  const cfg=B.random_config[family(key)],base=S.random_attribute[item.equiplevel]?.[names[key]]*cfg?.[n];
  const step=Math.max(1,Math.floor(base*cfg?.Fluctuate*.01+.5));
  // A quarter-point margin avoids floating point truncation at integer boundaries.
  return (base-value-.25)/step;
}
function generate(item, n, kept = {}, forced = 0, skill = 0) {
  const attrs = structuredClone(kept);
  function add(key, max = false) {
    attrs[key] =
      key === "19"
        ? [
            skill ||
              skills(item)[Math.floor(Math.random() * skills(item).length)],
            max ? 0 : Math.floor(Math.random() * (maxRaw(item, n, key) + 1)),
          ]
        : max
          ? 0
          : Math.floor(Math.random() * (maxRaw(item, n, key) + 1));
  }
  if (forced) add(String(forced), true);
  if (skill && !("19" in attrs)) add("19", true);
  while (Object.keys(attrs).length < n) {
    const available = pool(item, n).filter(
      (x) => !Object.keys(attrs).some((k) => family(k) === family(x.key)),
    );
    if (!available.length) throw Error("装备随机属性配置不足");
    let roll = Math.random() * available.reduce((sum, x) => sum + x.weight, 0),
      chosen = available.at(-1);
    for (const x of available) {
      roll -= x.weight;
      if (roll < 0) {
        chosen = x;
        break;
      }
    }
    add(chosen.key);
  }
  return attrs;
}
function quote(item, n, count, locks, flag) {
  const q = { 3: "b", 4: "a", 5: "s" }[n],
    price = S.washprice[item.equiplevel],
    luck = S.luckywash[q],
    factor = Number(C[item.EquipType === 1 ? 83 : 84]);
  if (!q || !price || !luck || !S.equip_random[item.EquipType] || (locks && !B.lockprice[locks])) return null;
  return {
    gold:
      (B.lockprice[locks]?.price || 0) +
      (flag === 2
        ? Math.ceil(factor * (price["gold_" + q] + luck.b * count))
        : 0),
    essence:
      flag === 2
        ? 0
        : Math.ceil(factor * (price["essence_" + q] + luck.a * count)),
    essenceID: { b: 4252, a: 4253, s: 4254 }[q],
    luck,
  };
}
// Older rolls may carry a fractional offset. Do not regenerate or overwrite
// unrecognised affixes during a second roll, confirmation or inheritance split.
function validAttrs(attrs) {
  return attrs && typeof attrs==='object' && !Array.isArray(attrs) && Object.keys(attrs).length<=5 &&
    Object.entries(attrs).every(([key,value])=>Object.hasOwn(names,key) &&
      (key==='19' ? Array.isArray(value) && value.length===2 &&
       Number.isSafeInteger(value[0]) && value[0]>0 && Number.isFinite(value[1]) : Number.isFinite(value)));
}
function wash(r, p, eq) {
  const {integer}=require('./consumable-quantity.cjs');
  const inventory=require('./gameplay-inventory.cjs');
  const fail = message => ({eRet:0,localUnsupported:true,message});
  if (!validAttrs(eq.row[2]) ||
      r.washEquip?.[p.itemID]!==undefined && (!validAttrs(r.washEquip[p.itemID]) ||
        Object.keys(r.washEquip[p.itemID]).length!==Object.keys(eq.row[2]).length) ||
      (p.lockArr!==undefined && !Array.isArray(p.lockArr)) ||
      [r.washStats,r.washEquip].some(x=>x!==undefined && (!x || typeof x!=='object' || Array.isArray(x))))
    return fail("洗炼记录异常，已保留原数据");
  const attrs = eq.row[2],
    keys = Object.keys(attrs),
    locks = (p.lockArr||[]).map(value=>String(integer(value))),
    flag = p.flag===undefined?1:integer(p.flag),
    forced = p.type===undefined?0:integer(p.type),
    skill = p.skillId===undefined?0:integer(p.skillId),
    stats = r.washStats?.[p.itemID]===undefined?[0,0,0,0,0]:r.washStats[p.itemID];
  if (!Array.isArray(stats) || stats.length!==5 || !stats.every(v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER) ||
      !Number.isSafeInteger(forced) || !Number.isSafeInteger(skill)) return fail("洗炼次数或祈愿数据无效");
  if (
    ![1, 2].includes(flag) ||
    locks.length >= keys.length ||
    new Set(locks).size !== locks.length ||
    locks.some((k) => !keys.includes(k))
  )
    return fail("锁定属性无效，至少保留一条可洗炼属性");
  const cost = quote(eq.item, keys.length, stats[0], locks.length, flag);
  if (!cost || ![cost.gold,cost.essence].every(n=>Number.isSafeInteger(n)&&n>=0) ||
      !S.random_attribute[eq.item.equiplevel]) return fail("该装备缺少洗炼配置");
  const kept = Object.fromEntries(locks.map((k) => [k, attrs[k]]));
  if (
    Object.keys(kept).some(
      (k) => !pool(eq.item, keys.length).some((x) => x.key === k),
    )
  )
    return fail("锁定属性不属于该装备，请解除锁定后洗炼");
  if (
    forced &&
    (stats[1] < cost.luck.luckyall ||
      !pool(eq.item, keys.length).some(
        (x) => Number(x.key) === forced && forced !== 19,
      ) ||
      Object.keys(kept).some((k) => family(k) === family(forced)))
  )
    return fail("祝福属性不可选或祝福值不足");
  if (
    skill &&
    (stats[3] < C[572] ||
      !stats[4] ||
      !skills(eq.item).includes(skill) ||
      locks.includes("19"))
  )
    return fail("祈愿条件或武学不符合原配置");
  if (!inventory.canPay(r,{1:cost.gold})) return { eRet: 9, message: "金条不足或余额异常" };
  if (!inventory.canPay(r,{[cost.essenceID]:cost.essence}))
    return { eRet: 8, message: "洗炼精华不足" };
  return {
    cost,
    fresh: generate(eq.item, keys.length, kept, forced, skill),
    stats: [
      stats[0] + 1,
      forced ? 0 : Math.min(cost.luck.luckyall, stats[1] + cost.luck.luckyone),
      stats[2] || 0,
      skill ? 0 : (stats[3] || 0) + 1,
      skill ? 0 : (stats[3] || 0) + 1 >= C[572] ? 1 : stats[4] || 0,
    ],
  };
}
module.exports = {
  wash,
  validAttrs,
  generate,
  quote,
  pool,
  family,
  maxRaw,
  skills,
  label,
  actualValue,
  actualOffset,
};
