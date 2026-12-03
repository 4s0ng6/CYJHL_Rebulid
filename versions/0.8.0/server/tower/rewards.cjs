// lh_event/lh_pavilion.reward are reward references, not item IDs. In this
// content set every referenced drop is absent. A coincidental same-numbered
// item must never stand in for the missing reward (4554 is a skill book).
const B=require('../config/battle-config.json').tables,T=require('../config/tables.json');
function unavailable(reference,{rawDrops=B.drop,drops=T.drop}={}){
  const found=Object.hasOwn(rawDrops,reference)||Object.hasOwn(drops,reference);
  return {eRet:0,localUnsupported:true,localTowerRewardUnavailable:true,
    message:found
      ? '原版福地奖励引用 '+reference+' 已出现新配置，须核对产出契约后开放；本次未领取或消耗事件'
      : '原版福地奖励引用 '+reference+' 缺少产出配置，本次未领取或消耗事件'};
}
module.exports={unavailable};
