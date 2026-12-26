import {installRogueOrders} from './rogue-orders.js';
// The original reward help hardcodes a single headline for every encounter.
// Read the same row as the server without getTrunkId's fallback to node 1.
export function installRogueRewardHelp(req,model,books=globalThis.MapleRogueBooks) {
    const proto=req('RogueRewardUI').RogueRewardUI.prototype;
    proto.onClickTip=function(){
      const point=model.nowTrunkData?.pId, floor=model.mapData?.[model.floor];
      if(point===0 && model.floor===0)
        return req('Alert').default.show('未雨绸缪首次只出宝物。刷新后每个选项独立抽取，宝物 50%、武学 50%。一种抽完后由另一种补足。与战斗宝箱共用本局免费刷新次数。');
      const id=Array.isArray(floor)&&point>0&&floor.find(row=>Object.hasOwn(row,point))?.[point];
      const weights=id&&books.chestWeights(req('CFMgr').getItem(id,'Rogue_trunk')?.valuables);
      let line='无量天机宝箱按关卡配置抽取，每个选项独立判定类别。';
      if (weights) {
        const total=weights.reduce((sum,[,n])=>sum+n,0);
        const treasure=(weights.find(([kind])=>kind===1)?.[1]||0)*100/total;
        line='本关首箱每个选项的基础权重为宝物 '+treasure+'%、武学 '+(100-treasure)+'%。';
        line+='刷新和玄机天降追加箱均为宝物 50%、武学 50%。可选内容不足时从有权重的类别补足。';
      }
      const text=req('LangMgr').getText(6003730);
      req('Alert').default.show(text.replace(/^[^\r\n]*/,()=>line));
    };
}
// The ordinary entrance is a preference. A saved run has its own authoritative
// difficulty and a separate history screen. Selecting a row never starts a run.
export function installRogueDifficulty(req,model,S) {
    const entrance=req('RogueEntranceUI').RogueEntranceUI.prototype;
    const load=entrance.onLoad,choose=entrance.onChooseDifficulty;
    const owners=new WeakMap(),fallback=new Map();
    const key=()=>S.serverID>0 && S.roleID>0 ? 'maple.rogue.difficulty.'+S.serverID+'.'+S.roleID : null;
    function available(id){
      if(!Number.isSafeInteger(id) || id<1 || !model.isUnlockDifficulty(id))return false;
      const row=req('CFMgr').getItem(id,'rogue_level');
      return row?.locked===0 && row.season<=model.season;
    }
    entrance.onLoad=function(...args){
      const name=key();
      owners.set(this,{name,generation:S.sessionGeneration});
      if(name && !model.haveHistory){
        let stored=fallback.get(name);
        if(stored===undefined)try{stored=cc.sys.localStorage.getItem(name);}catch{}
        const id=Number(stored);
        if(String(id)===stored && available(id))model.difficulty=id;
      }
      return load.apply(this,args);
    };
    entrance.onChooseDifficulty=function(event,id){
      const owner=owners.get(this);
      if(!owner || owner.name!==key() || owner.generation!==S.sessionGeneration ||
          model.haveHistory || !this.node?.activeInHierarchy || !available(id))return;
      const result=choose.call(this,event,id);
      model.difficulty=id;
      if(owner.name){
        const value=String(id);
        try{
          cc.sys.localStorage.setItem(owner.name,value);
          fallback.delete(owner.name);
        }catch{fallback.set(owner.name,value);}
      }
      return result;
    };
}
export function installRogueTraining({req,S}) {
    const MC=req('MessageCenter').MessageCenter,H=req('HttpConst').HttpConst;
    const info=req('RogueRoleInfo').RogueRoleInfo,model=req('RogueModel').RogueModel;
    const config=req('CFMgr');
    installRogueRewardHelp(req,model);
    installRogueDifficulty(req,model,S);
    // UIComponent shares its click timer between row selection (200 ms)
    // and Use (600 ms). Selecting a medicine is read-only. Let its visible
    // Use button work immediately, retaining the native duplicate-use guard.
    const cell=req('RogueItemCell').default.prototype,updateRow=cell.updateData;
    const selectionDelay=new WeakMap();
    cell.updateData=function(...args){
      const result=updateRow.apply(this,args);
      const select=this.getPathByNode('eventNode');
      if(!selectionDelay.has(select))selectionDelay.set(select,select.outTime);
      const item=this.selectIndex===0&&config.getItem(this.data.itemId,'item');
      select.outTime=item?.Type===2&&[2,3,6,23,25,33].includes(item.Effect)?0:selectionDelay.get(select);
      return result;
    };
    const setEnterData=model.setEnterData;
    model.setEnterData=function(data){S.rogueReturnMap=data.returnMap;const base=req('RoleBaseInfo').RoleBaseInfo,q=data.rogueTaskState;if(q){for(const dict of [base.requireTaskObj,base.finishTaskObj])for(const id of Object.keys(dict))if(Number(id)>=20000000&&Number(id)<20100000&&config.getItem(id,'tasknew')?.TaskType===3)delete dict[id];Object.assign(base.finishTaskObj,q.finished);for(const id of q.accepted){const task=config.getItem(id,'tasknew');base.requireTaskObj[id]={taskId:id,taskState:0,taskObj:task,circleTaskObj:{}};}for(const id of q.won)base.fightTaskObj[id]=true;}return setEnterData.apply(this,arguments);};
    req('RogueSelectInitUI');
    cc.js.getClassByName('RogueSelectInitUI').prototype.checkSecretSkill=function(rows){if(rows.length<4)rows.push(0);};
    const roleModel=req('RogueRoleModel').RogueRoleModel,chAttr=roleModel.chAttr;
    roleModel.chAttr=function(data) {
      const remaining={...data};let rebuild=false;
      for(const [key,property] of Object.entries({career:'career',hpbase:'hpBase',mpbase:'mpBase',armStrong:'armStrong',shenFa:'shenFa',bone:'bone',savvy:'understanding',hitChBase:'hitChBase',dodgeBase:'dodgeBase',atkBase:'atkBase',defenseBase:'defenseBase',exp:'exp',luck:'luckBase',appearBase:'appearBase',ageBase:'ageBase',escapeChBase:'escapeChBase',hungerBase:'hungerBase',thirstBase:'thirstBase',nsResistBase:'nsResistBase',school:'school'}))
        if(Object.hasOwn(data,key)){info[property]=data[key];delete remaining[key];rebuild=true;}
      for(const [key,base]of [['armStrong','baseArmStrong'],['shenFa','baseShenFa'],['bone','baseBone'],['savvy','baseUnderstanding']])if(Object.hasOwn(data,key))info[base]=data[key];
      if(rebuild)info.setupEntity();
      // Native chAttr only changes the active entity. Keep the rogue
      // panel's separate cache in sync, with the injury limit applied first.
      const vitals=['hplmt','curhp','curmp'].every(k=>Number.isFinite(remaining[k]));
      const result=chAttr.call(this,vitals?{hplmt:remaining.hplmt,...remaining}:remaining);
      if(vitals){
        info.hpLimit=info.entity.hp.limit;
        info.hpRemaining=info.entity.hp.remaining;
        info.mpRemaining=info.entity.mp.remaining;
      }
      return result;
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
    const ranks=req('RogueGloryList').default.prototype;
    installRogueRankRefresh(ranks);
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
    const instantRewards=rogueMgr.instantShowAllReward;
    rogueMgr.instantShowAllReward=function(data){if(Object.keys(data.equipObj||{}).length&&!Object.keys(data.rewardArray||{}).length)req('StoryDialogMgr').default.addShowRewardUI1({},data.taskID||0,data.equipObj);return instantRewards.apply(this,arguments);};
    model.checkTaskTips=function(){for(const npc of Object.values(this.npcs))if(npc&&cc.isValid(npc.node))npc.checkTaskTip();};
    rogueMgr.enter=function(){const scene=req('GSceneMgr').GSceneMgr;if(scene.mode===scene.modeMap.rogue)return this.enterMap();S.rogueReturnMode=scene.mode;return enter.apply(this,arguments);};
    const leave=rogueMgr.leave;
    rogueMgr.leave=function(){
      const back=S.rogueReturnMap,scene=req('GSceneMgr').GSceneMgr;
      if(Number(back?.savedMapID)>0 && Number.isFinite(back.spawnX) && Number.isFinite(back.spawnY)){
        this.enterMapId=Number(back.savedMapID);
        this.enterPos=cc.v3(back.spawnX,back.spawnY);
      }
      if(S.rogueReturnMode!==undefined)scene.modeMap.normal=S.rogueReturnMode;
      delete S.rogueReturnMode;
      delete S.rogueReturnMap;
      this.clearAllPop();
      model._mapSc=null;model.npcs={};model.floorNpc=null;model.hiddenNpc=null;model.pvpNpc=null;model.haveHistory=false;
      req('UserModel').UserModel.moveMode=roleModel.protoMode;
      return leave.apply(this,arguments);
    };
    // Reply callbacks may equip a new item before its inventory note arrives.
    const checkEquips=model.checkUpdateEquips;
    model.checkUpdateEquips=function(data){for(const [id,row]of Object.entries(data.equipObj||{}))info.addEq(info.parseEq(Number(id),data.note?.rogueCh?.eqch?.[id]?.[1]||row));return checkEquips.apply(this,arguments);};
    const gather=model.onGatherItems,gatherKey=H.ROGUE_GATHER_ITEMS,hasGather=MC.dict.has(gatherKey);
    model.gatherItems=function(id){
      if(!req('GSceneMgr').GSceneMgr.scene?.rogueGathers?.[id]?.active)return;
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
      if(req('GSceneMgr').GSceneMgr.scene?.rogueGathers?.[data.localGatherID])
        rogueMgr.setGatherInvisible(data.localGatherID);
    };
    if(hasGather)MC.on(gatherKey,model.onGatherItems,model);
    const eventKey=H.ROGUE_EVENT_OPTION,eventOption=model.onEventOption,eventRegistered=MC.dict.has(eventKey);
    MC.off(eventKey,eventOption,model);
    model.onEventOption=function(name,data){if(data.eRet===1&&data.currentMapData?.isPvP&&data.currentMapData.td.fs){this.nowTrunkData=data.currentMapData.td;this.passPoints=data.currentMapData.ps;this.isPvP=true;this.checkUpdateEquips(data);return req('BattleMgr').BattleMgr.startRoguePVPFight({npcID:this.nowTrunkData.n});}return eventOption.call(this,name,data);};
    if(eventRegistered)MC.on(eventKey,model.onEventOption,model);
    installRogueBattleResults(req,model,rogueMgr);
    // Robbery must start a battle; the shop's closing dialog only leaves it.
    MC.on('User.rogueRobStore',(name,data)=>model.onEventOption(name,data),S);
    installRogueOrders(req,model,S);
    installRogueSceneObjects(req,model,config);
    // Ignore an old conversation callback during an in-place upgrade.
    req('RogueUtil').RogueUtil.showGoldEx=()=>{};
    installSavedScroll(req,model,config);
    installScrollArtwork(req,model);
    installRogueText(req('LangMgr'),globalThis.MapleRogueSilver.pointsPerCoin,req('GSceneMgr').GSceneMgr);
}

export function installRogueBattleResults(req,model,rogueMgr) {
    const MC=req('MessageCenter').MessageCenter,H=req('HttpConst').HttpConst;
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
      this.checkUpdateEquips(data);this.nowTrunkData=data.currentMapData.td;this.passPoints=data.currentMapData.ps;
      if(data.mapData2){this.mapData2=data.mapData2.md;this.passPoints2=data.mapData2.ps;}
      this.setExsData();this.nextState=this.canGoNext();
      const message=data.hiddenRetry ? '挑战失败，可再次挑战当前无相。' :
        data.robberyRetry ? '抢劫失败，仍可继续挑战。' :
        this.nextState ? '挑战失败，可继续探索' : '试炼失败，仍可继续挑战。';
      req('Alert').default.show(message,null,()=>rogueMgr.showAllPop());
    };
    if(registered)MC.on(pveKey,model.onRoguePvEBattleEnd,model);
}

// The scroll portrait is a child of pic. Keep it visible when the common
// bundle has no backdrop, and let the native loader handle available art.
export function installScrollArtwork(req,model) {
    const start=req('RogueCrossStartUI').RogueCrossStartUI.prototype;
    const setFrame=start.setSpriteFrame;
    start.setSpriteFrame=function(node,path,active,callback,bundle) {
      if(model.isHide && node===this.pic) {
        const source=bundle||req('BundleMgr').default.common;
        if(!source.getInfoWithPath(this.checkExchangeSpritPath(path,source),cc.SpriteFrame)) {
          node.getComponent(cc.Sprite).spriteFrame=null;
          return;
        }
      }
      return setFrame.apply(this,arguments);
    };
}

export function installRogueRankRefresh(ranks) {
    const load=ranks.onLoad,update=ranks.update;
    ranks.onLoad=function(...args){
      const result=load.apply(this,args);
      const button=this.getPathByNode('bg/refresh');
      this.addButtonListen(button,this,this.onClickBtn,1);
      button.active=true;
      return result;
    };
    ranks.update=function(dt){
      update.call(this,dt);
      if(this.data?.localRankIncomplete)this.timeLabel.string+='（历史成绩待核实）';
    };
}

export function installRogueText(lang,pointsPerCoin,scene) {
    const text=lang.getText;
    lang.getText=function(id){
      const value=text.apply(this,arguments);
      if(scene && scene.mode===scene.modeMap.rogue){
        if(Number(id)===6008070)return '未雨绸缪：首次宝物，刷新后武学、宝物各半';
        if(Number(id)===6003282)return '窃取银两，胜利结算时获得，不造成伤害';
        if(Number(id)===6002911)return value.replace('窃取敌人的银两','窃取敌人的银两，胜利结算时获得');
        if(Number(id)>=6003691 && Number(id)<=6003693)return '待结算'+value;
      }
      if(Number(id)===6010671)
        return value.replace('【海底一万里】及以上难度','【海底一万里】至【海底三万里】难度');
      if(Number(id)===6003640 && value?.includes('抢劫'))
        return value.replace('少侠仍然要抢劫吗','后续商人照常营业。少侠仍然要抢劫吗');
      if(Number(id)===6001963 && value?.includes('无量天机'))
        return value+'\n11.本局累计消费的银两乘 '+pointsPerCoin+' 后向下取整，计入基础总分。乘难度系数并计算身份加分后，总分再向下取整。'+
          '\n12.战斗、精英战斗、玩家对决和套装的天象额外加分均为固定值，不受难度影响。'+
          '\n13.探云手窃取的银两在战斗胜利结算时发放。重开可再次选择探云手，仅结算获胜这一场。';
      return value;
    };
}

// 2.9.2 could store an unopened scroll on the boss itself. Such a map has
// no separate entrance. Offer both saved actions on its existing boss NPC.
export function installSavedScroll(req,model,config) {
    const click=model.onClickNpc;
    model.onClickNpc=function(...args){
      const node=this.nowTrunkData;
      if(!node?.hId || this.isHide || this.getTrunkType()!==this.trunkType.boss ||
         req('RogueUtil').RogueUtil.isHidePastAll())return click.apply(this,args);
      const rule=config.getItem(node.hId,'rogue_hidden'),lang=req('LangMgr');
      const target=req('HiddenNpc').HiddenNpc.prototype.getTargetID();
      const current=()=>this.nowTrunkData===node && !this.isHide;
      req('Alert').default.show(lang.getText(6004386),[
        {flag:0,name:lang.getText('332')},{flag:1,name:lang.getText('682')}
      ],choice=>{
        if(!current())return;
        if(choice===1)return click.apply(this,args);
        if(choice!==0)return;
        req('StoryDialogMgr').default.KillDialogUI({str:lang.getText(rule.text[1]),
          callBack:()=>{if(current())this.chooseMap(target,1);}});
        req('SoundMgr').SoundMgr.playEffect('fall');
      });
    };
}

export function installRogueSceneObjects(req,model,config) {
    const sceneProto=req('GSceneMap').GSceneMap.prototype,mapSetup=sceneProto.setMapData;
    // Keep the native HumanNpc and its conversation. Only remove map objects
    // that do not belong on this floor before the collision grid is built.
    sceneProto.setMapData=function(data) {
      const scene=req('GSceneMgr').GSceneMgr;
      if(scene.mode!==scene.modeMap.rogue)return mapSetup.apply(this,arguments);
      const level=config.getItem(model.difficulty,'rogue_level');
      const preparing=Number(this.id)===level.prepare;
      const finalBoss=!preparing && model.floor===level.floor && model.getTrunkType()===model.trunkType.boss;
      function keep(o){
        if(o.type!=='npc')return true;
        // The type-122 merchant opens the separate gold storefront.
        if(Number(o.name)===16155)return false;
        if(Number(o.name)===16073)return !preparing;
        if(Number(o.name)===16316)return finalBoss;
        return true;
      }
      const layers=data.layers.map(layer=>{
        if(!layer.objects)return layer;
        const objects=layer.objects.filter(keep);
        return objects.length===layer.objects.length?layer:{...layer,objects};
      });
      return mapSetup.call(this,layers.some((layer,i)=>layer!==data.layers[i])?{...data,layers}:data);
    };
}
