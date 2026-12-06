const {randomInt} = require('node:crypto');
const tables = require('./config/battle-config.json').tables;
const calendar = require('./activity-schedule.cjs');
const inventory = require('./gameplay-inventory.cjs');
const methods = new Map([['getOpenActive',9],['getSignAward',9],['getPraySignActive',10],['getPraySignAward',10]]);

function drawSign() {
  const rows = Object.values(tables.draw_result);
  let ticket = randomInt(rows.reduce((total,row)=>total+row.weight,0));
  for (const row of rows) {
    if (ticket < row.weight) return row;
    ticket -= row.weight;
  }
}

function rpc(method,p={},now=Date.now()) {
  const id = methods.get(method);
  if (!id) return null;
  const store = require('./store.cjs');
  try {
    const role = store.get(), w = calendar.windowFor(id,now);
    if (p.roleID!==undefined && Number(p.roleID)!==role.roleID) throw Error('角色不匹配');
    if (!w.open) return {eRet:2};
    const day = Math.floor((now+8*3600000)/86400000);
    const period = id===9 ? Math.floor((day+3)/7) : day;
    const claimed = role.templeSigns;
    if (claimed!==undefined && (claimed?.version!==1 || !['9','10'].every(key=>
      claimed[key]===undefined || Number.isSafeInteger(claimed[key]) && claimed[key]>=0)))
      throw Error('求签领取记录无效');
    if (claimed?.[id]>=period) return {eRet:3};
    const localSignPeriod = [id,role.roleID,period,w.start].join('/');
    if (method==='getOpenActive' || method==='getPraySignActive') return {eRet:1,localSignPeriod};
    if (p.localSignPeriod!==localSignPeriod) throw Error('领取时段已变化，请重新打开活动');
    // The weekly notice names 钦差大人的英雄帖. Both signvow rows refer to
    // reward group 12589, whose contents are absent from the exported drop table.
    const sign = id===10 ? drawSign() : null;
    const itemId = sign ? sign.award : 7492;
    store.update(r=>{
      const current = inventory.count(r,itemId);
      if (!Number.isSafeInteger(current) || current<0 || !Number.isSafeInteger(current+1))
        throw Error('物品数量无效');
      inventory.change(r,itemId,1);
      (r.templeSigns ??= {version:1})[id]=period;
    });
    return {eRet:1,rewardArray:{[itemId]:1},...(sign ? {signid:sign.id,itemId} : {})};
  } catch(error) { return {eRet:0,localUnsupported:true,message:error.message}; }
}
module.exports={rpc};
