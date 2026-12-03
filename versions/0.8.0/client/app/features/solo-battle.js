// Keep the native Cocos battle UI/engine; supply its paired server snapshot,
// seed and ordered medicine receipts through the original protocol methods.
export function installSoloBattle({req,rpc,S}) {
  const proto=req('Local1v1Mgr').Local1v1Mgr.prototype;
  const prepare=proto.prepareForBattle,generate=proto.generateNpcData,init=proto.initBattleSystem;
  const listen=proto.listen4Action,use=proto.reqUseItem,end=proto.endBattle;
  const start=proto.startBattle,complete=proto.doComplete;
  proto.startBattle=function(npcID,isRmd=false){
    if(npcID===90004000)return start.apply(this,arguments);
    this.isRmd=isRmd;
    return rpc('ReqSelfBattleInfo',{npcID,isRmd}).catch(error=>{
      const done=this.fightEndCb;this.fightEndCb=null;this.dispose();
      done?.({win:false,esc:true});req('Alert').default.show(error.message);
    });
  };
  proto.prepareForBattle=function(data){
    this.localSolo=data.localBattleID?{id:data.localBattleID,seed:data.seed,npcID:data.npcID,npc:data.localBattleNpcData}:null;
    this.localDummySeed=data.localDummy?data.seed:undefined;
    this.actionArr=[];
    return prepare.call(this,data);
  };
  proto.generateNpcData=function(...args){
    return this.localSolo?JSON.parse(JSON.stringify(this.localSolo.npc)):generate.apply(this,args);
  };
  proto.initBattleSystem=function(a,b,seed){return init.call(this,a,b,this.localSolo?.seed??this.localDummySeed??seed);};
  proto.listen4Action=async function(action){
    if(!this.localSolo)return listen.call(this,action);
    if(this.localSoloPending)return;
    this.localSoloPending=true;this.localSoloAction=action;
    try{return await listen.call(this,action);}
    catch(error){req('Alert').default.show(error.message);}
    finally{this.localSoloPending=false;this.localSoloAction=null;}
  };
  proto.reqUseItem=function(itemID,effect){
    if(!this.localSolo)return use.call(this,itemID,effect);
    const model=req('InventoryModel').InventoryModel;
    model.batchUse=false;model.curItemId=itemID;
    return rpc('useItem',{itemID,itemNum:1,localBattleID:this.localSolo.id,
      localBattleActions:[...this.actionArr,this.localSoloAction]}).then(response=>{S.pendingSoloBattle=false;return response;},error=>{
        // A lost success response may already have paid for this action. Keep
        // saves paused until an identical retry or authoritative reload.
        S.pendingSoloBattle=true;throw error;
      });
  };
  proto.doComplete=function(...args){
    // Native doComplete disposes the battle before loading its result panel.
    // Keep autosave suspended across that asynchronous settlement interval.
    if(this.localSolo)S.pendingSoloBattle=true;
    return complete.apply(this,args);
  };
  proto.endBattle=function(data,node){
    if(!this.localSolo)return end.call(this,data,node);
    if(node)node.addComponent(req('NormalRewards').NormalRewards);
    const battle=this.localSolo;
    return rpc('CheckBattleResult',{npcID:battle.npcID,seed:battle.seed,localBattleID:battle.id,
      actionArr:this.actionArr}).then(response=>{
      const value=response.localBattleResult,entity=req('UserModel').UserModel.entity;
      if(value&&entity){entity.hp.remaining=value.hp;entity.hp.limit=value.hplimit;entity.mp.remaining=value.mp;}
      S.pendingSoloBattle=false;
      return response;
    }).catch(error=>{S.conflict=true;S.pendingSoloBattle=false;req('Alert').default.show(error.message+'，请重新读档确认结算状态');});
  };
}
