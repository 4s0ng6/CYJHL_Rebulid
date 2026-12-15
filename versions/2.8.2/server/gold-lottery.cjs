const {randomInt}=require('node:crypto');
const rows=require('./config/battle-config.json').tables.goldlottery;
const calendar=require('./activity-schedule.cjs'),store=require('./store.cjs');
const dayOf=now=>Math.floor((now+8*3600000)/86400000);
const natural=n=>Number.isSafeInteger(n)&&n>=0;
function ledger(role,w) {
  const s=role.goldLottery;
  if (s!==undefined) {
    if (s?.version!==1 || !natural(s.start) || !natural(s.end) || s.start>s.end || !natural(s.serial) ||
        !s.counts || typeof s.counts!=='object' || Array.isArray(s.counts) ||
        !Object.entries(s.counts).every(([id,c])=>Object.hasOwn(rows,id) && natural(c?.used) &&
          c.used<=rows[id].time[1] && natural(c?.day))) throw Error('黄金万两抽奖记录无效');
    if (s.start<=w.end && w.start<=s.end) return s;
  }
  return {version:1,start:w.start,end:w.end,serial:0,counts:{}};
}
function view(s,today) {
  return Object.fromEntries(Object.values(rows).map(row=>{
    const c=s.counts[row.id];
    return [row.id,c && (row.time[0]===1 || c.day===today) ? c.used : 0];
  }));
}
function roll(row) {
  const weights=row.probability.split('|').map(pair=>pair.split(',').map(Number));
  if (weights.some(([n,p])=>!natural(n)||!natural(p)) || weights.reduce((sum,[,p])=>sum+p,0)!==100)
    throw Error('黄金万两概率配置无效');
  let draw=randomInt(100);
  for (const [ratio,weight] of weights) { if (draw<weight) return ratio; draw-=weight; }
}
function rpc(method,p={}) {
  if (!['getGoldLotteryData','goldLotteryExtract'].includes(method)) return null;
  try {
    const now=Date.now(),w=calendar.windowFor(85,now),today=dayOf(now);
    if (!w.open) throw Error('黄金万两活动已结束');
    const role=store.get(),s=ledger(role,w);
    if (p.roleID!==undefined && Number(p.roleID)!==role.roleID) throw Error('角色不匹配');
    const token=state=>[role.roleID,state.start,today,state.serial].join('-');
    const result=state=>({eRet:1,endTime:w.end,goldLotteryData:view(state,today),localGoldTurn:token(state)});
    if (method==='getGoldLotteryData') return result(s);
    if (p.localGoldTurn!==token(s)) throw Error('抽奖进度已更新，请重新打开活动');
    const row=rows[p.id],used=view(s,today)[p.id];
    if (!Number.isSafeInteger(p.id) || !row || used>=row.time[1]) throw Error('本档抽奖次数已用完');
    const ratio=roll(row),award=ratio*row.reward;
    const yuanbao=Object.hasOwn(role,'curYuanbao')?role.curYuanbao:0, gold=Object.hasOwn(role,'curGold')?role.curGold:0;
    if (!natural(yuanbao) || yuanbao<row.cost) throw Error('元宝不足');
    if (!natural(gold) || !natural(gold+award) || !natural(s.serial+1)) throw Error('角色余额或抽奖记录无效');
    s.counts[row.id]={used:used+1,day:today}; s.end=w.end; s.serial++;
    store.update(draft=>{
      draft.curYuanbao=yuanbao-row.cost;
      draft.curGold=gold+award;
      draft.goldLottery=s;
    });
    return {...result(s),ratio,rewardArray:{1:award}};
  } catch(error) {return {eRet:0,localUnsupported:true,message:error.message};}
}
module.exports={rpc};
