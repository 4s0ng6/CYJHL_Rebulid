// Preserve the original event tabs and show the server's campaign calendar.
export function installActivities({req,S,rpc}) {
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
        if(row.festival)actions.push(['活动',()=>openFestival({req,S,rpc,container,menu,row})]);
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

// The Android hotfix added these two pages after the Web client's last
// script build. Keep the existing activity shell, original art and tables.
async function openFestival({req,S,rpc,container,menu,row}){
  if(container.festivalBusy||!container.activeInHierarchy)return;
  const id=row.id,lantern=id===97,role=req('RoleBaseInfo').RoleBaseInfo;
  const owner=()=>[S.sessionGeneration,S.serverID,role.roleID,S.lifeEpoch].join('/'),session=owner();
  const current=()=>cc.isValid(container,true)&&container.parent?.activeInHierarchy&&session===owner()&&!S.logoutPending;
  const cf=req('CFMgr'),lang=req('LangMgr'),t=k=>lang.getText(k);
  const tw=req('AppData').lang==='tw',local=(zh,trad)=>tw?trad:zh;
  const name=k=>t(cf.getItem(Number(k),'item').Name);
  const show=([k,n])=>name(k)+' × '+n;
  const parse=value=>value.split('|').map(part=>part.split(',').map(Number));
  const table=cf.getTable(lantern?'jacklantern_active':'handbell_active');
  const request=packet=>rpc('localFestivalAction',{activity:id,roleID:Number(role.roleID),...packet});
  const load=(bundle,key,type)=>new Promise((resolve,reject)=>bundle.load(key,type,(err,asset)=>err?reject(err):resolve(asset)));
  const url=lantern?'activeUI/pumpkin/PumpkinUI':'activeUI/bellRattlegift/BellRattlegiftUI';
  let data,prefab,atlas;
  container.festivalBusy=true;
  try{
    [data,prefab]=await Promise.all([request({action:'view'}),load(req('BundleMgr').default.prefabs,url,cc.Prefab)]);
    if(lantern)atlas=await load(cc.assetManager.getBundle('active'),'nanguadenghui/nanguadenghui',cc.SpriteAtlas);
  }catch(error){if(current())req('Alert').default.show(error.message);return;}
  finally{container.festivalBusy=false;}
  if(!current()||!container.activeInHierarchy)return;
  const width=container.width,height=container.height;
  function node(parent,key,x,y,w,h){
    const n=new cc.Node(key);parent.addChild(n);n.setContentSize(w,h);n.setPosition(x,y);return n;
  }
  function sprite(n,frame){
    const sp=n.addComponent(cc.Sprite);sp.sizeMode=cc.Sprite.SizeMode.CUSTOM;sp.spriteFrame=frame;
  }
  const root=node(container.parent,'Festival'+id,0,0,width,height);
  container.active=false;
  const valid=()=>current()&&cc.isValid(root,true)&&root.activeInHierarchy;
  function back(){
    if(!valid())return;
    root.active=false;root.destroy();container.active=true;
  }
  const art=prefab.data.getChildByName('bg2').getComponent(cc.Sprite).spriteFrame;
  sprite(node(root,'Background',0,0,width,height),art);
  const shade=node(root,'Shade',0,0,width,height).addComponent(cc.Graphics);
  shade.fillColor=cc.color(18,16,28,172);shade.rect(-width/2,-height/2,width,height);shade.fill();
  const light=cc.color(255,245,215),gold=cc.color(255,208,108),muted=cc.color(199,195,190);
  let round=lantern?Math.max(1,data.state.rounds.length):0;
  let custom=!lantern&&data.state.selected.length===4&&data.hammer;
  let selected=custom?data.state.selected.slice():[0,0,0,0],busy=false,notice='',screen='play';
  let content,scroll;
  function label(parent,key,value,x,y,w,h,size=23,color=light){
    const n=node(parent,key,x,y,w,h),l=n.addComponent(cc.Label);
    l.overflow=cc.Label.Overflow.SHRINK;l.enableWrapText=true;l.fontSize=size;l.lineHeight=size+5;
    l.horizontalAlign=cc.Label.HorizontalAlign.CENTER;l.verticalAlign=cc.Label.VerticalAlign.CENTER;
    n.color=color;l.string=String(value);
    // Attaching a label initially sizes its node to the empty string.
    n.setContentSize(w,h);return n;
  }
  function button(parent,key,value,x,y,w,action,active=true,h=52){
    const n=node(parent,key,x,y,w,h),g=n.addComponent(cc.Graphics);
    const selected=value.startsWith('✓');
    g.fillColor=active?(selected?gold:cc.color(72,35,29,233)):cc.color(52,46,58,208);
    g.strokeColor=active?gold:muted;g.lineWidth=2;
    g.roundRect(-w/2,-h/2,w,h,9);g.fill();g.stroke();
    label(n,'Caption',value,0,0,w-10,h-4,24,selected?cc.color(68,27,14):active?light:muted);
    if(active){n.addComponent(cc.Button);n.on('click',()=>{if(valid()&&!busy)action();});}
    return n;
  }
  async function act(packet){
    if(!valid()||busy)return;
    busy=true;
    try{
      const result=await request({...packet,period:data.period,serial:data.state.serial});
      if(!valid())return;
      data=result;
      notice=Object.entries(result.rewardArray||{}).map(show).join('、');
    }catch(error){
      if(!valid())return;
      notice=error.message;
      // A timed-out write may already have committed. Never replay it.
      try{data=await request({action:'view'});}catch{back();return;}
    }finally{busy=false;}
    if(valid())render();
  }
  function switchTo(next){screen=next;render();}
  function lampPage(){
    const {rounds}=data.state,item=rounds[round-1],key='reward'+round;
    const move=n=>{round+=n;selected=[0,0,0,0];notice='';render();};
    const next=round<20&&item?.lit.includes(2);
    const col=(width-44)/3;
    button(content,'Previous','‹ '+local('上轮','上輪'),-col-6,-40,col,()=>move(-1),round>1);
    label(content,'Round',t(6020023).replace('[1]',round),0,-40,col,48,24,gold);
    button(content,'Next',local('下轮','下輪')+' ›',col+6,-40,col,()=>move(1),next===true);
    if(!item){
      label(content,'Hint',t(6020021),0,-126,width-48,70,24);
      const titles=[local('万彩','萬彩'),'金色',local('银色','銀色')];
      for(let i=0;i<3;i++){
        const pool=parse(table[i+1][key]),y=-202-i*129,cell=(width-44)/pool.length;
        label(content,'Tier',titles[i],0,y,width-40,39,23,gold);
        pool.forEach((reward,j)=>button(content,'Choice'+i+'-'+j,(selected[i]===j?'✓ ':'')+show(reward),
          (j-(pool.length-1)/2)*cell,y-56,cell-8,()=>{selected[i]=j;render();},true,65));
      }
      button(content,'Lock',local('确认并锁定','確認並鎖定'),0,-636,width*0.64,
        ()=>act({action:'lock',round,selected:selected.slice(0,3)}),data.playing,64);
      return;
    }
    const reward=k=>parse(table[k][key])[k<=3?item.selected[k-1]:0];
    label(content,'Chosen',[1,2,3].map(k=>show(reward(k))).join('  ·  '),0,-103,width-36,56,21,gold);
    const cell=Math.min(128,(width-32)/4);
    item.lit.forEach((k,slot)=>{
      const n=node(content,'Lamp'+slot,(slot%4-1.5)*cell,-143-(Math.floor(slot/4)+.5)*cell,cell-5,cell-5);
      sprite(n,atlas.getSpriteFrame('pumkin'+(k?table[k].type:0)));
      if(k){
        const [item,count]=reward(k);
        label(n,'Reward',name(item)+'\n× '+count,0,-cell*.06,cell*.7,cell*.56,21,cc.color(75,29,10));
      }else if(data.playing){
        n.addComponent(cc.Button);n.on('click',()=>act({action:'light',round,slot,mode:'one'}));
      }
    });
    const y=-182-cell*4;
    button(content,'UntilGold',t(6020018),-width*.235,y,width*.45,()=>act({action:'light',round,mode:'gold'}),
      data.playing&&!item.lit.includes(2));
    button(content,'All',t(6020019),width*.235,y,width*.45,()=>act({action:'light',round,mode:'all'}),
      data.playing&&item.lit.includes(0));
    button(content,'Cycles',t(6020015),0,y-73,width*.56,()=>switchTo('cycles'));
  }
  function cyclePage(){
    for(const row of Object.values(cf.getTable('jacklantern_active_cycle'))){
      const count=data.state.rounds.filter(r=>row.type===1?r.lit.includes(2):!r.lit.includes(0)).length;
      const claimed=data.state.claimed.includes(row.id),y=-(row.id-.5)*87;
      label(content,'Goal',t(row.name).replace('[1]',row.complete)+'\n'+show(row.reward),-width*.14,y,width*.59,75,22);
      const status=claimed?local('已领取','已領取'):count<row.complete?count+'/'+row.complete:local('领取','領取');
      button(content,'Claim'+row.id,status,width*.32,y,width*.24,()=>act({action:'claim',cycle:row.id}),
        !claimed&&data.playing&&count>=row.complete);
    }
  }
  function bellPage(){
    const remaining=data.guarantee-data.state.misses;
    label(content,'Guarantee',t(6020323).replace('[1]',remaining),0,-38,width-32,58,27,gold);
    label(content,'Today',t(6020322).replace('[1]',data.today).replace('[2]',data.bonus)+'  ·  '+t(6020338),0,-96,width-44,58,22);
    button(content,'Customize',data.hammer?(custom?'✓ ':'')+t(6020325):t(6020324),0,-163,width*.6,
      ()=>{custom=!custom;render();},data.hammer);
    for(const row of Object.values(table)){
      const pool=parse(row.reward),select=!!(custom&&row.customize),i=row.id-2,y=-177-row.id*68;
      label(content,'Tier',t(row.name)+'  '+row.weight+'%',-width*.303,y,width*.34,58,21,gold);
      if(select)button(content,'Choice'+row.id,show(pool[selected[i]])+'  ›',width*.175,y,width*.56,
        ()=>{selected[i]=(selected[i]+1)%pool.length;render();});
      else label(content,'Range',pool.map(show).join('、'),width*.175,y,width*.56,63,20);
    }
    for(const count of [1,5])button(content,'Ring'+count,t(count===1?6020326:6020327),count===1?-width*.23:width*.23,
      -662,width*.42,()=>act({action:'ring',count,...(custom?{selected:selected.slice()}: {})}),data.playing&&data.balance>=count,65);
    button(content,'Exchange',local('兑换商店','兌換商店'),0,-744,width*.5,()=>{
      back();req('HalloweenShopModel').HalloweenShopModel.reqExchangeItemDatas(id);
    });
  }
  function render(){
    if(scroll){scroll.node.active=false;scroll.node.destroy();}
    const panel=node(root,'Panel',0,0,width,height);
    button(panel,'Back',screen==='play'?local('日历','日曆'):'返回',-width*.285,height/2-51,width*.16,screen==='play'?back:()=>switchTo('play'));
    label(panel,'Title',t(menu.name),0,height/2-51,width*.39,63,34,gold);
    button(panel,'Rules',local('规则','規則'),width*.285,height/2-51,width*.16,()=>switchTo('rules'));
    const timer=new Date(data.playEnd+28800000).toISOString().slice(5,16).replace('T',' ');
    label(panel,'Balance',name(lantern?10932:10980)+' × '+data.balance+'    '+timer+' 截止',
      0,height/2-112,width-35,48,24);
    const h=height-354;
    const viewport=node(panel,'View',0,31,width,h);viewport.addComponent(cc.Mask);
    const tips=screen==='rules'?t(menu.tips).split(/\r?\n/):[];
    const lineHeights=tips.map(line=>Math.max(1,Math.ceil(line.length*24/(width-72)))*31+12);
    const size=tips.length?lineHeights.reduce((a,b)=>a+b,0):800;
    const area=node(viewport,'Content',0,h/2,width,Math.max(h,size));area.setAnchorPoint(.5,1);
    content=node(area,'Body',0,Math.min(0,(size-h)/2),width,size);content.setAnchorPoint(.5,1);
    scroll=panel.addComponent(cc.ScrollView);scroll.content=area;scroll.horizontal=false;scroll.vertical=true;
    if(tips.length){
      let y=0;
      tips.forEach((line,i)=>{
        const h=lineHeights[i],text=label(content,'Instructions',line,0,y-h/2,width-64,h,23);
        text.getComponent(cc.Label).horizontalAlign=cc.Label.HorizontalAlign.LEFT;y-=h;
      });
    }else if(screen==='cycles')cyclePage();
    else if(lantern)lampPage();else bellPage();
    const hint=lantern?local('每盏消耗一根南瓜火柴，点亮金色后可前往下一轮','每盞消耗一根南瓜火柴，點亮金色後可前往下一輪'):
      data.hammer?t(6020329):local('每次消耗一根摇铃绳','每次消耗一根搖鈴繩');
    label(panel,'Notice',notice||hint,0,-height/2+157,width-56,94,23,gold);
  }
  render();
}
