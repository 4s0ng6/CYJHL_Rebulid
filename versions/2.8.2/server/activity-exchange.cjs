const inventory = require('./gameplay-inventory.cjs');
function view(table,counts) {
  const shopData = {};
  let maxUnlockType = 1;
  for (const row of Object.values(table)) {
    const used = counts[row.id] || 0;
    (shopData[row.type] ||= []).push([row.id,row.item,row.cost,row.limit,used]);
    if (used) maxUnlockType = Math.max(maxUnlockType,row.type+1);
  }
  return {shopData,maxUnlockType:Math.min(Object.keys(shopData).length,maxUnlockType)};
}
function exchange(role,table,counts,id,quantity = 1) {
  const row = table[id], used = counts[id] || 0;
  if (!row || !Number.isSafeInteger(quantity) || quantity < 1 || used+quantity > row.limit ||
      row.type > view(table,counts).maxUnlockType) throw Error('商品尚未解锁或超过限购数量');
  const [item,num]=row.item, amount=num*quantity;
  if (!Number.isSafeInteger(inventory.count(role,item)+amount)) throw Error('活动奖励超出库存上限');
  if (!inventory.pay(role,[row.cost],quantity)) throw Error('兑换材料不足');
  inventory.change(role,item,amount);
  counts[row.id] = used+quantity;
  return {rewardArray:{[item]:amount},exchangeData:{[row.id]:used+quantity},maxUnlockType:view(table,counts).maxUnlockType};
}
module.exports={view,exchange};
