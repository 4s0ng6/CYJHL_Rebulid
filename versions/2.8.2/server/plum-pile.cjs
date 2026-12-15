const {randomUUID} = require('node:crypto');
const schedule = require('./activity-schedule.cjs');
const store = require('./store.cjs');
const inventory = require('./gameplay-inventory.cjs');
const {active,dodge_item:food} = require('./config/battle-config.json').tables;
const rules = active[1], ids = Object.keys(food);
const rates = rules.pointaward.split('|').map(prize=>prize.split(',').map(Number));
const natural = n=>Number.isSafeInteger(n) && n>=0;
const day = now=>Math.floor((now+8*3600000)/86400000);
const methods = new Set(['getActivity','beginLocalPlumRound','smallGameAward','getActivityRank']);

function record(role,window) {
  const s=role.plumPile;
  if (s!==undefined) {
    if (s?.version!==1 || ![s.start,s.end,s.day,s.taken,s.best,s.revision].every(natural) ||
        s.start>s.end || s.taken>rules.max ||
        (s.round && (typeof s.round.id!=='string' || !natural(s.round.began) ||
        (s.round.score!==undefined && !natural(s.round.score))))) throw Error('现有梅花桩记录无效');
    if (s.start<=window.end && window.start<=s.end) return s;
  }
  return {version:1,start:window.start,end:window.end,day:0,taken:0,best:0,revision:0};
}
const remaining = (s,now)=>rules.max-(s.day===day(now)?s.taken:0);
const info = (s,now)=>({type:1,times:remaining(s,now),maxScore:s.best,localPeriod:s.start,plumRevision:s.revision});
function submit(role,s,p,now) {
  const round=s.round;
  if (!round || round.id!==p.roundID || !natural(p.score) || !Array.isArray(p.foods) ||
      p.foods.length!==ids.length || !p.foods.every(natural)) throw Error('梅花桩场次或记分无效');
  const pickups=p.foods.reduce((a,n)=>a+n,0);
  // Native update spawns at most one food per three seconds. A previous
  // attempt may leave a partial timer in the same mounted Cocos component.
  const score=p.foods.reduce((sum,n,i)=>sum+n*food[ids[i]].score,0);
  if (score!==p.score || pickups>Math.ceil(Math.max(0,now-round.began)/3000)) throw Error('得分与本次采集记录不符');
  if (round.score!==undefined) {
    if (round.score!==score || round.foods!==p.foods.join(',')) throw Error('本场已提交不同成绩');
    return {eRet:1,localReplay:true,rewardArray:{},...info(s,now)};
  }
  if (s.day!==day(now)) {s.day=day(now);s.taken=0;}
  const available=s.taken<rules.max, rewardArray={};
  if (score && available) {
    for (const [id,chance,rate] of rates) {
      if (chance!==100 || !Number.isFinite(rate) || rate<=0) throw Error('梅花桩奖励配置已改变');
      const quantity=Math.floor(Math.min(score,rules.pointlimit)*rate/rules.pointlevel);
      if (!quantity) continue;
      const previous=id===4003?role.baseValueAy[34]:(role.itemObj[id]??0);
      if (!natural(previous) || !natural(previous+quantity)) throw Error('现有奖励库存无效');
      inventory.change(role,id,quantity);rewardArray[id]=quantity;
    }
    if (Object.keys(rewardArray).length) s.taken++;
  }
  s.best=Math.max(score,s.best);round.score=score;round.foods=p.foods.join(',');
  return {eRet:available?1:2,rewardArray,...info(s,now)};
}
function rpc(method,p={},now=Date.now()) {
  if (!methods.has(method)) return null;
  try {
    if (method==='getActivityRank' && [2,3].includes(Number(p.type))) return {eRet:1,type:Number(p.type),rankArr:[],score:0};
    if (Number(p.type)!==1) return null;
    const window=schedule.windowFor(1,now);
    if (!window?.open) throw Error('梅花桩活动未开放');
    const role=store.get(), s=record(role,window);
    if (p.roleID!==undefined && Number(p.roleID)!==Number(role.roleID)) throw Error('角色身份已改变');
    if (method==='getActivity') return {eRet:1,...info(s,now)};
    if (method==='getActivityRank') {
      const rankArr=[];
      for (const row of store.list()) store.withRole(row.roleID,()=>{
        const other=store.get(), best=record(other,window).best;
        if (best>0) rankArr.push([row.roleID,row.name,other.baseValueAy[23],best]);
      });
      rankArr.sort((a,b)=>b[3]-a[3] || a[0]-b[0]);
      return {eRet:1,type:1,rankArr:rankArr.slice(0,10),score:s.best};
    }
    if (p.localPeriod!==s.start) throw Error('活动场次已更新，请重新打开梅花桩');
    if (method==='beginLocalPlumRound' && p.plumRevision!==s.revision) throw Error('游戏已在其他页面开始，请重新打开');
    if (method==='smallGameAward' && s.round?.score!==undefined) return submit(role,s,p,now);
    let result;
    store.update(draft=>{
      const next=record(draft,window);draft.plumPile=next;next.end=window.end;
      if (method==='beginLocalPlumRound') {
        next.revision++;next.round={id:randomUUID(),began:now};
        result={eRet:1,roundID:next.round.id,...info(next,now)};
      } else result=submit(draft,next,p,now);
    });
    return result;
  } catch(error) {return {eRet:0,localUnsupported:true,message:error.message};}
}
module.exports={rpc};
