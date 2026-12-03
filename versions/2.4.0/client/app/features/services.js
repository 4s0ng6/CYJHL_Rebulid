import {pageEndpoint} from '../core/endpoints.js';
export function installServices({req,S,rpc}) {
  const messages=req('MessageCenter').MessageCenter,H=req('HttpConst').HttpConst;
  function initNative(model){
    const init=model.init;
    model.init=function(){messages.removeAll(this);return init.apply(this,arguments);};
    model.init();
  }
  const garden=req('HomePlantModel').HomePlantModel,gardenInit=garden.init;
  garden.init=function(){
    messages.removeAll(this);
    // The original batch-sowing listener omits its owner. Supply it during this
    // synchronous initialization so native cleanup can remove all subscriptions.
    const on=messages.on,owner=this;
    messages.on=function(name,callback,target){
      // Bootstrap may have run before this hook. Remove only its identical
      // unowned batch callback, keeping unrelated listeners intact.
      if(name===H.BATCH_SEED_CROP&&target==null)
        for(const row of [...(messages.dict.get(name)||[])])
          if(row[1]==null&&String(row[0])===String(callback))messages.off(name,row[0],row[1]);
      return on.call(this,name,callback,target??owner);
    };
    try{return gardenInit.apply(this,arguments);}finally{messages.on=on;}
  };
  garden.init();
  for(const name of [H.GETHOME_LIST,H.ENTER_OTHER_HOME])messages.on(name,(_,data)=>{
    if(data.eRet===1){S.gardenLimitations=data.localGardenLimitations||[];S.gardenCapabilities=data.gardenCapabilities||{};}
  },S);
  const adventure=garden.reqHomeSpecialEvent;
  garden.reqHomeSpecialEvent=function(){if(S.gardenCapabilities?.adventures===false)return;return adventure.apply(this,arguments);};
  req('PlantHomeUI').PlantHomeUI.prototype.onTipsClick=function(){
    req('Alert').default.show(req('LangMgr').getText(3204)+(S.gardenLimitations?.length?'\n\n'+S.gardenLimitations.join('\n'):''));
  };
  const home=req('HomeMainUI').HomeMainUI.prototype,homeLoad=home.onLoad;
  home.onLoad=function(){const result=homeLoad.apply(this,arguments);this.noticeBtn.active=false;return result;};
  const notice=req('NoticeUI').NoticeUI.prototype;
  notice.getUrl=notice.getUrlEn=()=>location.origin+'/notice';
  req('SmallNoticeUI').default.prototype.onLoad=function(){
    req('UIComponent').UIComponent.prototype.onLoad.call(this);this.item.removeFromParent(false);
    fetch('/web/notice').then(r=>r.json()).then(data=>{if(cc.isValid(this.node))this.initData(data);}).catch(error=>{document.getElementById('status').textContent=error.message;});
  };
  const gambling=req('GambingUI').GambingUI.prototype,setData=gambling.setDatas;
  gambling.setDatas=function(type){setData.apply(this,arguments);if(type===1&&S.weiChips){[this.moneyOther,this.moneyOneself]=S.weiChips;this.oneSelfcoinNum.getComponent(cc.Label).string=req('LangMgr').getText(1409)+':'+this.moneyOneself;this.otherpotentNum.getComponent(cc.Label).string=req('LangMgr').getText(1408)+':'+this.moneyOther;}};
  messages.on(H.CHECKSPECIAL,(_,data)=>{if(data.eRet===1&&data.chip)S.weiChips=data.chip;},S);
  const lottery=req('TrickLotteryModel').TrickLotteryModel;
  initNative(lottery);
  messages.on(H.KNACK_LOTTERY,(_,data)=>{if(data.eRet===3){lottery.reqData(1);req('Alert').default.show('书阁奖池已更新，请重新选择武学。');}},S);
  const shop=req('ChargeShopUI').ChargeShopUI.prototype,list=shop.getListAllDatas,shopAction=shop.addShopAction;
  // The native layout reserves its first entry for a recharge banner. When
  // only the bookshop is open, render its original tile in the regular list.
  shop.getListAllDatas=function(){return this.storeDatas.length===1?this.storeDatas:list.apply(this,arguments);};
  shop.addShopAction=function(){this.menuNode.active=this.storeDatas.length!==1;return shopAction.apply(this,arguments);};
  const model=req('WuLinAssemblyModel').WuLinAssemblyModel,manager=req('WuLinAssemblyMgr').WuLinAssemblyMgr;
  initNative(model);
  initNative(manager);
  const http=req('NetMgr').NetMgr.wulinHttp;
  http.initSetServerUrl=function(){this._serverUrl=location.origin+'/online/tournament';this.httptype=2;};
  http.initSetServerUrl();
  // Keep the shared native-client bridge: it selects the tournament endpoint
  // from this instance and binds replay loads to the account and selection.
  http.sendRequest=req('ChatPkHttp').ChatPkHttp.prototype.sendRequest;
  manager.onConnectSuccess=function(){};
  manager.onGetKeyUrl=function(){};
  manager.onOpenWulinUI=function(){
    const {Net}=req('Net'),factory=req('WebSocketFactory').WebSocketFactory,socket=req('WebSocketModel').WebSocketModel;
    if(!messages.dict.has('NotifyLinkID'))socket.init();
    if(!factory.socketNetMap?.chat)factory.init();
    req('CopyFightModel').CopyFightModel.setSelectCopyModel(1);
    socket.curSocket='wulinAssembly';factory.socketMgr=req('WuLinAssemblySingle').WulinAssemblySingle;
    const open=()=>http.sendRequest(H.REQ_WULIN_ASSEMBLY_MATCHTIME,{}).then(()=>http.sendRequest(H.REQ_WULIN_ASSEMBLY_INFO,{}));
    if(Net.isInit)return open();
    const endpoint=pageEndpoint();Net.init(endpoint.url,endpoint.port,success=>{if(success)open();});
  };
  manager.openAssemblyEnter=function(){
    return rpc('enterWuLinElimination').then(data=>req('Alert').default.show('已登记入场，开赛时间：'+new Date(data.startTime).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})+'。请保持在线等待开赛。'))
      .catch(error=>req('Alert').default.show(error.message));
  };
  const elimination=req('ArenaPage_3').default.prototype,start=elimination.start,changePage=elimination.changePage;
  elimination.changePage=function(index,delay){
    if(manager.getCurStateData(index+3).enabled===false)index=manager.table.find(row=>row.MatchType>=3&&row.enabled).MatchType-3;
    return changePage.call(this,index,delay);
  };
  elimination.start=function(){const result=start.apply(this,arguments);this.toggles.forEach((node,index)=>{node.active=manager.getCurStateData(index+3).enabled!==false;});return result;};
  const rt=req('RealTimeMgr').RealTimeMgr.prototype,check=rt.preCheckProtoData;
  rt.preCheckProtoData=function(data){if(data.tournamentExpired)req('Alert').default.show('比赛时间已结束，双方均未晋级。');return check.apply(this,arguments);};
}
