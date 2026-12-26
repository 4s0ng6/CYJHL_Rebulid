// Original evidence: InnManageModel/InnKitchen/GetIngredients/InnTable and
// LangMgr 202201202-204. Uniform draws are the user-approved local compatibility
// policy for documented random ranges, not recovered official server weights.
const B=require('./config/battle-config.json').tables;
const DAY=86400000,ZONE=8*3600000;
const {randomPolicy:RANDOM_POLICY} = require('../client/rules/compatibility.js');
function compatibilityRules(){return {version:1,policy:RANDOM_POLICY,items:[
  {id:'limits',text:'名人订单、特殊客人事件暂未开放；采集、烹饪、普通用餐和商店可正常使用。'},
  {id:'production',text:'食材在原表区间内等概率取整，开始采集时确定数量。'},
  {id:'dining',text:'客人从库存中等概率选 1 至 3 种菜，各一份，不重复。按菜品原价结算。'},
  {id:'background',text:'离线接客与在线规则相同。餐桌收入请在当天领取，零点清空。旧档从首次进入客栈时开始计时。'},
]};}
function day(now){return Math.floor((now+ZONE)/DAY);}
function business(now){const start=day(now)*DAY-ZONE;return {tableStartTime:start+10*3600000,tableEndTime:start+22*3600000};}
const periods = B.active[38].begintime.map((start,i) => {
  const end = B.active[38].endtime[i];
  return {id:'38:'+start+':'+end, start, end};
});
function campaign(now){
  return periods.find(({start,end})=>now>=start && now<=end) ?? null;
}
function compatibleCampaign(id, current){
  return !!current && (current.id===id || id==='38:permanent');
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
