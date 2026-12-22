// One role can perform one personal on-hook activity. Hired gathering is a
// separate worker and deliberately does not participate in this ownership.
// Original HangUpModel.onCheckIdle uses 7/8 (ice bed 10/11), wood 6, gathering 5.
const labels={skillBreak:'突破',training:'练功',meditation:'打坐',wood:'打桩',gathering:'采集'};
function activities(role){
  const result=[];
  if(role.skillBreak)result.push({key:'skillBreak',kind:'skillBreak',operate:role.skillBreak.mode==='queue'?16:3,session:role.skillBreak});
  if(role.training){
    const meditation=role.training.operate===2,bed=role.training.flag===1;
    result.push({key:'training',kind:meditation?'meditation':'training',operate:meditation?(bed?11:8):(bed?10:7),session:role.training});
  }
  if(role.woodTraining)result.push({key:'woodTraining',kind:'wood',operate:6,session:role.woodTraining});
  if(role.gathering)result.push({key:'gathering',kind:'gathering',operate:5,session:role.gathering});
  // Existing releases could save overlapping activities. Expose the oldest
  // first without deleting either; after its settlement the next can resume.
  return result.sort((a,b)=>(Number(a.session.beginTime)||0)-(Number(b.session.beginTime)||0));
}
function owner(role){return activities(role)[0]||null;}
function blocked(role){
  const current=owner(role);
  return current?{eRet:0,localUnsupported:true,message:'请先结束当前'+labels[current.kind]}:null;
}
function state(role,now=Date.now()){
  const current=owner(role);
  // Native LoginModel forwards only OnhookObj to HangUpModel, dropping the
  // outer RPC revision. Keep the projection's own revision through that path.
  const localRevision=role.revision;
  if(!current)return {flag:0,operate:0,serverTime:now,beginTime:now,needTime:0,maxTime:28800,skillID:0,localWoodID:null,localWoodState:null,localRevision};
  const t=current.session,beginTime=Number(t.beginTime)||now;
  const maxTime=Number.isFinite(t.maxTime)?Math.max(0,t.maxTime):28800;
  const elapsed=Math.max(0,(now-beginTime)/1000);
  const result={flag:1,operate:current.operate,serverTime:now,beginTime,maxTime,needTime:Math.max(0,maxTime-elapsed),skillID:Number(t.skillID)||0,localWoodID:null,localWoodState:null,localRevision};
  if(current.key==='skillBreak')Object.assign(result,require('./skill-break.cjs').state(role,now));
  if(current.key==='training')result.hyTime=t.buffs?.hanyusuiTime??require('./training-rules.cjs').storedHanyusui(role,beginTime);
  if(current.key==='woodTraining'){
    const rules=require('./training-wood-rules.cjs');
    result.localWoodID=rules.sessionID(t,role.roleID,role.adminRevision);
    // Malformed old overlapping records remain visible/cancellable; a read must
    // not silently invent a tier or discard the saved activity.
    try{result.localWoodState=rules.state(role,t);}catch{result.localWoodState=null;}
  }
  if(current.key==='gathering')Object.assign(result,{fishpondID:Number(t.fishpondID)||0,advertisementNum:0});
  return result;
}
module.exports={activities,owner,blocked,state};
