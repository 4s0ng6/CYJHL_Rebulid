const B = require("./config/battle-config.json").tables;
const C = require("./config/constants.json");
const YEAR_MS = 365 * 86400000;
const helpers = Object.keys(B.helper).map(Number);
const midnight = (now) => {
  const d = new Date(now + 8 * 3600000);
  return (
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - 8 * 3600000
  );
};
function migrate(role, now = Date.now()) {
  if (role.creationVersion === 1 || role.butlerVersion === 1) return false;
  role.housekeeper = {
    helperId: 1,
    task: null,
    taskArr: [],
    noticeArr: [],
    noticeIndex: 0,
    template: null,
    dispatchTime: 0,
    dispatchEndTime: 0,
    autoTime: 0,
    evaluate: 0,
    evaluateType: 1,
    mapId: 1147,
    type: -1,
    noticeRtm: 0,
    templateInitTime: 0,
    templateTask: {},
    curTime: midnight(now),
    taskNum: {},
    matureArr: [],
    helperRewardArr: [],
    e: 0,
    tgd: {},
    ...role.housekeeper,
    helperIdArr: helpers.slice(),
    dueTime: now + YEAR_MS,
  };
  if (!helpers.includes(Number(role.housekeeper.helperId)))
    role.housekeeper.helperId = 1;
  role.butlerVersion = 1;
  return true;
}
function view(role) {
  const h = structuredClone(role.housekeeper),
    now = Date.now();
  h.canTaskNum = Math.max(
    0,
    (Number(C[420]) || 100) -
      (h.taskDay === midnight(now) ? h.usedTasks || 0 : 0),
  );
  h.canNoticeNum = 1;
  h.curTime = midnight(now);
  return h;
}
function plan(role, rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 4) return null;
  const seen = new Set();
  let count = 0,
    minutes = 0;
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 2) return null;
    const [id, n] = row,
      cf = B.AutoDailyTask[id];
    if (
      !cf ||
      id > 4 ||
      !Number.isSafeInteger(n) ||
      n < 1 ||
      n > 10 ||
      seen.has(id) ||
      (id === 4 && n !== 1)
    )
      return null;
    seen.add(id);
    if (id < 4) count += n * 10;
    minutes += cf.timecost * n;
  }
  if (count > view(role).canTaskNum) return null;
  const level = Math.max(...Object.values(role.skillMap).map((s) => s[0]));
  const circle =
    Object.values(B.circle_task).find(
      (r) => level >= r.low_limit && level < r.limit,
    ) || Object.values(B.circle_task).at(-1);
  const task = {};
  for (const [id, n] of rows)
    if (id < 4) {
      const pool = (id === 2 ? circle.FightNpc : circle.TalkNpc).filter(
        (id) => B.npcPos[id],
      );
      if (!pool.length) return null;
      task[id] = Array.from(
        { length: n * 10 },
        (_, i) => pool[i % pool.length],
      );
    }
  const speed = Number(B.helper[role.housekeeper.helperId].saveTime) || 1;
  return {
    task,
    rows: structuredClone(rows),
    count,
    duration: minutes * 60000 * speed,
    reward: {
      4001: (circle._Money._value[0] - circle._Money.offset) * count,
      4002: (circle._Exp._value[0] - circle._Exp.offset) * count,
      4003: (circle._Potential._value[0] - circle._Potential.offset) * count,
    },
  };
}
function begin(role, p, now) {
  const h = role.housekeeper;
  h.task = p.task;
  h.taskArr = p.rows;
  h.dispatchTime = now;
  h.dispatchEndTime = now + p.duration;
  h.type = 1;
  h.dispatchReward = p.reward;
  h.taskDay = midnight(now);
  h.usedTasks = (h.usedTasks || 0) + p.count;
}
function tick(role, now = Date.now()) {
  const h = role.housekeeper;
  if (h.taskDay !== midnight(now)) {
    h.taskDay = midnight(now);
    h.usedTasks = 0;
  }
  if (!h.template?.length || h.dispatchTime || h.dueTime <= now) return false;
  const start = midnight(now) + h.autoTime * 3600000;
  if (start > now || h.lastAutoDay === midnight(now)) return false;
  const p = plan(role, h.template);
  if (!p) return false;
  begin(role, p, start);
  h.lastAutoDay = midnight(now);
  return true;
}
const methods = new Set([
  "getHousekeeper",
  "setHelper",
  "buyHelper",
  "buyMonthlyFee",
  "getEvaluateData",
  "pushEvaluateData",
  "getHelperCallList",
  "callHelperId",
  "receiveHelperReward",
  "dispatch",
  "dispatchAward",
  "setTemplateData",
  "receiveNotice",
]);
function rpc(method, p = {}) {
  if (!methods.has(method)) return null;
  const store = require("./store.cjs");
  let role = store.get();
  if (role.creationVersion === 1 && !role.housekeeper)
    return {eRet:0, message:'尚未获得管家'};
  const candidate = structuredClone(role);
  migrate(candidate);
  tick(candidate);
  if (JSON.stringify(candidate) !== JSON.stringify(role))
    role = store.update((r) => Object.assign(r, candidate));
  const h = role.housekeeper,
    now = Date.now();
  const reply = (extra = {}) => ({
    eRet: 1,
    housekeeper: view(store.get()),
    ...extra,
  });
  const id = Number(p.helperId);
  switch (method) {
    case "getHousekeeper":
      return reply();
    case "getEvaluateData":
      return reply({
        evaluateData:
          role.butlerEvaluations ||
          Object.fromEntries(helpers.map((id) => [id, 0])),
      });
    case "buyHelper":
    case "setHelper":
    case "callHelperId":
      if ((method === "callHelperId" && id === 0) || helpers.includes(id)) {
        if (method === "setHelper" && h.dispatchTime && now < h.dispatchEndTime)
          return { eRet: 2 };
        store.update((r) => {
          if (method === "setHelper") r.housekeeper.helperId = id;
          if (method === "callHelperId")
            r.housekeeper.e = r.housekeeper.e === id ? 0 : id;
        });
        return reply();
      }
      return { eRet: 2 };
    case "buyMonthlyFee": {
      const year = Number(p.type) === 1,
        cost = Number(C[year ? 434 : 425]);
      if (![0, 1].includes(Number(p.type)) || role.curYuanbao < cost)
        return { eRet: 2 };
      store.update((r) => {
        r.curYuanbao -= cost;
        r.housekeeper.dueTime =
          Math.max(now, r.housekeeper.dueTime) + (year ? 365 : 30) * 86400000;
      });
      return reply();
    }
    case "pushEvaluateData":
      if (!helpers.includes(id) || ![1, 2].includes(Number(p.type)))
        return { eRet: 2 };
      store.update((r) => {
        r.butlerEvaluations ||= {};
        r.butlerEvaluations[id] =
          (r.butlerEvaluations[id] || 0) + (Number(p.type) === 1 ? 1 : -1);
      });
      return reply();
    case "getHelperCallList":
      return reply({
        callData: Object.fromEntries(
          helpers.map((id) => [id, h.e === id ? 1 : 0]),
        ),
      });
    case "receiveHelperReward": {
      if (!helpers.includes(id) || h.helperRewardArr.includes(id))
        return { eRet: 2 };
      const [item, n] = B.helper[id].reward,
        rewardArray = item ? { [item]: n } : {};
      store.update((r) => {
        r.housekeeper.helperRewardArr.push(id);
        if (item) require("./game.cjs").addItem(r, item, n);
      });
      return reply({ rewardArray });
    }
    case "dispatch": {
      if (h.dispatchTime) return { eRet: 3 };
      const prepared = plan(role, p.taskArr);
      if (!prepared) return { eRet: 2 };
      if (h.dueTime <= now) return { eRet: 7 };
      store.update((r) => {
        begin(r, prepared, now);
        r.housekeeper.mapId = [1147, 1118, 1119, 1120].includes(Number(p.mapId))
          ? Number(p.mapId)
          : 1147;
      });
      return reply({ note: { eco: { yuanbao: role.curYuanbao || 0 } } });
    }
    case "setTemplateData": {
      if (
        !Array.isArray(p.template) ||
        !Number.isInteger(p.autoTime) ||
        p.autoTime < 0 ||
        p.autoTime > 23 ||
        (p.template.length && !plan(role, p.template))
      )
        return { eRet: 2 };
      store.update((r) => {
        const v = r.housekeeper;
        v.template = structuredClone(p.template);
        v.autoTime = p.autoTime;
        v.templateInitTime = now;
        v.templateTask = plan(r, p.template)?.task || {};
      });
      return reply();
    }
    case "dispatchAward": {
      if (!h.dispatchTime || now < h.dispatchEndTime) return { eRet: 2 };
      const rewardArray = h.dispatchReward || {};
      store.update((r) => {
        for (const [item, n] of Object.entries(rewardArray))
          require("./game.cjs").addItem(r, Number(item), n);
        Object.assign(r.housekeeper, {
          task: null,
          taskArr: [],
          dispatchTime: 0,
          dispatchEndTime: 0,
          type: -1,
          dispatchReward: null,
        });
      });
      return reply({ rewardArray, addEvil: 0 });
    }
    case "receiveNotice":
      return { eRet: 2, housekeeper: view(role) };
  }
}
module.exports = { migrate, rpc, YEAR_MS, helpers, plan };
