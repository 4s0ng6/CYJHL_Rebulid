const crypto = require("crypto"),
  store = require("./store.cjs"),
  T = require("./config/tables.json"),
  B = require("./config/battle-config.json").tables;
const fail = (message) => ({ eRet: 0, localUnsupported: true, message });
const {integer, quantity} = require("./consumable-quantity.cjs");
const price = (row) =>
  Object.values(B.gemsprice).find((x) => x.quality === T.item[row[0]]?.quality);
function pick(s) {
  const a = String(s || "0")
      .split("|")
      .map((x) => x.split(",").map(Number))
      .filter((x) => x[1] > 0),
    total = a.reduce((n, x) => n + x[1], 0);
  let n = crypto.randomInt(Math.max(1, total));
  for (const [id, w] of a) {
    if (n < w) return id;
    n -= w;
  }
  return 0;
}
function attrs(itemID) {
  const item = T.item[itemID],
    g = B.gemgenerate[item.Data1],
    a = { L: 0 };
  for (const k of ["attribute1", "attribute2", "attribute3"]) {
    const id = pick(g[k]),
      cf = Object.values(B.gemattribute).find((x) => x.attribute === id);
    if (cf) {
      const v = String(cf.value)
        .split("|")
        .map((x) => x.split(",").map(Number))
        .find((x) => x[0] === item.quality);
      if (v) {
        const hi =
          String(cf.value2 || cf.value)
            .split("|")
            .map((x) => x.split(",").map(Number))
            .find((x) => x[0] === item.quality)?.[1] ?? v[1];
        a[id] = crypto.randomInt(Math.min(v[1], hi), Math.max(v[1], hi) + 1);
      }
    }
  }
  return a;
}
function add(role, id, n = 1, a = attrs(id)) {
  role.gemData ||= { bd: [0, 0], jc: 0 };
  const key = signature([id, a, 0]);
  for (const [uid, row] of Object.entries(role.gemData)) {
    if (
      /^\d+$/.test(uid) &&
      !row[4] &&
      !row[3]?.length &&
      !role.gemPending?.[uid] &&
      signature(row) === key
    ) {
      row[5] = (row[5] || 1) + n;
      return Number(uid);
    }
  }
  const uid =
    Math.max(
      20000000,
      ...Object.keys(role.gemData).map(Number).filter(Number.isFinite),
    ) + 1;
  role.gemData[uid] = [id, a, 0, [], 0, n];
  return uid;
}
function signature(row) {
  return JSON.stringify([
    row[0],
    Object.entries(row[1] || {}).sort(([a], [b]) => a.localeCompare(b)),
    row[2] || 0,
  ]);
}
function migrate(role) {
  if (role.gemStackVersion === 1) return false;
  const seen = new Map();
  for (const [uid, row] of Object.entries(role.gemData || {})) {
    if (
      !/^\d+$/.test(uid) ||
      !Array.isArray(row) ||
      row[4] ||
      row[3]?.length ||
      role.gemPending?.[uid]
    )
      continue;
    const key = signature(row),
      first = seen.get(key);
    if (first) {
      role.gemData[first][5] = (role.gemData[first][5] || 1) + (row[5] || 1);
      delete role.gemData[uid];
    } else seen.set(key, uid);
  }
  role.gemStackVersion = 1;
  return true;
}
function available(row) {
  return row && !row[4] ? (row[5] || 1) - (row[3]?.length || 0) : 0;
}
function take(role, id, n) {
  const row = role.gemData[id];
  row[5] = (row[5] || 1) - n;
  if (row[5] === 0) delete role.gemData[id];
}
function choices(id) {
  if (id === 10412)
    return Object.fromEntries(
      Array.from({ length: 7 }, (_, i) => [10317 + i, 1]),
    );
  if (id === 10509)
    return Object.fromEntries(
      Array.from({ length: 7 }, (_, i) => [10303 + i, 1]),
    );
  return null;
}
function counts(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const result = {};
  for (const [id, n] of Object.entries(value)) {
    if (!/^\d+$/.test(id) || !Number.isInteger(n) || n < 1 || n > 10000)
      return null;
    result[id] = n;
  }
  return result;
}
function rpc(method, p) {
  if (
    ![
      "getUsedItemAward",
      "chooseUsedItemAward",
      "gemChooseUsedItemAward",
      "gemcombine",
      "gemLock",
      "gemRefine",
      "gemRefineReplace",
      "useItem",
    ].includes(method)
  )
    return null;
  const r = store.get();
  if (
    ["getUsedItemAward", "chooseUsedItemAward", "gemChooseUsedItemAward"].includes(method) ||
    method === "useItem"
  ) {
    const id = integer(p.itemID),
      awards = choices(id);
    if (!awards) {
      if (method !== "useItem" && T.item[id]?.Effect === 18)
        return fail("此宝箱缺少可核实的自选奖励，已保留宝箱");
      return null;
    }
    const owned = r.itemObj[id];
    if (!Number.isSafeInteger(owned) || owned < 1) return fail("宝箱数量不足或无效");
    if (method === "getUsedItemAward") {
      const awardObj = Object.keys(awards).map(Number);
      return { eRet: 1, awardObj, awardStates: awardObj.map(() => 0) };
    }
    const cData =
      method === "useItem"
        ? {
            [pick(
              Object.keys(awards)
                .map((id) => id + ",1")
                .join("|"),
            )]: quantity(p.itemNum, 10000),
          }
        : counts(p.cData);
    if (
      !cData ||
      !Object.keys(cData).length ||
      Object.keys(cData).some((x) => !awards[x])
    )
      return fail("请选择宝箱内的有效宝石");
    const n = Object.values(cData).reduce((a, b) => a + b, 0);
    if (!Number.isInteger(n) || n < 1 || n > 10000 || owned < n)
      return fail("宝箱数量不足");
    const gemId = [];
    store.update((role) => {
      role.itemObj[id] -= n;
      // Each crystal rolls independently; only identical finished rolls stack.
      for (const [item, num] of Object.entries(cData))
        for (let i = 0; i < num; i++) {
          const uid = add(role, Number(item));
          if (!gemId.includes(uid)) gemId.push(uid);
        }
    });
    return {
      eRet: 1,
      itemID: id,
      itemNum: n,
      cData,
      rewardArray: cData,
      gemId,
      bd: r.gemData?.bd || [0, 0],
    };
  }
  if (method === "gemLock") {
    const id = Number(p.id);
    if (!r.gemData?.[id]) return fail("宝石不存在");
    store.update((role) => {
      role.gemData[id][4] = role.gemData[id][4] ? 0 : 1;
    });
    return { eRet: 1, gemId: [id] };
  }
  if (method === "gemcombine") {
    if (!Array.isArray(p.ids) || p.ids.length !== 3)
      return fail("合成需要三颗宝石");
    const used = {};
    for (const id of p.ids) used[id] = (used[id] || 0) + 1;
    let cost = 0,
      power = 0;
    for (const [id, n] of Object.entries(used)) {
      const row = r.gemData?.[id],
        cf = row && price(row);
      if (!cf || available(row) < n)
        return fail("合成宝石不足、已锁定或已镶嵌");
      cost += cf.price * n;
      power += cf.power * n;
    }
    const cf = Object.values(B.gemcombine).find((x) => x.totalpower === power);
    if (!cf) return fail("没有对应的宝石合成配方");
    if (r.curGold < cost) return fail("金条不足");
    let uid, bd;
    store.update((role) => {
      role.curGold -= cost;
      for (const [id, n] of Object.entries(used)) take(role, id, n);
      uid = add(role, pick(cf.drop));
      bd = role.gemData.bd || [0, 0];
      bd = [bd[0] + 1, bd[1] + 1];
      role.gemData.bd = bd;
    });
    return { eRet: 1, gemId: [uid], bd };
  }
  const id = Number(p.gemId),
    row = r.gemData?.[id];
  if (!row || available(row) < 1 || T.item[row[0]]?.quality !== 3)
    return fail("请选择未锁定、未镶嵌的珍品宝石");
  if (method === "gemRefineReplace") {
    const a = r.gemPending?.[id];
    if (!a) return fail("没有待替换的精炼属性");
    let uid = id;
    store.update((role) => {
      delete role.gemPending[id];
      if ((role.gemData[id][5] || 1) > 1) {
        take(role, id, 1);
        uid = add(role, row[0], 1, a);
      } else role.gemData[id][1] = a;
    });
    return { eRet: 1, newGemId: uid };
  }
  const secondary = p.mode === "secondary";
  if (p.mode && !secondary) return fail("魂晶操作无效");
  const level = Number(row[1]?.L || 0),
    guaranteeEvery = Number(require("./config/constants.json")[604]) || 10,
    refineCount = Math.max(0, Number(r.gemData.jc) || 0) % guaranteeEvery,
    chosenAttribute = Number(p.attrId) || 0,
    cf = B.gemrefine[secondary ? 1 : Math.min(3, level + 1)],
    ids = counts(p.ids || {}),
    items = counts(p.items || {});
  // The original tenth refinement opens SoulSelectTipAlertUI. Selection is
  // optional there, but may only be requested on that guaranteed attempt.
  if (
    chosenAttribute &&
    (secondary || level < 3 || refineCount !== guaranteeEvery - 1)
  )
    return fail("第十次精炼时才可自选词条");
  if (!ids || !items) return fail("精炼材料参数无效");
  let power = 0;
  for (const [key, n] of Object.entries(ids)) {
    const material = r.gemData?.[key],
      pc = material && price(material);
    if (!pc || available(material) < n + (Number(key) === id ? 1 : 0))
      return fail("精炼宝石材料不足");
    power += pc.refine * n;
  }
  for (const [key, n] of Object.entries(items)) {
    const item = T.item[key];
    if (item?.Effect !== 82 || !(r.itemObj[key] >= n))
      return fail("精炼道具材料不足");
    power += item.Data1 * n;
  }
  if (power < cf.cost) return fail("精炼材料不足，需要" + cf.cost + "点");
  if (r.curGold < cf.gold_price) return fail("金条不足");
  const a = structuredClone(row[1]),
    gen = B.gemgenerate[T.item[row[0]].Data1];
  if (secondary) {
    const fresh = attrs(row[0]),
      main = new Set(
        String(gen.attribute1)
          .split("|")
          .map((x) => x.split(",")[0]),
      );
    for (const key of Object.keys(a))
      if (key !== "L" && !main.has(key)) delete a[key];
    for (const [key, v] of Object.entries(fresh))
      if (key !== "L" && !main.has(key)) {
        const bonus =
          level >= 1
            ? Object.values(B.gemrefineattribute).find(
                (x) =>
                  [2, 3].includes(x.classification) &&
                  x.attribute === Number(key),
              )
            : null;
        a[key] = v + Number(bonus?.levelup?.[0] || 0);
      }
    if (level >= 3) {
      const attr = pick(gen.attribute4),
        cfg = Object.values(B.gemrefineattribute).find(
          (x) => x.classification === 4 && x.attribute === attr,
        );
      if (cfg)
        a["j_" + attr] = crypto.randomInt(
          cfg.levelup[0],
          (cfg.levelup[1] ?? cfg.levelup[0]) + 1,
        );
    }
  } else
    for (const c of cf.attribute) {
      if (c < 4) {
        for (const key of Object.keys(a)) {
          if (
            Object.values(B.gemrefineattribute).some(
              (x) => x.classification === c && x.attribute === Number(key),
            )
          ) {
            const x = Object.values(B.gemrefineattribute).find(
              (x) => x.classification === c && x.attribute === Number(key),
            );
            a[key] += Number(x.levelup[0]);
          }
        }
      } else {
        for (const key of Object.keys(a))
          if (key.startsWith("j_")) delete a[key];
        const options = String(gen.attribute4)
            .split("|")
            .map((x) => Number(x.split(",")[0])),
          attr = chosenAttribute || pick(gen.attribute4);
        if (!options.includes(attr)) return fail("精炼词条不属于该宝石");
        const x = Object.values(B.gemrefineattribute).find(
          (x) => x.classification === 4 && x.attribute === attr,
        );
        a["j_" + attr] = crypto.randomInt(x.levelup[0], x.levelup[1] + 1);
      }
    }
  a.L = secondary ? level : Math.min(3, level + 1);
  let uid = id;
  store.update((role) => {
    role.curGold -= cf.gold_price;
    for (const [key, n] of Object.entries(ids)) take(role, key, n);
    for (const [key, n] of Object.entries(items)) role.itemObj[key] -= n;
    if (secondary || level >= 3) {
      role.gemPending ||= {};
      role.gemPending[id] = a;
    } else {
      take(role, id, 1);
      uid = add(role, row[0], 1, a);
    }
    if (power > cf.cost)
      role.itemObj[10831] = (role.itemObj[10831] || 0) + power - cf.cost;
    role.gemData.jc =
      !secondary && level >= 3
        ? (refineCount + 1) % guaranteeEvery
        : refineCount;
  });
  return {
    eRet: 1,
    newGemId: uid,
    ...(secondary || level >= 3 ? { newGemAttr: a } : {}),
    gemJc: store.get().gemData.jc,
  };
}
module.exports = { rpc, add, choices, migrate };
