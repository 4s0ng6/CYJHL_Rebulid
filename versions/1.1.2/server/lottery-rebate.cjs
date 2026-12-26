const {lottery_active_reward:rewards}=require('./config/battle-config.json').tables;
const inventory=require('./gameplay-inventory.cjs'),schedule=require('./activity-schedule.cjs');
const tiers=Object.values(rewards),natural=n=>Number.isSafeInteger(n)&&n>=0;
function ledger(role,window){
  const saved=role.lotteryRebate;
  if(saved!==undefined){
    if(saved?.version!==1||!natural(saved.start)||!natural(saved.end)||saved.start>saved.end||
      !natural(saved.num)||!Array.isArray(saved.claimed)||new Set(saved.claimed).size!==saved.claimed.length||
      !saved.claimed.every(id=>Number.isSafeInteger(id)&&rewards[id]?.times<=saved.num))
      throw Error('抽卡返利记录无效');
    if(window.start<=saved.end&&saved.start<=window.end)return {...saved,end:Math.max(saved.end,window.end)};
  }
  return {version:1,start:window.start,end:window.end,num:0,claimed:[]};
}
const eligible=s=>tiers.some(row=>row.times<=s.num&&!s.claimed.includes(row.id));
function drawState(role,window,now=Date.now()){
  const s=window.open?ledger(role,window):null;
  return {isRewardState:!!s&&eligible(s),localRebateOpen:!!s,
    localBookDraw:[role.roleID,role.bookshop?.draws||0,s?.start||0,Math.floor((now+8*3600000)/86400000)].join('-')};
}
function record(role,count,window){
  if(!window.open)return;
  const s=ledger(role,window);
  if(!natural(s.num+count))throw Error('抽卡返利累计次数无效');
  s.num+=count;role.lotteryRebate=s;
}
function rpc(method,p={}){
  if(method!=='getLotteryActiveRewardData'&&method!=='receiveLotteryActiveReward')return null;
  try{
    const w=schedule.windowFor(65),store=require('./store.cjs'),role=store.get();
    if(!w.open)throw Error('抽卡返利活动未开放');
    if(p.roleID!==undefined&&require('./consumable-quantity.cjs').integer(p.roleID)!==role.roleID)throw Error('角色不匹配');
    const s=ledger(role,w),period=role.roleID+'-'+s.start;
    const view=s=>({eRet:1,num:s.num,isRewardState:eligible(s),localRebatePeriod:period,endTime:w.end,
      activeRewardArr:tiers.map(row=>({...row,isReceive:s.claimed.includes(row.id)}))});
    if(method==='getLotteryActiveRewardData')return view(s);
    const row=Number.isSafeInteger(p.id)&&rewards[p.id];
    if(p.localRebatePeriod!==period||!row||row.times>s.num||s.claimed.includes(row.id))
      throw Error('返利奖励已更新或尚不可领取，请重开返利页');
    const [id,n]=row.reward;
    store.update(r=>{
      if(!inventory.canCredit(r,id,n))throw Error('返利物品数量无效');
      inventory.change(r,id,n);s.claimed.push(row.id);r.lotteryRebate=s;
    });
    return {...view(s),rewardArray:{[id]:n}};
  }catch(error){return {eRet:0,localUnsupported:true,message:error.message};}
}
module.exports={drawState,record,rpc};
