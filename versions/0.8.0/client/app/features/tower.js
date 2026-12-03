import {rejectGroupRevision} from '../core/battle-revisions.js';
export function installTower({req,rpc,S}) {
  const messages=req('MessageCenter').MessageCenter, H=req('HttpConst').HttpConst;
  const multiClass=req('LangHMpMgr').LangHMpMgr,multi=multiClass.prototype;
  let sourceGroup=null;
  const withGroup=(group,fn)=>{const previous=sourceGroup;sourceGroup=group;try{return fn();}finally{sourceGroup=previous;}};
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
    if(!current(group)){if(node)req('PopUpMgr').PopUpMgr.removePopUp(node);return;}
    return withGroup(group,()=>processEnd.apply(this,arguments));
  };
  multi.postProcess=function(node){
    req('SPMpBtMgr').SPMpBtMgr.prototype.postProcess.call(this,node);
    const group=this.localTowerGroup;
    node.on(req('EvName').EvName.BUY_REVIVE,()=>{
      if(!current(group))return;
      req('BundleMgr').default.prefabs.load('towerUI/RevivePanel',cc.Prefab,(error,prefab)=>{
        if(!current(group)||error)return;
        const pane=this.revivePanel=cc.instantiate(prefab),panel=pane.getComponent(req('RevivePanel').RevivePanel);
        panel.description.string=req('LangMgr').getText(1625).replace(/\[1\]/g,this.state.reviveCost);
        panel.setCb(flag=>{
          if(!current(group))return;
          const actor=this.battleUI?.myActor,battleID=actor?.isPartner?actor.id||0:0;
          withGroup(group,()=>req('NetMgr').NetMgr.http.sendRequest(H.LANGH_MP_REVIVE,{flag,battleID}));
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
    const entity=req('UserModel').UserModel.entity;if(!entity)return;
    if(data.hplimit!==undefined)entity.hp.limit=data.hplimit;
    if(data.hp!==undefined)entity.hp.remaining=data.hp;
    if(data.mp!==undefined)entity.mp.remaining=data.mp;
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
  const http=req('NetMgr').NetMgr.http,send=http.sendRequest;
  http.sendRequest=function(method,data,...rest){
    if(method===H.REQ_LANGHUAN_COMBAT&&req('GSceneMgr').GSceneMgr.mode===2){
      const npc=req('CFMgr').getItem(Number(data?.npcID),'npc');
      if(npc?.fightarray?.length){
        Promise.resolve().then(()=>{
          const battle=req('BattleMgr').BattleMgr,source=battle.mgr?.mpMgr;
          if(!source||!S.startTowerGroupBattle)throw Error('塔楼多人战斗初始化失败，请重新进入守关');
          return S.startTowerGroupBattle(Number(data.npcID),source,Number(data.lv)||Number(data.floorLv)||0);
        }).catch(error=>req('Alert').default.show(error.message));
        return;
      }
    }
    if(method===H.LANGH_MP_REVIVE){
      // createRPC copies params; its correlated, already-bound request passes
      // through once instead of recursively entering this native adapter.
      if(data?.localRPCID&&data.localGroupBattleID)return send.call(this,method,data,...rest);
      const group=sourceGroup;if(!current(group))return;
      const request={...data,npcID:group.npcID,roomID:group.roomID,localGroupBattleID:group.id,after:group.after};
      S.towerReviveRPCRequest=request;
      return rpc('reviveMulti',request,{accept:[1,2,3]}).catch(error=>{if(!rejectGroupRevision({req,S},group,error))req('Alert').default.show(error.message);}).finally(()=>{if(S.towerReviveRPCRequest===request)S.towerReviveRPCRequest=null;});
    }
    if(method===H.USE_ITEM&&req('GSceneMgr').GSceneMgr.mode===2)data={...data,tower:1};
    if(method===H.SERVER_NPC_BATTLE_END&&sourceGroup){
      const group=sourceGroup;if(!current(group))return;
      rpc('localTowerGroupResult',{npcID:group.npcID,roomID:group.roomID,localGroupBattleID:group.id}).then(result=>{if(S.group!==group||group.invalidated)return;messages.dispatch(H.SERVER_NPC_BATTLE_END,result);if(S.group===group)S.group=null;}).catch(error=>{if(!rejectGroupRevision({req,S},group,error))req('Alert').default.show(error.message);});
      return;
    }
    return send.call(this,method,data,...rest);
  };
  messages.on(H.USE_ITEM,(_,data)=>{
    if(data.eRet===1&&data.towerItemNum!==undefined)req('TowerModel').TowerModel.setItem(data.itemID,data.towerItemNum);
  },single);
}
