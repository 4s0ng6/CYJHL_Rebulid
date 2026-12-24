const crypto = require("crypto"),
  store = require("./store.cjs"),
  T = require("./config/tables.json"),
  B = require("./config/battle-config.json").tables;
const fail = (message) => ({ eRet: 0, localUnsupported: true, message });
const {integer, quantity} = require("./consumable-quantity.cjs");
const {stackSize, bindings} = require('./role-gems.cjs');
const pending = (role,id) => Object.hasOwn(role.gemPending || {},id);
function validAttributes(value) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).some(key => key !== 'L') && Object.entries(value).every(([key,n]) =>
      key === 'L' ? Number.isInteger(n) && n >= 0 && n <= 3 :
        /^(?:j_)?[1-9]\d*$/.test(key) && Number.isSafeInteger(n));
}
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
// Index eligible stacks once per grant, never rewrite or renumber old rows on
// login. A pending preview, a lock or an equipment binding owns its exact ID.
function grantCrystals(role, before) {
  if (role.gemData === undefined) role.gemData = {bd:[0,0], jc:0};
  const bag = role.gemData;
  if (!bag || typeof bag !== 'object' || Array.isArray(bag)) throw Error('魂晶记录异常');
  const stacks = new Map(), key = (id,a) => JSON.stringify([id,Object.entries(a).sort()]);
  let last = 20000000;
  for (const [uid,row] of Object.entries(bag)) {
    if (!/^[1-9]\d*$/.test(uid) || !Number.isSafeInteger(+uid)) continue;
    last = Math.max(last,+uid);
    if (!stackSize(row) || row[2] !== 0 || bindings(row).length || row[4] || pending(role,uid)) continue;
    const signature=key(row[0],row[1]);
    if (!stacks.has(signature)) stacks.set(signature,+uid);
  }
  return (id,a=attrs(id)) => {
    const signature=key(id,a), uid=stacks.get(signature);
    if (uid && (bag[uid][5] ?? 1) < Number.MAX_SAFE_INTEGER) {
      bag[uid][5]=(bag[uid][5] ?? 1)+1;
      return uid;
    }
    do { if (!Number.isSafeInteger(++last)) throw Error('魂晶编号超出安全范围'); }
    // The client still references the inputs until it applies this response.
    while (pending(role,last) || (before && Object.hasOwn(before,last)));
    bag[last]=[id,a,0,[],0,1];
    stacks.set(signature,last);
    return last;
  };
}
function available(row) {
  const n = stackSize(row);
  return n && !row[4] && T.item[row[0]]?.Type === 25 && validAttributes(row[1])
    ? n - bindings(row).length : 0;
}
function take(role, id, n) {
  const row = role.gemData[id];
  row[5] = stackSize(row) - n;
  if (row[5] === 0) delete role.gemData[id];
}
const {crystals} = require('../client/rules/compatibility.js');
function counts(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const result = {};
  for (const [id, n] of Object.entries(value)) {
    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(+id) || !Number.isInteger(n) || n < 1 || n > 10000)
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
    const id = integer(p.itemID), random = id === crystals.random;
    if (id === 10942) {
      const {amount,openBoxes,MAX_BATCH}=require('./fixed-gift-transaction.cjs');
      const goods=[10938,10939,10940],owned=amount(r,id);
      if(T.item[id]?.Effect!==18||T.item[id].Data1!==id||!Number.isSafeInteger(owned)||owned<1)
        return fail('糖葫芦材料自选包不足或配置异常');
      if(method==='getUsedItemAward')return {eRet:1,awardObj:goods,awardStates:goods.map(()=>0)};
      const choices=method==='chooseUsedItemAward'&&counts(p.cData);
      if(!choices||Object.keys(choices).some(key=>!goods.includes(Number(key))))return fail('请选择糖葫芦食材');
      const n=Object.values(choices).reduce((sum,v)=>sum+v,0);
      if(!n||n>MAX_BATCH||n>owned)return fail('请选择有效的食材数量');
      const selected=goods.flatMap(key=>Array(choices[key]||0).fill(key));
      const reply=openBoxes(id,n,i=>[selected[i],1]);
      return reply.eRet===1?{...reply,cData:reply.rewardArray}:reply;
    }
    if (!random && id !== crystals.select) {
      if (method !== "useItem" && T.item[id]?.Effect === 18)
        return fail("此宝箱缺少可核实的自选奖励，已保留宝箱");
      return null;
    }
    const owned = r.itemObj[id];
    if (!Number.isSafeInteger(owned) || owned < 1) return fail("宝箱数量不足或无效");
    if (random !== (method === "useItem"))
      return fail(random ? "珍品魂晶宝盒须随机开启" : "请先选择魂晶类型");
    if (method === "getUsedItemAward")
      return {eRet:1, awardObj:crystals.basic, awardStates:crystals.basic.map(() => 0)};

    const cData = random ? {} : counts(p.cData);
    if (!cData || Object.keys(cData).some(key => !crystals.basic.includes(Number(key))))
      return fail("请选择宝箱内的有效魂晶");
    const n = random ? quantity(p.itemNum, 10000) : Object.values(cData).reduce((sum, v) => sum + v, 0);
    if (!Number.isInteger(n) || n < 1 || n > 10000 || owned < n) return fail("宝箱数量不足");
    const ids = new Set();
    store.update(role => {
      role.itemObj[id] -= n;
      if (random) for (let i = 0; i < n; i++) {
        const gem = crystals.rare[crypto.randomInt(crystals.rare.length)];
        cData[gem] = (cData[gem] || 0) + 1;
      }
      // Each crystal rolls independently. Only identical finished rolls stack.
      const grant=grantCrystals(role);
      for (const [gem, count] of Object.entries(cData))
        for (let i = 0; i < count; i++) ids.add(grant(Number(gem)));
    });
    return {eRet:1, itemID:id, itemNum:n, cData, rewardArray:cData, gemId:[...ids], bd:r.gemData?.bd || [0,0]};
  }
  if (method === "gemLock") {
    const id = integer(p.id);
    if (!(id > 0) || !stackSize(r.gemData?.[id]) || T.item[r.gemData[id][0]]?.Type !== 25)
      return fail("宝石不存在或记录异常");
    store.update((role) => {
      role.gemData[id][4] = role.gemData[id][4] ? 0 : 1;
    });
    return { eRet: 1, gemId: [id] };
  }
  if (method === "gemcombine") {
    if (!Array.isArray(p.ids) || p.ids.length !== 3)
      return fail("合成需要三颗宝石");
    const used = {};
    for (const value of p.ids) {
      const id = integer(value);
      if (!(id > 0)) return fail("合成宝石编号无效");
      used[id] = (used[id] || 0) + 1;
    }
    let cost = 0,
      power = 0;
    for (const [id, n] of Object.entries(used)) {
      const row = r.gemData?.[id],
        cf = row && price(row);
      if (!cf || available(row) < n + Number(pending(r,id)))
        return fail("合成宝石不足、已锁定或已镶嵌");
      cost += cf.price * n;
      power += cf.power * n;
    }
    const cf = Object.values(B.gemcombine).find((x) => x.totalpower === power);
    if (!cf) return fail("没有对应的宝石合成配方");
    if (!Number.isSafeInteger(r.curGold) || r.curGold < cost) return fail("金条不足");
    const counters = r.gemData.bd === undefined ? [0,0] : r.gemData.bd;
    if (!Array.isArray(counters) || counters.length !== 2 ||
        !counters.every(n => Number.isSafeInteger(n) && n >= 0 && n < Number.MAX_SAFE_INTEGER))
      return fail("合成计数异常，已保留原数据");
    const bd = counters.map(n => n + 1);
    let uid;
    store.update((role) => {
      role.curGold -= cost;
      for (const [id, n] of Object.entries(used)) take(role, id, n);
      uid = grantCrystals(role,r.gemData)(pick(cf.drop));
      role.gemData.bd = bd;
    });
    return { eRet: 1, gemId: [uid], bd };
  }
  const id = integer(p.gemId),
    row = r.gemData?.[id];
  if (!row || available(row) < 1 || T.item[row[0]]?.quality !== 3)
    return fail("请选择未锁定、未镶嵌的珍品宝石");
  if (r.gemPending !== undefined && (!r.gemPending || typeof r.gemPending !== 'object' ||
      Array.isArray(r.gemPending) || (pending(r,id) && !validAttributes(r.gemPending[id]))))
    return fail("待替换的精炼记录异常，已保留原数据");
  if (method === "gemRefineReplace") {
    const a = r.gemPending?.[id];
    if (!a) return fail("没有有效的待替换精炼属性");
    let uid = id;
    store.update((role) => {
      delete role.gemPending[id];
      if (stackSize(role.gemData[id]) > 1) {
        take(role, id, 1);
        uid = grantCrystals(role)(row[0], a);
      } else role.gemData[id][1] = a;
    });
    return { eRet: 1, newGemId: uid };
  }
  // Reject obsolete paid modes. A saved preview remains replaceable above.
  if (p.mode) return fail("魂晶操作无效");
  const generation = B.gemgenerate[T.item[row[0]].Data1];
  if (!generation?.attribute4) return fail("缺少魂晶精炼配置，已保留原数据");
  const level = row[1].L === undefined ? 0 : row[1].L;
  if (!Number.isInteger(level) || level < 0 || level > 3) return fail("精炼等级异常");
  const guaranteeEvery = Number(require("./config/constants.json")[604]) || 10,
    refineCount = r.gemData.jc === undefined ? 0 : r.gemData.jc,
    chosenAttribute = p.attrId === undefined ? 0 : integer(p.attrId),
    preview = level >= 3,
    cf = B.gemrefine[Math.min(3, level + 1)],
    ids = counts(p.ids || {}),
    items = counts(p.items || {});
  if (!Number.isSafeInteger(refineCount) || refineCount < 0 || refineCount >= guaranteeEvery)
    return fail("精炼计数异常，已保留原数据");
  if (!Number.isSafeInteger(chosenAttribute) || chosenAttribute < 0) return fail("精炼词条无效");
  if (!preview && pending(r,id)) return fail("请先处理待替换的精炼属性");
  // The original tenth refinement opens SoulSelectTipAlertUI. Selection is
  // optional there, but may only be requested on that guaranteed attempt.
  if (chosenAttribute && (!preview || refineCount !== guaranteeEvery - 1))
    return fail("第十次精炼时才可自选词条");
  if (!ids || !items) return fail("精炼材料参数无效");
  let power = 0;
  for (const [key, n] of Object.entries(ids)) {
    const material = r.gemData?.[key],
      pc = material && price(material);
    // A pending preview and its target reserve the same physical crystal.
    if (!pc || available(material) < n + Number(Number(key) === id || pending(r,key)))
      return fail("精炼宝石材料不足");
    power += pc.refine * n;
  }
  for (const [key, n] of Object.entries(items)) {
    const item = T.item[key];
    if (item?.Effect !== 82 || !Number.isSafeInteger(r.itemObj[key]) || r.itemObj[key] < n)
      return fail("精炼道具材料不足");
    power += item.Data1 * n;
  }
  if (power < cf.cost) return fail("精炼材料不足，需要" + cf.cost + "点");
  if (!Number.isSafeInteger(r.curGold) || r.curGold < cf.gold_price) return fail("金条不足");
  // 10831 can be spent and refunded by the same request. Validate the net
  // balance before consuming gold, materials or the selected crystal.
  const refund = power - cf.cost;
  let refundedBalance;
  if (refund > 0) {
    const balance = r.itemObj[10831] === undefined ? 0 : r.itemObj[10831];
    if (!Number.isSafeInteger(balance) || balance < 0) return fail("精炼材料余额异常，已保留原数据");
    refundedBalance = balance - (items[10831] || 0) + refund;
    if (!Number.isSafeInteger(refundedBalance)) return fail("精炼材料返还超出上限");
  }
  const a = structuredClone(row[1]);
  const attributes = Object.values(B.gemrefineattribute);
  for (const type of cf.attribute) {
    if (type < 4) {
      for (const key of Object.keys(a)) {
        const rule = attributes.find(x => x.classification === type && x.attribute === Number(key));
        if (rule) a[key] += Number(rule.levelup[0]);
      }
      continue;
    }
    const pool = generation.attribute4;
    const attr = chosenAttribute || pick(pool);
    if (!String(pool).split("|").some(pair => Number(pair.split(",")[0]) === attr))
      return fail("精炼词条不属于该宝石");
    const rule = attributes.find(x => x.classification === 4 && x.attribute === attr);
    if (!rule) return fail("精炼词条配置无效");
    for (const key of Object.keys(a)) if (key.startsWith("j_")) delete a[key];
    a["j_" + attr] = crypto.randomInt(rule.levelup[0], rule.levelup[1] + 1);
  }
  a.L = Math.min(3, level + 1);
  if (!validAttributes(a)) return fail("精炼属性超出范围，已保留原数据");
  let uid = id;
  store.update((role) => {
    role.curGold -= cf.gold_price;
    for (const [key, n] of Object.entries(ids)) take(role, key, n);
    for (const [key, n] of Object.entries(items)) role.itemObj[key] -= n;
    if (preview) {
      role.gemPending ||= {};
      role.gemPending[id] = a;
    } else {
      take(role, id, 1);
      uid = grantCrystals(role,r.gemData)(row[0], a);
    }
    if (refund > 0) role.itemObj[10831] = refundedBalance;
    role.gemData.jc = preview ? (refineCount + 1) % guaranteeEvery : refineCount;
  });
  return {
    eRet: 1,
    newGemId: uid,
    ...(preview ? { newGemAttr: a } : {}),
    gemJc: store.get().gemData.jc,
  };
}
module.exports = { rpc };
