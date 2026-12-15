// Shared names travel in the retained ChatMessageItem.SenderName field.
// ChatMessageRes has no sender field: the native model constructs its own
// message from RoleBaseInfo, so decorate that dispatch without changing identity.
export function installRealmLabels({req,S}) {
  if(S.realmLabelsInstalled)return;S.realmLabelsInstalled=true;
  const messages=req('MessageCenter').MessageCenter,H=req('HttpConst').HttpConst;
  const dispatch=messages.dispatch,net=req('Net').Net,send=net.sendMsg,neglect=net.isCanNeglectProlo;
  let selfName=null;
  let pending=[];
  function shared(channel){
    if(channel>=2000||channel===1&&S.chatScope==='cross')return true;
    if(channel!==1000||!req('CopyTeamModel').CopyTeamModel.teamBrief?.TeamId)return false;
    const scene=req('GSceneMgr').GSceneMgr.getCurSceneID(),config=req('CFMgr');
    return config.getItem(scene,'map')?.type1===2&&!Object.values(config.getTable('copyconstant')||{}).some(row=>Number(row.id)===Number(scene));
  }
  function current(row){return row.socket===net.socket&&row.roleID===Number(S.roleID)&&row.generation===S.sessionGeneration;}
  net.sendMsg=function(name,data,...args){
    pending=pending.filter(current);
    let row;
    if(name===H.CTS_CHATMESG&&this.isInit&&this.socket?.readyState===1){
      const channel=Number(data.toRoleId)>0?2:Number(req('WorldChatModel').WorldChatModel.curChatType)||1;
      const base=req('RoleBaseInfo').RoleBaseInfo,server=S.servers?.get(S.serverID);
      row={socket:this.socket,roleID:Number(S.roleID),generation:S.sessionGeneration,channel,content:String(data.content||'').trim(),
        name:shared(channel)?(server?.shortName||S.serverID+'服')+'_'+base.userName:null};
      pending.push(row);if(pending.length>128)pending.shift();
    }
    try{return send.call(this,name,data,...args);}catch(error){if(row)pending=pending.filter(item=>item!==row);throw error;}
  };
  // Native Net normally swallows failed chat acknowledgements before dispatch.
  // Consume their pending context too, then retain the same native error path.
  net.isCanNeglectProlo=function(name){return name===H.STC_CHAT_SEND_RES?false:neglect.apply(this,arguments);};
  messages.dispatch=function(name,data,...args){
    const previous=selfName;
    if(name===H.STC_CHAT_SEND_RES){
      pending=pending.filter(current);
      const index=pending.findIndex(row=>row.channel===Number(data?.chatChannel)&&(data.ret!==0||data.content===undefined||row.content===String(data.content)));
      const row=index>=0?pending.splice(index,1)[0]:null;
      if(data?.ret!==0)return net.errorFunction(data?.ret);
      selfName=row?.name||null;
    }else if(selfName&&data&&Number(data.SenderId)===Number(S.roleID)&&data.SenderName===req('RoleBaseInfo').RoleBaseInfo.userName){
      data={...data,SenderName:selfName};
    }
    try{return dispatch.call(this,name,data,...args);}finally{selfName=previous;}
  };
  // 2.4.0 private-chat saves may still contain the former marker. Strip only
  // that reserved value; ordinary native achievement IDs remain untouched.
  const oldMarker='@maplebz-realm:';
  const clean=data=>typeof data?.TextProperty==='string'&&data.TextProperty.startsWith(oldMarker)?{...data,TextProperty:''}:data;
  for(const [name,method]of [['ChatRenderUI','setDatas'],['ChatOneSelfRender','setDatas'],['DOtherRender','setDatas']]){
    const mod=req(name),proto=(mod[name]||mod.default).prototype,original=proto[method];
    proto[method]=function(data,...args){return original.call(this,clean(data),...args);};
  }
  const packet=req('ChatPacketItem').ChatPacketItem.prototype,onLoad=packet.onLoad;
  packet.onLoad=function(){this.data=clean(this.data);return onLoad.apply(this,arguments);};
  // Native chat chooses left/right prefabs by display name. Shared names have
  // a realm prefix (and names can collide), so use the authenticated role ID.
  // Keep message bytes and global role identity intact; system/double messages
  // still use the original renderer, parsers, history ordering and scroll rules.
  const sender=req('ChatSenderUI').ChatSenderUI.prototype,insert=sender.insertPushItem;
  sender.insertPushItem=function(data,scroll=true,history=false){
    if(!Object.hasOwn(data,'SendContext')||this.judgeRegState(data.SendContext)||this.judgeRegStateOne(data.SendContext))
      return insert.apply(this,arguments);
    const redPacket=this.judgeRedPacketReg(data.SendContext);
    if(!redPacket&&this.judgeRegDouble(data.SendContext))return insert.apply(this,arguments);
    const base=req('RoleBaseInfo').RoleBaseInfo,roleID=Number(base.roleID);
    const own=roleID>0&&Number(data.SenderId)===roleID;
    const nearBottom=this.scrollView.getMaxScrollOffset().y-this.scrollView.getScrollOffset().y<50;
    let node=null,ownText=false;
    if(redPacket){
      if(!(history&&this.isScrollLoad&&this.isHaveMyId(data.SendContext))){
        node=cc.instantiate(own?this.ChatMyPacket:this.ChatOtherPacket);
        node.addComponent('ChatPacketItem').setData(data);this.chatScrowView.addChild(node);
      }
    }else if(own||!Object.hasOwn(base.forbbidentMap,data.SenderName)){
      node=cc.instantiate(own?this.chatOneselfNode:this.chatOtherNode);
      this.chatScrowView.addChild(node);
      node.addComponent(own?'ChatOneSelfRender':'ChatRenderUI').setDatas(data);
      ownText=own;
    }
    if(history&&node)node.zIndex=-1000+this.idx;
    Promise.resolve().then(()=>req('RedPacketModel')).then(({RedPacketModel})=>{
      if(ownText&&RedPacketModel.thankStr===data.SendContext)RedPacketModel.thankStr='';
      else if(scroll&&(ownText||nearBottom))this.autoScroll();
    });
  };
  const playerName=value=>{const text=String(value),separator=text.indexOf('_');return separator<0?text:text.slice(separator+1);};
  function hasRealmPrefix(text,data){
    const separator=text.indexOf('_');if(separator<0)return false;
    const prefix=text.slice(0,separator),serverID=Number(data.serverID??data.serverId);
    if(data.serverShortName)return prefix===data.serverShortName;
    if(serverID>0)return prefix===(S.servers?.get(serverID)?.shortName||serverID+'服');
    return [...(S.servers?.values()||[])].some(row=>prefix===(row.shortName||row.id+'服'));
  }
  // The local scene avatar is built from the unprefixed account identity;
  // project a display-only copy when it is in a shared dungeon scene.
  const title=req('PlayerTitle').PlayerTitle.prototype,showTitle=title.showRoleBaseUI;
  title.showRoleBaseUI=function(data){
    if(data&&Number(S.roleID)>0&&Number(data.roleID)===Number(S.roleID)){
      const server=S.servers?.get(S.serverID);
      const name=req('RoleBaseInfo').RoleBaseInfo.userName;
      data={...data,userName:shared(1000)?(server?.shortName||S.serverID+'服')+'_'+name:name};
    }
    return showTitle.call(this,data);
  };
  // The retained match animation writes split('_')[1], then synchronously
  // calls showEnemyDes. Correct only that label at the same rendering handoff.
  const ready=req('ReadyPkUI').ReadyPkUI.prototype,showEnemy=ready.showEnemyDes;
  ready.showEnemyDes=function(face,data){
    if(typeof data?.roleName==='string'){
      const offline=data.Offline?'('+req('LangMgr').getText(401)+')':'';
      const prefixed=hasRealmPrefix(data.roleName,data);
      this.roleName.string=req('RoleOtherInfo').RoleOtherInfo.changeInputWordStr((prefixed?playerName(data.roleName):data.roleName)+offline);
      if(!prefixed)this.serverName.string='';
    }
    return showEnemy.apply(this,arguments);
  };
  const team=req('CopyTeamModel').CopyTeamModel,getMemberName=team.getMemberName;
  team.getMemberName=function(id){
    if(typeof id==='string'&&!Object.hasOwn(this.teamMembersMap,id)){
      const [owner,partner]=id.split('#'),member=this.teamMembersMap[owner];
      if(partner&&member){const friend=req('CFMgr').getItem(partner,'Friend');if(friend){
        // Shared TeamInfo always supplies roleLabel, including same-realm teams.
        const name=req('RoleOtherInfo').RoleOtherInfo.changeInputWordStr(member.RoleName);
        return req('LangMgr').getText(friend.name)+' ('+name+')';
      }}
    }
    return getMemberName.apply(this,arguments);
  };
}
