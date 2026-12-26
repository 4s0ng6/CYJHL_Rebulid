'use strict';
const {crystals} = require('../client/rules/compatibility.js');
const {integer,quantity} = require('./consumable-quantity.cjs');
const {amount,grant,openBoxes,MAX_BATCH} = require('./fixed-gift-transaction.cjs');
const inventory = require('./gameplay-inventory.cjs');
const crypto = require('node:crypto');

// Percent, sealed item, count. The weights describe the outer box only.
const drops = {
  10546:[[90,10410,1],[10,10411,1]],
  10547:[[70,10411,1],[30,10411,2]],
  10548:[[70,10411,3],[25,10411,4],[5,10412,1]],
  10622:[[78,10410,1],[20,10411,1],[2,10412,1]],
  10623:[[90,10411,1],[10,10412,1]],
};
const fail = message => ({eRet:0,localUnsupported:true,message});
function draw(rows) {
  let roll = crypto.randomInt(100);
  for (const [percent,id,n] of rows) if ((roll-=percent)<0) return [id,n];
  throw Error('魂晶宝箱概率未覆盖完整区间');
}
function rpc(method,p,role) {
  const id=integer(p.itemID);
  if (crystals.gifts.includes(id)) return fail('此礼盒的品质概率尚未核实，已保留礼盒');
  if (Object.hasOwn(drops,id)) {
    if (method!=='useItem') return fail('此宝箱不支持自选');
    const n=quantity(p.itemNum,MAX_BATCH);
    if (!n) return fail('宝箱数量无效');
    const result=openBoxes(id,n,()=>draw(drops[id]));
    return result.eRet===1 ? result : fail(result.message||'宝箱或奖励数量无效');
  }
  if (id!==crystals.select) return null;
  const store=require('./store.cjs'),owned=amount(role,id);
  if (!Number.isSafeInteger(owned) || owned<1) return fail('宝箱数量不足或无效');
  const localBoxKey=store.roleID()+'-'+role.revision+'-'+id;
  if (method==='getUsedItemAward') return {
    eRet:1,itemID:id,awardObj:crystals.gifts,awardStates:crystals.gifts.map(()=>0),localBoxKey,
  };
  if (!['chooseUsedItemAward','gemChooseUsedItemAward'].includes(method) || p.localBoxKey!==localBoxKey)
    return fail('请重新打开宝箱选择礼盒');
  if (!p.cData || typeof p.cData!=='object' || Array.isArray(p.cData)) return fail('请选择魂晶礼盒');
  const cData={};
  let n=0;
  for (const [item,count] of Object.entries(p.cData)) {
    if (String(Number(item))!==item || !crystals.gifts.includes(Number(item)) ||
        !Number.isSafeInteger(count) || count<1 || count>10000) return fail('请选择箱内的魂晶礼盒');
    n+=count;
    cData[item]=count;
  }
  if (n<1 || n>10000 || n>owned) return fail('宝箱数量不足或无效');
  for (const [item,count] of Object.entries(cData)) {
    const current=amount(role,Number(item));
    if (!Number.isSafeInteger(current) || current<0 || !inventory.canHold(item,current+count))
      return fail('魂晶礼盒库存异常，已保留宝箱');
  }
  store.update(r=>{
    grant(r,cData);
    inventory.change(r,id,-n);
  });
  return {eRet:1,itemID:id,itemNum:n,cData,rewardArray:cData,localBoxOrderKey:localBoxKey,
    ...(method==='gemChooseUsedItemAward'?{bd:role.gemData?.bd||[0,0]}:{})};
}
module.exports={drops,rpc};
