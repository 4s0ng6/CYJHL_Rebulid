// Original evidence: InnManageModel/InnKitchen/GetIngredients/InnTable and
// LangMgr 202201202-204. Uniform draws are the user-approved local compatibility
// policy for documented random ranges, not recovered official server weights.
const B=require('./config/battle-config.json').tables;
const DAY=86400000,ZONE=8*3600000;
const {randomPolicy:RANDOM_POLICY} = require('../client/rules/compatibility.js');
const permanentInn = require('./edition.cjs').extras?.permanentInn;
function compatibilityRules(){return {version:1,policy:RANDOM_POLICY,items:[
  ...(permanentInn ? [{id:'permanent',text:'本服常驻活动：客栈永久开放，保留已有进度。每日接待时段仍为10点至22点，人数与加速次数每日重置，商店限购不随日期重置。'}] : []),
  {id:'limits',text:'名人订单、特殊客人事件暂未开放；采集、烹饪、普通用餐和商店可正常使用。'},
  {id:'production',text:'本服兼容规则：食材产量在原表给出的闭区间内按整数均匀随机，每个数量等概率；开始采集时固定本次产出。'},
  {id:'dining',text:'本服兼容规则：客人从有库存的菜品中均匀抽取 1 至 3 种（最多为当前种类数），同次点餐不重复，每种消耗一份；普通用餐收入为所点菜品原价之和。'},
  {id:'background',text:'本服兼容规则：前台、后台和离线使用同一普通接客规则，按原人气等级的接客间隔、每日人数上限及菜品用餐时间推进。收入留在餐桌，须当日领取；0点清除未领收入。旧存档从本次升级后的首次进入客栈开始计时，不追补无记录的历史收益。'},
]};}
function day(now){return Math.floor((now+ZONE)/DAY);}
function business(now){const start=day(now)*DAY-ZONE;return {tableStartTime:start+10*3600000,tableEndTime:start+22*3600000};}
const periods = B.active[38].begintime.map((start,i) => {
  const end = B.active[38].endtime[i];
  return {id:'38:'+start+':'+end, start, end};
});
function campaign(now){
  if (permanentInn) return {id:permanentInn, permanent:true};
  return periods.find(({start,end})=>now>=start && now<=end) ?? null;
}
function compatibleCampaign(id, current){
  if (!permanentInn) return !!current && current.id===id;
  return id===permanentInn || periods.some(period=>period.id===id);
}
function level(hot){return Object.values(B.hotlevelconfig).filter(row=>Number(row.pop_require)<=hot).sort((a,b)=>Number(b.id)-Number(a.id))[0];}
function cook(num,exp=0){return Object.values(B.cookconfig).filter(row=>row.num===num&&row.cookexp<=exp).sort((a,b)=>Number(b.id)-Number(a.id))[0];}
function cookBase(num){return Object.values(B.cookconfig).filter(row=>row.num===num).sort((a,b)=>Number(a.id)-Number(b.id))[0];}
function pairs(value){return String(value||'0').split('|').filter(part=>part!=='0').map(part=>part.split(',').map(Number));}
function production(id,hours){
  const row=B.productconfig[id],ranges=row?.['num'+hours];
  if(!ranges)return null;
  const ids=row.foodbag.split('|').map(Number),amounts=ranges.split('|').map(text=>text.split(',').map(Number));
  if(ids.length!==amounts.length||ids.some((id,i)=>!B.foodconfig[id]||amounts[i].length!==2||amounts[i].some(n=>!Number.isSafeInteger(n)||n<0)||amounts[i][0]>amounts[i][1]))
    throw Error('原版客栈食材产出区间无效');
  return ids.map((id,i)=>[id,...amounts[i]]);
}
function initial(current,now){
  return {
    schemaVersion:1,campaign:current.id,randomPolicy:RANDOM_POLICY,day:day(now),
    hotVal:0,mhv:0,gn:0,olGn:0,newbieId:0,orderId:0,orderDailyTims:0,orderFinishTime:0,
    cookBook:[],unlockDish:Object.values(B.dishconfig).filter(row=>row.unlock_pop===0&&row.unlock_cookbook===0&&row.cost===0).map(row=>Number(row.id)),
    foodBag:Object.fromEntries(Object.values(B.foodconfig).map(row=>[row.id,row.initial_num])),
    dishBag:Object.fromEntries(Object.values(B.dishconfig).map(row=>[row.id,row.initial_num])),
    cookList:Object.fromEntries(Object.values(B.cookconfig).filter(row=>row.cookexp===0&&row.unlock_pop===0&&row.cost===0).map(row=>[row.num,{state:0,exp:0,cookTaskInfo:{}}])),
    productList:Object.fromEntries(Object.values(B.productconfig).filter(row=>row.unlock_pop===0&&row.unlock_price.length===0).map(row=>[row.id,{state:0,st:0,productTaskInfo:{}}])),
    tableList:Object.fromEntries(Object.values(B.tableconfig).filter(row=>row.unlock_pop===0&&row.cost===0).map(row=>[row.id,{state:0,tableTaskInfo:{},reward:{}}])),
    shopPurchased:{},
  };
}
function advance(inn,now){
  const today=day(now);
  if(inn.day!==today){
    inn.day=today;inn.gn=0;inn.olGn=0;
    inn.orderId=0;inn.orderDailyTims=0;inn.orderFinishTime=0;
    for(const row of Object.values(inn.productList))row.st=0;
    // Original rule: yesterday's unclaimed dining revenue expires at 00:00.
    // Production/cooking jobs keep their own clocks across midnight.
    for(const row of Object.values(inn.tableList)){row.state=0;row.tableTaskInfo={};row.reward={};}
  }
  const seconds=Math.floor(now/1000);
  for(const row of Object.values(inn.productList))if(row.state===1&&seconds>=row.productTaskInfo.endTime)row.state=2;
  for(const row of Object.values(inn.cookList))if(row.state===1&&seconds>=row.cookTaskInfo.endTime)row.state=2;
}
function publicProduct(row){const {yieldFood,...task}=row.productTaskInfo;return {...row,productTaskInfo:task};}
function publicState(inn){
  const {schemaVersion,campaign,randomPolicy,day,shopPurchased,dining,...state}=structuredClone(inn);
  state.productList=Object.fromEntries(Object.entries(state.productList).map(([id,row])=>[id,publicProduct(row)]));
  return state;
}
module.exports={B,RANDOM_POLICY,compatibilityRules,day,business,campaign,compatibleCampaign,level,cook,cookBase,pairs,production,initial,advance,publicProduct,publicState};
