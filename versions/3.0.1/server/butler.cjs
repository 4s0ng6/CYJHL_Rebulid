const {highestSkillLevel}=require('./martial-evaluation.cjs');
const B = require("./config/battle-config.json").tables;
const C = require("./config/constants.json");
const {integer} = require('./consumable-quantity.cjs');
const helpers = Object.keys(B.helper).map(Number);
const day = 86400000, zone = 8 * 3600000;
const midnight = now => Math.floor((now + zone) / day) * day - zone;
const used = (h,now) => h.taskDay === midnight(now) ? h.usedTasks || 0 : 0;
const canUse = (h,id) => B.helper[id] && (B.helper[id].price === 0 || h.helperIdArr?.includes(id));
const validHour = hour => Number.isInteger(hour) && hour >= 0 && hour <= 23;
const nonnegative = n => Number.isSafeInteger(n) && n >= 0;
function validDispatch(h) {
  const {dispatchTime:start = 0, dispatchEndTime:end = 0, dispatchReward:reward} = h;
  if (!nonnegative(start) || !nonnegative(end)) return false;
  if (!start) return end === 0 && reward == null;
  // The saved quote belongs to the dispatch. Never recalculate a damaged
  // quote with today's character or replace an unfinished job on a timer.
  return end > start && reward && typeof reward === 'object' && !Array.isArray(reward) &&
    Object.keys(reward).length === 3 && [4001,4002,4003].every(id => nonnegative(reward[id]));
}

// DelegateModel reads a complete view. A missing record grants neither helpers
// nor a subscription, and an existing expiry is never renewed by logging in.
function view(h, now = Date.now()) {
  return {
    helperId:1, helperIdArr:[], dueTime:0, task:null, taskArr:[], noticeArr:[], noticeIndex:0,
    template:null, dispatchTime:0, dispatchEndTime:0, autoTime:0, evaluate:0, evaluateType:1,
    mapId:1147, type:-1, noticeRtm:0, templateInitTime:0, templateTask:{}, taskNum:{},
    matureArr:[], helperRewardArr:[], e:0, tgd:{}, ...h,
    canTaskNum:Math.max(0,C[420]-used(h,now)), canNoticeNum:1, curTime:midnight(now),
  };
}
function plan(role, rows, now = Date.now()) {
  const h=role.housekeeper;
  if (!h || !canUse(h,h.helperId ?? 1)) return null;
  if (!Array.isArray(rows) || !rows.length || rows.length > 4) return null;
  const seen = new Set();
  let count = 0,
    minutes = 0;
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 2) return null;
    const [id, n] = row,
      cf = B.AutoDailyTask[id];
    if (
      !Number.isSafeInteger(id) || !cf || id < 1 || id > 4 ||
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
  if (count > view(h,now).canTaskNum) return null;
  const level = highestSkillLevel(role);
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
  const speed = Number(B.helper[h.helperId ?? 1].saveTime) || 1;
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
  h.usedTasks = used(h,now) + p.count;
  h.taskDay = midnight(now);
}
function tick(role, now = Date.now()) {
  const h = role.housekeeper;
  if (!h.template?.length || !validHour(h.autoTime) || h.dispatchTime || !(h.dueTime > now)) return false;
  const start = midnight(now) + h.autoTime * 3600000;
  if (start > now || h.lastAutoDay === midnight(now)) return false;
  const p = plan(role, h.template, now);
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
  const role = store.get(), h = role.housekeeper, now = Date.now();
  if (h === undefined) return {eRet:0, message:'尚未获得管家'};
  if (!h || typeof h !== 'object' || Array.isArray(h) ||
      ['helperIdArr','helperRewardArr'].some(key => h[key] !== undefined && !Array.isArray(h[key])) ||
      ['dueTime','usedTasks','taskDay','lastAutoDay'].some(key => h[key] !== undefined && !nonnegative(h[key])) ||
      (h.usedTasks > 0 && h.taskDay === undefined) || !validDispatch(h))
    return {eRet:0,message:'管家记录异常，已保留原存档'};
  if (tick(role,now)) store.update(r => { r.housekeeper = h; });
  const reply = (extra = {}) => ({eRet:1, housekeeper:view(store.get().housekeeper,now), ...extra});
  const id = integer(p.helperId);
  switch (method) {
    case "getHousekeeper":
      return reply();
    case "getEvaluateData":
      return reply({
        evaluateData:
          role.butlerEvaluations ||
          Object.fromEntries(helpers.map((id) => [id, 0])),
      });
    case "buyHelper": {
      const helper=B.helper[id];
      if (!helper || helper.show?.length || helper.price <= 0) return {eRet:2};
      if (canUse(h,id)) return reply();
      if (!Number.isSafeInteger(role.curGold) || role.curGold < helper.price)
        return {eRet:0,message:'金条不足'};
      store.update(r=>{
        r.curGold-=helper.price;
        (r.housekeeper.helperIdArr ||= []).push(id);
      });
      return reply();
    }
    case "setHelper":
    case "callHelperId":
      if (!canUse(h,id) && !(method === "callHelperId" && id === 0)) return {eRet:2};
      if (method === "setHelper" && h.dispatchTime && now < h.dispatchEndTime) return {eRet:2};
      store.update(r=>{
        if (method === "setHelper") r.housekeeper.helperId=id;
        else r.housekeeper.e=h.e === id ? 0 : id;
      });
      return reply();
    case "buyMonthlyFee": {
      const type=integer(p.type), cost=C[type === 1 ? 434 : 425];
      const dueTime=Math.max(now,h.dueTime ?? 0)+(type === 1 ? 365 : 30)*day;
      if (![0,1].includes(type) || !Number.isSafeInteger(dueTime) ||
          !Number.isSafeInteger(role.curYuanbao) || role.curYuanbao < cost) return {eRet:2};
      store.update((r) => {
        r.curYuanbao -= cost;
        r.housekeeper.dueTime = dueTime;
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
      if (id !== h.helperId || !canUse(h,id) || h.helperRewardArr?.includes(id)) return {eRet:2};
      const [item, n] = B.helper[id].reward;
      if (!B.item[item] || !Number.isSafeInteger(n) || n < 1) return {eRet:2};
      store.update(r=>{
        (r.housekeeper.helperRewardArr ||= []).push(id);
        require('./game.cjs').addItem(r,item,n);
      });
      return reply({rewardArray:{[item]:n}});
    }
    case "dispatch": {
      if (h.dispatchTime) return { eRet: 3 };
      const prepared = plan(role, p.taskArr, now);
      if (!prepared) return { eRet: 2 };
      if (!(h.dueTime > now)) return { eRet: 7 };
      store.update((r) => {
        begin(r, prepared, now);
        r.housekeeper.mapId = [1147, 1118, 1119, 1120].includes(Number(p.mapId))
          ? Number(p.mapId)
          : 1147;
      });
      return reply({ note: { eco: { yuanbao: role.curYuanbao || 0 } } });
    }
    case "setTemplateData": {
      const prepared=plan(role,p.template,now);
      if (
        !Array.isArray(p.template) ||
        !validHour(p.autoTime) ||
        (p.template.length && !prepared)
      )
        return { eRet: 2 };
      store.update((r) => {
        const v = r.housekeeper;
        v.template = structuredClone(p.template);
        v.autoTime = p.autoTime;
        v.templateInitTime = now;
        v.templateTask = prepared?.task || {};
      });
      return reply();
    }
    case "dispatchAward": {
      if (!h.dispatchTime || now < h.dispatchEndTime) return { eRet: 2 };
      const rewardArray = h.dispatchReward;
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
      return { eRet: 2, housekeeper: view(h,now) };
  }
}
module.exports = {rpc, view, plan};
