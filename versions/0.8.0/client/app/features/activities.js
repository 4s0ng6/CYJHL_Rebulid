// Keep the native event UI while selecting only server-supported non-paid pages.
export function installActivities({req,S}) {
  const messages=req('MessageCenter').MessageCenter,home=req('HomeActiveModel').HomeActiveModel;
  const dragon=req('DragonAdventModel').DragonAdventModel,other=req('RoleOtherInfo').RoleOtherInfo;
  const growth=req('GrowthModel').GrowthModel,CF=req('CFMgr');
  S.applyActivityData=function(data){
    if(!data)return;
    if(Array.isArray(data.activityList))other.activityList=[...data.activityList];
    if(Array.isArray(data.SevenDaysArr))other.SevenDaysArr=[...data.SevenDaysArr];
    if(Array.isArray(data.localActivityMenus))S.activityMenus=new Set(data.localActivityMenus);
    if(data.activeRed)other.setActiveRedData(data.activeRed);
  };
  if(!growth.getActiveSortData.localActivityFilter){
    growth.getActiveSortData=function(data){
      return Object.values(CF.getTable('active_order')).filter(row=>S.activityMenus?.has(Number(row.number))&&
        this.getActiveState(data,row.number,row.active)).sort((a,b)=>a.id-b.id);
    };
    growth.getActiveSortData.localActivityFilter=true;
  }
  for(const method of ['onGetAllActivity','everydayActiveCallback'])if(!home[method].localActivityFilter){
    const original=home[method];
    home[method]=function(event,data){
      S.applyActivityData(data);
      other.activeObj||=[0,0];
      if(data?.eRet!==1||!growth.getActiveSortData(data).length){
        this.objData=null;req('UIMgr').uiMgr.hideNetworkUI();
        return req('Alert').default.show(data?.message||'当前没有开放的签到活动');
      }
      // The new-player seven-day tasks and recharge pages are separate systems.
      // This response currently supplies only the supported daily event shell.
      other.activeObj[0]=0;this.activeShowList=[0,0];
      return original.call(this,event,data);
    };
    home[method].localActivityFilter=true;
  }
  for(const model of [home,dragon]){
    if(!model.init.localActivityInit){
      const init=model.init;
      model.init=function(){messages.removeAll(this);return init.apply(this,arguments);};
      model.init.localActivityInit=true;
    }
    model.init();
  }
  const sign=req('sevendays').sevendays.prototype;
  if(!sign.sevenDaysAwardsEvent.localActivityFailure){
    const awards=sign.sevenDaysAwardsEvent;
    sign.sevenDaysAwardsEvent=function(event,data){
      if(data?.eRet===0&&data.localUnsupported){
        // Runtime already displays this failure. Native eRet=0 would show a
        // second alert and erase progress, including a committed timed-out claim.
        // Reopening menu 1009 re-queries the authoritative progress normally.
        S.applyActivityData(data);
        return;
      }
      return awards.call(this,event,data);
    };
    sign.sevenDaysAwardsEvent.localActivityFailure=true;
  }
  const login=req('LoginModel').loginModel;
  if(!login.loadGame.localActivityState){
    const load=login.loadGame;
    login.loadGame=function(data){const value=load.apply(this,arguments);S.applyActivityData(data);return value;};
    login.loadGame.localActivityState=true;
  }
}
