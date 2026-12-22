const {highestSkillLevel}=require('./martial-evaluation.cjs');
const crypto=require('node:crypto'),store=require('./store.cjs');
const policy=require('./grasp-policy.cjs'),inventory=require('./gameplay-inventory.cjs');
const rebate=require('./lottery-rebate.cjs'),schedule=require('./activity-schedule.cjs');
const machine=require('./config/battle-config.json').tables.skill_Trick_Lotterymachine[1];
const qualityWeights=machine.probability.split('|').map(row=>row.split(',').map(Number));
const {dailyBooks} = require('../client/rules/compatibility.js');
const zone = 8 * 3600000;
const day = now => new Date(now + zone).toISOString().slice(0,10);
const pools = new WeakMap();

function catalog() {
  const tables = policy.tables();
  if (pools.has(tables)) return pools.get(tables);
  const drops = Object.values(tables.skill_Trick_Drop).filter(row => row.groupID === machine.trick_probability);
  const bySkill = Map.groupBy(drops, row => row.skillid);
  const skills = [...bySkill.keys()].sort((a,b) => a-b);
  const tricks = Map.groupBy(Object.values(tables.skill_Trick), row => row.Trick_des_group);
  // Text 6000426 gives the selected skill half the probability. The page
  // lists each group's share within that half, in original drop order.
  const probabilities = {};
  for (const [id, rows] of bySkill) {
    const total = rows.reduce((n, row) => n + row.drop_probability, 0);
    probabilities[id] = Object.freeze(Object.fromEntries(rows.map(row =>
      [row.drop_group, .5 * row.drop_probability / total])));
  }
  const entry = {skills, drops, bySkill, tricks, probabilities};
  pools.set(tables, entry);
  return entry;
}

function pool(offset = 0, now = Date.now()) {
  return dailyBooks(catalog().skills, Math.floor((now + zone) / 86400000) + offset);
}
function weighted(rows,weight,random=crypto.randomInt){
  let choice=random(rows.reduce((sum,row)=>sum+weight(row),0));
  for(const row of rows){choice-=weight(row);if(choice<0)return row;}
}
function state(role){return role.bookshop||{draws:0,freeDay:'',history:[]};}
function data(role, now = Date.now()) {
  const saved = state(role), date = day(now);
  const t = machine.Floor_time - saved.draws % machine.Floor_time;
  return {eRet:1,lotteryId:1,lotteryArr:[1],t,isFree:Number(saved.freeDay !== date),poolDateId:Number(date.replaceAll('-','')),
    skillArr:pool(0,now),nextSkillArr:pool(1,now),eTime:{1:Math.floor(machine.closetime/1000)},optionalEndTimeMap:{},order:0,
    trick_item:machine.trick_item,onePrice:machine.one_shot,tenPrice:machine.ten_shot,
    ...rebate.drawState(role,schedule.windowFor(65,now)),...catalog().probabilities};
}
function draw(role, random = crypto.randomInt, selected = catalog().skills[0], now = Date.now()) {
  const {drops, bySkill, tricks} = catalog(), B = policy.tables();
  const saved=role.bookshop;
  const guarantee=(saved.draws+1)%machine.Floor_time===0;
  const quality=weighted(qualityWeights.filter(([q])=>!guarantee||q>=machine.Floors_quality),row=>row[1],random)[0];
  const choices = random(2) === 0 ? bySkill.get(selected) : drops.filter(row => row.skillid !== selected);
  const row = weighted(choices, row => row.drop_probability, random);
  const knack = tricks.get(row.drop_group)?.find(k => k.Trick_quality === quality);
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
  saved.history.push([now,knack.ID,returned]);if(saved.history.length>500)saved.history.splice(0,saved.history.length-500);
  return {result,returned};
}
function rpc(method,p){
  if(!['getKnackLottery','knackLottery','getKnackLotteryHistory','resolveKnack','batchResolveKnack'].includes(method))return null;
  const role = store.get();
  if (method === 'getKnackLotteryHistory') {
    const {skill_Trick} = policy.tables();
    return {eRet:1, history:state(role).history.filter(row => Object.hasOwn(skill_Trick,row[1]))};
  }
  if(method==='resolveKnack'||method==='batchResolveKnack')return resolve(method,p,role);
  if(p.lotteryId!==undefined&&Number(p.lotteryId)!==1)return {eRet:5};
  // A draw crossing midnight must charge and display the same day's pool.
  const now = Date.now();
  if (method === 'getKnackLottery') return data(role,now);
  if(highestSkillLevel(role)<require('./config/constants.json')[435])return {eRet:5};
  const type=Number(p.lotteryType);if(![1,2].includes(type))return {eRet:2};
  const today = pool(0,now), selected = Number(p.skillId) || today[0];
  if (!today.includes(selected)) return {eRet:3};
  const count = type === 1 ? 1 : 10, free = count === 1 && state(role).freeDay !== day(now);
  const [item,price]=type===1?machine.one_shot:machine.ten_shot;
  if(!free&&inventory.count(role,item)<price)return {eRet:2};
  const window=schedule.windowFor(65,now);
  if(p.localBookDraw!==undefined&&p.localBookDraw!==rebate.drawState(role,window).localBookDraw)
    return {eRet:3,message:'书阁抽取记录或活动已更新，请确认最新进度。'};
  const showKnack=[],rewardArray={};
  store.update(r=>{
    r.bookshop=state(r);
    if(free){
      r.bookshop.freeDay=day(now);
      require('./spring-sword.cjs').record(r,'book',now);
    }else {
      inventory.change(r,item,-price);
      if (item===9191) require('./bookmark-activity.cjs').record(r,price,now);
    }
    for (let i = 0; i < count; i++) {
      const {result, returned} = draw(r,crypto.randomInt,selected,now);
      showKnack.push(result);
      if (returned) rewardArray[9903] = (rewardArray[9903] || 0) + returned;
    }
    rebate.record(r,count,window);
  });
  return {...data(store.get(),now),showKnack,rewardArray,skillId:Number(p.skillId)||0};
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
