import {applyBattleVitals} from './battle-vitals.js';

// Keep native item effects and UI, but bind their mutable batch/identity context
// to each HTTP request. Ordinary and continuous uses can overlap.
export function installItemUse({req,S}) {
  if(S.itemUseInstalled)return;
  S.itemUseInstalled=true;
  const model=req('InventoryModel').InventoryModel,messages=req('MessageCenter').MessageCenter;
  const key=req('HttpConst').HttpConst.USE_ITEM,init=model.init,http=req('NetMgr').NetMgr.http;
  const events=req('EvName').EvName,pending=new Map(),prefix='item-use-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-';
  let serial=0,batching=false,sendingPage=null,responding=null,nativeReceive=null,pages=new WeakMap();
  let noteContext=null;
  let loadedRevision=Number.isSafeInteger(S.revision)?S.revision:-1;
  const completed=new Set();
  function requireReload(){
    const already=S.conflict;S.conflict=true;S.ready=false;
    if(!already)req('Alert').default.show('道具使用结果未确认，已暂停保存，请重新读档后核实。');
  }
  const noteRevisions=new Map(),absoluteNotes=new Set(['ivch','eco','eqch','gemch']);
  const canSync=(record,revision)=>record&&record.roleID===S.roleID&&record.generation===S.sessionGeneration&&
    S.ready&&!S.conflict&&!S.reloading&&Number.isSafeInteger(revision)&&revision>=(S.revision??0)&&
    !req('BattleMgr').BattleMgr.inBattle;
  const dispatch=messages.dispatch;
  messages.dispatch=function(name,data,...rest){
    if(name==='localItemUseStart'){
      const record=pending.get(data?.requestID);
      noteContext={record,allowed:!!record&&Number.isSafeInteger(data?.revision),revision:data?.revision};
      // A full load may have covered an old in-flight operation. If it did not,
      // suppressing that reply must also prevent saving the older local bag.
      if(!noteContext.allowed&&Number.isSafeInteger(data?.revision)&&data.revision>loadedRevision&&!completed.has(data.requestID))requireReload();
      return;
    }
    if(name==='localItemUseEnd'){noteContext=null;return;}
    if(typeof name==='string'&&name.startsWith('User.'))noteContext=null;
    if(noteContext){
      if(!noteContext.allowed)return;
      // Native attrch is dispatched before the item reply. A late heal must
      // not overwrite a more recent battle, even for this same item ID.
      if(name==='attrch'&&data&&!canSync(noteContext.record,noteContext.revision)){
        const {curhp,hplmt,curmp,...others}=data;
        if(!Object.keys(others).length)return;
        data=others;
      }
      // Notifications contain only changed fields. A whole-response high-water
      // mark would discard unrelated rewards from an earlier valid response.
      if(absoluteNotes.has(name)&&data&&typeof data==='object'&&!Array.isArray(data)){
        const filtered={};
        for(const [field,value]of Object.entries(data)){
          const key=name+':'+field;
          if(noteContext.revision>=(noteRevisions.get(key)??-1)){filtered[field]=value;noteRevisions.set(key,noteContext.revision);}
        }
        data=filtered;
      }
    }
    if(name===key&&data?.localUnsupported&&data.hp!==undefined&&!canSync(pending.get(data.localRPCID),data.localRevision))
      data={...data,localUnsupported:false};
    return dispatch.call(this,name,data,...rest);
  };
  const active=record=>record?.page&&pages.get(record.page)===record.token;
  function inResponse(record,run){const prior=responding;responding=record;try{return run();}finally{responding=prior;}}
  function finish(record){if(active(record))inResponse(record,()=>messages.dispatch(events.FINISH_BOX_REWARD_EVENT));}
  function forget(id){const record=pending.get(id);if(record){pending.delete(id);clearTimeout(record.timer);}return record;}
  function removeQueued(id){if(Array.isArray(http._cache))for(let i=http._cache.length-1;i>=0;i--)if(http._cache[i]?.[1]?.localRPCID===id)http._cache.splice(i,1);}
  function receive(event,data){
    const record=data?.localRPCID?forget(data.localRPCID):null;
    // Unknown tagged replies are late/duplicate. Other feature owners still
    // receive their own protocol event; absolute inventory notes precede it.
    if(data?.localRPCID&&!record)return;
    if(record){completed.add(data.localRPCID);if(completed.size>1024)completed.delete(completed.values().next().value);}
    const previousBatch=model.batchUse,previousID=model.curItemId;
    model.batchUse=!!active(record);model.curItemId=record?.itemID??data?.itemID??previousID;
    try{return inResponse(record,()=>{
      // Set the wound limit before HP and refresh both native caches. In
      // particular a refusal at full health carries no changed attributes.
      if(record&&Number(record.itemID)===data.itemID&&data.hp!==undefined&&
          (data.eRet===1||data.eRet===0&&data.localUnsupported)&&canSync(record,data.localRevision))
        applyBattleVitals(req,data);
      if (data?.eRet === 1 && Number.isSafeInteger(data.bloodEndTime)) {
        // The native handler queues this setter after its panel notifications.
        // An active use only extends the clock, including out-of-order replies.
        const info = req('RoleOtherInfo').RoleOtherInfo;
        info.setBloodEndTime(Math.max(info.supplyPackageTime || 0, data.bloodEndTime));
        data = {...data};
        delete data.bloodEndTime;
      }
      const result=nativeReceive.call(model,event,data);
      // Native eRet=4 finishes a batch; other failures otherwise leave isOver
      // set forever. End this window without resending an uncertain operation.
      if(active(record)&&data?.eRet!==1&&data?.eRet!==4)finish(record);
      return result;
    });}finally{model.batchUse=previousBatch;model.curItemId=previousID;}
  }
  function unique(){
    for(const [callback,owner]of [...(messages.dict.get(key)||[])])if(owner===model){
      if(callback===receive)continue;
      if(!nativeReceive)nativeReceive=callback;
      messages.off(key,callback,owner);
    }
    if(nativeReceive)messages.on(key,receive,model);
  }
  model.init=function(){const result=init.apply(this,arguments);unique();return result;};
  unique();
  const batch=model.reqBatchUseItem;
  model.reqBatchUseItem=function(){const prior=batching;batching=true;try{return batch.apply(this,arguments);}finally{batching=prior;}};
  for(const name of ['sendRequest','sendReqWithMask']){
    const send=http[name];
    http[name]=function(method,data,...rest){
      if(method!==key)return send.call(this,method,data,...rest);
      // sendReqWithMask delegates to sendRequest in the native transport.
      if(data?.localRPCID&&pending.has(data.localRPCID))return send.call(this,method,data,...rest);
      const id=data?.localRPCID||prefix+(++serial).toString(36),page=batching?sendingPage:null;
      const record={itemID:data?.itemID,itemNum:data?.itemNum,roleID:S.roleID,generation:S.sessionGeneration,page,token:page?pages.get(page):null};
      const failure=rest[0];
      function failed(...args){
        if(forget(id)){
          removeQueued(id);
          requireReload();finish(record);
        }
        return failure?.apply(this,args);
      }
      rest[0]=failed;pending.set(id,record);
      record.timer=setTimeout(failed,15000);record.timer?.unref?.();
      try{
        const result=send.call(this,method,{...data,localRPCID:id},...rest);
        if(pending.has(id)&&Array.isArray(http._cache)&&http._curCacheData?.[2]!==failed&&!http._cache.some(packet=>packet[2]===failed))failed();
        return result;
      }catch(error){failed();throw error;}
    };
  }
  for(const name of ['MultipUseItemUI','LanghuanMultipUseItemUI']){
  const prototype=req(name)[name].prototype;
  const start=prototype.start,update=prototype.update,remove=prototype.removeEventListeners,end=prototype.showEndReward,getCount=prototype.getCurItemNum,close=prototype.onCloseUseItem;
  prototype.start=function(){pages.set(this,{remaining:new Map()});return start.apply(this,arguments);};
  // The native progress counter subtracts the global bag balance. Count only
  // this window's successful uses, including when two windows use one item.
  prototype.getCurItemNum=function(){
    const token=pages.get(this),id=(this.itemData||this.data).ID;
    if(!token)return getCount.apply(this,arguments);
    if(!token.remaining.has(id))token.remaining.set(id,getCount.apply(this,arguments));
    return token.remaining.get(id);
  };
  prototype.update=function(){const prior=sendingPage;sendingPage=this;try{return update.apply(this,arguments);}finally{sendingPage=prior;}};
  for(const name of ['saveRewardCallBack','finishRewardCallBack']){
    const callback=prototype[name];
    prototype[name]=function(){
      if(responding?.page!==this||!active(responding))return;
      if(name==='saveRewardCallBack'){
        const balances=responding.token.remaining,id=responding.itemID;
        balances.set(id,balances.get(id)-responding.itemNum);
      }
      const result=callback.apply(this,arguments);
      // The tower UI may switch item type at this boundary before consulting
      // isStop. A cancellation must not schedule the next type's first use.
      if(this.isStop&&active(responding))this.showEndReward();
      return result;
    };
  }
  prototype.showEndReward=function(){pages.delete(this);return end.apply(this,arguments);};
  prototype.removeEventListeners=function(){pages.delete(this);return remove.apply(this,arguments);};
  prototype.onCloseUseItem=function(){const result=close.apply(this,arguments);if(!this.isOver&&pages.has(this))this.showEndReward();return result;};
  }
  function reset(){for(const id of pending.keys()){removeQueued(id);forget(id);}pages=new WeakMap();noteRevisions.clear();noteContext=null;completed.clear();model.batchUse=false;}
  const login=req('LoginModel').loginModel,load=login.loadGame,destroy=model.destroy;
  login.loadGame=function(data){reset();loadedRevision=data?.localRevision??data?.revision??-1;return load.apply(this,arguments);};
  model.destroy=function(){reset();return destroy.apply(this,arguments);};
}
