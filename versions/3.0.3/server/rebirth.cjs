const store=require('./store.cjs'),B=require('./effective-config.cjs').tables;
const progression=require('./progression.cjs'),training=require('./training-rules.cjs');
const C=require('./config/constants.json');
const conditions=require('./gameplay-conditions.cjs');
const baseID=type=>({1:9,2:7,3:8,4:1,5:2,6:3,7:4,8:5,9:6})[type];
const level=(role,id)=>role.skillMap[id]?.[0]||0;
const total=lv=>B.level[lv]?.allpotential||0;
const day=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
function eligible(role){
  const child=role.marryObj?.childObj;
  return !!child&&!child.foster_point&&(role.baseValueAy[36]-child.age)/require('./home.cjs').CHILD_YEAR_SECONDS>=8;
}
function story(role){return Object.values(B.circle_story).find(row=>conditions.expression(role,row.condition));}
function advanced(role){return Object.keys(role.skillMap).map(Number).filter(id=>{
  const cfg=B.skill[id];if(cfg?.Type1!==2||cfg.Type<=0)return false;
  // SelectSkillHelper excludes replacement chains, not the unrelated isdelete flag.
  for(let next=cfg.Replace;next;next=B.skill[next].Replace)if(level(role,next)>0)return false;
  return true;
});}
function psych(role){
  const entity=require('./battle-runtime.cjs').player(role),groups=new Map();
  for(const id of advanced(role)){
    const cfg=B.skill[id];if(cfg.Type===3)continue;
    const effective=Math.min(level(role,id),Math.trunc(level(role,baseID(cfg.Type))+entity.perception.baseValue/10+level(role,9)/100));
    const value=(B.level[effective]?.zhenyuan||0)*training.skillCoefficient(role,id);
    const group=groups.get(cfg.Type)||[];group.push(value);groups.set(cfg.Type,group);
  }
  return Math.floor([...groups.values()].reduce((sum,values)=>sum+Math.max(...values)/2+values.reduce((a,b)=>a+b,0)/2,0));
}
function retainedLevel(potential){
  let result=1;for(const row of Object.values(B.level)){if(row.allpotential<=potential)result=Math.max(result,row.Level);}
  return result;
}
function plan(role,p){
  const grasp=require('./grasp-policy.cjs').publicGrasp(role.skillGrasp);
  const cycle=progression.cycle(role),child=role.marryObj.childObj,selected=p.skillArr;
  // InheritSkillUI.judgeReBirthState uses effective martial level, not the
  // highest entry (which may only be literacy or an unusable advanced art).
  const qualifies=require('./martial-evaluation.cjs').artLevel(role)>=300+cycle[0]*C[85];
  const autoInner=qualifies&&cycle[0]>=3;
  if(!Array.isArray(selected)||new Set(selected).size!==selected.length||![1,2,3,4,5,6].includes(p.skillID))throw Error('传承选择无效');
  let ordinary=false;
  for(const id of selected){
    const cfg=B.skill[id],quality=grasp.skillGrasp?.[id]?.rare||0;
    if(!advanced(role).includes(id)||![3,child.sex].includes(cfg.sex)||autoInner&&cfg.Type===3)throw Error('该武学不能传承');
    if(!cfg.uniqueskill&&quality<3){ordinary=true;if(level(role,id)<300)throw Error('普通武学须达到 300 级');}
  }
  if(ordinary&&selected.length>cycle[0]+2)throw Error('传承数量超过当前轮次上限');
  const keep=new Set(selected);
  if(autoInner)for(const id of advanced(role))if(B.skill[id].Type===3&&[3,child.sex].includes(B.skill[id].sex))keep.add(id);
  const map=Object.fromEntries(Array.from({length:9},(_,i)=>[i+1,[1,0,0]]));
  const maxBase=[1,2,3,4,5,6].reduce((best,id)=>level(role,id)>level(role,best)?id:best,1);
  const peak=progression.maxWisdom(role);
  const wisdom=Math.min(200,Math.floor(level(role,9)/10)+peak[0]+peak[1]+cycle[7][3]);
  const inheritCoefficient=Math.max(.1,1-wisdom/require('./config/constants.json')[16]);
  map[p.skillID]=[retainedLevel(total(level(role,maxBase))*.5/inheritCoefficient),0,0];
  for(const id of [7,8])map[id]=[retainedLevel(total(level(role,id))*.5/inheritCoefficient),0,0];
  map[9]=structuredClone(role.skillMap[9]||[1,0,0]);
  let potential=role.baseValueAy[34]||0;
  const costCoefficient=training.coefficient(role);
  for(const id of [1,2,3,4,5,6])if(id!==maxBase)potential+=total(level(role,id))*.5;
  for(const id of advanced(role)){
    const cfg=B.skill[id];
    if(cfg.Type===3&&(autoInner||!keep.has(id)))potential+=total(level(role,id))*training.skillCoefficient(role,id)*(autoInner?costCoefficient:.5);
    if(keep.has(id))map[id]=[cfg.Type===3&&!autoInner?retainedLevel(total(level(role,id))*training.skillCoefficient(role,id)*.5/(inheritCoefficient*cfg.Coefficient)):1,0,0];
  }
  return {map,keep,autoInner,qualifies,potential:Math.floor(potential),psych:psych(role)};
}
function prepare(role,id){
  if(!eligible(role))return;
  const run=role.rebirthRun,cfg=run&&Object.values(B.circle_story).find(r=>r.id===run.storyID);
  if(cfg&&cfg['npc'+run.step]?.[0]===id&&!run.finished)return;
  const next=story(role);
  if(next?.npc1[0]===id)role.rebirthRun={storyID:next.id,step:1,finished:false};
}
function battleFinished(role,id,win){
  const run=role.rebirthRun,cfg=run&&Object.values(B.circle_story).find(r=>r.id===run.storyID);
  if(!cfg||cfg['npc'+run.step]?.[0]!==id||run.finished)return;
  if(!win||!cfg['npc'+(run.step+1)]?.length){run.finished=true;run.win=!!win;}
  else run.step++;
}
function complete(role,p){
  if(!eligible(role)||!role.rebirthRun?.finished)return {eRet:6};
  const origin=B.Origin[p.originId];
  if(!origin||![0,1].includes(p.isReserved)||!B.circle_branch[p.branchId])return {eRet:6};
  if(p.originId!==1&&(origin.sex!==3&&origin.sex!==role.marryObj.childObj.sex||!origin.task_require.every(id=>role.finishTaskObj.some(row=>Number(String(row).split(',')[0])===id))||!conditions.expression(role,origin.requirements)))return {eRet:6};
  let next;try{next=plan(role,p);}catch(error){return {eRet:6,message:error.message};}
  store.update(r=>{
    r.lifeEpoch=(r.lifeEpoch||0)+1;
    require('./endless/index.cjs').onRebirth(r);
    const oldCycle=progression.cycle(r),child=structuredClone(r.marryObj.childObj),old=r.baseValueAy;
    const born=origin.birthplace.length?origin.birthplace:[1004,240,720];
    const cycle=[...oldCycle];cycle[0]+=Number(next.qualifies);cycle[3]={pTims:0,eTims:0};cycle[4]=[...child.addArr];
    cycle[7]=child.playArr.slice(1,5);cycle[8]=oldCycle[8].map((n,i)=>n+child.addArr[i]);
    r.skillMap=next.map;r.WeapToSkill={1:9,2:7,3:8,4:1,5:2,6:3,7:4,8:5,9:6};
    r.veinObj=[next.psych,{}];
    for(const id of Object.keys(r.itemObj))if(!B.item[id]?.remain&&!B.item[id]?.save)delete r.itemObj[id];
    // Text 6000299 refunds all spent fragments and retains owned mantras.
    // Hidden schools still count here. Only inheritance uses the active view.
    let fragments = 0;
    for (const [id, data] of Object.entries(r.skillGrasp?.skillGrasp || {})) {
      for (let q = B.skill[id].op_quality; q <= data.rare; q++)
        fragments += B.skill_quality[id]?.[q]?.item_value || 0;
    }
    r.itemObj[9901]=(r.itemObj[9901]||0)+fragments;
    r.skillGrasp={skillGrasp:{},knackBag:r.skillGrasp?.knackBag||[]};
    if(next.autoInner)for(const id of next.keep){const cfg=B.skill[id];if(cfg.Type===3&&cfg.book&&B.item[cfg.book])r.itemObj[cfg.book]=(r.itemObj[cfg.book]||0)+1;}
    const immediate=Math.floor(next.potential*.2);
    r.rebirthReserve={potential:next.potential-immediate,experience:old[18]||0,pDay:day(),eDay:''};
    r.itemObj[4435]=1;r.itemObj[4436]=1;
    old[1]=child.childName;old[3]=child.sex;old[4]=p.originId;
    for(let i=0;i<4;i++)old[7+i]=old[37+i]=child.baseArr[i];
    Object.assign(old,{18:0,20:origin.age,22:0,23:0,27:200,28:200,29:100,30:100,31:100,32:0,34:immediate,36:0,41:0,42:0,44:born[0],45:born[1],46:born[2],47:[]});
    r.marryObj={cycleObj:cycle,maxWuxin:[child.baseArr[3],cycle[8][3]],houseObj:r.marryObj.houseObj||{},bedLevel:r.marryObj.bedLevel||1,proposeNpc:[],leaveNpc:[],dropNpcID:[],wifeobj:{eid:0,exp:0,lv:0,fasion:{}}};
    require('../client/rules/cycle-data.js').migrate(r);
    const towerTasks=new Set(Object.values(B.lh_event).map(event=>event.over).filter(Boolean));
    r.finishTaskObj=r.finishTaskObj.filter(row=>towerTasks.has(Number(String(row).split(',')[0])));
    r.acceptTaskArray=[];r.acceptTaskOrder=[];r.taskLog=[];r.intimacyMap={};r.schoolIntimacyMap={};r.npcDeadMap={};
    r.map={savedMapID:String(born[0]),spawnX:born[1],spawnY:born[2]};r.branchId=p.branchId;r.originId=p.originId;r.homeVersion=1;
    for(const key of ['rebirthRun','training','skillBreak','towerRun','rogueRun','wulinLoadout','adminSkillIDs','partnerBattle','teleport'])delete r[key];
    require('./skill-catalog.cjs').unlock(r);
    const limits=require('./battle-runtime.cjs').limits(r);old[27]=old[28]=limits.hp;old[29]=limits.mp;
  });
  return {eRet:1};
}
function claim(role,id){
  const saved=role.rebirthReserve,c=progression.cycle(role),potential=id===4435,key=potential?'pTims':'eTims',date=potential?'pDay':'eDay',field=potential?'potential':'experience';
  if(!saved||!role.itemObj[id]||saved[date]===day())return {eRet:2};
  c[3]||={pTims:0,eTims:0};const used=c[3][key]||0,max=potential?40:83;
  if(used>=max)return {eRet:2};
  const amount=Math.ceil(saved[field]/(max-used));
  store.update(r=>{r.baseValueAy[potential?34:18]+=amount;r.rebirthReserve[field]-=amount;r.rebirthReserve[date]=day();r.marryObj.cycleObj[3][key]=used+1;if(used+1>=max)delete r.itemObj[id];});
  return {eRet:1,itemID:id,itemNum:1,rewardArray:{[potential?4003:4002]:amount}};
}
function rpc(method,p){
  const role=store.get();
  if(method==='cycleLife')return complete(role,p);
  if(method==='useItem'&&[4435,4436].includes(Number(p.itemID)))return claim(role,Number(p.itemID));
  if(method==='storyExperience')return B.circle_branch[p.branchId]?(store.update(r=>{r.branchId=p.branchId;}),{eRet:1,branchId:p.branchId}):{eRet:2};
  return null;
}
module.exports={eligible,story,psych,retainedLevel,plan,prepare,battleFinished,complete,rpc};
