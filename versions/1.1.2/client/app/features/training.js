// Keep native progress/level/animation code. The server supplies the complete
// buff timeline so reopening a page neither spends the elapsed buff twice nor
// applies a later dose to an earlier gap.
export function installTraining({req,S}) {
  if(S.trainingInstalled)return;
  S.trainingInstalled=true;
  const messages=req('MessageCenter').MessageCenter,H=req('HttpConst').HttpConst;
  function apply(data,reset=false) {
    if(!data||!Object.hasOwn(data,'localTrainingState'))return;
    const revision=data.localRevision??data.revision;
    if(!reset&&Number.isFinite(revision)&&revision<(S.trainingRevision||0))return;
    if(reset||Number.isFinite(revision))S.trainingRevision=revision||0;
    const value=data.localTrainingState;
    S.localTrainingState=value?.version===1&&[1,2].includes(value.operate)&&Array.isArray(value.segments)?value:null;
  }
  const login=req('LoginModel').loginModel,load=login.loadGame;
  login.loadGame=function(data){const result=load.apply(this,arguments);apply(data,true);return result;};
  for(const key of [H.BEGIN_LIANGONG,H.START_DAZUO,H.END_LIANGONG,H.END_DAZUO,H.USE_ITEM])
    messages.on(key,(_,data)=>{if(data?.eRet===1||data?.eRet===2)apply(data);},S);
  // The normal attrch updates the entity first. Refresh the native character
  // and save caches as well when leaving either quick-recovery panel.
  for (const key of [H.UPLOAD_HEAL,H.END_RECOVER_MP]) messages.on(key,(_,data)=>{
    if(data?.eRet===1 && data.localRevision>=S.revision)
      req('RoleOtherInfo').RoleOtherInfo.setAllHpAndMp2();
  },S);
  function wrap(name,operate,model,method,active) {
    const prototype=req(name)[name].prototype,update=prototype.update;
    prototype.update=function() {
      const state=S.localTrainingState;
      if(!this[active]||!state||state.operate!==operate)return update.apply(this,arguments);
      const time=req('TimeMgr').TimeMgr,nativeTime=time.getSTimestamp,now=nativeTime.call(time),elapsed=Math.max(0,(now-this._time)/1000);
      const clamp=time=>Math.max(0,Math.min(state.maxSeconds,(time-state.beginTime)/1000));
      const from=clamp(this._time),to=clamp(now);
      const gain=state.segments.reduce((sum,[start,end,rate])=>sum+Math.max(0,Math.min(end,to)-Math.max(start,from))*rate,0);
      const left=periods=>periods.reduce((sum,[start,end])=>sum+Math.max(0,end-Math.max(start,to)),0);
      const gg=left(state.genguPeriods),hy=left(state.hanyusuiPeriods),other=req('RoleOtherInfo').RoleOtherInfo;
      const nativeSpeed=model[method];model[method]=()=>elapsed>0?gain/elapsed:0;time.getSTimestamp=()=>now;
      // The native update subtracts elapsed before calculating progress.
      other.gengudanTime=gg+elapsed;this.hyTime2Use=0;
      try{return update.apply(this,arguments);}
      finally {
        model[method]=nativeSpeed;time.getSTimestamp=nativeTime;other.gengudanTime=gg;this.hyTime2Use=hy*1000;
        const buffs=req('NonBattleBuffModel').NonBattleBuffModel,status=buffs.getStatus(1043);
        if(hy>0){if(status){status.duration=hy*1000;status.startTimestamp=0;}else buffs.setBufferTotalTime(hy);}
        else if(status)buffs.removeStatus(status);
      }
    };
  }
  wrap('LiangongUI',1,req('SkillUpgradeModel').SkillUpgradeModel,'getUpgrdSpeed','_isUpgradingLv');
  wrap('DazuoUI',2,req('TrainingMpModel').TrainingMpModel,'getTrainingSpeed','_isTrainingMp');
}
