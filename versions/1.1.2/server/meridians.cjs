'use strict';
const {acupoint} = require('./config/systems.json');
const {integer}=require('./consumable-quantity.cjs');
const inventory = require('./gameplay-inventory.cjs');
const store = require('./store.cjs');
const RESET_PILL = 4424, DAI = 4;
const fail = (message, eRet=0) => ({eRet, localUnsupported:eRet===0, message});

// Meridian.getActiveAcupt opens one layer at a time. For the first point only,
// the previous layer is the last point of the *previous* circuit. The native
// tables encode this directly with preposition and isorigin.
function available(levels, point, level) {
  return level <= point.maxlevel && !point.mutex.some(id=>levels[id]>0) &&
    point.preposition.some(id=>(levels[id]??0) >= level-point.isorigin);
}
function valid(record) {
  if (!Array.isArray(record) || record.length!==2 || !Number.isSafeInteger(record[0]) || record[0]<0) return false;
  const levels=record[1];
  if (!levels || typeof levels!=='object' || Array.isArray(levels)) return false;
  return Object.entries(levels).every(([key,level])=>{
    const point=acupoint[key];
    return point && String(point.id)===key && Number.isSafeInteger(level) && level>=0 &&
      (!level || available(levels,point,level));
  });
}
function upgrade([balance,levels],id) {
  if (!Number.isSafeInteger(id) || !acupoint[id]) return fail('穴位不存在');
  const point=acupoint[id],lv=(levels[id]??0)+1;
  if (lv>point.maxlevel) return fail('穴位已满级');
  if (point.mutex.some(other=>levels[other]>0)) return fail('该穴位与已开启穴位互斥');
  if (!available(levels,point,lv)) return fail('需要先提升前置穴位');
  const cost=point.cost[lv-1];
  if (!Number.isSafeInteger(cost) || cost<=0) return fail('穴位消耗未配置');
  if (balance<cost) return fail('真元不足');
  const saved=store.update(role=>{
    role.veinObj[0]-=cost;
    role.veinObj[1][id]=lv;
  });
  return {eRet:1,veinID:id,lv,psych:saved.veinObj[0]};
}
function reset(role,params) {
  const [balance,levels]=role.veinObj;
  let refund=0;
  const remove=[];
  for (const [key,level] of Object.entries(levels)) {
    const point=acupoint[key];
    if (point.meridians===DAI) continue;
    for (let i=0;i<level;i++) {
      const cost=point.cost[i];
      if (!Number.isSafeInteger(cost) || cost<=0) return fail('穴位消耗未配置');
      refund+=cost;
    }
    remove.push(key);
  }
  if (!refund) return fail('没有可重置的经脉');
  if (!Number.isSafeInteger(balance+refund)) return fail('返还后真元超出范围');
  // Text 6000628 concerns the active type-99 team competition only. A client
  // claiming that context cannot authorize a free reset or incur a silent fee.
  const team=require('./teams.cjs').teamOf(role.roleID);
  const free=team?.entered===true && team.copyType===99;
  if (!free && (params.localTeamCompetition || Number(params.copyType)===99))
    return fail('团体赛已结束，请重新确认重置费用');
  if (!free && !inventory.canPay(role,{[RESET_PILL]:1})) return fail('缺少化元丹',2);
  const saved=store.update(next=>{
    if (!free) inventory.change(next,RESET_PILL,-1);
    for (const id of remove) delete next.veinObj[1][id];
    next.veinObj[0]+=refund;
  });
  return {eRet:1,psych:saved.veinObj[0]};
}
function rpc(method,params) {
  const role=store.get();
  if (!valid(role.veinObj)) return fail('经脉记录不完整，已保留原数据');
  if (method==='upgradeVein') return upgrade(role.veinObj,integer(params.veinID));
  if (method==='restVein') return reset(role,params);
}
module.exports={rpc,available,valid};
