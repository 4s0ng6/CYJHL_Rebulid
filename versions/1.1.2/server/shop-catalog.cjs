const B = require('./config/battle-config.json').tables;
const inventory = require('./gameplay-inventory.cjs');
const DAY = 86400000, day = now => Math.floor((now + 8 * 3600000) / DAY);
const week = now => Math.floor((day(now) + 3) / 7);
const windowFor = (id, now) => require('./activity-schedule.cjs').windowFor(id, now);
const timedShelf = 10001;

const giftEvents=require('./shop-campaigns.cjs').campaigns(B);
function salesWindow(id,now,playingOnly) {
  if (!playingOnly) return windowFor(id,now);
  const w=require('./activity-schedule.cjs').playWindow(id,now);
  return {...w,end:w.playEnd,open:w.playing};
}
function giftWindow(row, now) {
  if (!row.begintime && !row.endtime) return windowFor(34, now);
  const spec=giftEvents.get(row.id);
  // Retain the separately configured shelf for undetermined historical rows.
  return spec?salesWindow(spec.activity,now,spec.playingOnly):windowFor(timedShelf,now);
}
function giftParent(scope,now) {
  return salesWindow({gift:34,spring:60,anniversary:73}[scope],now,scope==='spring');
}
function giftActive(id,now) {
  return [...giftEvents.values()].some(spec=>id===spec.activity && salesWindow(id,now,spec.playingOnly).open);
}
function count(role, key, period) {
  const entry = role.localShop?.counts?.[key];
  if (entry===undefined) return 0;
  if (!entry || !Number.isSafeInteger(entry.num) || entry.num < 0 || !Number.isSafeInteger(entry.period) || entry.period<0)
    throw Error('现有商城限购记录无效');
  return entry.period === period ? entry.num : 0;
}
function market(role, now) {
  return Object.values(B.mall).filter(row => !row.shopbegin.length || windowFor(timedShelf, now)?.open).map(row => {
    const period = day(now), used = count(role, 'market-' + row.ID, period);
    return [row.ID,row.Type,row.Name,row.Description,row.Data,row.Price,row.Num,Number(row.Num > 0),used,0,row.icon];
  });
}
function recharge(role, row, now) {
  const double = windowFor(63, now), bonus = windowFor(49, now);
  const used = double?.open ? count(role, 'double-' + row.ID, double.start) : 0;
  const upTimes = double?.open ? Math.max(0, row.Up_times - used) : 0;
  const getGold = upTimes ? row.Up_Number2 : bonus?.open && row.up ? row.Up_Number : row.Number;
  return {ID:row.ID,nameID:row.TextID,getGold,yuanbao:row.yuanbao,money:row.Price,up:upTimes || bonus?.open ? row.up : 0,upTimes};
}
// The old gift_time award IDs refer to different items in the bundled item
// table. These four rewards are explicit in the offer's original description.
const timedRewards = {1:[[1,1829]],2:[[4003,50000],[6847,1]],3:[[4584,6]],5:[[6658,10],[3092,2],[3333,1]]};
function timedGifts(role,now) {
  const window=windowFor(11,now);
  if (!window?.open) return [];
  return Object.keys(timedRewards).map(id=>{
    const row=B.gift_time[id], key='timed-'+id, period=row.type===1?day(now):window.start;
    const product=B.recharge[row.recharge_id];
    return {id:row.id,ID:product.ID,des:row.description,nameID:row.TextID,getGold:product.Number,money:row.Price,
      time:window.end,sold:count(role,key,period)>=row.limit,period,key,limit:row.limit,rewards:timedRewards[id]};
  });
}
function giftRows(role, scope, now) {
  const table = {gift:B.gift_permanent, spring:B.active_store, anniversary:B.anniversary_pass_gift}[scope];
  const parent = giftParent(scope,now);
  if (!parent?.open) return [];
  const list = [];
  for (const row of Object.values(table)) {
    const window = scope === 'gift' ? giftWindow(row, now) : parent;
    if (!window?.open) continue;
    // This channel-specific entry has an additional server-only random drop.
    if (scope === 'gift' && (row.server !== 0 || row.drop !== '0')) continue;
    const period = row.limit === 1 ? day(now) :
      scope === 'gift' && row.limit === 2 ? week(now) : window.start;
    const used = count(role, scope + '-' + row.id, period);
    // StoreItem counts down to giftDatas[i][10]. Use the same UTC+8
    // periods as the purchase ledger, capped by any earlier campaign close.
    let end = window.end;
    if (scope === 'gift') {
      end = Math.min(end, parent.end);
      if (row.limit === 1 || row.limit === 2) {
        const nextDay = row.limit === 1 ? period + 1 : (period + 1) * 7 - 3;
        end = Math.min(end, nextDay * DAY - 8 * 3600000);
      }
    }
    list.push({row,period,used,end});
  }
  return list.sort((a,b) => (a.row.order ?? a.row.id) - (b.row.order ?? b.row.id));
}
function giftView(role, scope, now) {
  return giftRows(role, scope, now).map(({row,used,end}) => scope === 'spring'
    ? [row.id,row.name1,row.name2,row.description,row.num,row.award,row.ingots_price,used,row.buy_price]
    : [row.id,row.name1 || row.name,row.name2 || row.name,row.description,row.num,row.award,row.picture,
       scope === 'gift' ? row.buy_price : row.price,used,0,end,row.discount || 0]);
}
function newcomer(role, now) {
  const start = role.localShop?.newcomerStart;
  if (start === undefined || !windowFor(35, now)?.open) return null;
  if (!Number.isSafeInteger(start) || start < 0) throw Error('现有新手礼包日期无效');
  const today = day(now), firstDay = day(start);
  return {start,end:(firstDay+7)*DAY-8*3600000,stage:today-firstDay+1};
}
function newcomerView(role, now) {
  const run = newcomer(role, now);
  if (!run || run.stage > 7 || run.stage < 1) return {eRet:0,message:'新手七日礼包已结束'};
  return {eRet:1,activityTime:run.end,gifts:Object.fromEntries(Object.values(B.limitgift).map(row => {
    const used = count(role, 'newcomer-' + row.id, run.start);
    return [row.id,{a:Object.fromEntries(inventory.parse(row.award)),n:row.name,p:row.Price,
      s:used ? 2 : row.day > run.stage ? 3 : row.Price ? 0 : 1,d:(day(run.start)+row.day-1)*DAY-8*3600000}];
  }))};
}
function serverGifts(role, now) {
  const store = require('./store.cjs'), realm = store.serverID(), window = windowFor(86,now);
  if (!window?.open) throw Error('八方献宝活动已结束');
  const period = window.start, key = id => 'servergift-'+realm+'-'+id;
  const gifts = {}, serverGiftNumMap = {};
  for (const row of Object.values(B.servergift)) {
    const used = count(role,key(row.id),period), claimed = {};
    for (let i=1; i<=row.gift.length; i++) claimed[i] = count(role,key(row.id)+'-box-'+i,period);
    gifts[row.id] = [row.iten,row.price,row.sale,row.gift,row.gift_item,used,claimed];
    serverGiftNumMap[row.id] = 0;
  }
  // Preserve purchases made in this realm even if a buyer later transfers.
  store.withGlobal(() => {
    for (const entry of store.globalList()) store.withRole(entry.roleID,() => {
      const buyer = String(entry.roleID)===String(role.roleID) ? role : store.get();
      for (const id of Object.keys(gifts)) serverGiftNumMap[id] += count(buyer,key(id),period);
    });
  });
  return {gifts,serverGiftNumMap,period,key};
}
module.exports = {B,DAY,day,windowFor,count,market,recharge,timedGifts,giftRows,giftView,newcomer,newcomerView,serverGifts,
  giftParent,giftActive};
