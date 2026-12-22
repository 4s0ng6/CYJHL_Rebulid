const store=require('./store.cjs'),B=require('./config/battle-config.json').tables,T=require('./config/tables.json'),items=require('./gameplay-inventory.cjs'),conditions=require('./gameplay-conditions.cjs');
const {integer}=require('./consumable-quantity.cjs');
function available(role,cfg,now=Date.now()){
  let open = (!cfg.begintime||now>=Number(cfg.begintime)) && (!cfg.endtime||now<=Number(cfg.endtime));
  if (cfg.begintime && cfg.endtime && [10385,11713].includes(cfg.npc))
    open = require('./activity-schedule.cjs').windowFor(cfg.npc===11713 ? 27 : 10001,now).open;
  return T.item[cfg.item] && open && conditions.expression(role,cfg.judgment);
}
// Original UI labels: 0/1 daily, 2 event, 3 weekly, 4 monthly.
function used(role,cfg){const saved=role.exchangeCounts?.[cfg.id],date=new Date(Date.now()+8*3600000);let period;
  if(cfg.limittype===2)period=String(cfg.begintime||0)+':'+String(cfg.endtime||0);
  else if(cfg.limittype===4)period=date.toISOString().slice(0,7);
  else{if(cfg.limittype===3)date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);period=date.toISOString().slice(0,10);}
  return {period,num:saved?.period===period?saved.num:0};}
function remaining(role,cfg){return cfg.limit>0?Math.max(0,cfg.limit-used(role,cfg).num):-1;}
function rpc(method,p){
  if(!['getChangeShop','getItemData','exchangeItem'].includes(method))return null;
  const r=store.get();
  if(method==='getChangeShop'){
    const rows=Object.values(B.exchange).filter(c=>Number(c.npc)===Number(p.npcid)&&available(r,c));
    return {eRet:1,shopObj:Object.fromEntries(rows.map(c=>[c.id,[c.id,c.type,c.item,c.num,c.cost,c.type1,c.limittype,remaining(r,c),c.order,0]]))};
  }
  const cfg=B.exchange[integer(p.itemID)];
  if(!cfg||!available(r,cfg))return {eRet:3};
  if(method==='getItemData')return {eRet:1,limit:remaining(r,cfg),limittype:cfg.limittype};
  const n=integer(p.itemNum),limit=remaining(r,cfg);
  if(integer(p.npcid)!==Number(cfg.npc)||!Number.isSafeInteger(n)||n<1||n>999||limit>=0&&n>limit)return {eRet:3};
  const costs=items.parse(cfg.cost);
  if(!Number.isSafeInteger(items.count(r,cfg.item)+cfg.num*n))return {eRet:3};
  if(!items.canPay(r,items.costs(costs,n)))return {eRet:2};
  store.update(role=>{
    if(!items.pay(role,costs,n))throw Error('兑换所需物品不足');
    items.change(role,cfg.item,cfg.num*n);
    role.exchangeCounts||={};const before=used(role,cfg);
    role.exchangeCounts[cfg.id]={period:before.period,num:before.num+n};
  });
  return {eRet:1,itemID:cfg.item,itemNum:cfg.num*n,rewardArray:T.item[cfg.item].EquipType?{}:{[cfg.item]:cfg.num*n},equipObj:T.item[cfg.item].EquipType?{[cfg.item]:[1,cfg.num*n]}:{}};
}
module.exports={rpc,available,remaining};
