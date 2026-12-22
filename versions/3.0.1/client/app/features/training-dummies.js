// The optional trial uses the original 1v1 and group panels. It never grants loot.
export function installTrainingDummies({req, S, startGroupBattle}) {
  const rules = globalThis.MapleTrainingDummies, cf = req('CFMgr'), battle = req('BattleMgr').BattleMgr;
  rules.install(req);
  S.closeDummyRoom = send => send(rules.closeMethod,{}, {background:true});
  const lang = req('LangMgr'), text = lang.getText;
  lang.getText = function (id) {
    if (id === 'localTrainingDummy') return '木桩';
    if (id === 'localGroupTrainingDummy') return '群攻木桩';
    return text.apply(this,arguments);
  };
  function register(id, hp) {
    const table = cf.getTable('npc');
    return table[id] = rules.npc(table[2038],id,hp);
  }
  const proto = req('Local1v1Mgr').Local1v1Mgr.prototype;
  const start = proto.startBattle, prepare = proto.prepareForBattle;
  const init = proto.initBattleSystem, complete = proto.doComplete;
  proto.startBattle = function (npcID, isRmd = false) {
    if (npcID !== rules.soloID) return start.apply(this,arguments);
    this.isRmd = isRmd;
    const dummyHP = this.npcData?.HP ?? rules.defaultHP;
    return req('NetMgr').NetMgr.http.sendRequest(req('HttpConst').HttpConst.REQ_PVE_BATTLE,{npcID,isRmd,dummyHP});
  };
  proto.prepareForBattle = function (data) {
    this.trialSeed = data.localDummy ? data.seed : undefined;
    if (data.localDummy) this.npcData = register(rules.soloID,data.dummyHP);
    return prepare.call(this,data);
  };
  proto.initBattleSystem = function (a,b,seed) {
    if (b.localDummy) {
      const {hp,mp} = req('UserModel').UserModel.entity;
      this.trialVitals = [hp.remaining,hp.limit,mp.remaining];
      a.partner = a.partnerData = null;
      a.friendPartners = [];
      a.partnerId = a.partner2Id = 0;
      a.partnerSkillMap = {};
    }
    return init.call(this,a,b,this.trialSeed ?? seed);
  };
  proto.doComplete = function (...args) {
    const saved = this.trialVitals;
    delete this.trialVitals;
    try { return complete.apply(this,args); }
    finally {
      if (saved) {
        const {hp,mp} = req('UserModel').UserModel.entity;
        [hp.remaining,hp.limit,mp.remaining] = saved;
      }
    }
  };
  S.startDummyTest = function (hp = rules.defaultHP) {
    if (battle.inBattle || !rules.health.includes(hp)) return;
    const npcID = rules.soloID;
    return battle.startNpcFight({npcID,npcData:register(npcID,hp),special:true});
  };
  S.startGroupDummyTest = function () {
    if (battle.inBattle) return;
    register(rules.groupID);
    // The native group panel reads elite.alone when rendering the solo room.
    cf.getTable('elite_npc')[rules.groupID] = {...rules.elite};
    return startGroupBattle(rules.groupID);
  };
  S.showDummyTestMenu=function(onSelect){
    if(req('BattleMgr').BattleMgr.inBattle)return;
    const options=rules.health.map(hp=>({flag:hp,name:'单人木桩　'+hp/10000+'万血量'}));
    options.push({flag:0,name:'群攻木桩　'+rules.groupHP/10000+'万血量'});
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
}
