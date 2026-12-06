const store=require('./store.cjs'),B=require('./config/battle-config.json').tables;
const dummyID=90004000;
const dummyHPs=[500000,1000000,2500000];
function dummy(hp=1000000) {
  if(!dummyHPs.includes(hp))throw Error('木桩血量档位无效');
  return {...structuredClone(B.npc[2038]),NpcID:dummyID,NpcName:'localTrainingDummy',Type:1,Camp:0,HP:hp,MP:0,Attack:0,Hit:0,Miss:0,Defense:0,exp:0,bili:0,shenfa:0,gengu:0,wuxing:0,BreakDef:0,InterDamRes:0,AttributeType:0,Weapon:0,Equip:[],AI:[],HardModel:[0,0],jineng:[1,1],qinggong:[7,1],neigong:[8,1],fistSkill:[1,1],skillID2Level:{1:1,7:1,8:1},excess:'0',fightarray:[],exchange_npc:[],meridians:[],Drop:0,FightScene:0};
}
function rpc(method,p) {
  if(!['BeginPlayWooks','EndPlayWooks','changePlayWooksState'].includes(method))return null;
  const r=store.get(),now=Date.now(),rules=require('./training-wood-rules.cjs');
  if(method==='BeginPlayWooks') {
    const occupied=!r.woodTraining&&require('./onhook.cjs').blocked(r);
    if(occupied)return occupied;
    if(r.baseValueAy[31]<=0)return {eRet:0,message:'饱食度不足'};
    const training=r.woodTraining||{beginTime:now,hg:r.baseValueAy[31],gTime:r.baseValueAy[36],hgtimes:r.baseValueAy[42],...rules.snapshot(r,now)};
    const localWoodState=rules.state(r,training);
    if(!r.woodTraining)store.update(r=>r.woodTraining=training);
    return {eRet:1,beginTime:training.beginTime,serverTime:now,maxTime:training.maxTime,localWoodID:rules.sessionID(training,r.roleID,r.adminRevision),localWoodState};
  }
  const t=r.woodTraining,localWoodID=typeof p.localWoodID==='string'?p.localWoodID:null;
  if(!t)return {eRet:0,localWoodID,message:'尚未开始打桩'};
  if(localWoodID!==rules.sessionID(t,r.roleID,r.adminRevision))return {eRet:0,localWoodID,message:'打桩记录已变化，请重新读取当前挂机状态'};
  if(method==='changePlayWooksState'){store.update(r=>delete r.woodTraining);return {eRet:1,localWoodID,localWoodState:null};}
  const elapsed=Math.max(0,Math.min(t.maxTime,(now-t.beginTime)/1000));
  const {exp,potential}=rules.timelineRewards(rules.state(r,t),elapsed);
  // All rewards and elapsed time come from the server's stored session.
  const hg=Math.max(0,t.hg-Math.floor(elapsed/60));
  const gTime=Math.max(r.baseValueAy[36],t.gTime+elapsed);
  const saved=store.update(r=>{r.baseValueAy[18]+=exp;r.baseValueAy[34]+=potential;r.baseValueAy[31]=hg;r.baseValueAy[36]=gTime;delete r.woodTraining;});
  return {eRet:1,localWoodID,beginTime:t.beginTime,serverTime:now,gTime,hg,hgtimes:t.hgtimes,
    exp:saved.baseValueAy[18]-r.baseValueAy[18],potential:saved.baseValueAy[34]-r.baseValueAy[34],specialAny:[],localWoodState:null};
}
module.exports={rpc,dummy,dummyID,dummyHPs};
