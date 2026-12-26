const {bookmark_task:tasks,bookmark_reward:rewards,active} = require('./config/battle-config.json').tables;
const inventory = require('./gameplay-inventory.cjs');
const exchange = require('./activity-exchange.cjs');
const schedule = require('./activity-schedule.cjs');
const {integer}=require('./consumable-quantity.cjs');
const methods = new Set(['getBookmarkData','getBookmarkTaskAwards','getBookmarkExchangeShop','exchangeBookmarkShop']);
const dayOf = now=>Math.floor((now+8*3600000)/86400000);
function windowAt(now) {
  const window = schedule.windowFor(82,now);
  const grace = active[82].endtime[0]-active[82].activeendtime[0];
  return {...window,taskEnd:Math.max(window.start,window.end-grace)};
}
function state(role,now) {
  const day=dayOf(now), s = role.bookmarkActivity;
  if (s === undefined) return {version:1,day,today:0,total:0,claims:{},exchange:{}};
  const counts=(obj,rows,max)=>obj && typeof obj==='object' && !Array.isArray(obj) &&
    Object.entries(obj).every(([id,n])=>rows[id] && Number.isSafeInteger(n) && n>=0 && n<=max(rows[id]));
  if (s?.version!==1 || ![s.day,s.today,s.total].every(n=>Number.isSafeInteger(n)&&n>=0) || s.day>day ||
      s.today>s.total || !counts(s.claims,tasks,row=>row.condition[1]) || !counts(s.exchange,rewards,row=>row.limit))
    throw Error('书签消耗活动记录无效');
  if (s.day===day) return s;
  const claims={...s.claims};
  for (const row of Object.values(tasks)) if (row.condition[0]===2) delete claims[row.id];
  return {...s,day,today:0,claims};
}
function record(role,amount,now=Date.now()) {
  const w=windowAt(now);
  if (!w.open || now>w.taskEnd) return;
  const s=state(role,now);
  if (!Number.isSafeInteger(amount) || amount<=0 || !Number.isSafeInteger(s.total+amount)) throw Error('书签消耗数量无效');
  role.bookmarkActivity={...s,today:s.today+amount,total:s.total+amount};
}
function projection(s){return {dn:s.today,tn:s.total,ts:s.claims};}
function rpc(method,p={},now=Date.now()) {
  if (!methods.has(method)) return null;
  try {
    const store=require('./store.cjs'), role=store.get(), w=windowAt(now);
    if (!w.open) throw Error('书签消耗活动未开放');
    if (p.roleID!==undefined && integer(p.roleID)!==role.roleID) throw Error('角色不匹配');
    const s=state(role,now);
    if (method==='getBookmarkData') return {eRet:1,endtime:w.end,endtime1:w.taskEnd,bookmarkData:projection(s)};
    if (method==='getBookmarkExchangeShop') return {eRet:1,...exchange.view(rewards,s.exchange)};
    let result;
    store.update(next=>{
      const progress=state(next,now);
      if (method==='exchangeBookmarkShop') {
        result=exchange.exchange(next,rewards,progress.exchange,p.id,p.num);
      } else {
        const row=tasks[integer(p.tId)];
        if (!row || now>w.taskEnd) throw Error('书签消耗任务已经结束或任务无效');
        const [scope,limit,step]=row.condition, claimed=progress.claims[row.id]||0;
        const available=Math.min(limit,Math.floor((scope===2?progress.today:progress.total)/step))-claimed;
        if (available<=0) throw Error('当前无可领取的书签消耗奖励');
        const [[id,num]]=inventory.parse(row.reward), amount=num*available;
        if (!inventory.canCredit(next,id,amount)) throw Error('奖励超出库存范围');
        inventory.change(next,id,amount);progress.claims[row.id]=claimed+available;
        result={rewardArray:{[id]:amount},bookmarkData:projection(progress)};
      }
      next.bookmarkActivity=progress;
    });
    return {eRet:1,...result};
  } catch(error) {return {eRet:0,localUnsupported:true,message:error.message};}
}
module.exports={rpc,record};
