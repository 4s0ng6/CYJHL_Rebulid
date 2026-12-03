// The original CrossChat uses WorldChannel on a different socket. Keep its
// UI and protobuf, while selecting the shared chat scope on our own service.
export function installCrossChat({req,S,rpc}) {
  if(S.crossChatInstalled)return;S.crossChatInstalled=true;
  const model=req('CrossServiceModel').CrossServiceModel,messages=req('MessageCenter').MessageCenter,H=req('HttpConst').HttpConst;
  const factory=req('WebSocketFactory').WebSocketFactory,sockets=req('WebSocketModel').WebSocketModel,Net=req('Net').Net;
  const connected=factory.successConnect;
  factory.successConnect=function(inTeam){
    // LoginRes legitimately carries an existing teamId. The original factory
    // interprets it as "resume the team scene" and skips the chat manager,
    // leaving an open socket with no chat UI. Chat owns its own handshake.
    return connected.call(this,['chat','CrossChat'].includes(sockets.curSocket)?false:inTeam);
  };
  const http=req('NetMgr').NetMgr.http,send=http.sendRequest;
  http.sendRequest=function(method,params,...args){
    if(method===H.FINS_FRIENDID&&S.chatScope==='cross')params={...params,localChatScope:'cross'};
    return send.call(this,method,params,...args);
  };
  let generation=0;
  function removeMigrationListener(){
    for(const [callback,owner]of [...(messages.dict.get(H.CHANGE_WORLD_SERVER)||[])])
      if(owner===model)messages.off(H.CHANGE_WORLD_SERVER,callback,owner);
  }
  const init=model.init;model.init=function(){const result=init.apply(this,arguments);removeMigrationListener();return result;};
  removeMigrationListener();
  function local(){generation++;S.chatScope='local';model.oldUID=req('RoleBaseInfo').RoleBaseInfo.roleID;}
  const restore=model.restoreLocalServer;
  model.restoreLocalServer=function(){if(S.chatScope==='cross'){local();return;}return model.oldData?restore.apply(this,arguments):undefined;};
  model.reqChangeWorldServer=function(){
    const request=++generation;
    return rpc('changeWorldServer').then(data=>{
      if(request!==generation||data.localChatScope!=='cross')return;
      model.oldUID=req('RoleBaseInfo').RoleBaseInfo.roleID;
      model.oldAccount=req('RoleBaseInfo').RoleBaseInfo.userAccount;
      S.online?.prepare();factory.closeSocket();Net.handCloseNetWork();
      S.chatScope='cross';model.isHaveChatMain=true;
      if(!factory.socketNetMap?.CrossChat)factory.init();
      const manager=req('CrossChatSingle').CrossChatSingle;manager.netState=0;
      sockets.curSocket='CrossChat';factory.socketMgr=manager;
      // Explicit reconnect: native connectWork otherwise skips a live local Net.
      // No custom close callback: retain native NET_WORK_CONNECT_EVENT retry.
      Net.init(Net.serverUrl,Net.serverPort);
    }).catch(error=>{if(request===generation)req('Alert').default.show(error.message);});
  };
  const open=sockets.openSocketNet;
  sockets.openSocketNet=function(name){
    if(name!=='CrossChat'){
      const wasCross=S.chatScope==='cross';local();
      if(wasCross){factory.closeSocket();Net.handCloseNetWork();}
    }
    return open.apply(this,arguments);
  };
  // These paired entries select a manager directly instead of openSocketNet.
  for(const [object,name]of [[req('ChatVSFightModel').ChatVSFightModel,'reqChatPkSrver'],[req('WuLinAssemblyMgr').WuLinAssemblyMgr,'onOpenWulinUI']]){
    const original=object[name];object[name]=function(){if(S.chatScope==='cross'){local();factory.closeSocket();Net.handCloseNetWork();}return original.apply(this,arguments);};
  }
  const ui=req('ChatSenderUI').ChatSenderUI.prototype,onLoad=ui.onLoad,single=ui.onSingleChange,back=ui.onClickLocal;
  ui.onClickLocal=function(){if(!factory.isCrossChat())local();return back.apply(this,arguments);};
  ui.onLoad=function(){const result=onLoad.apply(this,arguments);this.btnCross.active=true;this.btnLocal.active=true;return result;};
  ui.onSingleChange=function(){const result=single.apply(this,arguments);this.doubleChannel.active=false;this.doubleBtn.active=false;return result;};
  const change=ui.onChangeChannel;ui.onChangeChannel=function(event){if(Number(event.node.tag1)===1){req('Alert').default.show('跨服双修规则尚未核实，当前仅开放跨服聊天');return;}return change.apply(this,arguments);};
}
