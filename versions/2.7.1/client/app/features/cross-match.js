export function installCrossMatch({req}) {
  const ready=req('ReadyPkUI').ReadyPkUI.prototype, chat=req('ChatVSFightModel').ChatVSFightModel;
  const net=req('Net').Net, messages=req('MessageCenter').MessageCenter;
  const h=req('HttpConst').HttpConst;
  let panel=null,lastAttempt=0;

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
    const face=JSON.parse(target.lookFace),cut=target.roleName.indexOf('_');
    if(face.localMatchAttempt!==lastAttempt)return;
    this.pkState=false;
    this.startBtn.active=false;
    this.timeTxt.node.active=false;
    const dress=this.roleCoat_0.getComponent('CheckOtherDressUI')||this.roleCoat_0.addComponent('CheckOtherDressUI');
    dress.setDressData(face);
    this.roleCoat_0.active=false;
    const track=this.actionNode.getComponent(sp.Skeleton).setAnimation(0,'atk02',false);
    // Original atk02 runs 1.1667s, then ReadyPkUI reveals the opponent after 1s.
    // Component scheduling also stops with the panel on disconnection or scene changes.
    const show=()=>{
      this.localShowOpponent=null;
      if(panel!==this)return;
      this.serverName.string=cut<0?'':'【'+target.roleName.slice(0,cut)+'】';
      this.roleName.string=cut<0?target.roleName:target.roleName.slice(cut+1);
      this.roleCoat_0.active=true;
      this.showEnemyDes(face,target);
    };
    this.localShowOpponent=show;
    this.scheduleOnce(show,(track?.animationEnd||1.1667)+1);
  };
  messages.on(h.STC_CHATPK_MATCHRES,(_,data)=>{
    if(!panel||!data.ret||!data.target?.lookFace||JSON.parse(data.target.lookFace).localMatchAttempt!==lastAttempt)return;
    const ui=panel;
    if(ui.localShowOpponent)ui.unschedule(ui.localShowOpponent);
    ui.localShowOpponent=null;
    panel=null;
    ui.closeCallBack();
    chat.startPkFight=false;
  },ready);
}
