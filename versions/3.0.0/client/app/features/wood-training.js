// Preserve native wood animation, fatigue and result handling. Only the preview
// follows the paired server's explicit five-second compatibility timeline.
import {registerBattleEnvelope} from '../core/battle-envelopes.js';
export function woodRewards(state,seconds){
  const cycles=Math.floor(Math.max(0,Math.min(state.maxTime,seconds))/5);
  const vip=state.woodTier===2?(state.rule==='legacy-start-tier'?cycles:Math.min(cycles,Math.max(0,Math.ceil((state.monthCardEndAtStart-state.beginTime)/5000)-1))):0;
  return {exp:Math.floor(((cycles-vip)*state.normal.exp+vip*state.vip.exp)*state.factor),
    potential:Math.floor(((cycles-vip)*state.normal.potential+vip*state.vip.potential)*state.factor)};
}
export function installWoodTraining({req,S}){
  if(S.woodTrainingInstalled)return;
  S.woodTrainingInstalled=true;
  const model=req('MuzhuangModel').MuzhuangModel,messages=req('MessageCenter').MessageCenter,H=req('HttpConst').HttpConst;
  registerBattleEnvelope({req,S},'wood',meta=>typeof S.localWoodID==='string'&&S.localWoodID===meta.id);
  function apply(data,reset=false){
    if(!data||!Object.hasOwn(data,'localWoodState'))return;
    const revision=data.localRevision??data.revision;
    if(!reset&&Number.isFinite(revision)&&revision<(S.woodRevision||0))return false;
    if(reset||Number.isFinite(revision))S.woodRevision=revision||0;
    const value=data.localWoodState;
    S.localWoodState=value?.version===1&&['cycle-end-v1','legacy-start-tier'].includes(value.rule)&&[1,2].includes(value.woodTier)?value:null;
    S.localWoodID=typeof data.localWoodID==='string'?data.localWoodID:S.localWoodState?.sessionID||null;
    return true;
  }
  function withTier(fn,owner,args){
    const state=S.localWoodState,cf=req('CFMgr'),get=cf.getItem;
    if(!state)return fn.apply(owner,args);
    cf.getItem=function(id,table,...rest){return get.call(this,table==='wood'?state.woodTier:id,table,...rest);};
    try{return fn.apply(owner,args);}finally{cf.getItem=get;}
  }
  const begin=model.onReqWoodTr;
  model.onReqWoodTr=function(event,data){if(data?.eRet!==0&&apply(data)===false)return;return withTier(begin,this,arguments);};
  messages.off(H.BEGIN_WOOD_TRAINING,begin,model);messages.on(H.BEGIN_WOOD_TRAINING,model.onReqWoodTr,model);
  for(const[name,key]of [['onEndWoodTr',H.END_WOOD_TRAINING],['onPauseWoodTr',H.PAUSE_WOOD_TRAINING]]){
    const original=model[name];model[name]=function(event,data){
      if(typeof S.localWoodID!=='string'||data?.localWoodID!==S.localWoodID)return;
      if(data.eRet===1&&apply({...data,localWoodID:null})===false)return;
      return original.apply(this,arguments);
    };
    messages.off(key,original,model);messages.on(key,model[name],model);
  }
  for(const[name,key]of [['reqEndWoodTr',H.END_WOOD_TRAINING],['reqPauseWoodTr',H.PAUSE_WOOD_TRAINING]]){
    const original=model[name];model[name]=function(){
      const localWoodID=S.localWoodID;
      if(typeof localWoodID!=='string'){req('Alert').default.show('请先重新读取当前打桩状态');return;}
      const http=req('NetMgr').NetMgr.http,send=http.sendRequest;
      http.sendRequest=function(method,p,...rest){return send.call(this,method,method===key?{...p,localWoodID}:p,...rest);};
      try{return original.apply(this,arguments);}finally{http.sendRequest=send;}
    };
  }
  const hang=req('HangUpModel').HangUpModel,resume=hang.onCheckIdle;
  hang.onCheckIdle=function(data){if(apply(data)===false)return;if(data?.localWoodState===null&&data.operate!==6)model.isPracticing=false;return withTier(resume,this,arguments);};
  const login=req('LoginModel').loginModel,load=login.loadGame;
  login.loadGame=function(data){apply({localWoodID:data.OnhookObj?.localWoodID||null,localWoodState:data.OnhookObj?.localWoodState||null,localRevision:data.localRevision??data.revision},true);return load.apply(this,arguments);};
  const page=req('MuzhuangIngUI').MuzhuangIngUI.prototype,start=page.start,preview=page.updatePotExp;
  page.start=function(){return withTier(start,this,arguments);};
  page.updatePotExp=function(){
    const result=preview.apply(this,arguments),state=S.localWoodState;
    if(!state||state.beginTime!==model.beginTime)return result;
    const values=woodRewards(state,(model.serverTime-model.beginTime)/1000+this.totalTime);
    this.label4.getComponent(cc.Label).string=String(values.potential);this.label5.getComponent(cc.Label).string=String(values.exp);
    const bonus=req('PartnerModel').PartnerModel.getPartnerAddrate();
    if(bonus.potN>0){
      this.label4.getComponent(cc.Label)._forceUpdateRenderData();this.label5.getComponent(cc.Label)._forceUpdateRenderData();
      this.addpotLabel.getComponent(cc.Label).string='+('+Math.floor(values.potential*bonus.potN*.01)+')';
      this.addexpLabel.getComponent(cc.Label).string='+('+Math.floor(values.exp*bonus.expN*.01)+')';
      this.addpotLabel.x=this.label4.width+10;this.addexpLabel.x=this.label5.width+10;
      this.addpotLabel.getComponent(cc.Label)._forceUpdateRenderData();this.addexpLabel.getComponent(cc.Label)._forceUpdateRenderData();
      this.pNodeAy[0].x=this.addpotLabel.x+this.addpotLabel.width+10;this.pNodeAy[1].x=this.addexpLabel.x+this.addexpLabel.width+10;
    }
    return result;
  };
  const ruleText='本服兼容规则：每满5秒，按该周期结束时月卡是否仍有效选择收益档位；到期瞬间按普通档计算。各周期累计后统一取整，木桩耐久保持开局档位。本次期限在开局记录，途中补卡不追溯改变本次收益。';
  for(const name of ['MuzhuangBeginUI','MuzhuangIngUI'])req(name)[name].prototype.onClickTisp=function(){
    const legacy=S.localWoodState?.rule==='legacy-start-tier'?'\n本次为旧记录兼容结算：沿用已保存木桩档位与耐久，不推测过去的月卡期限；重新开始后使用以上规则。':'';
    req('Alert').default.show(req('LangMgr').getText(629)+'\n\n'+ruleText+legacy);
  };
}

// Village training has its own model, scene and menu lifecycle.
export function installTrainingDummies({req,S}) {
    const MC=req('MessageCenter').MessageCenter,H=req('HttpConst').HttpConst;
    // Missing model registration left the original training UI without replies.
    if(!MC.dict.has(H.BEGIN_WOOD_TRAINING))req('MuzhuangModel').MuzhuangModel.init();
    const cf=req('CFMgr'),dummyID=90004000;
    const dummy={NpcID:dummyID,NpcName:'localTrainingDummy',Type:1,Camp:0,HP:1000000,MP:0,Attack:0,Hit:0,Miss:0,Defense:0,exp:0,bili:0,shenfa:0,gengu:0,wuxing:0,BreakDef:0,InterDamRes:0,AttributeType:0,Weapon:0,Equip:[],AI:[],HardModel:[0,0],jineng:[1,1],qinggong:[7,1],neigong:[8,1],fistSkill:[1,1],skillID2Level:{1:1,7:1,8:1},excess:'0',fightarray:[],exchange_npc:[],meridians:[],Drop:0,FightScene:0};
    function installDummy(){const table=cf.getTable('npc');if(!table?.[2038])return false;const defaults={...dummy};Object.assign(dummy,table[2038],defaults);table[dummyID]=dummy;return true;}
    const lang=req('LangMgr'),text=lang.getText;
    lang.getText=function(id){
      if(id==='localTrainingDummy')return '木桩';
      if(id==='localGroupTrainingDummy')return '群攻木桩';
      return text.apply(this,arguments);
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
    const scene=req('GSceneMgr').GSceneMgr;
    const sceneProto=req('GSceneMap').GSceneMap.prototype,mapSetup=sceneProto.setMapData;
    sceneProto.setMapData=function(data) {
      if(Number(this.id)!==1147 || scene.mode===scene.modeMap.rogue)return mapSetup.apply(this,arguments);
      const group=data.layers.find(layer=>layer.type==='objectgroup');
      const all=data.layers.flatMap(layer=>layer.objects||[]),spawn=all.find(o=>o.type==='spawn');
      if(!group || !spawn || all.some(o=>o.type==='npc' && Number(o.name)===2038))return mapSetup.apply(this,arguments);
      const wood={id:dummyID,name:'2038',type:'npc',x:spawn.x+80,y:spawn.y,width:0,height:0,rotation:0,visible:true,ellipse:true};
      return mapSetup.call(this,{...data,layers:data.layers.map(layer=>layer===group?{...group,objects:[...group.objects,wood]}:layer)});
    };
    // Keep the village entry visible even when the old map omits its wood NPC.
    const link=document.createElement('a');link.textContent='木桩';link.href='#';link.id='local-wood';link.onclick=e=>{e.preventDefault();if(req('BattleMgr').BattleMgr.inBattle)return;req('NPCManager').NPCManager.NpcToFuncType17();};document.getElementById('tools').prepend(link);
    const updateEntry=()=>{link.hidden=Number(scene.curSceneID)!==1147||scene.mode===scene.modeMap.rogue;};
    MC.on(req('EvName').EvName.SCENE_CHANGED,updateEntry,S);
    updateEntry();
}
