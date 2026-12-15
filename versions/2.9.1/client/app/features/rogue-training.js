export function installRogueTraining() {
    const req=window.__require,S=LocalGame,MC=req('MessageCenter').MessageCenter,H=req('HttpConst').HttpConst;
    const info=req('RogueRoleInfo').RogueRoleInfo,model=req('RogueModel').RogueModel;
    const config=req('CFMgr'),getConfig=config.getItem;
    config.getItem=function(id,table){
      const value=getConfig.apply(this,arguments);
      if(table==='rogue_book'&&Number(id)===15)return {...value,skill_open:0,skill:[1402,...value.skill.filter(skill=>skill!==1402)]};
      return table==='skill_condition'&&req('GSceneMgr').GSceneMgr.mode===req('GSceneMgr').GSceneMgr.modeMap.rogue&&value?{...value,usecondition:[]}:value;
    };
    const setEnterData=model.setEnterData;
    model.setEnterData=function(data){if(data.returnMap)S.rogueReturnMap=data.returnMap;const base=req('RoleBaseInfo').RoleBaseInfo,q=data.rogueTaskState;if(q){for(const dict of [base.requireTaskObj,base.finishTaskObj])for(const id of Object.keys(dict))if(Number(id)>=20000000&&Number(id)<20100000&&config.getItem(id,'tasknew')?.TaskType===3)delete dict[id];Object.assign(base.finishTaskObj,q.finished);for(const id of q.accepted){const task=config.getItem(id,'tasknew');base.requireTaskObj[id]={taskId:id,taskState:0,taskObj:task,circleTaskObj:{}};}for(const id of q.won)base.fightTaskObj[id]=true;}return setEnterData.apply(this,arguments);};
    req('RogueSelectInitUI');
    cc.js.getClassByName('RogueSelectInitUI').prototype.checkSecretSkill=function(rows){if(rows.length<4)rows.push(0);};
    const roleModel=req('RogueRoleModel').RogueRoleModel,chAttr=roleModel.chAttr;
    roleModel.chAttr=function(data) {
      const remaining={...data};let rebuild=false;
      for(const [key,property] of Object.entries({career:'career',hpbase:'hpBase',mpbase:'mpBase',armStrong:'armStrong',shenFa:'shenFa',bone:'bone',savvy:'understanding',hitChBase:'hitChBase',dodgeBase:'dodgeBase',atkBase:'atkBase',defenseBase:'defenseBase',exp:'exp',luck:'luckBase',appearBase:'appearBase',ageBase:'ageBase',escapeChBase:'escapeChBase',hungerBase:'hungerBase',thirstBase:'thirstBase',nsResistBase:'nsResistBase',school:'school'}))
        if(Object.hasOwn(data,key)){info[property]=data[key];delete remaining[key];rebuild=true;}
      for(const [key,base]of [['armStrong','baseArmStrong'],['shenFa','baseShenFa'],['bone','baseBone'],['savvy','baseUnderstanding']])if(Object.hasOwn(data,key))info[base]=data[key];
      if(rebuild)info.setupEntity();
      return chAttr.call(this,remaining);
    };
    const entityProto=req('BattleEntity').prototype,setSkill=entityProto.setSkill;
    entityProto.setSkill=function(id,lv,quality,isItem) {
      if(this===info.entity) {
        quality=info.QualitySkillMap?.[id]?.rare||quality||0;
        if(this.skills[id] && lv>0){this.skills[id].enabled=false;this.skills[id].detach();delete this.skills[id];}
      }
      return setSkill.call(this,id,lv,quality,isItem);
    };
    const upgrade=info.upgradeSkill,change=info.changeKnack;
    function refreshUltimate(){const e=info.entity;if(e&&[e.attackSkillEquipped,e.fistSkillEquipped,e.qingongSkillID,e.neigongSkillID].every(id=>e.getSkill(id)))e.updateUltimateSkills();}
    info.upgradeSkill=function(data) {
      for(const skill of Object.values(this.entity?.skills||{}))skill.removeAllSpellGroups?.();
      upgrade.call(this,data);
      refreshUltimate();
    };
    info.changeKnack=function(data) {
      for(const id of Object.keys(data)) {
        this.QualitySkillMap[id]=data[id];
        const skill=this.entity?.getSkill(id);
        if(skill && skill.quality!==data[id].rare)this.entity.setSkill(Number(id),this.getSkillLevel(Number(id)),data[id].rare);
      }
      change.call(this,data);this.entity?.findSkillParents();refreshUltimate();
    };
    const setup=info.setupEntity;
    info.setupEntity=function(...args){const r=setup.apply(this,args);info.entity.age.baseValue=info.ageBase;info.entity.curAge=info.entity.age.finalValue;info.entity.initBuffs.push(...(config.getItem(info.career,'rogue_career')?.buff||[]));refreshUltimate();return r;};
    const history=model.onHistoryEnter,historyKey=H.LAST_TIME_ROGUE_EXPLORE,hasHistory=MC.dict.has(historyKey);
    MC.off(historyKey,history,model);model.onHistoryEnter=function(name,data){if(data.eRet===1)this.difficulty=data.levelId;return history.call(this,name,data);};if(hasHistory)MC.on(historyKey,model.onHistoryEnter,model);
    const rogueMgr=req('RogueMgr').RogueMgr,enter=rogueMgr.enter;
    const ranks=req('RogueGloryList').default.prototype,rankUpdate=ranks.update;
    MC.on(H.GET_ROGUE_DATA,(_,data)=>{
      if (data.eRet===1 && data.tutorialReward) req('StoryDialogMgr').default.addShowRewardUI1(data.tutorialReward,0,{});
    },S);
    const checkRewards=ranks.checkReward;
    ranks.checkReward=function(){
      const shown=this.localShownQuarterRewards ||= new Set();
      const fresh=(this.data.rewardArr||[]).filter(row=>!shown.has(row.localQuarter));
      if (!fresh.length) return;
      for (const row of fresh) shown.add(row.localQuarter);
      const data=this.data;
      this.data={...data,rewardArr:fresh};
      try { return checkRewards.call(this); } finally { this.data=data; }
    };
    const rankDialog=req('RogueGloryRewardUI').default.prototype;
    rankDialog.onClickBtn=function(){
      const row=this.data[this._idx];
      req('NetMgr').NetMgr.http.sendRequest(H.ROGUE_GET_RANK_REWARD,{seasonId:row.season,localQuarter:row.localQuarter});
    };
    // Use the displayed period even if the confirmation crosses a reset.
    const glory=req('RogueGloryUI').default || req('RogueGloryUI').RogueGloryUI;
    const honorData=glory.prototype.onGetHonorData;
    glory.prototype.onGetHonorData=function(name,data){
      model.localHonorPeriods={localWeek:data.localWeek,localMonth:data.localMonth};
      return honorData.apply(this,arguments);
    };
    model.reqReceiveHonorReward=function(id){
      req('NetMgr').NetMgr.http.sendRequest(H.ROGUE_RECEIVE_HONOR,{id,localMonth:this.localHonorPeriods?.localMonth});
    };
    model.reqReceiveWeekReward=function(){
      req('NetMgr').NetMgr.http.sendRequest(H.ROGUE_HONOR_WEEK_REWARD,{localWeek:this.localHonorPeriods?.localWeek});
    };
    ranks.update=function(dt){
      rankUpdate.call(this,dt);
      if(this.data?.localRankIncomplete) this.timeLabel.string+='（历史成绩待核实）';
      this.rankElapsed=(this.rankElapsed||0)+dt;
      if(this.rankElapsed>=5){
        this.rankElapsed=0;
        if(!document.hidden)req('NetMgr').NetMgr.http.sendRequest(H.ROGUE_HONOR_RANK,{},null,false);
      }
    };
    const instantRewards=rogueMgr.instantShowAllReward;
    rogueMgr.instantShowAllReward=function(data){if(Object.keys(data.equipObj||{}).length&&!Object.keys(data.rewardArray||{}).length)req('StoryDialogMgr').default.addShowRewardUI1({},data.taskID||0,data.equipObj);return instantRewards.apply(this,arguments);};
    model.checkTaskTips=function(){for(const npc of Object.values(this.npcs))if(npc&&cc.isValid(npc.node))npc.checkTaskTip();};
    rogueMgr.enter=function(){const scene=req('GSceneMgr').GSceneMgr;if(scene.mode===scene.modeMap.rogue)return this.enterMap();S.rogueReturnMode=scene.mode;return enter.apply(this,arguments);};
    const leave=rogueMgr.leave;
    rogueMgr.leave=function(){const back=S.rogueReturnMap;if(back&&Number(back.savedMapID)>0){this.enterMapId=Number(back.savedMapID);this.enterPos=cc.v3(Number(back.spawnX)||0,Number(back.spawnY)||0);}this.clearAllPop();const scene=req('GSceneMgr').GSceneMgr;scene.modeMap.normal=S.rogueReturnMode??0;model._mapSc=null;model.npcs={};model.floorNpc=null;model.hiddenNpc=null;model.pvpNpc=null;model.haveHistory=false;req('UserModel').UserModel.moveMode=roleModel.protoMode;return leave.apply(this,arguments);};
    // Reply callbacks may equip a new item before its inventory note arrives.
    const checkEquips=model.checkUpdateEquips;
    model.checkUpdateEquips=function(data){for(const [id,row]of Object.entries(data.equipObj||{}))info.addEq(info.parseEq(Number(id),data.note?.rogueCh?.eqch?.[id]?.[1]||row));return checkEquips.apply(this,arguments);};
    const gather=model.onGatherItems,gatherKey=H.ROGUE_GATHER_ITEMS,hasGather=MC.dict.has(gatherKey);
    model.gatherItems=function(id){
      const hp=this.entity.hp;
      this.gatherId=id;
      req('NetMgr').NetMgr.http.sendRequest(gatherKey,{hp:hp.remaining,hplmt:hp.limit,hpfinalValue:hp.finalValue,
        localGatherKey:this.nowTrunkData.gatherKey,localGatherID:id});
    };
    MC.off(gatherKey,gather,model);
    model.onGatherItems=function(name,data){
      if(data.eRet!==1 || data.localGatherKey!==this.nowTrunkData?.gatherKey)return;
      this.nowTrunkData=data.currentMapData.td;
      this.checkUpdateEquips(data);
      if(Object.keys(data.rewardArray||{}).length||Object.keys(data.equipObj||{}).length)
        req('StoryDialogMgr').default.addShowRewardUI1(data.rewardArray||{},0,data.equipObj||{});
      if(Object.keys(data.rewardTreasure||{}).length)req('RogueUtil').RogueUtil.showRewardTreasure(data.rewardTreasure);
      if(data.localGatherID===-1 || req('GSceneMgr').GSceneMgr.scene?.rogueGathers?.[data.localGatherID])
        rogueMgr.setGatherInvisible(data.localGatherID);
    };
    if(hasGather)MC.on(gatherKey,model.onGatherItems,model);
    // This handler runs before the battle manager's response handler.
    MC.on(H.REQ_ROGUE_PVP_BATTLE,(_,d)=>{if(d.eRet===1)S.roguePvpSeed=d.randSeed;},S);
    const rogueBattle=req('RogueBattleMgr').RogueBattleMgr.prototype,initPvp=rogueBattle.initBattleSystem;
    rogueBattle.initBattleSystem=async function(a,b,seed){
      if(!a.roguePvpDmg&&!b.roguePvpDmg)return initPvp.call(this,a,b,seed);
      const bs=this.bs=new (req('BattleSystem'))(S.roguePvpSeed||seed,a,b,1);
      const pa=req('MadUtilsTS').MadUtilsTS.getPartner(a),pb=req('MadUtilsTS').MadUtilsTS.getPartner(b);
      if(pa||pb){bs.addEntityAs([a,...(pa?[pa]:[])]);bs.addEntityBs([b,...(pb?[pb]:[])]);}
      this.curIds=[a.battleID,b.battleID];req('UIMgr').uiMgr.showNetworkUI();
      try{await this.loadBattleRes(a,b,pa,pb);const prefab=req('BundleMgr').default.prefabs.get(this.getPanel(),cc.Prefab),panel=this.btPanel=cc.instantiate(prefab);
        panel.addComponent(this.getPanelScript()).setBattleSystem(bs);const ev=req('EvName').EvName;
        panel.on(ev.BATTLE_ACTION,this.listen4Action,this);panel.on(ev.GAME_COMPLETE,this.onBattleComplete,this);
        req('PopUpMgr').PopUpMgr.addPopUp(panel,req('LayerMgr').LayerMgr.popUpLayer);
        panel.getComponent('PanelMediatorBase').battleDisplay.setFightScene(this.battleResLoader.createFightScene());bs.start();
        const controller=panel.getComponent(this.getPanelScript());
        if(bs.outwit&&controller.isUltSkillAvailOutwit(bs.attacker.outwitSkill,bs.attacker))controller.performSkill(bs.attacker.battleID,bs.attacker.outwitSkill,false);
      }finally{req('UIMgr').uiMgr.hideNetworkUI();}
    };
    const eventKey=H.ROGUE_EVENT_OPTION,eventOption=model.onEventOption,eventRegistered=MC.dict.has(eventKey);
    MC.off(eventKey,eventOption,model);
    model.onEventOption=function(name,data){if(data.eRet===1&&data.currentMapData?.isPvP&&data.currentMapData.td.fs){this.nowTrunkData=data.currentMapData.td;this.passPoints=data.currentMapData.ps;this.isPvP=true;this.checkUpdateEquips(data);return req('BattleMgr').BattleMgr.startRoguePVPFight({npcID:this.nowTrunkData.n});}return eventOption.call(this,name,data);};
    if(eventRegistered)MC.on(eventKey,model.onEventOption,model);
    const clickNpc=model.onClickNpc;
    model.onClickNpc=function(){if(this.isRobbed&&this.isPassPoint()&&this.getTrunkType()===this.trunkType.businessman)return req('RogueUtil').RogueUtil.showEx();return clickNpc.apply(this,arguments);};
    const pveKey=H.ROGUE_PVE_BATTLE_RESULT,previous=model.onRoguePvEBattleEnd,registered=MC.dict.has(pveKey);
    MC.off(pveKey,previous,model);
    model.onRoguePvEBattleEnd=function(name,data) {
      if(data.tutorialRetry){
        this.nowTrunkData=data.currentMapData.td;this.passPoints=data.currentMapData.ps;
        req('Alert').default.show('教学关战败，可再次挑战当前对手。');
        return;
      }
      if(data.tutorialReward){
        const result=previous.call(this,name,data);
        req('StoryDialogMgr').default.addShowRewardUI1(data.tutorialReward,0,{});
        return result;
      }
      if(!data.optionalFailure)return previous.call(this,name,data);
      this.checkUpdateEquips(data);this.nowTrunkData=data.currentMapData.td;this.passPoints=data.currentMapData.ps;this.setExsData();this.nextState=this.canGoNext();
      req('Alert').default.show('挑战失败，可继续探索');
      req('RogueMgr').RogueMgr.addCrossEnd(this.nowTrunkData.eI);req('RogueMgr').RogueMgr.showAllPop();
    };
    if(registered)MC.on(pveKey,model.onRoguePvEBattleEnd,model);
    // Robbery must start a battle; the shop's closing dialog only leaves it.
    MC.on('User.rogueRobStore',(name,data)=>model.onEventOption(name,data),S);
    const exchange=req('RogueExchangeUI').RogueExchangeUI||req('RogueExchangeUI').default;
    exchange.prototype.onClickRob=function(){req('Alert').default.show(req('LangMgr').getText(6003640),[{flag:0,name:req('LangMgr').getText(579)},{flag:1,name:req('LangMgr').getText(580)}],index=>{if(index!==0)return;req('PopUpMgr').PopUpMgr.removePopUp(this.node);req('NetMgr').NetMgr.http.sendRequest('User.rogueRobStore',{});});};
    // Missing model registration left the original training UI without replies.
    if(!MC.dict.has(H.BEGIN_WOOD_TRAINING))req('MuzhuangModel').MuzhuangModel.init();
    const cf=req('CFMgr'),dummyID=90004000;
    const dummy={NpcID:dummyID,NpcName:'localTrainingDummy',Type:1,Camp:0,HP:1000000,MP:0,Attack:0,Hit:0,Miss:0,Defense:0,exp:0,bili:0,shenfa:0,gengu:0,wuxing:0,BreakDef:0,InterDamRes:0,AttributeType:0,Weapon:0,Equip:[],AI:[],HardModel:[0,0],jineng:[1,1],qinggong:[7,1],neigong:[8,1],fistSkill:[1,1],skillID2Level:{1:1,7:1,8:1},excess:'0',fightarray:[],exchange_npc:[],meridians:[],Drop:0,FightScene:0};
    function installDummy(){const table=cf.getTable('npc');if(!table?.[2038])return false;const defaults={...dummy};Object.assign(dummy,table[2038],defaults);table[dummyID]=dummy;return true;}
    const lang=req('LangMgr'),text=lang.getText;
    lang.getText=function(id){
      if(id==='localTrainingDummy')return '木桩';
      if(id==='localGroupTrainingDummy')return '群攻木桩';
      const value=text.apply(this,arguments);
      if(Number(id)===6010671)
        return value.replace('【海底一万里】及以上难度','【海底一万里】至【海底三万里】难度');
      if((Number(id)===2304830||Number(id)===2304831) && req('RogueModel').RogueModel===model &&
          req('GSceneMgr').GSceneMgr.mode===req('GSceneMgr').GSceneMgr.modeMap.rogue){
        const coins=globalThis.MapleRogueSilver.coinBags[Number(id)===2304830?9607:9608];
        return value.replace(/少量|大量|小量/,String(coins));
      }
      if(Number(id)===6001963 && value?.includes('无量天机'))
        return value+'\n11.本局每消费 1 两银子计 '+globalThis.MapleRogueSilver.pointsPerCoin+' 分，银两得分不受难度倍率影响。';
      return value;
    };
    const initRival=req('MadUtils').initRivalEntity;
    req('MadUtils').initRivalEntity=function(e,data,...args) {
      const r=initRival.call(this,e,data,...args);
      if([dummyID,90004001].includes(data.NpcID)) {
        e.localDummy=true;
        const hp=data.HP;
        for(const [name,value]of Object.entries({hp,mp:0,attack:0,defense:0,hitChance:0,dodge:0,strength:0,shenfa:0,gengu:0,perception:0}))
          Object.defineProperty(e[name],'finalValue',{configurable:true,get:()=>value});
        e.hp.init();e.mp.init();e.initialHp=e.initialHpLimit=hp;
      }
      return r;
    };
    const dmg=req('DataSkill').prototype,dmgAlgorithm=dmg.dmgAlgorithm;
    dmg.dmgAlgorithm=function(...args){return this.owner.localDummy?0:dmgAlgorithm.apply(this,args);};
    const local=req('Local1v1Mgr').Local1v1Mgr.prototype,prepare=local.prepareForBattle;
    local.prepareForBattle=function(data){if(data.localDummy){dummy.HP=data.dummyHP;this.npcData=dummy;data.partnerSkillMap={};data.partnerData=null;data.happinessNum=0;}return prepare.call(this,data);};
    const startBattle=local.startBattle;
    local.startBattle=function(id,isRmd=false){
      if(id!==dummyID)return startBattle.apply(this,arguments);
      const e=req('UserModel').UserModel.entity;this.isRmd=isRmd;
      return req('NetMgr').NetMgr.http.sendRequest(H.REQ_PVE_BATTLE,{npcID:id,isRmd,mp:e.mp.remaining,gTime:e.totalGameTime.gameTime,hgtimes:e.numStuffed,dummyHP:S.dummyHP});
    };
    const p=req('Local1v1Base').Local1v1Base.prototype,init=p.initBattleSystem;
    p.initBattleSystem=function(a,b,seed) {
      if(b.localDummy) {
        this.localDummyVitals=[req('UserModel').UserModel.entity.hp.remaining,req('UserModel').UserModel.entity.hp.limit,req('UserModel').UserModel.entity.mp.remaining];
        a.partner=null;a.friendPartners=[];a.partner2Id=0;a.partnerId=0;a.partnerSkillMap={};a.partnerData=null;
      }
      return init.call(this,a,b,seed);
    };
    const complete=p.doComplete;
    p.doComplete=function(...args){const saved=this.localDummyVitals,r=complete.apply(this,args);if(saved){const e=req('UserModel').UserModel.entity;[e.hp.remaining,e.hp.limit,e.mp.remaining]=saved;}return r;};
    const hpChoices=[500000,1000000,2500000];
    S.startDummyTest=function(hp=1000000){const battle=req('BattleMgr').BattleMgr;if(battle.inBattle||!hpChoices.includes(hp)||!installDummy())return;S.dummyHP=hp;dummy.HP=hp;return battle.startNpcFight({npcID:dummyID,npcData:dummy,special:true});};
    S.startGroupDummyTest=function(){
      if(req('BattleMgr').BattleMgr.inBattle||!installDummy())return;
      cf.getTable('npc')[90004001]={...dummy,NpcID:90004001,NpcName:'localGroupTrainingDummy',HP:2500000,fightarray:[90004001]};
      cf.getTable('elite_npc')[90004001]={id:90004001,alone:1,roll:0};
      cf.getTable('fightarray')[90004001]={...cf.getItem(1028,'fightarray'),id:90004001,array_a:Array.from({length:16},(_,i)=>i===9?90004001:0),randombuff:[],afterfight:'0'};
      return S.startTrainingGroup();
    };
    S.showDummyTestMenu=function(onSelect){
      if(req('BattleMgr').BattleMgr.inBattle)return;
      const options=hpChoices.map(hp=>({flag:hp,name:'单人木桩　'+hp/10000+'万血量'}));
      options.push({flag:0,name:'群攻木桩　250万血量'});
      return req('Alert').default.show('',options,hp=>{
        onSelect?.();
        return hp?S.startDummyTest(hp):S.startGroupDummyTest();
      },'木桩测试').then(node=>{
        node.name='LocalDummyTestMenu';
        const alert=node.getComponent('AlertScript'),{bg,btnNode,title,content}=alert;
        const buttons=btnNode.children,height=buttons[0].height,gap=12,header=104,footer=22;
        bg.height=alert.height=header+footer+buttons.length*height+(buttons.length-1)*gap;
        title.getComponent(cc.Widget)?.updateAlignment();
        content.active=false;
        btnNode.getComponent(cc.Widget).enabled=false;
        btnNode.setPosition(0,bg.height/2-header-height/2);
        for(const [index,button] of buttons.entries()){
          button.width=button.getChildByName('Background').width=bg.width-120;
          button.setPosition(0,-index*(height+gap));
        }
        return node;
      });
    };
    const ui=req('MuzhuangBeginUI').MuzhuangBeginUI.prototype,start=ui.start;
    ui.start=function(...args){
      start.apply(this,args);
      const button=cc.instantiate(this.btn);
      button.name='LocalDummyTest';button.parent=this.btn.parent;
      button.getComponent(cc.Button).clickEvents=[];
      button.getComponentInChildren(cc.Label).string='木桩测试';
      button.off('click');button.on('click',()=>S.showDummyTestMenu(()=>this.onClose()));
      // Both buttons use the original bottom-aligned widget. Shift their
      // anchors so Cocos reflows the same gap when the viewport changes.
      const offset=(this.btn.width+24)/2;
      for(const [item,x] of [[this.btn,-offset],[button,offset]]){
        const widget=item.getComponent(cc.Widget);
        widget.horizontalCenter=x;
        widget.updateAlignment();
      }
    };
    installRogueSceneObjects(req,model,config);
    // Keep the village entry visible even when the old map omits its wood NPC.
    const link=document.createElement('a');link.textContent='木桩';link.href='#';link.id='local-wood';link.onclick=e=>{e.preventDefault();if(req('BattleMgr').BattleMgr.inBattle)return;req('NPCManager').NPCManager.NpcToFuncType17();};document.getElementById('tools').prepend(link);
    setInterval(()=>{const scene=req('GSceneMgr').GSceneMgr;link.hidden=Number(scene.curSceneID)!==1147||scene.mode===scene.modeMap.rogue;},500);
  }

export function installRogueSceneObjects(req,model,config) {
    const sceneProto=req('GSceneMap').GSceneMap.prototype,mapSetup=sceneProto.setMapData;
    const npcFactory=req('NpcFactory').NpcFactory,createNpc=npcFactory.createSceneObj;
    npcFactory.createSceneObj=function(data){const scene=req('GSceneMgr').GSceneMgr,id=Number(data.id);if([16073,16316].includes(id)&&scene.mode===scene.modeMap.rogue){const node=new cc.Node;node.groupIndex=req('LayerMask').LayerMask.map;const npc=node.addComponent('RogueNpc');npc.tag=id===16073?98:97;npc.setNpcID(id);return node;}return createNpc.apply(this,arguments);};
    sceneProto.setMapData=function(data) {
      const scene=req('GSceneMgr').GSceneMgr, village=Number(this.id)===1147;
      if(village || scene.mode===scene.modeMap.rogue) {
        data=JSON.parse(JSON.stringify(data));
        let finalBoss=false;
        if(!village) {
          const level=config.getItem(model.difficulty,'rogue_level');
          const preparing=Number(this.id)===level?.prepare;
          finalBoss=!preparing && model.floor===level?.floor && model.getTrunkType()===model.trunkType.boss;
          // Leave coordinates and collision to the original map's NPC objects.
          for(const layer of data.layers)if(layer.objects)layer.objects=layer.objects.filter(o=>{
            if(o.type!=='npc')return true;
            if(Number(o.name)===16073)return !preparing;
            return Number(o.name)!==16316 || finalBoss;
          });
        }
        const group=data.layers.find(l=>l.type==='objectgroup');
        if(group) {
          const objects=data.layers.flatMap(l=>l.objects||[]),spawn=objects.find(o=>o.type==='spawn')||{x:400,y:400};
          const add=(key,name,type,x,y)=>{if(!objects.some(o=>o.type===type&&Number(o.name)===name))group.objects.push({id:key,name:String(name),type,x,y,width:0,height:0,rotation:0,visible:true,ellipse:true});};
          if(village)add(90004000,2038,'npc',spawn.x+80,spawn.y);
          else {
            if(model.nowTrunkData?.n>0)add(90004001,1,'rogueNPC',spawn.x-80,spawn.y);
            if(finalBoss&&model.hId>0&&!objects.some(o=>o.type==='hidden'))add(90004007,1,'hidden',spawn.x,spawn.y+160);
            if(model.isHide&&model.hId>0&&!objects.some(o=>o.type==='hiddenback'))add(90004008,1,'hiddenback',spawn.x+160,spawn.y+160);
            for(let tag=2;tag<=4;tag++)add(90004002+tag,tag,'rogueNPC',spawn.x-80*(tag-1),spawn.y+80);
          }
        }
      }
      return mapSetup.call(this,data);
    };
    const npcMgr=req('NPCManager').NPCManager,npcFunc=npcMgr.NpcToFuncType;
    npcMgr.NpcToFuncType=function(type){const scene=req('GSceneMgr').GSceneMgr;if(Number(type)===116&&scene.mode===scene.modeMap.rogue)return req('RogueUtil').RogueUtil.showSelect();return npcFunc.apply(this,arguments);};
  }
