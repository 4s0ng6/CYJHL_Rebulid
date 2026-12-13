export function installCrossMatch({req}) {
  const ready=req('ReadyPkUI').ReadyPkUI.prototype, chat=req('ChatVSFightModel').ChatVSFightModel;
  const net=req('Net').Net, messages=req('MessageCenter').MessageCenter;
  const h=req('HttpConst').HttpConst;
  let panel=null,lastAttempt=0;
  const attemptOf=target=>{
    try{return JSON.parse(target?.lookFace).localMatchAttempt;}catch{return undefined;}
  };

  const http=req('NetMgr').NetMgr.http,request=http.sendRequest;
  http.sendRequest=function(method,data,...rest){
    if(method===h.CANCEL_CHAT_PK)data={...data,localMatchAttempt:lastAttempt};
    return request.call(this,method,data,...rest);
  };
  ready.startMatchFight=function(){
    panel=this;
    this.matchNpc=0;
    this.flagstate=true;
    // The native match request already carries a timestamp. Echo it per viewer
    // in the match result so a canceled search cannot paint its replacement.
    lastAttempt=Math.max(Date.now(),lastAttempt+1);
    chat.signData.timeStamp=lastAttempt;
    chat.reqStartCheckRole();
  };
  ready.cancelMatchFight=function(){
    if(panel!==this)return;
    panel=null;
    this.localShowOpponent=null;
    this.flagstate=false;
    chat.startPkFight=false;
    // The ordered socket cancellation cannot arrive after a subsequent join on this socket.
    net.sendMsg(h.CTS_CHATPK_MATCH_CANCEL_REQ,{roleUniqueId:chat.roleUniqueId});
  };
  const destroy=ready.onDestroy;
  ready.onDestroy=function(){
    if(panel===this)this.cancelMatchFight();
    return destroy.apply(this,arguments);
  };
  ready.showPkRoleUI=function(_,target){
    if(panel!==this||!this.pkState)return;
    if(attemptOf(target)!==lastAttempt)return;
    const face=JSON.parse(target.lookFace),cut=target.roleName.indexOf('_'),attempt=lastAttempt;
    this.pkState=false;
    this.startBtn.active=false;
    this.timeTxt.node.active=false;
    const dress=this.roleCoat_0.getComponent('CheckOtherDressUI')||this.roleCoat_0.addComponent('CheckOtherDressUI');
    let pending=0,collecting=true,started=false;
    const originals=[];
    this.roleCoat_0.active=false;
    const skeleton=this.actionNode.getComponent(sp.Skeleton);
    const show=()=>{
      if(this.localShowOpponent!==show)return;
      this.localShowOpponent=null;
      this.unschedule(start);
      this.unschedule(show);
      if(panel!==this||attempt!==lastAttempt)return;
      this.serverName.string=cut<0?'':'【'+target.roleName.slice(0,cut)+'】';
      this.roleName.string=cut<0?target.roleName:target.roleName.slice(cut+1);
      this.roleCoat_0.active=true;
      this.showEnemyDes(face,target);
    };
    const start=()=>{
      if(started||panel!==this||attempt!==lastAttempt||this.localShowOpponent!==show)return;
      started=true;
      this.unschedule(start);
      const track=skeleton.setAnimation(0,'atk02',false);
      // Cached Spine has no track entry; keep the whole preview bounded.
      this.scheduleOnce(show,2);
      if(track)skeleton.setTrackCompleteListener(track,show);
    };
    const startWhenReady=()=>{if(!collecting&&!pending)start();};
    this.localShowOpponent=show;
    // The native dress component starts asynchronous sprite and atlas loads.
    // Observe its own callbacks without changing shared resource loaders.
    for(const method of ['setSpriteFrame','setSpriteFrameName']){
      const original=dress[method];if(typeof original!=='function')continue;
      originals.push([method,original]);
      dress[method]=function(node,path,value,callback,...rest){
        if(!node)return original.call(this,node,path,value,callback,...rest);
        pending++;let done=false;
        return original.call(this,node,path,value,(...args)=>{
          try{if(callback)callback(...args);}finally{if(!done){done=true;pending--;startWhenReady();}}
        },...rest);
      };
    }
    try{dress.setDressData(face);}finally{for(const [method,original]of originals)dress[method]=original;collecting=false;}
    // Begin promptly when assets finish, or proceed with the available parts.
    this.scheduleOnce(start,1.25);
    startWhenReady();
  };
  messages.on(h.STC_CHATPK_MATCHRES,(_,data)=>{
    if(!panel||!data.ret||attemptOf(data.target)!==lastAttempt)return;
    const ui=panel;
    ui.localShowOpponent=null;
    panel=null;
    ui.closeCallBack();
    chat.startPkFight=false;
  },ready);
}
