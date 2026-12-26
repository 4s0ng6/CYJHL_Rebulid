const store = require('./store.cjs');
const inventory = require('./gameplay-inventory.cjs');
const {integer}=require('./consumable-quantity.cjs');
const {B,DAY,day,windowFor,count,market,recharge,timedGifts,giftParent,giftRows,giftView,newcomer,newcomerView,serverGifts} = require('./shop-catalog.cjs');
const tables = require('./config/tables.json');
const reads = new Set(['GetShopAllActive','GetMarketList','GetPayShowData','GetIosPayShowData',
  'getNewGiftPermanent','getGiftPermanent','refreshGiftAward','getSpringGiftPermanent','getAnniversaryPassGift',
  'getCRLActivityData','getServerGiftData','passCardData','canBuyActivityNum','getPaySginData','getLocalShopRevision']);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validCount = n => Number.isSafeInteger(n) && n >= 0;
function ledger(role) {
  if (role.localShop === undefined) role.localShop = {revision:0,counts:{}};
  const saved = role.localShop;
  if (!record(saved) || !validCount(saved.revision) || !record(saved.counts)) throw Error('现有商城账本无效');
  return saved;
}
function increaseCount(role, key, period, n, limit = Infinity) {
  const num = count(role,key,period) + n;
  if (!validCount(num) || num > limit) throw Error('本期购买次数已用完');
  const counts=ledger(role).counts;
  counts[key] = {...counts[key],period,num};
  return num;
}
function move(role, id, amount) {
  if (!tables.item[id] || !Number.isSafeInteger(amount)) throw Error('商品物品或数量无效');
  const base = {4001:35,4002:18,4003:34}[id];
  let before;
  if (id === 1 || id === 8888) {
    const key = id === 1 ? 'curGold' : 'curYuanbao';
    before = Object.hasOwn(role,key) ? role[key] : 0;
  } else if (base !== undefined) before = role.baseValueAy[base];
  else if (tables.item[id].EquipType) {
    const row = role.PlayerEquip[id];
    if (row !== undefined && (!Array.isArray(row) || row[0] !== 1)) throw Error('装备库存不能合并');
    before = row === undefined ? 0 : row[1];
  } else before = Object.hasOwn(role.itemObj,id) ? role.itemObj[id] : 0;
  if (!validCount(before) || !Number.isSafeInteger(before+amount)) throw Error('现有库存数量无效');
  if (before+amount < 0) throw Error('购买所需的货币或道具不足');
  if (amount>0 && !inventory.canHold(id,before+amount)) throw Error('商品奖励超过持有上限，未扣款');
  inventory.change(role,id,amount);
}
function grant(role, pairs, n) {
  const rewards = {};
  for (const [id,qty] of pairs) {
    if (!Number.isSafeInteger(qty) || qty <= 0) throw Error('原商品奖励数量无效');
    move(role,id,qty*n);
    rewards[id] = (rewards[id] || 0) + qty*n;
  }
  return rewards;
}
function recordPayment(role, price, now) {
  if (!price) return;
  const saved = ledger(role), existing = saved.paidTotal === undefined ? 0 : saved.paidTotal;
  const previous = saved.paidByDay;
  if (!validCount(existing) || !validCount(existing+price) ||
      previous !== undefined && (!record(previous) || !validCount(previous.amount) || !Number.isInteger(previous.day)))
    throw Error('现有购买金额记录无效');
  const daily=(previous?.day===day(now)?previous.amount:0)+price;
  if(!validCount(daily))throw Error('现有当日购买金额记录无效');
  saved.paidTotal = existing + price;
  saved.paidByDay = {...previous,day:day(now),amount:daily};
  require('./spring-activity.cjs').recordPaid(role,price,now);
}
function buy(role, p, now) {
  const n = p.num, scope = p.scope, id = p.id;
  if (!Number.isSafeInteger(n) || n < 1 || n > 999) throw Error('购买数量无效');
  if (scope === 'recharge' || scope === 'timed') {
    const timed=timedGifts(role,now).find(gift=>scope==='timed'?gift.id===id:gift.ID===id);
    if (scope==='timed' && (!timed || timed.sold)) throw Error('限时礼包已结束或已购买');
    const sku=scope==='timed'?timed.ID:id;
    const row = typeof sku==='string' && Object.hasOwn(B.recharge,sku) && B.recharge[sku];
    if (!row || (scope==='recharge' && row.see !== 1) || n !== 1) throw Error('该商品未上架');
    const offer = recharge(role,row,now);
    if (offer.upTimes) increaseCount(role,'double-'+sku,windowFor(63,now).start,1,row.Up_times);
    const amount=row.type===1?offer.yuanbao:offer.getGold;
    const rewards=amount ? [[row.type===1?8888:1,amount]] : [];
    if (timed && !timed.sold) {
      increaseCount(role,timed.key,timed.period,1,timed.limit);
      rewards.push(...timed.rewards);
    }
    const rewardArray=grant(role,rewards,1);
    if (sku === 'gold30') {
      const end = role.monthCardEnd === undefined ? 0 : role.monthCardEnd;
      if (!validCount(end) || !validCount(Math.max(end,now)+30*DAY)) throw Error('现有月卡时长无效');
      role.monthCardEnd = Math.max(end,now)+30*DAY;
    }
    recordPayment(role,row.Price,now);
    return {rewardArray,endMonthCardTime:role.monthCardEnd};
  }
  if (!Number.isSafeInteger(id)) throw Error('商品编号无效');
  if (['pass-points','pass-tier','pass-claim'].includes(scope))
    return require('./shop-pass.cjs').trade(role,scope,id,n,now,move,grant);
  if (scope === 'servergift' || scope === 'servergift-box') {
    const row = B.servergift[id], view = serverGifts(role,now);
    if (!row) throw Error('无此八方献宝商品');
    const key=view.key(id), used=count(role,key,view.period), {serverGiftNumMap}=view;
    if (scope==='servergift-box') {
      const threshold=row.gift[n-1], prize=inventory.parse(row.gift_item)[n-1];
      if (!threshold || !prize || !used || serverGiftNumMap[id]<threshold) throw Error('全区购买进度尚未达标');
      increaseCount(role,key+'-box-'+n,view.period,1,1);
      return {id,serverGiftNumMap,serverGift:{...view.gifts[id][6],[n]:1},rewardArray:grant(role,[prize],1)};
    }
    let remaining=used, price;
    for (const [cost,limit] of inventory.parse(row.sale)) {
      if (remaining<limit) { price=cost; break; }
      remaining-=limit;
    }
    if (n!==1 || price===undefined) throw Error('限购商品已售罄');
    move(role,1,-price);
    const buyCount=increaseCount(role,key,view.period,1);
    serverGiftNumMap[id]++;
    return {id,serverGiftNumMap,buyCount,rewardArray:grant(role,[row.iten],1)};
  }
  if (scope === 'market') {
    const row = B.mall[id];
    if (!row || !market(role,now).some(entry => entry[0] === id)) throw Error('商品已下架');
    const used = count(role,'market-'+id,day(now));
    if (row.Type === 1 && n > 10-used%10) throw Error('本批购买跨越价格档位，请分批购买');
    const unitPrice = row.Price * (row.Type === 1 ? 1+Math.floor(used/10) : 1);
    move(role,1,-unitPrice*n);
    const total = increaseCount(role,'market-'+id,day(now),n,row.Num || Infinity);
    if (row.Type === 1 || row.Type === 6) return {rewardArray:grant(role,[row.Data],n),buyTimes:row.Type===1?total:undefined};
    if (row.Type === 2) return {hanyusuiTime:require('./training-rules.cjs').addHanyusui(role,row.Data[1]*n,now)};
    if (row.Type !== 3 || n !== 1 || role.teleport || role.monthCardEnd > now ||
        !role.finishTaskObj.some(entry => String(entry).split(',')[0] === 'L1000')) throw Error('当前角色无法购买驿站通行证');
    role.teleport = 1;
    return {teleport:1};
  }
  if (scope === 'newcomer') {
    const row = B.limitgift[id], run = newcomer(role,now);
    if (!row || !run || run.stage < row.day || run.stage > 7 || n !== 1) throw Error('礼包尚未解锁或已结束');
    increaseCount(role,'newcomer-'+id,run.start,1,1);
    const rewardArray = grant(role,inventory.parse(row.award),1);
    recordPayment(role,row.Price,now);
    return {rewardArray};
  }
  if (!['gift','spring','anniversary'].includes(scope)) throw Error('无此商品');
  const offer = giftRows(role,scope,now).find(entry => entry.row.id === id);
  if (!offer) throw Error('活动已结束或商品已下架');
  const {row,period} = offer, coupon = p.coupon===undefined?0:p.coupon;
  if (!validCount(coupon)) throw Error('折扣券编号无效');
  let currency,price;
  if (scope === 'gift') {
    currency = row.buy_price[0] === 2 ? 8888 : 1; price = row.buy_price[1];
  } else if (scope === 'spring') {
    currency = row.ingots_price ? 8888 : 1; price = row.ingots_price || row.buy_price;
  } else { currency = 8888; price = row.price; }
  if (coupon) {
    if (scope !== 'gift' || !row.discount || ![9870,9871].includes(coupon)) throw Error('此商品不能使用该折扣券');
    move(role,coupon,-n); price = Math.floor(price*tables.item[coupon].Data1/100);
  }
  const total = increaseCount(role,scope+'-'+id,period,n,row.num);
  move(role,currency,-price*n);
  return {giftData:{[id]:total},rewardArray:grant(role,inventory.parse(row.award),n)};
}
function purchase(role, p, now) {
  if (typeof p.order !== 'string' || !/^[a-zA-Z0-9_-]{12,96}$/.test(p.order) || !validCount(p.expected))
    throw Error('交易凭证无效，请重新打开商城');
  const saved = ledger(role), intent = JSON.stringify([p.scope,p.id,p.num,p.coupon||0]);
  if (saved.last?.id === p.order) {
    if (saved.last.intent !== intent || p.expected !== saved.revision-1) throw Error('交易凭证内容不一致');
    return {eRet:1,localReplay:true,localShopRevision:saved.revision};
  }
  if (p.expected !== saved.revision || !validCount(saved.revision+1)) throw Error('商城订单状态已更新，请重新打开商城');
  let result;
  store.update(draft => {
    const next = ledger(draft);
    result = buy(draft,p,now);
    next.revision++; next.last = {id:p.order,intent};
  });
  return {eRet:1,...result,localShopRevision:saved.revision+1};
}
function rpc(method,p={},now=Date.now()) {
  if (!reads.has(method) && method !== 'completeLocalPurchase') return null;
  try {
    let role = store.get();
    if (p.roleID !== undefined && integer(p.roleID) !== Number(role.roleID)) throw Error('角色身份已改变');
    if (method === 'completeLocalPurchase') return purchase(role,p,now);
    const reply = data => ({eRet:1,localShopRevision:ledger(role).revision,...data});
    if (method === 'getPaySginData') {
      const offers=timedGifts(role,now).map(({period,key,limit,rewards,...visible})=>visible);
      if (!offers.length) return {eRet:0,message:'限时礼包未开放'};
      return reply({payData:{...(offers.find(gift=>!gift.sold)||offers[0]),localOffers:offers}});
    }
    if (method === 'getLocalShopRevision') return reply({});
    if (method === 'passCardData') return reply(require('./shop-pass.cjs').details(role,now));
    if (method === 'canBuyActivityNum') {
      if (!windowFor(6,now)?.open) throw Error('通行证活动已结束');
      return reply({gold:require('./shop-pass.cjs').price});
    }
    if (method === 'getServerGiftData') {
      const {gifts,serverGiftNumMap} = serverGifts(role,now);
      return reply({gifts,serverGiftNumMap});
    }
    if (method === 'GetShopAllActive') {
      const activeEndTime = {};
      const ids = [1,2,6,7,8,9,12].filter(id => {
        const active = B.shop_entrance[id].active_id;
        if (!active) return true;
        const window = windowFor(active,now);
        if (!window?.open) return false;
        if (B.shop_entrance[id].show_time) activeEndTime[active] = [window.end,0];
        return true;
      });
      return reply({shopActiveList:ids,activeEndTime});
    }
    if (method === 'GetMarketList') return reply({market:market(role,now),buyTimes:count(role,'market-1',day(now)),
      serverTime:now,nextRefreshTime:(day(now)+1)*DAY-8*3600000});
    if (method === 'GetPayShowData' || method === 'GetIosPayShowData') {
      const type = Number(p.type || 0);
      return reply({type,openState:0,ShopArray:Object.values(B.recharge).filter(row => row.see === 1 && row.type === type)
        .sort((a,b)=>a.Price-b.Price).map(row=>recharge(role,row,now))});
    }
    if (method === 'getCRLActivityData') {
      if (!windowFor(35,now)?.open) throw Error('活动已结束');
      if (ledger(role).newcomerStart === undefined) role = store.update(draft => {ledger(draft).newcomerStart=now;});
      return reply(newcomerView(role,now));
    }
    if (method === 'refreshGiftAward') return reply({giftAwards:[]});
    const scope = method === 'getSpringGiftPermanent' ? 'spring' : method === 'getAnniversaryPassGift' ? 'anniversary' : 'gift';
    const schedule = giftParent(scope,now);
    if (!schedule?.open) throw Error('活动已结束');
    return reply({giftDatas:giftView(role,scope,now),endTime:schedule.end});
  } catch (error) {
    return {eRet:0,localUnsupported:true,message:error.message};
  }
}
module.exports = {rpc};
