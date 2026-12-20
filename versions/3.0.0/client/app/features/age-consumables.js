// Keep the native age-pill messages and event, but use the returned identity and
// absolute total instead of InventoryModel.curItemId and an additive callback.
export function installAgeConsumables({req,S}) {
  if(S.ageConsumablesInstalled)return;
  S.ageConsumablesInstalled=true;
  const model=req('InventoryModel').InventoryModel,messages=req('MessageCenter').MessageCenter;
  const H=req('HttpConst').HttpConst,key=H.RECOVER_YOUNG,init=model.init;
  function receive(event,data){
    if(data?.eRet===1){
      const item=req('CFMgr').getItem(data.itemID,'item');
      if(item?.Effect!==19||!Number.isSafeInteger(data.youngTimes)||data.youngTimes<0)return;
      const revision=data.localRevision??data.revision;
      if(Number.isFinite(revision)&&revision<(S.ageConsumablesRevision||0))return;
      if(Number.isFinite(revision))S.ageConsumablesRevision=revision;
      req('RoleOtherInfo').RoleOtherInfo.setYoungAgeTime(data.youngTimes);
      req('Alert').default.show(req('LangMgr').getText(1214).replace(/\[1\]/,data.itemNum*item.Data1));
      messages.dispatch(req('EvName').EvName.USE_NEW_ITEM_EVENT,data);
    }else if([2,3,4].includes(data?.eRet))req('Alert').default.show(req('LangMgr').getText({2:1181,3:1173,4:1174}[data.eRet]));
  }
  model.init=function(){
    const on=messages.on;
    messages.on=function(name,callback,target){return on.call(this,name,name===key&&target===model?receive:callback,target);};
    try{return init.apply(this,arguments);}finally{messages.on=on;}
  };
  // InventoryModel may already be initialized when this companion is installed.
  for(const [callback,target]of [...(messages.dict.get(key)||[])])if(target===model)messages.off(key,callback,target);
  messages.on(key,receive,model);
  const login=req('LoginModel').loginModel,load=login.loadGame;
  login.loadGame=function(data){const result=load.apply(this,arguments);S.ageConsumablesRevision=data.localRevision??data.revision??0;return result;};
  // Some original portrait consumers assume a starting age of 13. Local roles
  // can have a different stored starting age; never encode that in game time.
  const explicitAge=data=>Number.isFinite(data?.localDisplayAge)?data.localDisplayAge:Number.isFinite(data?.roleAge)?data.roleAge:null;
  function applyAge(look,data){
    const age=explicitAge(data);if(!look||age===null)return look;
    look.age=age;
    if(Number.isFinite(data.HanYuGongAge)&&data.HanYuGongAge>0)look.age=Math.min(look.age,data.HanYuGongAge);
    return look;
  }
  const other=req('RoleOtherInfo').RoleOtherInfo,getInfo=other.getOtherInfoData,getRoleInfo=other.getOtherRoleInfoData;
  other.getOtherInfoData=function(data){
    const look=applyAge(getInfo.apply(this,arguments),data);
    // RoleInfoUI computes readAgeNum with the original HanYuGong age cap.
    if(look&&Number.isFinite(data?.readAgeNum)&&data.readAgeNum>0)look.age=data.readAgeNum;
    return look;
  };
  other.getOtherRoleInfoData=function(data){
    const look=applyAge(getRoleInfo.apply(this,arguments),data);
    if(look&&explicitAge(data)!==null)look.faceStr=req('MadUtilsTS').MadUtilsTS.getAppearanceValueImage(look.sexState,look.age,look.face,data);
    return look;
  };
  const team=req('CopyTeamModel').CopyTeamModel,getMember=team.getRoleMembersData;
  team.getRoleMembersData=function(data){return applyAge(getMember.apply(this,arguments),data);};
}
