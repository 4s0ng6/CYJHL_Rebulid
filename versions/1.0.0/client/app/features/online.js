import {pageEndpoint} from '../core/endpoints.js';
import {installSubtitleTransport} from './subtitle-transport.js';
export function installOnline() {
    LocalGame.confirmExit=function(){
      if(LocalGame.backEndlessPage?.()||LocalGame.backFusionPage?.())return;
      const req=window.__require;req('Alert').default.show('退出客户端？',[{flag:0,name:'继续游戏'},{flag:1,name:'退出'}],async choice=>{if(choice!==1)return;await LocalGame.save();window.MapleBZHost.exitGame();});
    };
    const S=LocalGame,req=window.__require,{Net}=req('Net'),{WebSocketModel}=req('WebSocketModel'),{WebSocketFactory}=req('WebSocketFactory'),messages=req('MessageCenter').MessageCenter;
    const lang=req('LangMgr'),getText=lang.getText;
    const settings=req('SettingUI').SettingUI.prototype,settingsLoad=settings.onLoad;
    const showRogue=settings.showRogue;
    settings.showRogue=function() {
      showRogue.call(this);
      let panel=this.node.parent;
      while (panel && !panel.endlessTravelSettings) panel=panel.parent;
      const owner=panel?.endlessTravelSettings;
      if (!owner) return;
      // Exploration disables the first native settings slot. Reuse its layout
      // only inside the network panel belonging to this endless session.
      const button=this.getPathByNode('Bg_2/Button_0'), control=button.getComponent(cc.Button);
      button.name='EndlessTravelToggle';
      button.active=control.interactable=true;
      control.clickEvents=[];
      button.targetOff(this);
      const background=button.getChildByName('Background'), text=button.getComponentInChildren(cc.Label);
      background.color=cc.Color.WHITE;
      text.node.opacity=255;
      const show=enabled=>{ text.string='前往按钮：'+(enabled?'开':'关'); };
      button.on('click',()=>show(owner.toggleTravel()));
      show(owner.showTravel);
    };
    settings.onLogOffEvt=function(_,data){if(data.eRet===1)return S.logout();};
    settings.onLoad=function(){
      settingsLoad.call(this);
      const relabel=node=>{const b=node.getComponent(cc.Button);if(b?.clickEvents.some(e=>e.handler==='onClickBtn'&&Number(e.customEventData)===5))node.getComponentInChildren(cc.Label).string=lang.getText(9046);for(const child of node.children)relabel(child);};relabel(this.node);
      const button=this.getPathByNode('Bg_2/Button_4');
      button.name='LocalDebugToggle';button.active=true;
      button.getComponent(cc.Button).clickEvents=[];button.targetOff(this);
      const label=button.getComponentInChildren(cc.Label),debug=req('DebugMgr');
      const render=()=>{label.string=debug.isDeBug?'关闭调试信息':'打开调试信息';};
      button.on('click',()=>{debug.isDeBug=!debug.isDeBug;debug.show();render();});render();
      const host=window.MapleBZHost;
      if(host?.setFloatingVisible&&host?.floatingVisible){
        const autoFight=this.getPathByNode('Bg_2/Button_10');
        const floatingButton=cc.instantiate(autoFight);floatingButton.name='FloatingMenuToggle';
        const control=floatingButton.getComponent(cc.Button);
        control.clickEvents=[];control.interactable=true;floatingButton.active=true;
        floatingButton.x=this.getPathByNode('Bg_2/Button_9').x;
        autoFight.parent.addChild(floatingButton);
        floatingButton.getComponent(cc.Widget).updateAlignment();
        const floatingLabel=floatingButton.getComponentInChildren(cc.Label);
        const refresh=()=>{floatingLabel.string=host.floatingVisible()?'隐藏悬浮球':'显示悬浮球';};
        floatingButton.on('click',()=>host.setFloatingVisible(!host.floatingVisible()));
        refresh();
        this.schedule(refresh,.25);
      }
    };
    settings.onClickLang=function(){const rows=Object.values(req('CFMgr').getTable('languageList')).filter(row=>['zh','tw','en'].includes(row.type));return req('Alert').default.show(lang.getText(9046),rows.map((row,i)=>({flag:i,name:lang.getText(row.des)})),index=>{const row=rows[index];req('LoginMgr').LoginMgr.changeLang(row,lang.getText(9045).replace(/\[1\]/g,lang.getText(row.des)));});};
    const settingsClick=settings.onClickBtn;
    settings.onClickBtn=function(event,id){return Number(id)===5?this.onClickLang():settingsClick.apply(this,arguments);};
    cc.game.restart=function(){const u=new URL(location.href);u.searchParams.set('lang',cc.sys.localStorage.getItem('lang')||'zh');window.location.replace(u.href);};
    const debug=req('DebugMgr');debug.isDeBug=false;debug.show=function(){document.getElementById('status').hidden=!this.isDeBug;};debug.show();
    for(const [key,module,name]of [['User.equipInheritSplit','EquipSplitModel','EquipSplitModel'],['User.EquipSuitsUpgrade','UpgradeEquipModel','UpgradeEquipModel'],['User.getGMGiveItemList','NetworkModel','NetworkModel']])if(!messages.dict.has(key))req(module)[name].init();
    const splitUI=req('EquipSplitUI').EquipSplitUI.prototype,splitCost=splitUI.refreshCost;
    splitUI.refreshCost=function(){
      const selected=this.getCheckedAttrs();
      if(!selected.includes(19))return splitCost.call(this);
      const cf=req('CFMgr'),bands=req('UpgradeEquipModel').UpgradeEquipModel.getSType2Bonus(selected),weapon=cf.getItem(this.equipInfo.itemId,'item').EquipType===1;
      let cost=cf.getConstByID(409);
      for(const band of Object.values(bands))cost+=Number(cf.getItem(Array.isArray(band)?band[1]:band,'equip_uppay').gold)*(weapon?2:1);
      this.costMoney=cost;this.cost.string=lang.getText(9673)+lang.getText(506)+'  '+cost+'/'+req('RoleBaseInfo').RoleBaseInfo.gold;
    };
    const storage=req('IceBedModel').IceBedModel;
    // The native confirmation displays a quote for one specific level.
    storage.sendUpgradeBed=function(){
      req('NetMgr').NetMgr.http.sendRequest(req('HttpConst').HttpConst.UPGRADE_BED,
        {localBedLevel:Number(req('MarryModel').MarryModel.bedLevel)});
    };
    for(const method of ['reqPushEquip','reqPopEquip']){const request=storage[method];storage[method]=function(){req('MarryModel').MarryModel.tempInhertEquips={...req('InhertEquipModel').InhertEquipModel.allInhertEquips};return request.apply(this,arguments);};}
    lang.getText=function(id){return id==='localAdminMailTitle'?'飞鸽传书':id==='localAdminMailBody'?'服主发送的物品与资源，请领取附件。':id==='localResourcePsych'?'真元':getText.apply(this,arguments);};
    messages.on('User.GetGMGiveItem',(_,data)=>{if(data.eRet===1&&data.psych!==undefined)req('RoleBaseInfo').RoleBaseInfo.zhenyuan=data.psych;},S);
    // HttpClient dispatches the authoritative eco, ivch and eqch notes first.
    // The original success handler would add every item a second time.
    const saves=req('GameSaveModel').GameSaveModel,secret=saves.onrSecretCdkEvent;
    saves.onrSecretCdkEvent=function(event,data) {
      if(data?.localUnsupported)return;
      if(data?.eRet!==1)return secret.apply(this,arguments);
      if(Number(data.roleID)!==Number(S.roleID))return;
      req('RoleBaseInfo').RoleBaseInfo.zhenyuan=data.psych;
      req('StoryDialogMgr').default.addShowRewardUI1(data.awardData,0,data.equipObj);
    };
    const endpoint=()=>{const {url,port}=pageEndpoint();return {url,port};};
    const set=Net.setUrlAndPort;
    Net.setUrlAndPort=function(){const e=endpoint();return set.call(this,e.url,e.port);};
    const init=Net.init;
    Net.init=function(_url,_port,callback){const e=endpoint();return init.call(this,e.url,e.port,callback);};
    Net.setUrlAndPort();
    installSubtitleTransport({req,S});
    function prepare(){
      if(!messages.dict.has('NotifyLinkID'))WebSocketModel.init();
      if(!WebSocketFactory.socketNetMap?.chat)WebSocketFactory.init();
      Net.setUrlAndPort();
    }
    const world=req('WorldChatModel').WorldChatModel,open=world.openChatUI;
    world.openChatUI=function(){prepare();return open.apply(this,arguments);};
    const pk=req('ChatVSFightModel').ChatVSFightModel;
    // A zero-item reward is not an award popup and must not cover the match UI.
    pk.getFirstEnterAward=function(){return req('NetMgr').NetMgr.http.sendRequest('User.getChatPkAward',{});};
    const request=pk.reqChatPkSrver;
    pk.reqChatPkSrver=function(){prepare();return request.apply(this,arguments);};
    messages.on('User.FriendList',(_,data)=>{
      if(data.eRet!==1||!data.privateChats)return;
      for(const [id,rows]of Object.entries(data.privateChats))world.friendChatData[id]={id:Number(id),chatAy:rows};
      cc.sys.localStorage.setItem('fChat'+S.roleID,JSON.stringify(world.friendChatData));
    },S);
    messages.on('ChatMessageNotify',(_,data)=>{
      if(![2,'PrivateChannel'].includes(data.chatChannel)||[2,'PrivateChannel'].includes(world.curChatType))return;
      const row=data.chatMessageItem;
      world.saveFriendChatData(row.SenderId,{...row,SendContext:[row.SendContext],sendTime:[row.sendTime]});
    },S);
    S.online={prepare,endpoint};
    const replay=req('ReplayPanelMediator').ReplayPanelMediator.prototype;
    replay.sendClickEvent=function(){const content=this.chatText.string;if(!content.trim())return;world.reqGetAddSubtitle(world.battleId,Math.floor(this.curRound)+this.passedRs,content);this.chatText.string='';};
    const sender=req('ChatSenderUI').ChatSenderUI.prototype,history=sender.onChatListEvent;
    sender.onChatListEvent=function(){history.apply(this,arguments);this.startIndex=0;this.idx=0;};
    const other=req('RoleOtherInfo').RoleOtherInfo;
    const map=req('MapUtils').MapUtils,title=map.getSchoolTitleData;
    map.getSchoolTitleData=function(value,school){const data=title.call(this,Number(value)||200,school);if(data.title==='0')data.title='';return data;};
    const reward=req('RewardShowUI').RewardShowUI.prototype,setReward=reward.setData;
    reward.setData=function(row,state){setReward.call(this,row,state);if(row.rewardMap.title)this.titleText.string=row.rewardMap.title;if(row.rewardMap.content)this.desLabel.string=row.rewardMap.content;};
    // Chat strings retain their protocol escaping; remove only censorship.
    req('AppData').filterWords=value=>value;
    // Appearance reads inherited item IDs as scalars, but equipment labels and
    // descriptions read [itemID] rows. Adapt the presentation boundary only.
    const inheritRows=value=>Object.fromEntries(Object.entries(value||{}).map(([id,row])=>[id,Array.isArray(row)?row:[Number(row)]]));
    const pack=req('PackageModel').PackageModel,showName=pack.showEquipName;
    pack.showEquipName=function(equipment,inherit){return showName.call(this,equipment,inheritRows(inherit));};
    const check=req('CheckRoleEquipUI').CheckRoleEquipUI.prototype,setData=check.setData;
    check.setData=function(data){this.materias={};const result=setData.call(this,{...data,gemData:data.soulData||data.gemData});this.inhertEquip=inheritRows(data.inheritDetails||data.ohterInfo?.inherit);return result;};
    const eq=req('EqUtils').EqUtils,otherDes=eq.getOtherEqDes;
    eq.getOtherEqDes=function(item,inherit,suits,crystals){
      const getItem=this.getEquipItemId,isDemoned=this.isDemonedEquip;
      this.getEquipItemId=function(e){const value=inherit?.[e.uID];return value?(Array.isArray(value)?value[0]:value):e.itemId;};
      this.isDemonedEquip=function(e){const value=inherit?.[e.uID??e.id],effective=value?(Array.isArray(value)?value[0]:value):(e.itemId||e.itemID);return Array.isArray(e.crystalIds)&&!!req('CFMgr').getItem(effective,'equip_punch');};
      try{return otherDes.call(this,item,inherit,suits,crystals);}finally{this.getEquipItemId=getItem;this.isDemonedEquip=isDemoned;}
    };
    messages.on('User.NewPVPBattleResult',(_,data)=>{if(data.eRet===1){req('RankModel').RankModel.reqRankList();messages.dispatch(req('EvName').EvName.UPDATERANK,1);}},S);
  }
