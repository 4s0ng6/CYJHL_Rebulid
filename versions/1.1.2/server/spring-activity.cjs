const {tables} = require('./config/battle-config.json');
const inventory = require('./gameplay-inventory.cjs');
const exchange = require('./activity-exchange.cjs');
const {integer}=require('./consumable-quantity.cjs');
const schedule = require('./activity-schedule.cjs');
const methods = new Set(['getSpringSevenDayData','springSevenDaysAwards','receiveSpringAccReward',
  'getSpringCelebrateData','putSpringSpark','lightSpringSpark','getSpringChallengeData',
  'receiveSpringChallenge','getSpringExchangeShop','exchangeSpringShop']);
const dayOf = now => Math.floor((now + 8 * 3600000) / 86400000);
function saved(role) {
  const state = role.springActivity;
  if (state === undefined) return {version:1,claimed:0,lastDay:0,paid:0,received:false,sparks:0,lit:0,awards:[],exchange:{}};
  if (state?.version !== 1 || ![state.claimed,state.lastDay,state.paid].every(n => Number.isSafeInteger(n) && n >= 0) ||
      state.claimed > 7 || typeof state.received !== 'boolean' ||
      ![state.sparks,state.lit].every(n => Number.isSafeInteger(n) && n >= 0) ||
      !Array.isArray(state.awards) || new Set(state.awards).size!==state.awards.length ||
      !state.awards.every(id=>Number.isSafeInteger(id) && Object.hasOwn(tables.challenge_reward,id)) ||
      !state.exchange || Array.isArray(state.exchange) || typeof state.exchange !== 'object' ||
      !Object.entries(state.exchange).every(([id,n])=>Number.isInteger(n) && n >= 0 && n <= tables.firework_exchange[id]?.limit))
    throw Error('焰火贺岁记录无效，原记录已保留');
  return state;
}
function view(state,window,now) {
  const sevendayArr = Object.values(tables.active_signup).map(({id}) =>
    id <= state.claimed ? 2 : Number(window.playing && id === state.claimed+1 && dayOf(now) > state.lastDay));
  return {eRet:1,sevendayArr,endTime:window.playEnd,accRecharge:state.paid,
    accRechargeState:state.received ? 2 : Number(state.paid >= tables.constant[436].Date)};
}
function recordPaid(role,price,now = Date.now()) {
  if (!price || !schedule.playWindow(60,now).playing) return;
  const state = saved(role), next = state.paid + price;
  if (!Number.isSafeInteger(price) || price < 0 || !Number.isSafeInteger(next)) throw Error('焰火贺岁累计金额无效');
  role.springActivity = {...state,paid:next};
}
function grant(role,rewards,multiplier = 1) {
  const result = {};
  for (const [id,quantity] of inventory.parse(rewards)) {
    const count = quantity * multiplier;
    if (!tables.item[id] || !Number.isSafeInteger(count) || count < 1 ||
        !inventory.canCredit(role,id,count)) throw Error('焰火贺岁奖励无效');
    inventory.change(role,id,count);
    result[id] = (result[id] || 0)+count;
  }
  return result;
}
function challenges(state) {
  return Object.values(tables.challenge_reward).map(row => [row.id,Math.min(state.lit,row.challenge[1]),
    state.awards.includes(row.id) ? 2 : Number(state.lit >= row.challenge[1])]);
}
function rpc(method,p) {
  if (!methods.has(method)) return null;
  try {
    const now = Date.now(), window = schedule.playWindow(60,now);
    if (!window.open) throw Error('焰火贺岁尚未开放或已经结束');
    const store = require('./store.cjs'), role = store.get();
    if (p?.roleID !== undefined && integer(p.roleID) !== role.roleID) throw Error('角色不匹配');
    const initial = saved(role);
    // 6000517 leaves one more day for fireworks and exchange. NewYear23
    // also allows a previously earned cumulative reward after its timer ends.
    if (method==='springSevenDaysAwards' && !window.playing) throw Error('春节签到已结束');
    if (method === 'getSpringSevenDayData') return view(initial,window,now);
    if (method === 'getSpringCelebrateData') return {eRet:1,sparkNum:initial.sparks,endTime:window.end};
    if (method === 'getSpringChallengeData') return {eRet:1,springChallengeData:challenges(initial)};
    if (method === 'getSpringExchangeShop') return {eRet:1,...exchange.view(tables.firework_exchange,initial.exchange)};
    let rewardArray, extra;
    const after = store.update(next => {
      const state = saved(next);
      if (method === 'springSevenDaysAwards') {
        if (!Number.isInteger(p?.index) || state.claimed !== p.index || state.claimed >= 7 || dayOf(now) <= state.lastDay)
          throw Error('当前无法领取该日签到奖励');
        rewardArray = grant(next,tables.active_signup[state.claimed+1].reward1);
        next.springActivity = {...state,claimed:state.claimed+1,lastDay:dayOf(now)};
      } else if (method === 'receiveSpringAccReward') {
        if (state.received || state.paid < tables.constant[436].Date) throw Error('累计充值奖励尚不可领或已经领取');
        rewardArray = grant(next,tables.constant_reward[2].reward);
        next.springActivity = {...state,received:true};
      } else {
        next.springActivity = state;
        if (method === 'putSpringSpark') {
          const id = tables.constant[437].Date;
          if (!Number.isSafeInteger(state.sparks+1) || !inventory.pay(next,[[id,1]])) throw Error('没有可放入的火花');
          extra = {sparkNum:++state.sparks};
        } else if (method === 'lightSpringSpark') {
          const times = Math.floor(state.sparks/3);
          if (!times || !Number.isSafeInteger(state.lit+times)) throw Error('需要至少三枚火花');
          state.sparks -= times*3;
          state.lit += times;
          rewardArray = grant(next,tables.constant_reward[1].reward,times);
          extra = {sparkNum:state.sparks};
        } else if (method === 'receiveSpringChallenge') {
          const row = tables.challenge_reward[integer(p.id)];
          if (!row || state.lit < row.challenge[1] || state.awards.includes(row.id)) throw Error('当前无法领取焰火挑战奖励');
          rewardArray = grant(next,row.reward);
          state.awards.push(row.id);
          extra = {springChallengeData:challenges(state)};
        } else {
          extra = exchange.exchange(next,tables.firework_exchange,state.exchange,p.id);
        }
      }
    });
    return {eRet:1,rewardArray,...(extra || {sevenDaysArr:view(saved(after),window,now).sevendayArr})};
  } catch (error) { return {eRet:0,localUnsupported:true,message:error.message}; }
}
module.exports = {recordPaid,rpc};
