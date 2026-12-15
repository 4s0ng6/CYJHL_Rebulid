const store = require("./store.cjs"),
  B = require("./config/battle-config.json").tables,
  T = require("./config/tables.json");
const fail = (message) => ({ eRet: 0, localUnsupported: true, message });
function counters(r, id) {
  const day = new Date().toISOString().slice(0, 10),
    saved = r.instanceCounts?.[id];
  return saved?.day === day
    ? saved
    : {
        day,
        left: B.fuben[id].ChallengeTimes,
        buy: B.fuben[id].BuyTimes,
        vip: B.fuben[id].VIPTimes,
      };
}
function rpc(method, p) {
  if (
    ![
      "getCopyData",
      "EneterCopy",
      "BuyChallengeCount",
      "LeaveCopy",
      "sweepCopy",
    ].includes(method)
  )
    return null;
  const r = store.get(),
    id = Number(p.copyID),
    cfg = B.fuben[id];
  if (!cfg) return fail("副本不存在");
  const c = counters(r, id),
    state = Number(p.state),
    level = state - 1;
  if (method === "getCopyData")
    return {
      eRet: 1,
      copyArr: [
        c.left,
        c.vip,
        c.buy,
        cfg.Spawn.filter(Boolean).length,
        id,
        [0, 1, 2, 3].map((i) =>
          r.instanceCleared?.[id]?.includes(i + 1) ? 1 : 0,
        ),
      ],
    };
  if (method === "BuyChallengeCount") {
    const n = Number(p.buyCount);
    if (!Number.isInteger(n) || n < 1 || n > c.buy + c.vip)
      return fail("今日可购买次数不足");
    const free = Math.min(c.vip, n),
      cost = (n - free) * cfg.Price;
    if (r.curGold < cost) return fail("金条不足");
    store.update((role) => {
      role.curGold -= cost;
      role.instanceCounts ||= {};
      role.instanceCounts[id] = {
        ...c,
        left: c.left + n,
        vip: c.vip - free,
        buy: c.buy - (n - free),
      };
    });
    return { eRet: 1, copyID: id };
  }
  if (method === "EneterCopy") {
    if (!Number.isInteger(state) || !cfg.Spawn[level])
      return fail("该难度没有原游戏副本地图");
    if (r.baseValueAy[18] < (cfg.exp[level] || 0))
      return { eRet: 5, copyID: id, state };
    if (r.instanceRun?.id === id && r.instanceRun?.state === state)
      return { eRet: 1, copyID: id, state };
    if (c.left < 1) return fail("今日挑战次数不足");
    store.update((role) => {
      role.instanceCounts ||= {};
      role.instanceCounts[id] = { ...c, left: c.left - 1 };
      role.instanceRun = { id, state, kills: {}, started: Date.now() };
    });
    return { eRet: 1, copyID: id, state };
  }
  if (method === "LeaveCopy") {
    const run = r.instanceRun;
    if (!run || run.id !== id) return fail("没有正在进行的该副本");
    const rewardArray = {};
    let liveness = 0;
    store.update((role) => {
      for (const [npc, n] of Object.entries(run.kills)) {
        const drop = B.fubennpcdrop[npc];
        if (!drop) continue;
        for (const suffix of ["", "1"]) {
          const item = Number(drop["item" + suffix]),
            amount = Number(drop["num" + suffix]);
          if (!T.item[item] || !amount || T.item[item].Type === 1) continue;
          for (let i = 0; i < n; i++)
            if (Math.random() * 100 < Number(drop["probability" + suffix]))
              rewardArray[item] = (rewardArray[item] || 0) + amount;
        }
      }
      for (const [item, n] of Object.entries(rewardArray))
        role.itemObj[item] = (role.itemObj[item] || 0) + n;
      if (run.kills[cfg.Unlock[run.state]]) {
        liveness = require('./shop-pass.cjs').cleared(role,2,id);
        role.instanceCleared ||= {};
        role.instanceCleared[id] = [
          ...new Set([...(role.instanceCleared[id] || []), run.state]),
        ];
      }
      delete role.instanceRun;
    });
    return { eRet: 1, rewardArray, liveness };
  }
  const n = Number(p.sweepCount || 1);
  if (!cfg.Spawn[level] || !r.instanceCleared?.[id]?.includes(state))
    return fail("请先通关该难度后再扫荡");
  if (!Number.isInteger(n) || n < 1 || n > c.left) return fail("扫荡次数不足");
  if ((r.monthCardEnd || 0) <= Date.now()) return fail("扫荡需要有效月卡");
  let liveness = 0;
  const rewardArray = {},
    npcs = Object.values(B.fubennpc).find(
      (x) => x.fubenID === id && x.Level === state,
    );
  store.update((role) => {
    for (let i = 1; i <= npcs.total; i++) {
      const drop = B.fubennpcdrop[npcs["npcID" + i]],
        num = n * npcs["num" + i];
      if (!drop) continue;
      for (const suffix of ["", "1"]) {
        const item = Number(drop["item" + suffix]);
        if (T.item[item] && T.item[item].Type !== 1)
          for (let roll = 0; roll < num; roll++)
            if (Math.random() * 100 < Number(drop["probability" + suffix]))
              rewardArray[item] =
                (rewardArray[item] || 0) + Number(drop["num" + suffix] || 0);
      }
    }
    for (const [item, num] of Object.entries(rewardArray))
      role.itemObj[item] = (role.itemObj[item] || 0) + num;
    role.instanceCounts ||= {};
    role.instanceCounts[id] = { ...c, left: c.left - n };
    liveness = require('./shop-pass.cjs').cleared(role,2,id,n);
  });
  return { eRet: 1, copyID: id, state, rewardArray, liveness };
}
function record(role, npc) {
  const run = role.instanceRun;
  if (!run) return;
  const cfg = Object.values(B.fubennpc).find(
      (x) => x.fubenID === run.id && x.Level === run.state,
    ),
    entry =
      cfg &&
      Object.entries(cfg).find(([k, v]) => k.startsWith("npcID") && v === npc);
  if (entry)
    run.kills[npc] = Math.min(
      Number(cfg["num" + entry[0].slice(5)]) || 1,
      (run.kills[npc] || 0) + 1,
    );
}
module.exports = { rpc, record };
