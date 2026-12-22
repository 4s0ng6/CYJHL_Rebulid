const schedule = require('./activity-schedule.cjs');
const {active_order} = require('./config/battle-config.json').tables;
const nativePages = new Set([6,19,35,60,72,80,81,82,85,89,95,96]);
function login() {
  if (require('./store.cjs').get().creationPending) return;
  require('./spring-sword.cjs').login();
  require('./lunar-palace.cjs').login();
  require('./koi-activity.cjs').login();
}
function preserve(role,before) {
  for (const key of ['springActivity','torchActivity','bookmarkActivity','koiActivity','lunarPalace','festivalExchange','goldLottery','spreadFirePack','plumPile','lotteryRebate','templeSigns'])
    if (before[key] !== undefined && role[key] === undefined) role[key]=structuredClone(before[key]);
}
function state(role, now = Date.now()) {
  const sign = require('./sign-in.cjs').activity(role,now);
  const activityList = [...sign.activityList];
  if (require('./inn-rules.cjs').campaign(now)) activityList.push(38);
  let entries;
  try { entries = schedule.editor(now).entries; }
  catch { return {...sign,activityList,paySign:[],localActivityMenus:[],localScheduleError:'限时活动排期无法读取'}; }
  for (const id of nativePages) {
    if (id === 19 || !schedule.windowFor(id,now)?.open) continue;
    if (id === 35) {
      const first = role.localShop?.newcomerStart, day = require('./shop-catalog.cjs').day;
      if (first !== undefined && (!Number.isSafeInteger(first) || day(now) < day(first) || day(now)-day(first) >= 7)) continue;
    }
    activityList.push(id);
  }
  for (const id of [1,27,65,26,9,10]) if (entries.some(row=>row.id===id && row.open)) activityList.push(id);
  const localActivityMenus = Object.values(active_order).filter(row => nativePages.has(row.active) &&
    activityList.includes(row.active)).map(row => row.number);
  if (entries.some(row=>row.open)) localActivityMenus.push(1005);
  const timedGifts=entries.find(row=>row.id===11 && row.open);
  return {...sign,activityList,localActivityMenus,localWeatherWindow:schedule.weatherWindow(now),paySign:timedGifts ? [1,1,timedGifts.end] : [],
    transGiftShow:require('./spread-fire-pack.cjs').red(role,now)};
}
function rpc(method,p) {
  for (const feature of ['./temple-signs.cjs','./spring-activity.cjs','./torch-activity.cjs','./spring-sword.cjs','./spread-fire-pack.cjs','./lottery-rebate.cjs',
    './bookmark-activity.cjs','./koi-activity.cjs','./lunar-palace.cjs','./festival-exchange.cjs','./gold-lottery.cjs','./plum-pile.cjs']) {
    const result = require(feature).rpc(method,p);
    if (result) return result;
  }
  if (!['getAllActivity','getActivityCounts'].includes(method)) return null;
  const now = Date.now(), role = require('./store.cjs').get(), data = state(role,now);
  if (data.localScheduleError) return {eRet:0,localUnsupported:true,message:data.localScheduleError,...data};
  if (method === 'getAllActivity') return {eRet:1,...data,activityShows:[0,0]};
  const {giftActivityIds=[]} = require('./shop-catalog.cjs');
  const exchanges=require('./festival-exchange.cjs').shopByActivity;
  const localActivitySchedule = schedule.editor(now).entries.filter(row=>row.open).map(row => ({
    id:row.id,name:row.name,end:row.end,exchange:exchanges.get(row.id) || 0,forecast:row.id===26,temple:row.id===9 || row.id===10,
    rebate:row.id===65,menu:Object.values(active_order).find(entry=>entry.active === row.id && data.localActivityMenus.includes(entry.number))?.number || 0,
    store:giftActivityIds.includes(row.id) ? 'gift' : [49,63].includes(row.id) ? 'gold' :
      row.id===73 ? 'anniversary' : row.id===86 ? 'treasures' : row.id===11 ? 'timed' : undefined,
  }));
  return {...require('./sign-in.cjs').view(role,now),...data,localActivitySchedule,dataArr:{}};
}
module.exports = {state,rpc,preserve,login};
