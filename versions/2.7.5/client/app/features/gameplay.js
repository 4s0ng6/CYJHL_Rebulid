export function installGameplay({req,S}) {
  const buffs=req('NonBattleBuffModel').NonBattleBuffModel,setTime=buffs.setBufferTotalTime;
  buffs.setBufferTotalTime=function(seconds){
    if(seconds<=0){const old=this.getStatus(1043);if(old)this.removeStatus(old);return;}
    return setTime.call(this,seconds);
  };
  const messages = req('MessageCenter').MessageCenter;
  const autoKey = req('HttpConst3').HttpConst3.GET_PLAYER_AUTO_CONFIG;
  if (!messages.dict.has(autoKey)) req('AutoSaveDecomposeModel').AutoSaveDecomposeModel.init();
  const achievement=req('AchievementModel').AchievementModel,H=req('HttpConst').HttpConst;
  // Bootstrap3 can initialize again after the companion installs its features.
  // Replacing this model's subscriptions keeps each native callback singular.
  if(!achievement.init.localAchievementInit){
    const init=achievement.init;
    achievement.init=function(){messages.removeAll(this);return init.apply(this,arguments);};
    achievement.init.localAchievementInit=true;
  }
  achievement.init();
  S.applyAchievementData=function(data,showTips=false){
    if(!data||data.eRet!==1)return;
    const known=new Set(achievement.getAchievedIds());
    const nIds=showTips?[...data.achieveIdArr,...data.rd].filter(id=>!known.has(id)):[];
    messages.dispatch(H.ACHV_CHANGE,{red:data.red,nIds,achieveRateId:data.achieveRateId});
    achievement.gPoints=data.groupPoints;achievement.rateIds=[...data.rateIds];
    achievement.awardIds=[...data.achieveIdArr];achievement.receivedIds=[...data.rd];
    achievement.tObj=data.taskData;achievement.suitIds=data.srd;
    achievement.updateAchieveRateTips();
    messages.dispatch(req('EvName').EvName.ACHV_TIP_UPDATE);
  };
  const login=req('LoginModel').loginModel,load=login.loadGame;
  login.loadGame=function(data){const result=load.apply(this,arguments);S.applyAchievementData(data.achievementData);return result;};
}
