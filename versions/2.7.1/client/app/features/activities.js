// Preserve the original event tabs and show the server's campaign calendar.
export function installActivities({req,S}) {
  const messages=req('MessageCenter').MessageCenter,home=req('HomeActiveModel').HomeActiveModel;
  const dragon=req('DragonAdventModel').DragonAdventModel,other=req('RoleOtherInfo').RoleOtherInfo;
  const growth=req('GrowthModel').GrowthModel,CF=req('CFMgr');
  S.applyActivityData=function(data){
    if(!data)return;
    if(Array.isArray(data.activityList))other.activityList=[...data.activityList];
    if(Array.isArray(data.SevenDaysArr))other.SevenDaysArr=[...data.SevenDaysArr];
    if(Array.isArray(data.localActivityMenus))S.activityMenus=new Set(data.localActivityMenus);
    if(Object.hasOwn(data,'localWeatherWindow'))S.applyWeatherWindow?.(data.localWeatherWindow);
    if(data.activeRed)other.setActiveRedData(data.activeRed);
  };
  if(!growth.getActiveSortData.localActivityFilter){
    growth.getActiveSortData=function(data){
      return Object.values(CF.getTable('active_order')).filter(row=>S.activityMenus?.has(Number(row.number))&&
        (row.number === 1005 || this.getActiveState(data,row.number,row.active))).sort((a,b)=>a.id-b.id);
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
        return req('Alert').default.show(data?.message||'当前没有开放的活动');
      }
      other.activeObj[0]=0;this.activeShowList=[0,0];
      return original.call(this,event,data);
    };
    home[method].localActivityFilter=true;
  }
  const toggle=req('HomeActiveToggle').HomeActiveToggle.prototype;
  if(!toggle.onChangePage.localSchedule){
    const original=toggle.onChangePage;
    toggle.onChangePage=function(number){
      if(number===1006)return req('StoreModel').StoreModel.reqStoreList({type:6,back:1});
      if(number===1005 || number===1021){
        const prefabName=number===1005?'localActivitySchedule':'NewYear23';
        return messages.dispatch(req('EvName').EvName.CHANGE_ACTIVE_PAGE,{prefabName});
      }
      return original.apply(this,arguments);
    };
    toggle.onChangePage.localSchedule=true;
    const check=toggle.checkBeforeClick;
    toggle.checkBeforeClick=function(index){return this.nameArray[index]===1021 ? false : check.apply(this,arguments);};
  }
  const page=req('HomeActiveUI').HomeActiveUI?.prototype;
  if(page && !page.setShowUI.localSchedule){
    const original=page.setShowUI;
    page.setShowUI=function(event,data){
      if(data?.prefabName!=='localActivitySchedule')return original.apply(this,arguments);
      this.loadScritName=data.prefabName;
      this.midleNode.destroyAllChildren();
      const container=new cc.Node('ActivitySchedule');
      const width=this.midleNode.width || 640, height=this.midleNode.height || 700;
      container.setContentSize(width,height);
      this.midleNode.addChild(container);
      const view=new cc.Node('view');
      view.setContentSize(width,height);container.addChild(view);view.addComponent(cc.Mask);
      const rows=this.data.localActivitySchedule || [], rowHeight=72;
      const content=new cc.Node('content');
      content.setAnchorPoint(0.5,1); content.setContentSize(width,Math.max(height,rows.length*rowHeight));
      content.y=height/2;view.addChild(content);
      const scroll=container.addComponent(cc.ScrollView);
      scroll.content=content;scroll.horizontal=false;scroll.vertical=true;
      const language=req('LangMgr');
      const menus=Object.values(CF.getTable('active_order'));
      rows.forEach((row,index)=>{
        const node=new cc.Node('Activity');content.addChild(node);node.y=-(index+0.5)*rowHeight;
        const title=new cc.Node('Name');node.addChild(title);title.setAnchorPoint(0,0.5);
        title.x=-width/2+12;title.color=cc.color(48,42,37);
        const label=title.addComponent(cc.Label), menu=menus.find(entry=>entry.active===row.id);
        const name=menu ? language.getText(menu.name) : row.name;
        const end=new Date(row.end+8*3600000).toISOString().slice(0,16).replace('T',' ');
        const merchant=row.id===27 ? 11713 : row.id===10001 ? 10385 : 0;
        label.fontSize=20;label.lineHeight=27;
        label.horizontalAlign=cc.Label.HorizontalAlign.LEFT;
        const actions=[];
        if(row.temple)actions.push(row.id===9
          ? ['接帖',()=>req('WishTreeModel').WishTreeModel.reqWishAction()]
          : ['求签',()=>req('WishTreeModel').WishTreeModel.reqSeekSign()]);
        if(row.rebate)actions.push(['书阁',()=>req('StoreModel').StoreModel.openTrickLotteryShop()],
          ['返利',()=>req('LotteryRebateModel').LotteryRebateModel.getData()]);
        if(row.forecast)actions.push(['预报',()=>req('RumorPanel').RumorPanel.prototype.onClickForcastBtn()]);
        if(row.menu)actions.push(['活动',()=>{
          const tabs=this.btnNode.getComponent('HomeActiveToggle'),index=tabs.nameArray.indexOf(row.menu);
          if(index>=0)tabs.clickBtn(tabs.btns[index]);
        }]);
        if(merchant)actions.push(['兑换',()=>{
          req('BundleMgr').default.prefabs.load('comUI/ComBgUI',cc.Prefab,(error,prefab)=>{
            if(error || !prefab || !cc.isValid(node))return;
            const modal=cc.instantiate(prefab);
            req('PopUpMgr').PopUpMgr.addPopUp(modal,req('LayerMgr').LayerMgr.popUpLayer);
            modal.addComponent('ExchangeMainUI').setShopType(0,merchant);
          });
        }]);
        if(row.store)actions.push([row.store==='gold'?'直购':'礼包',()=>{
          const store=req('StoreModel').StoreModel;
          if(row.store==='gift')store.openDayGiftShop();
          else if(row.store==='gold')store.openGoldShop();
          else if(row.store==='timed')store.openTimedGifts();
          else store.reqStoreList({type:row.store==='treasures' ? 12 : 11,back:1});
        }]);
        if(row.id===10001)actions.push(['商城',()=>req('StoreModel').StoreModel.reqStoreList({type:1,back:1})],
          ['礼包',()=>req('StoreModel').StoreModel.openDayGiftShop()]);
        if(row.id===1)actions.push(['开始',()=>req('HolidayActiveMoel').HolidayActiveModel.reqAllActiveState(1)]);
        if(row.exchange)actions.push(['兑换',()=>req('HalloweenShopModel').HalloweenShopModel.reqExchangeItemDatas(row.exchange)]);
        label.string=name+(actions.length?'':' · 排期')+'\n'+end+' 截止';
        actions.forEach(([text,action],i)=>{
          const button=new cc.Node('Open');node.addChild(button);
          button.x=width/2-40-68*(actions.length-i-1);button.color=cc.color(111,62,36);
          const caption=button.addComponent(cc.Label);caption.fontSize=21;caption.string=text;
          button.addComponent(cc.Button);button.on('click',action,this);
        });
      });
      this.loading=false;req('UIMgr').uiMgr.hideNetworkUI();
    };
    page.setShowUI.localSchedule=true;
  }
  const skins=req('SkinModel').SkinModel,fire=req('FireModel').FireModel;
  const fish=req('FishShadowModel').FishShadowModel;
  const packs=req('SpreadFirePackModel').SpreadFirePackModel;
  const wishes=req('WishTreeModel').WishTreeModel;
  if(wishes && !wishes.init.localSignPeriod){
    const init=wishes.init, routes=req('HttpConst').HttpConst;
    wishes.init=function(){
      messages.removeAll(this);
      for(const [open,key] of [[routes.GET_OPEN_ACTIVE,9],[routes.GET_PRAY_SIGN_ACTIVR,10]]){
        messages.on(open,(_event,data)=>{this.localPeriods[key]=data?.localSignPeriod;},this);
      }
      init.call(this);
    };
    wishes.localPeriods={};
    wishes.init.localSignPeriod=true;
    wishes.reqOpenWishReward=function(){
      req('NetMgr').NetMgr.http.sendRequest(routes.GET_SIGN_AWARD,{localSignPeriod:this.localPeriods[9]});
    };
    wishes.getReward=function(){
      req('NetMgr').NetMgr.http.sendRequest(routes.GET_PRAY_SIGN_AWARD,{localSignPeriod:this.localPeriods[10]});
    };
    wishes.init();
  }
  if(packs&&!packs.reqBuyPack.localPeriod){
    const routes=req('HttpConst3').HttpConst3;
    const bind=packs.init;
    packs.init=function(){
      bind.apply(this,arguments);
      messages.on(routes.GET_TRANS_GIFT,(_event,data)=>{this.localGiftPeriod=data?.localGiftPeriod;},this);
    };
    packs.reqBuyPack=function(giftId){
      req('NetMgr').NetMgr.http.sendRequest(routes.BUY_TRANS_GIFT,{giftId,localGiftPeriod:this.localGiftPeriod});
    };
    packs.reqBuyPack.localPeriod=true;
  }
  for(const model of [home,dragon,skins,fire,fish,packs].filter(model=>typeof model?.init==='function')){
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
