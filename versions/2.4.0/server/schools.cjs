const store=require('./store.cjs'),T=require('./config/tables.json'),B=require('./config/battle-config.json').tables,conditions=require('./gameplay-conditions.cjs');
const methods=new Set(['joinSchool','exitSchool','CheckOutSchool','OutSchool']);
function clearTasks(role,ids){const clear=new Set(ids.map(Number));role.finishTaskObj=role.finishTaskObj.filter(s=>!clear.has(Number(String(s).split(',')[0])));role.acceptTaskArray=role.acceptTaskArray.filter(id=>!clear.has(Number(id)));role.acceptTaskOrder=role.acceptTaskOrder.filter(id=>!clear.has(Number(id)));for(const id of clear)if(role.PlayerTaskTimeObj)delete role.PlayerTaskTimeObj[id];}
function rpc(method,p){
  if(!methods.has(method))return null;
  const r=store.get(),id=Number(p.npcID),master=T.master[id];
  if(!master)return {eRet:2};
  const school=master.Menpai;
  if(method==='joinSchool'){
    if(!conditions.master(r,master))return {eRet:2,message:'尚未满足拜师条件'};
    if(school>0&&school<10&&r.baseValueAy[23]&&r.baseValueAy[23]!==school)return {eRet:2};
    if(school>0&&(r.baseValueAy[47]||[]).includes(school))return {eRet:2};
    store.update(role=>{role.masters||=[];if(!role.masters.includes(id))role.masters.push(id);if(school>0&&school<10)role.baseValueAy[23]=school;else if(school>=10){role.goodAndEvilData||={};role.goodAndEvilData.type=school;}clearTasks(role,master.baishi_cleartask||[]);});
    return {eRet:1,npcID:id};
  }
  if(!(r.masters||[]).includes(id))return {eRet:2};
  if(method==='CheckOutSchool')return {eRet:1,npcID:id};
  const graduate=method==='OutSchool';
  if(graduate&&(!master.graduate||!['graduatecondition','graduatecondition1','graduatecondition2'].every(k=>conditions.expression(r,master[k],{graduation:true}))))return {eRet:5,npcID:id};
  const removed=(r.masters||[]).filter(n=>T.master[n]?.Menpai===school&&school>0||n===id);
  store.update(role=>{role.masters=role.masters.filter(n=>!removed.includes(n));if(school>0&&school<10)role.baseValueAy[23]=0;else if(school>=10)role.goodAndEvilData={type:0,prestige:0,contribution:0};if(graduate){role.baseValueAy[47]=[...new Set([...(role.baseValueAy[47]||[]),school])];clearTasks(role,master.clear_task||[]);}});
  return {eRet:1,npcID:id,npcIDArr:removed,...(graduate?{oldSchool:school}:{})};
}
module.exports={rpc};
