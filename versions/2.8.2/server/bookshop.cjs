const crypto=require('node:crypto'),store=require('./store.cjs');
const policy=require('./grasp-policy.cjs'),inventory=require('./gameplay-inventory.cjs');
const rebate=require('./lottery-rebate.cjs'),schedule=require('./activity-schedule.cjs');
const machine=require('./config/battle-config.json').tables.skill_Trick_Lotterymachine[1];
const qualityWeights=machine.probability.split('|').map(row=>row.split(',').map(Number));
const pools=new WeakMap();
function catalog(){
  const tables=policy.tables();
  if(!pools.has(tables)){
    const drops=Object.values(tables.skill_Trick_Drop).filter(row=>row.groupID===machine.trick_probability);
    const skills=[...new Set(drops.map(row=>row.skillid))].sort((a,b)=>a-b);
    pools.set(tables,{drops,skills,tricks:Object.values(tables.skill_Trick)});
  }
  return pools.get(tables);
}
const day=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
// The official calendar is not distributed with the client. This server-local
// ID-order rotation was explicitly approved for this server; draw rules stay native.
function pool(offset=0){const {skills}=catalog(),date=Math.floor((Date.now()+8*3600000)/86400000)+offset;return Array.from({length:3},(_,i)=>skills[(date*3+i)%skills.length]);}
function weighted(rows,weight,random=crypto.randomInt){
  let choice=random(rows.reduce((sum,row)=>sum+weight(row),0));
  for(const row of rows){choice-=weight(row);if(choice<0)return row;}
}
function state(role){return role.bookshop||{draws:0,freeDay:'',history:[]};}
function data(role){
  const {drops}=catalog();
  const saved=state(role),t=machine.Floor_time-saved.draws%machine.Floor_time;
  const probabilities={};
  // Each skill's probability page describes the pool when that skill is selected.
  // Original text 6000426 assigns 50% to that skill and 50% to all other skills.
  for(const row of drops){probabilities[row.skillid]||={};probabilities[row.skillid][row.drop_group]=.5*row.drop_probability/drops.filter(r=>r.skillid===row.skillid).reduce((n,r)=>n+r.drop_probability,0);}
  return {eRet:1,lotteryId:1,lotteryArr:[1],t,isFree:Number(saved.freeDay!==day()),poolDateId:Number(day().replaceAll('-','')),
    skillArr:pool(),nextSkillArr:pool(1),eTime:{1:Math.floor(machine.closetime/1000)},optionalEndTimeMap:{},order:0,
    trick_item:machine.trick_item,onePrice:machine.one_shot,tenPrice:machine.ten_shot,
    ...rebate.drawState(role,schedule.windowFor(65)),...probabilities};
}
function draw(role,random=crypto.randomInt,selected=catalog().skills[0]){
  const {drops,tricks}=catalog(), B=policy.tables();
  const saved=role.bookshop;
  const guarantee=(saved.draws+1)%machine.Floor_time===0;
  const quality=weighted(qualityWeights.filter(([q])=>!guarantee||q>=machine.Floors_quality),row=>row[1],random)[0];
  const own=random(2)===0;
  const row=weighted(drops.filter(row=>(row.skillid===selected)===own),row=>row.drop_probability,random);
  const knack=tricks.find(k=>k.Trick_des_group===row.drop_group&&k.Trick_quality===quality);
  if(!knack)throw Error('原版书阁掉落配置缺失');
  role.skillGrasp||={skillGrasp:{},knackBag:[]};
  const owned=role.skillGrasp.knackBag.some(id=>{
    const existing=B.skill_Trick[id];return existing?.Trick_des_group===knack.Trick_des_group&&existing.Trick_quality>=knack.Trick_quality;
  });
  const returned=owned?knack.item_quantity:0;
  if(returned)inventory.change(role,9903,returned);
  else role.skillGrasp.knackBag.push(knack.ID);
  saved.draws++;
  const result={knackId:knack.ID};
  saved.history.push([Date.now(),knack.ID,returned]);if(saved.history.length>500)saved.history.splice(0,saved.history.length-500);
  return {result,returned};
}
function rpc(method,p){
  const role=store.get();
  if(!['getKnackLottery','knackLottery','getKnackLotteryHistory','resolveKnack','batchResolveKnack'].includes(method))return null;
  if(method==='getKnackLotteryHistory')return {eRet:1,history:state(role).history.filter(row=>Object.hasOwn(policy.tables().skill_Trick,row[1]))};
  if(method==='resolveKnack'||method==='batchResolveKnack')return resolve(method,p,role);
  if(p.lotteryId!==undefined&&Number(p.lotteryId)!==1)return {eRet:5};
  if(method==='getKnackLottery')return data(role);
  if(Math.max(...Object.values(role.skillMap).map(row=>row[0]))<require('./config/constants.json')[435])return {eRet:5};
  const type=Number(p.lotteryType);if(![1,2].includes(type))return {eRet:2};
  const selected=Number(p.skillId)||pool()[0];if(!pool().includes(selected))return {eRet:3};
  const count=type===1?1:10,free=count===1&&state(role).freeDay!==day();
  const [item,price]=type===1?machine.one_shot:machine.ten_shot;
  if(!free&&inventory.count(role,item)<price)return {eRet:2};
  const window=schedule.windowFor(65);
  if(p.localBookDraw!==undefined&&p.localBookDraw!==rebate.drawState(role,window).localBookDraw)
    return {eRet:3,message:'书阁抽取记录或活动已更新，请确认最新进度。'};
  const showKnack=[],rewardArray={};
  store.update(r=>{
    r.bookshop=state(r);
    if(free){
      r.bookshop.freeDay=day();
      require('./spring-sword.cjs').record(r,'book');
    }else {
      inventory.change(r,item,-price);
      if (item===9191) require('./bookmark-activity.cjs').record(r,price);
    }
    for(let i=0;i<count;i++){const {result,returned}=draw(r,crypto.randomInt,selected);showKnack.push(result);if(returned)rewardArray[9903]=(rewardArray[9903]||0)+returned;}
    rebate.record(r,count,window);
  });
  return {...data(store.get()),showKnack,rewardArray,skillId:Number(p.skillId)||0};
}
function resolve(method,p,role){
  const B=policy.tables();
  const ids=method==='resolveKnack'?[Number(p.knack)]:p.knackData;
  if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)return {eRet:2};
  const equipped=new Set([...Object.values(role.skillGrasp?.skillGrasp||{}),
    ...Object.values(role.wulinLoadout?.skillGraspData?.skillGrasp||{})].flatMap(row=>row.slot));
  if(ids.some(id=>!B.skill_Trick[id]||!role.skillGrasp?.knackBag.includes(id)||equipped.has(id)))return {eRet:2};
  const amount=ids.reduce((sum,id)=>sum+B.skill_Trick[id].item_quantity,0);
  store.update(r=>{r.skillGrasp.knackBag=r.skillGrasp.knackBag.filter(id=>!ids.includes(id));inventory.change(r,9903,amount);});
  return {eRet:1,rewardArray:{9903:amount}};
}
module.exports={rpc,data,draw,weighted,pool};
