const {integer}=require('./consumable-quantity.cjs');
const tables=require('./config/battle-config.json').tables;
const inventory=require('./gameplay-inventory.cjs'),schedule=require('./activity-schedule.cjs');
// The anniversary group portrait merchant trades anniversary vouchers at NPC
// 10828. The other supported shop numbers match their campaign IDs directly.
const campaignForShop = shop => shop===10828 ? 75 : shop;
const catalog=Object.values(tables.hlexchange).filter(row=>{
  const a=tables.active[campaignForShop(row.npc)];
  return a?.begintime[0]===row.begintime && (a.endtime[0]===row.endtime ||
    row.npc===98&&row.id===365&&row.endtime===a.activeendtime[0]);
});
const shopByActivity=new Map(catalog.map(row=>[campaignForShop(row.npc),row.npc]));
const activityIDs=[...shopByActivity.keys()],entries=new Map(catalog.map(row=>[row.id,row]));
function rpc(method,p={}){
  if(!['getHlexchangeShop','getHlexchangeItemData','exchangeHlexchangeItem'].includes(method))return null;
  try{
    const store=require('./store.cjs'),role=store.get(),cfg=entries.get(integer(p.itemID));
    const shop=method==='getHlexchangeItemData'?cfg?.npc:integer(p.npcid),activity=campaignForShop(shop);
    if(shopByActivity.get(activity)!==shop || !activityIDs.includes(activity))return null;
    const period=schedule.playWindow(activity);
    if(!period.open)throw Error('活动商店未开放');
    const available=row=>row.id!==365||period.playing;
    if(p.roleID!==undefined&&integer(p.roleID)!==role.roleID)throw Error('角色不匹配');
    if(p.npcid!==undefined&&integer(p.npcid)!==shop)throw Error('商品不属于本活动');
    const ledger=role.festivalExchange===undefined?{version:1,serial:0,counts:{}}:role.festivalExchange;
    if(ledger?.version!==1||!Number.isSafeInteger(ledger.serial)||ledger.serial<0||!ledger.counts||
      typeof ledger.counts!=='object'||Array.isArray(ledger.counts)||
      !Object.entries(ledger.counts).every(([id,n])=>String(integer(id))===id&&entries.has(Number(id))&&Number.isSafeInteger(n)&&n>=0&&
        (entries.get(Number(id)).limit===0||n<=entries.get(Number(id)).limit)))throw Error('活动商店限购记录无效');
    const remaining=row=>row.limit?row.limit-(ledger.counts[row.id]||0):-1;
    if(method==='getHlexchangeShop'){
      const shopObj={};
      for(const r of catalog)if(r.npc===shop&&available(r))
        shopObj[r.id]=[r.id,r.limittype,r.item,r.num,r.cost,0,r.limittype,remaining(r),0,r.judgment];
      return {eRet:1,shopObj};
    }
    if(!cfg||cfg.npc!==shop)throw Error('商品不属于本活动');
    if(!available(cfg))throw Error('商品已结束兑换');
    if(method==='getHlexchangeItemData')return {eRet:1,limit:remaining(cfg),localFestivalSerial:ledger.serial,localFestivalItem:cfg.id};
    if(p.localFestivalSerial!==ledger.serial)throw Error('商店记录已更新，请重新打开商品');
    const n=p.itemNum,limit=remaining(cfg);
    if(!Number.isSafeInteger(n)||n<=0||n>999||limit>=0&&n>limit)throw Error('兑换数量超过活动限购');
    const amount=n*cfg.num;
    store.update(r=>{
      if(!inventory.pay(r,inventory.parse(cfg.cost),n))throw Error('兑换材料不足');
      if(activity===98)require('./fixed-gift-transaction.cjs').grant(r,{[cfg.item]:amount});
      else{
        if(!inventory.canCredit(r,cfg.item,amount))throw Error('兑换数量无效');
        inventory.change(r,cfg.item,amount);
      }
      const saved=(r.festivalExchange||={version:1,serial:0,counts:{}});
      if(!Number.isSafeInteger(++saved.serial))throw Error('活动商店交易次数过大');
      if(cfg.limit)saved.counts[cfg.id]=(saved.counts[cfg.id]||0)+n;
    });
    return {eRet:1,itemID:cfg.item,itemNum:amount};
  }catch(error){return {eRet:0,localUnsupported:true,message:error.message};}
}
module.exports={rpc,activityIDs,shopByActivity};
