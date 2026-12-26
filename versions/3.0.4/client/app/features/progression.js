// Old temporary solo snapshots can omit the current role's cycle and skills.
// Other fighters, roguelike runs and recorded battles use only their snapshot.
export function installLiveSnapshot(req,S) {
  const utils=req('MadUtils'),create=utils.createPlayerBattleEntity;
  utils.createPlayerBattleEntity=function(data,...args){
    const actor=create.call(this,data,...args);
    if(data.localReplaySnapshot||data.talentMap||data.rogueHp!==undefined||
        String(data.roleID)!==String(S.roleID))return actor;
    if(!Array.isArray(data.adminSkillIDs))actor.localAdminSkills=S.adminSkillIDs||[];
    if(!utils.hasLocalCycleGrowth(data.cycleObj)&&!utils.hasLocalCycleGrowth(data.marryObj?.cycleObj))
      utils.applyLocalCycleGrowth(actor,req('MarryModel').MarryModel.cycleData,data.addAtt);
    return actor;
  };
}

export function installProgression(req) {
 const S=LocalGame,user=req('UserModel').UserModel,setup=user.setupEntity,utils=req('MadUtils');
 user.setupEntity=function(){const result=setup.apply(this,arguments),c=req('MarryModel').MarryModel.cycleData;utils.applyLocalBreakthrough(this.entity,S.breakthroughStats);if(!S.loadingPlayerData)utils.applyLocalCycleGrowth(this.entity,c);return result;};
 const save=req('SaveDataMgr').SaveDataMgr,update=save.updatePlayerData;
 save.updatePlayerData=function(data){
  S.loadingPlayerData=true;
  try{return update.apply(this,arguments);}
  finally{
   S.loadingPlayerData=false;
   if(data.marryObj?.cycleObj){
    const cycle=data.marryObj.cycleObj;
    req('MarryModel').MarryModel.cycleData=cycle;
    req('RoleOtherInfo').RoleOtherInfo.reBirthTime=Number(cycle[0])||0;
    req('RoleBaseInfo').RoleBaseInfo.hungerBase=globalThis.MapleCycleData.hungerBase(cycle);
    if(user.entity)utils.applyLocalCycleGrowth(user.entity,cycle);
   }
  }
 };
 installLiveSnapshot(req,S);
 const battles=req('B1v1Base').B1v1Base.prototype,initBattle=battles.initBattleSystem;
 battles.initBattleSystem=function(actor,rival,...args){if(actor===user.entity&&req('GSceneMgr').GSceneMgr.mode!==req('GSceneMgr').GSceneMgr.modeMap.rogue)utils.applyLocalCycleGrowth(actor,req('MarryModel').MarryModel.cycleData);return initBattle.call(this,actor,rival,...args);};
 const messages=req('MessageCenter').MessageCenter,H=req('HttpConst').HttpConst,model=req('WashModel').WashModel;
 const rebirth=req('RebirthModel').RebirthModel,endCycle=rebirth.reqEndCycle;
 rebirth.reqEndCycle=function(){S.rebirthPending=true;try{return endCycle.apply(this,arguments);}catch(error){S.rebirthPending=false;throw error;}};
 messages.on(H.CYCLE_LIFE,(_,data)=>{if(data.eRet!==1)S.rebirthPending=false;},S);
 messages.on(H.RESET_ROLE,(_,data)=>{
  if(data.eRet===1&&Array.isArray(data.maxWuxin))req('MarryModel').MarryModel.maxWuxin=data.maxWuxin;
 },S);
 const modelInit=model.init;model.init=function(){messages.removeAll(this);return modelInit.apply(this,arguments);};model.init();
 model.requireWash=function(base,blood,cultivation){req('NetMgr').NetMgr.http.sendRequest(H.WASH_MEDICINE,{armStrong:base[1]-10,shenFa:base[2]-10,bone:base[3]-10,understanding:base[4]-10,addArr:blood.slice(1),fosterArr:cultivation.slice(1),washType:S.washType||0});};
 function installUI(){const klass=req('xisuiUI')?.xisuiUI||req('xisuiUI');const proto=klass?.prototype;if(!proto||proto.localProgression050)return;proto.localProgression050=true;for(const name of ['onClickButtonEvent','setNewAttribute']){const original=proto[name];proto[name]=function(){S.washType=this.type;try{return original.apply(this,arguments);}finally{S.washType=0;}};}}
 // Scripts2 is loaded lazily by the original game. Retry until its UI registers.
 const timer=setInterval(()=>{try{installUI();clearInterval(timer);}catch{}},500);
 for(const key of [H.REQ_CHANGEBLOOD,H.ADD_CHANGE_BLOOD])messages.on(key,(_,data)=>{if(data.eRet===1&&data.baseValueAy){const b=req('RoleBaseInfo').RoleBaseInfo;for(const [index,base,value]of [[37,'baseArmStrong','armStrong'],[38,'baseShenFa','shenFa'],[39,'baseBone','bone'],[40,'baseUnderstanding','understanding']])b[base]=b[value]=data.baseValueAy[index];if(Array.isArray(data.maxWuxin))req('MarryModel').MarryModel.maxWuxin=data.maxWuxin;user.setupEntity();}},S);
}
