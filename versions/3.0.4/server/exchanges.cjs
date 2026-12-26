const store=require('./store.cjs'),B=require('./config/battle-config.json').tables,T=require('./config/tables.json');
const items=require('./gameplay-inventory.cjs'),conditions=require('./gameplay-conditions.cjs');
const {integer}=require('./consumable-quantity.cjs');
const record=x=>x!==null && typeof x==='object' && !Array.isArray(x);
const positive=n=>Number.isSafeInteger(n)&&n>0;
function available(role,cfg,now=Date.now()){
  // Type 13 belongs to the team-scoped ExchangeReq protocol in room 40079.
  // Historical rows with a zero payout cannot be interpreted as one item.
  if (!cfg || cfg.type===13 || !T.item[cfg.item] || !positive(cfg.num) ||
      !/^[1-9]\d*,[1-9]\d*(\|[1-9]\d*,[1-9]\d*)*$/.test(cfg.cost) ||
      items.parse(cfg.cost).some(([id,n])=>!T.item[id]||!positive(n))) return false;
  let open=(!cfg.begintime||now>=Number(cfg.begintime)) && (!cfg.endtime||now<=Number(cfg.endtime));
  if (cfg.begintime && cfg.endtime && [10385,11713].includes(cfg.npc))
    open=require('./activity-schedule.cjs').windowFor(cfg.npc===11713 ? 27 : 10001,now).open;
  return open && conditions.expression(role,cfg.judgment);
}
// Original UI labels: 0/1 daily, 2 event, 3 weekly, 4 monthly.
// Freeze one clock for availability, the limit check and its receipt.
function validPeriod(value,period,type){
  if(type===2)return value===period;
  if(value.length!==period.length || value>period || !/^\d{4}-\d\d(?:-\d\d)?$/.test(value)) return false;
  const day=value.length===7?value+'-01':value;
  const date=new Date(day+'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===day &&
    (type!==3 || date.getUTCDay()===1);
}
function used(role,cfg,now){
  const book=role.exchangeCounts;
  if (book!==undefined && !record(book)) return null;
  const saved=book?.[cfg.id],date=new Date(now+8*3600000);
  let period;
  if(cfg.limittype===2)period=String(cfg.begintime||0)+':'+String(cfg.endtime||0);
  else if(cfg.limittype===4)period=date.toISOString().slice(0,7);
  else{
    if(cfg.limittype===3)date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
    period=date.toISOString().slice(0,10);
  }
  if (saved!==undefined && (!record(saved) || typeof saved.period!=='string' ||
      !Number.isSafeInteger(saved.num) || saved.num<0 || cfg.limit>0 && saved.num>cfg.limit ||
      !validPeriod(saved.period,period,cfg.limittype)))
    return null;
  return {period,num:saved?.period===period?saved.num:0};
}
function remaining(role,cfg,now=Date.now()){
  const saved=used(role,cfg,now);
  return !saved?0:cfg.limit>0?cfg.limit-saved.num:-1;
}
function rpc(method,p){
  if(!['getChangeShop','getItemData','exchangeItem'].includes(method))return null;
  const r=store.get(),now=Date.now();
  if (p.roleID!==undefined && integer(p.roleID)!==r.roleID) return {eRet:3};
  if(method==='getChangeShop'){
    const rows=Object.values(B.exchange).filter(c=>c.npc===integer(p.npcid)&&available(r,c,now));
    return {eRet:1,shopObj:Object.fromEntries(rows.map(c=>[c.id,[c.id,c.type,c.item,c.num,c.cost,c.type1,c.limittype,remaining(r,c,now),c.order,0]]))};
  }
  const cfg=B.exchange[integer(p.itemID)];
  if(!available(r,cfg,now) || p.npcid!==undefined && integer(p.npcid)!==cfg.npc) return {eRet:3};
  const previous=used(r,cfg,now),limit=remaining(r,cfg,now);
  if(!previous)return {eRet:0,localUnsupported:true,message:'兑换记录异常，已保留原数据'};
  if(method==='getItemData')return {eRet:1,limit,limittype:cfg.limittype};
  const n=integer(p.itemNum);
  if(integer(p.npcid)!==cfg.npc||!positive(n)||n>999||limit>=0&&n>limit||
      !positive(previous.num+n))return {eRet:3};
  const costs=items.parse(cfg.cost),amount=cfg.num*n;
  if(!items.canCredit(r,cfg.item,amount))return {eRet:0,localUnsupported:true,message:'奖励超过持有上限或库存异常，未扣材料'};
  if(!items.canPay(r,items.costs(costs,n)))return {eRet:2};
  store.update(role=>{
    if(!items.pay(role,costs,n))throw Error('兑换所需物品不足');
    items.change(role,cfg.item,amount);
    role.exchangeCounts||={};
    role.exchangeCounts[cfg.id]={...role.exchangeCounts[cfg.id],period:previous.period,num:previous.num+n};
  });
  return {eRet:1,itemID:cfg.item,itemNum:amount,rewardArray:T.item[cfg.item].EquipType?{}:{[cfg.item]:amount},equipObj:T.item[cfg.item].EquipType?{[cfg.item]:[1,amount]}:{}};
}
module.exports={rpc,available,remaining};
