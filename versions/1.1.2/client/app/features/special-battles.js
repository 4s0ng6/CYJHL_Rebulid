// Bind the native tower/rogue managers to their paired server instance. Native
// callbacks are global listeners, so late responses must be filtered before them.
import {registerBattleEnvelope} from '../core/battle-envelopes.js';
export function installSpecialBattles({req,S,silver=globalThis.MapleRogueSilver}) {
  const http=req('NetMgr').NetMgr.http, messages=req('MessageCenter').MessageCenter;
  if(http.localSpecialBattlesInstalled)return;
  http.localSpecialBattlesInstalled=true;
  const H=req('HttpConst').HttpConst, battle=req('BattleMgr').BattleMgr;
  const records=new WeakMap();let current=null,owner=null,sequence=0;
  messages.on('localGroupBattleStart',()=>{if(current)current.invalidated=true;},records);
  const setMgr=battle.setMgr;
  battle.setMgr=function(manager){
    // Completion clears mgr before the result arrives. A later mode switch
    // must retire that pending instance permanently, even after the new mode
    // also disposes and mgr becomes null again.
    if(current&&manager!==current.manager)current.invalidated=true;
    return setMgr.apply(this,arguments);
  };
  const realtime=req('RTBattleModel').rtBattleModel,initFight=realtime.initFight;
  realtime.initFight=function(){
    // Native realtime rooms assign rtBattleModel.mgr directly, bypassing
    // BattleMgr.setMgr even when the previous special manager is already null.
    if(current)current.invalidated=true;
    return initFight.apply(this,arguments);
  };
  const begins=new Set([H.REQ_LANGHUAN_COMBAT,H.REQ_ROGUE_PVE_COMBAT,H.REQ_ROGUE_PVP_BATTLE]);
  const follows=new Set([H.PVE_ACTION,H.LANGH_REVIVE,H.SERVER_NPC_BATTLE_END,H.ROGUE_PVE_ACTION,H.ROGUE_PVE_BATTLE_RESULT,H.ROGUE_PVP_BATTLE_END]);
  // Account switching waits for save/logout before native managers are
  // disposed. No old turn or result may escape during or after that wait.
  const active=record=>record&&record===current&&!record.invalidated&&!S.logoutPending&&
    record.generation===S.sessionGeneration&&
    (record.starting||!battle.mgr||battle.mgr===record.manager);
  registerBattleEnvelope({req,S},'special',meta=>active(current)&&!S.conflict&&
    (meta.requestID?meta.requestID===current.nonce:meta.id===current.id));
  const within=(record,fn)=>{const previous=owner;owner=record;try{return fn();}finally{owner=previous;}};
  function remove(node){if(node)req('PopUpMgr').PopUpMgr.removePopUp(node);}
  function create(manager,kind){
    const record={manager,kind,generation:S.sessionGeneration,starting:true,nonce:Date.now().toString(36)+'-'+(++sequence),mode:battle.mode};
    records.set(manager,record);if(manager.singleMgr)records.set(manager.singleMgr,record);
    current=record;return record;
  }
  function reject(record,data){
    if(!active(record))return;
    record.invalidated=true;S.conflict=true;S.ready=false;
    const manager=record.manager,single=manager.singleMgr||manager;
    // Do not invoke native defeat/revive callbacks: they can settle this battle.
    single.fightEndCb=null;manager.fightEndCb=null;
    single.removeRevivePanel?.();remove(record.resultNode);
    if(manager.valid!==false)manager.dispose?.();
    if(battle.mgr===manager)battle.mgr=null;
    battle.inBattle=false;
    req('Alert').default.show(data.message||'角色已更新，旧战斗已失效，请重新读档');
  }
  const send=http.sendRequest;
  http.sendRequest=function(method,data,...rest){
    if(begins.has(method)){
      const record=owner||current;
      if(data?.localSpecialBattleRequestID&&(!active(record)||data.localSpecialBattleRequestID!==record.nonce))return;
      if(record&&active(record))data={...data,localSpecialBattleRequestID:record.nonce};
      if(method===H.REQ_ROGUE_PVP_BATTLE||method===H.REQ_ROGUE_PVE_COMBAT){
        const key=req('RogueModel').RogueModel.nowTrunkData?.itemKey;
        if (key && !data?.localRogueItemKey) data={...data,localRogueItemKey:key};
      }
    }else if(follows.has(method)){
      const record=owner||current;
      if(record){if(!active(record))return;data={...data,localSpecialBattleID:record.id};}
    }
    return send.call(this,method,data,...rest);
  };
  const dispatch=messages.dispatch;
  messages.dispatch=function(method,data,...rest){
    if(method===H.LAST_TIME_ROGUE_EXPLORE && data?.eRet===1 && current?.kind==='rogue' && current.id &&
        current.id===(data.localAbandonedPveID??data.localAbandonedDuelID))current.invalidated=true;
    if(begins.has(method)){
      if(!active(current)||data?.localSpecialBattleRequestID!==current.nonce)return;
      if(data.eRet===1){
        // A fresh SL attempt has its own nonce. A duplicate response for
        // this attempt must not replace the accepted battle or cast twice.
        if(current.kind==='rogue' && current.id)return;
        if(current.kind==='rogue' && data.localTheftRates!==undefined){
          if(data.AttckData?.outwitSkill!==1991 || !silver.validTheftRates(data.localTheftRates))
            return reject(current,{message:'探云手开场数据无效，请重新进入无量天机。'});
          current.theftRates=data.localTheftRates.slice();
        }
        if(method===H.REQ_ROGUE_PVP_BATTLE){
          if(!Number.isSafeInteger(data.randSeed)||data.randSeed<=0)
            return reject(current,{message:'对决数据无效，请重新进入无量天机。'});
          current.seed=data.randSeed;
        }
        current.id=data.localSpecialBattleID;
      }
    }else if(method===H.SERVER_NPC_BATTLE_END&&data?.localGroupBattleID){
      const group=S.group;
      if(!group?.towerBattle||group.invalidated||data.localGroupBattleID!==group.id)return;
    }else if(follows.has(method)){
      if(!active(current)||!current.id||data?.localSpecialBattleID!==current.id)return;
      if(data.localBattleRejected){reject(current,data);return;}
    }
    return dispatch.call(this,method,data,...rest);
  };
  const tower=req('LangHMode').LangHMode.prototype,towerStart=tower.startBattle;
  tower.startBattle=function(data){
    if(req('CFMgr').getItem(Number(data.npcID),'npc')?.fightarray?.length){current=null;return towerStart.apply(this,arguments);}
    const record=create(this,'tower');try{return within(record,()=>towerStart.call(this,data));}finally{record.starting=false;}
  };
  const single=req('LangHSingleMgr').LangHSingleMgr.prototype;
  const singleEnd=single.endBattle,singleAction=single.sendAction;
  single.sendAction=function(...args){const record=records.get(this);return within(record,()=>singleAction.apply(this,args));};
  single.endBattle=function(data,node){
    const record=records.get(this);if(!record)return singleEnd.apply(this,arguments);
    if(!active(record)){remove(node);return;}
    record.resultNode=node;
    return within(record,()=>singleEnd.call(this,data,node));
  };
  const showRevive=single.donotComplete;
  single.donotComplete=function(){
    const record=records.get(this);if(!record)return showRevive.apply(this,arguments);
    if(!active(record))return;
    req('BundleMgr').default.prefabs.load('towerUI/RevivePanel',cc.Prefab,(error,prefab)=>{
      // Loading the prefab can complete after a replacement battle starts.
      if(!active(record)||error)return;
      const node=this.revivePanel=cc.instantiate(prefab),panel=node.getComponent(req('RevivePanel').RevivePanel);
      panel.description.string=req('LangMgr').getText(1625).replace(/\[1\]/g,this.reviveCost);
      panel.setCb(flag=>{if(active(record)&&this.bs)within(record,()=>http.sendRequest(H.LANGH_REVIVE,{flag,battleID:this.bs.entityA.battleID}));});
      req('PopUpMgr').PopUpMgr.addPopUp(node,req('LayerMgr').LayerMgr.popUpLayer);
    });
  };
  const rogue=req('RogueBattleMgr').RogueBattleMgr.prototype,rogueStart=rogue.startBattle,rogueAction=rogue.sendAction,rogueEnd=rogue.endBattle;
  // Endless also uses this manager directly, without a paired rogue start.
  const initPve=rogue.initBattleSystemNew;
  rogue.initBattleSystemNew=function(a,b,seed){
    const record=records.get(this);
    if(record){
      if(!active(record)||!record.id)return;
      silver.deferTheft(a,record.theftRates);
    }
    return initPve.call(this,a,b,seed);
  };
  // The original duel uses the local clock. Replay needs the seed of this
  // accepted request, while native combat, resource loading and outwit stay intact.
  const initBattle=rogue.initBattleSystem;
  rogue.initBattleSystem=function(a,b,seed){
    if(!a.roguePvpDmg && !b.roguePvpDmg)return initBattle.call(this,a,b,seed);
    const record=records.get(this);
    if(!active(record)||!record.seed)return;
    const duelSeed=record.seed;
    delete record.seed;
    silver.deferTheft(a,record.theftRates);
    return initBattle.call(this,a,b,duelSeed);
  };
  rogue.startBattle=function(data){const record=create(this,'rogue');try{return rogueStart.call(this,{...data,localSpecialBattleRequestID:record.nonce});}finally{record.starting=false;}};
  rogue.sendAction=function(...args){const record=records.get(this);if(record&&!active(record))return;return within(record,()=>rogueAction.apply(this,args));};
  rogue.endBattle=function(data){
    const record=records.get(this);if(!record)return rogueEnd.apply(this,arguments);
    if(!active(record))return;
    // Native endBattle defers its request and reads the then-current global
    // mode. Capture the original manager, mode and record before that boundary.
    const model=req('RogueModel').RogueModel.entity;
    const params={npcID:data.npcID,seed:data.seed,actionArr:this.actionArr,
      mplimit:model?.mp.limit||0,mp:data.mp,hp:data.hp,hplimit:data.hplmt,
      loss:data.data[0]===0&&data.esc===0,hgtimes:model?.numStuffed||0,
      gTime:model?.totalGameTime.gameTime||0,win:data.data[0],
      aDmgReceived:data.data[4],bDmgReceived:data.data[5],itemSkill:this.itemSkills};
    const method=record.mode===req('BattleTypes').BattleTypes.ROGUE_PVE?H.ROGUE_PVE_BATTLE_RESULT:H.ROGUE_PVP_BATTLE_END;
    return within(record,()=>http.sendRequest(method,params));
  };
}
