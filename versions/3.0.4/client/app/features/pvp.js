import {pageEndpoint} from '../core/endpoints.js';
import {registerBattleEnvelope} from '../core/battle-envelopes.js';
import {applyBattleVitals} from './battle-vitals.js';

export function installPvp({req,S,rpc}){
const {Net}=req('Net'),{NetMgr}=req('NetMgr'),{BattleMgr}=req('BattleMgr'),{RoleBaseInfo}=req('RoleBaseInfo'),{WebSocketModel}=req('WebSocketModel'),socketFactory=req('WebSocketFactory').WebSocketFactory,messages=req('MessageCenter').MessageCenter;
    const chatVS = req("ChatVSFightModel").ChatVSFightModel;
    const chatInit=chatVS.init;
    chatVS.init=function(){messages.removeAll(this);return chatInit.apply(this,arguments);};chatVS.init();
    const H=req('HttpConst').HttpConst,RankMgr=req('RankMgr').RankMgr,
      rankProto=RankMgr.prototype,rankInit=rankProto.initBattleSystem,
      rankStart=rankProto.startBattle,rankEnd=rankProto.endBattle,
      rankRecords=new WeakMap();let rankCurrent=null,rankOwner=null,rankSerial=0;
    messages.on('localGroupBattleStart',()=>{if(rankCurrent)rankCurrent.invalidated=true;},rankRecords);
    const currentRevision=revision=>!S.conflict&&Number.isSafeInteger(revision)&&revision>=(S.revision??0);
    const rankActive=record=>record&&record===rankCurrent&&!record.invalidated&&!record.settled&&
      record.roleID===S.roleID&&record.generation===S.sessionGeneration;
    const rankWithin=(record,fn)=>{const previous=rankOwner;rankOwner=record;try{return fn();}finally{rankOwner=previous;}};
    rankProto.startBattle=function(data){
      const record={manager:this,roleID:S.roleID,generation:S.sessionGeneration,nonce:globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+(++rankSerial)};
      rankRecords.set(this,record);rankCurrent=record;
      return rankWithin(record,()=>rankStart.call(this,data));
    };
    rankProto.initBattleSystem=function(a,b,seed){
      const record=rankRecords.get(this);if(!rankActive(record)||!record.id)return;
      return rankInit.call(this,a,b,record.seed??seed);
    };
    rankProto.endBattle=function(data,node){
      const record=rankRecords.get(this);
      if(!rankActive(record)){if(node)req('PopUpMgr').PopUpMgr.removePopUp(node);return;}
      record.resultNode=node;
      // RankMgr writes the defeated fighter's temporary values to the map
      // immediately after sending the result. Do not save those while waiting
      // for the server. Leave friend and faction fights on their native path.
      if(this.isFriendPk||this.isGoodEvilPk)return rankWithin(record,()=>rankEnd.call(this,data,node));
      const world=req('UserModel').UserModel.entity;
      const {remaining:hp,limit}=world.hp,mp=world.mp.remaining;
      try{return rankWithin(record,()=>rankEnd.call(this,data,node));}
      finally{
        if(rankActive(record)&&req('UserModel').UserModel.entity===world){
          world.hp.setLimit(limit);
          world.hp.setRemaining(hp);
          world.mp.setRemaining(mp);
        }
      }
    };
    const setBattleMgr=BattleMgr.setMgr;
    BattleMgr.setMgr=function(manager){
      if(rankCurrent&&manager!==rankCurrent.manager)rankCurrent.invalidated=true;
      return setBattleMgr.apply(this,arguments);
    };
    const rankSend=NetMgr.http.sendRequest;
    NetMgr.http.sendRequest=function(method,data,...rest){
      if(method===H.USER_PVP&&rankOwner){
        if(!rankActive(rankOwner))return;
        data={...data,localRankBattleRequestID:rankOwner.nonce};
      }else if(method===H.USER_PVP_OVER){
        if(!rankActive(rankOwner)||!rankOwner.id)return;
        data={...data,localRankBattleID:rankOwner.id,seed:rankOwner.seed};
      }
      return rankSend.call(this,method,data,...rest);
    };
    const rankDispatch=messages.dispatch;
    messages.dispatch=function(method,data,...rest){
      if(method===H.USER_PVP){
        if(!rankActive(rankCurrent)||rankCurrent.beginComplete||data?.localRankBattleRequestID!==rankCurrent.nonce)return;
        rankCurrent.beginComplete=true;
        if(data.eRet===1){rankCurrent.id=data.localRankBattleID;rankCurrent.seed=data.randSeed;}
      }else if(method===H.USER_PVP_OVER){
        if(!rankActive(rankCurrent)||!rankCurrent.id||data?.localRankBattleID!==rankCurrent.id)return;
        if(data.localBattleRejected){
          const record=rankCurrent,mgr=record.manager;record.invalidated=true;
          S.conflict=true;S.ready=false;mgr.fightEndCb=null;
          if(record.resultNode)req('PopUpMgr').PopUpMgr.removePopUp(record.resultNode);
          if(mgr.valid!==false)mgr.dispose();
          BattleMgr.inBattle=false;
          req('Alert').default.show(data.message||'角色资料已更新，本次对战已取消，请重新读档');return;
        }
        if(data.eRet===1){
          rankCurrent.settled=true;
          // Native RankModel and SceneEvent only read maxHp/maxMp. Our
          // settlement sends hp/hplimit/mp, even when no attrch was needed.
          if(currentRevision(data.localRevision))applyBattleVitals(req,data);
        }
      }
      return rankDispatch.call(this,method,data,...rest);
    };
    registerBattleEnvelope({req,S},'rank',meta=>!!rankActive(rankCurrent)&&currentRevision(meta.revision)&&meta.id===rankCurrent.id);
    const rtModel=req('RTBattleModel').rtBattleModel;
    const RealTimeMgr=req('RealTimeMgr').RealTimeMgr,on=messages.on,initFight=rtModel.initFight;
    // Filter before the original constructor's listener: preCheck's return
    // value is ignored there and an old packet would still advance its steps.
    messages.on=function(name,handler,owner){
      if(name===H.USER_PVP&&owner instanceof RankMgr){
        const receive=handler;
        handler=function(){if(!rankActive(rankRecords.get(owner)))return;return receive.apply(this,arguments);};
      }
      if(name==='ActionRes'&&owner instanceof RealTimeMgr){
        const receive=handler;
        handler=function(event,packet){
          let data;
          try{data=JSON.parse(String.fromCharCode.apply(null,packet.JsonData));}catch{}
          if(data&&((data.localPvpBattleID||owner.localPvpBattleID)&&data.localPvpBattleID!==owner.localPvpBattleID||owner.localPvpBattleID&&rtModel.mgr!==owner))return;
          return receive.apply(this,arguments);
        };
      }
      return on.call(this,name,handler,owner);
    };
    rtModel.initFight=function(data){
      if(rankCurrent)rankCurrent.invalidated=true;
      const result=initFight.apply(this,arguments);
      if(this.mgr)this.mgr.localPvpBattleID=data.localPvpBattleID;
      return result;
    };
    const rtInit=rtModel.init;
    rtModel.init=function(){messages.removeAll(this);return rtInit.apply(this,arguments);};rtModel.init();
    req("MessageCenter").MessageCenter.on(
      "User.sycnPlayerItemData",
      function (_name, data) {
        if (data.eRet !== 1 || !data.equips || BattleMgr.inBattle || !currentRevision(data.localRevision)) return;
        const inventory = req("InventoryModel").InventoryModel;
        for (const id of Object.keys(inventory.equipmentDic))
          inventory.deleteEq(Number(id));
        inventory.parseEqData(data.equips);
        inventory.parseCrystalData(data.gemData || {}, true);
        RoleBaseInfo.equipments = data.equipments;
        req("InhertEquipModel").InhertEquipModel.setInhertEquip(
          data.inherit || {},
        );
        req("UserModel").UserModel.setupEntity();
        applyBattleVitals(req,data);
      },
      S,
    );
    const recoveries=new WeakMap();
    const rt = req("RealTimeMgr").RealTimeMgr.prototype,
      preCheck = rt.preCheckProtoData;
    rt.preCheckProtoData = function (data) {
      if(data.localBattleRejected){
        S.conflict=true;S.ready=false;recoveries.delete(this);S.lastPvpVitals=null;
        this.dispose();BattleMgr.inBattle=false;
        req('Alert').default.show(data.message||'角色资料已更新，本次对战已取消，请重新读档');
        return;
      }
      const row=data.restoredVitals?.[S.roleID],revision=data.localRevisions?.[S.roleID];
      if(this===rtModel.mgr&&data.localPvpBattleID&&this.localPvpBattleID===data.localPvpBattleID&&
         Array.isArray(row)&&currentRevision(revision)){
        const [hp,hplimit,mp]=row;
        recoveries.set(this,{id:this.localPvpBattleID,roleID:S.roleID,generation:S.sessionGeneration,revision,hp,hplimit,mp});
      }
      if(data.battleVitals)S.lastPvpVitals=data.battleVitals;
      if(currentRevision(revision))S.revision=revision;
      return preCheck.call(this, data);
    };
    const rtDispose=rt.dispose;
    rt.dispose=function(){
      const saved=recoveries.get(this),owns=this===rtModel.mgr;
      recoveries.delete(this);
      const result=rtDispose.apply(this,arguments);
      if(owns&&saved&&saved.id===this.localPvpBattleID&&saved.roleID===S.roleID&&
         saved.generation===S.sessionGeneration&&currentRevision(saved.revision))applyBattleVitals(req,saved);
      return result;
    };
    for(const name of ['ChatFightMgr','CrossSvrFightMgr','WulinAssemblyFightMgr'])req(name)[name].prototype.sendAction=function(action,param,param1){
      const id=this.localPvpBattleID;
      if(!id||!this.bs||rtModel.mgr!==this||this.localPvpSending)return;
      this.localPvpSending=true;
      return rpc('localPvpAction',{localPvpBattleID:id,localPvpStep:this.steps,Action:action,param:param||0,param1,param2:this.bs.entityA.battleID},{background:true})
        .catch(error=>{
          if(rtModel.mgr!==this||this.localPvpBattleID!==id||!this.bs)return;
          if(error.localBattleRejected)this.preCheckProtoData({localBattleRejected:true,message:error.message});
          else req('Alert').default.show(error.message);
        }).finally(()=>{if(this.localPvpBattleID===id)this.localPvpSending=false;});
    };
    chatVS.reqChatPkSrver = function () {
      if (BattleMgr.inBattle) return;
      this.roleUniqueId = RoleBaseInfo.roleID;
      this.newAccount = RoleBaseInfo.userAccount;
      if(!messages.dict.has('NotifyLinkID'))WebSocketModel.init();
      if(!socketFactory.socketNetMap.chat)socketFactory.init();
      WebSocketModel.curSocket='chat';socketFactory.socketMgr=req('ChatSocketSingle').ChatSocketSingle;
      const endpoint=pageEndpoint();Net.serverUrl=endpoint.url;Net.serverPort=endpoint.port;
      if(Net.isInit)return NetMgr.http.sendRequest('User.jionChatPkServer',{});
      S.openingCrossMatch=true;
      return Net.init(Net.serverUrl,Net.serverPort,success=>{if(success)NetMgr.http.sendRequest('User.jionChatPkServer',{});else S.openingCrossMatch=false;});
    };


}
