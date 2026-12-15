import {rejectGroupRevision} from '../core/battle-revisions.js';
import {applyBattleVitals} from './battle-vitals.js';
export function installTowerInspection(req){
  const factory=req('NpcFactory').NpcFactory,create=factory.createTowerMstNpcObj;
  factory.createTowerMstNpcObj=function(id,...args){
    const node=create.call(this,id,...args),npc=node.getComponent('NormalNpc').getNpcData();
    // ObjParseHelper writes the floor level into these arrays after creation.
    // Npc.setNpcID has only shallow-copied them from CFMgr.
    for(const key of ['jineng','qinggong','neigong'])npc[key]=[...npc[key]];
    return node;
  };
}
export function installTower({req,rpc,S}) {
  installTowerInspection(req);
  const messages=req('MessageCenter').MessageCenter, H=req('HttpConst').HttpConst;
  const multiClass=req('LangHMpMgr').LangHMpMgr,multi=multiClass.prototype;
  const current=group=>group&&S.group===group&&!group.invalidated;
  const listen=messages.on;
  messages.on=function(key,handler,owner){
    if(key===H.LANGH_MP_REVIVE&&owner instanceof multiClass){
      const callback=handler;handler=function(name,data){const group=owner.localTowerGroup;
        if(current(group)&&data?.localGroupBattleID===group.id&&!data.localBattleRejected)return callback.apply(this,arguments);
      };
    }
    return listen.call(this,key,handler,owner);
  };
  const processEnd=multi.processEnd;
  multi.processEnd=function(result,node){
    const group=this.localTowerGroup;
    if(!group)return processEnd.apply(this,arguments);
    if(!current(group)){if(node)req('PopUpMgr').PopUpMgr.removePopUp(node);return;}
    // The native reqTowerEnd defers its HTTP send. Keep the result panel and
    // settlement on the room that finished, even if another mode opens next.
    node?.addComponent(req('LangHRwds').LangHRwds);
    node?.pauseSystemEvents?.(true);
    const settle=async()=>{
      if(!current(group))return;
      try{
        const data=await rpc('localTowerGroupResult',{npcID:group.npcID,roomID:group.roomID,localGroupBattleID:group.id});
        if(!current(group)){if(node?.isValid)req('PopUpMgr').PopUpMgr.removePopUp(node);return;}
        messages.dispatch(H.SERVER_NPC_BATTLE_END,data);
        node?.resumeSystemEvents?.(true);
        if(S.group===group)S.group=null;
      }catch(error){
        if(rejectGroupRevision({req,S},group,error)||!current(group)){
          if(node?.isValid)req('PopUpMgr').PopUpMgr.removePopUp(node);
          return;
        }
        req('Alert').default.show(error.message,[{flag:1,name:'重试结算'}],settle,'',false);
      }
    };
    return settle();
  };
  const postProcess=multi.postProcess;
  multi.postProcess=function(node){
    const group=this.localTowerGroup;
    if(!group)return postProcess.apply(this,arguments);
    // enterTowerGroupBattle already includes the opening round. A second
    // native START_BATTLE request would start a different NPC protocol.
    node.on(req('EvName').EvName.BUY_REVIVE,()=>{
      if(!current(group))return;
      req('BundleMgr').default.prefabs.load('towerUI/RevivePanel',cc.Prefab,(error,prefab)=>{
        if(!current(group)||error)return;
        const pane=this.revivePanel=cc.instantiate(prefab),panel=pane.getComponent(req('RevivePanel').RevivePanel);
        panel.description.string=req('LangMgr').getText(1625).replace(/\[1\]/g,this.state.reviveCost);
        panel.setCb(flag=>{
          if(!current(group)||group.revivePending)return;
          const actor=this.battleUI?.myActor,battleID=actor?.isPartner?actor.id||0:0;
          group.revivePending=true;
          return rpc('reviveMulti',{flag,battleID,npcID:group.npcID,roomID:group.roomID,localGroupBattleID:group.id,after:group.after},{accept:[1,2,3]})
            .catch(error=>{if(current(group)&&!rejectGroupRevision({req,S},group,error))req('Alert').default.show(error.message);})
            .finally(()=>{group.revivePending=false;});
        });
        req('PopUpMgr').PopUpMgr.addPopUp(pane,req('LayerMgr').LayerMgr.popUpLayer);
      });
    });
  };
  const tower=req('TowerModel').TowerModel;
  for(const key of [H.ENTER_GET_CLIMBLING_EVENT,H.TOWER_RANDOM_EVENT,H.ACTIVE_TOWER_EVENT,H.REQ_LANGHUAN_COMBAT,H.SERVER_NPC_BATTLE_END,H.NEW_TOWER_SWEEP_EVENT,H.GET_NEW_SWEEP_EVENT]){
    messages.on(key,(_,data)=>{
      if(data.muscleTime===undefined)return;
      tower.curStrengthNum=data.muscle;
      tower.muscleTime=data.muscleTime+Date.now()-data.serverTime;
    },tower);
  }
  messages.on(H.SERVER_NPC_BATTLE_END,(_,data)=>{
    if(data.eRet!==1)return;
    applyBattleVitals(req, data);
  },tower);
  tower.getStrengthNum=function(){
    const now=Date.now(),time=this.muscleTime??now,ticks=Math.max(0,Math.floor((now-time)/30000));
    this.curStrengthNum=Math.min(10,this.curStrengthNum+ticks);
    this.muscleTime=this.curStrengthNum===10?now:time+ticks*30000;
    return this.curStrengthNum;
  };
  const home=req('HomeMainUI').HomeMainUI.prototype,tick=home.updateTime;
  home.updateTime=function(){
    const result=tick.apply(this,arguments);
    if(req('GSceneMgr').GSceneMgr.mode===2)this.label3.getComponent(cc.Label).string='x '+tower.getStrengthNum();
    return result;
  };
  const single=req('LangHSingleMgr').LangHSingleMgr.prototype, complete=single.checkComplete;
  single.checkComplete=function(){this.reviveUsed=(this.localReviveCount||0)>=10;return complete.call(this);};
  messages.on(H.LANGH_REVIVE,(_,data)=>{
    if(data.eRet!==1)return;
    const manager=req('BattleMgr').BattleMgr.mgr.singleMgr;
    manager.localReviveCount=data.reviveCount;
    manager.reviveCost=data.gold;
  },single);
  messages.on(H.REQ_LANGHUAN_COMBAT,(_,data)=>{
    if(data.eRet===1&&data.reviveCount!==undefined)req('BattleMgr').BattleMgr.mgr.singleMgr.localReviveCount=data.reviveCount;
  },single);
  const inventory=req('InventoryModel').InventoryModel, equip=inventory.reqPutOnEquipment;
  inventory.reqPutOnEquipment=function(slot,id,...rest){
    if(req('GSceneMgr').GSceneMgr.mode!==2)return equip.call(this,slot,id,...rest);
    req('RoleBaseInfo').RoleBaseInfo.putOnEquipment(slot,id);
    req('NetMgr').NetMgr.http.sendReqWithMask(H.TOWER_USE_EQUIP,{EquipmentType:slot,itemID:id});
    this.showLoadEquipTip(slot,id,...rest);
  };
  messages.on(H.TOWER_USE_EQUIP,(_,data)=>{
    if(data.eRet===1)messages.dispatch(req('EvName').EvName.CHANGE_ROLE_INFO);
  },single);
  const mode=req('LangHMode').LangHMode.prototype,start=mode.startBattle;
  mode.startBattle=function(data){
    const npcID=Number(data.npcID),npc=req('CFMgr').getItem(npcID,'npc');
    if(!npc?.fightarray?.length)return start.apply(this,arguments);
    // startLangHFight sets its manager synchronously after calling startBattle.
    // Bind the deferred entry to this mode, including when two entries overlap.
    const battle=req('BattleMgr').BattleMgr;
    Promise.resolve().then(async()=>{
      if(!this.valid||battle.mgr!==this)return;
      if(!S.startTowerGroupBattle)throw Error('福地群战初始化失败，请重新进入守关');
      if(await S.startTowerGroupBattle(npcID,this.mpMgr,Number(data.floorLv)||0)===false&&this.valid&&(!battle.mgr||battle.mgr===this))
        this.onComplete({npcID,win:false});
    }).catch(error=>req('Alert').default.show(error.message));
  };
  const http=req('NetMgr').NetMgr.http,send=http.sendRequest;
  http.sendRequest=function(method,data,...rest){
    if(method===H.USE_ITEM&&req('GSceneMgr').GSceneMgr.mode===2)data={...data,tower:1};
    return send.call(this,method,data,...rest);
  };
  messages.on(H.USE_ITEM,(_,data)=>{
    if(data.eRet===1&&data.towerItemNum!==undefined)req('TowerModel').TowerModel.setItem(data.itemID,data.towerItemNum);
  },single);
}
