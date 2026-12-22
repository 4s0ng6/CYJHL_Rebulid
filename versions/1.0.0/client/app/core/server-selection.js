// Adapt the original server-selection scene without changing its bundle bytes.
export function installServerSelection({state,req,host,port,enter}) {
  const model=req('ServerListModel').sListModel;
  const login=req('LoginModel').loginModel;
  const view=req('SvrSelectView').SvrSelectView.prototype;
  const messages=req('MessageCenter').MessageCenter,H=req('HttpConst').HttpConst;
  messages.on(H.REQ_SERVER_LIST,(_name,data)=>{
    state.realmMetadata=data?.localRealmInfo||{};
    // Native model and view listeners may precede or follow this listener.
    // Keep both orders correct without changing the native seven-column row.
    for(const [id,row]of state.servers||[])row.shortName=state.realmMetadata[id]?.shortName||id+'服';
  },state);
  // The retained SDK's selection analytics has no role session or local sink.
  req('TalkDataModel').talkDataModel.postData=()=>Promise.resolve();
  const setServer=view.setServer,requestList=model.reqSvList,autoSelect=model.autoSelect;
  let entering=false;
  model.reqSvList=function(){
    // Keep User.GetServerList and the native encrypted selectHttp decoder.
    // Only the selected endpoint changes; names and native status rows stay intact.
    req('NetMgr').NetMgr.selectHttp.setUrlAndPort({index:0,svrList:[host]},port,0);
    return requestList.call(this);
  };
  model.autoSelect=function(){
    const rows=this.list||[];
    state.servers=new Map(rows.map(row=>[Number(row[0]),{id:Number(row[0]),name:row[5],shortName:state.realmMetadata?.[row[0]]?.shortName||row[0]+'服',nativeStatus:Number(row[4]),enabled:Number(row[4])!==5}]));
    this.svrCfg=Object.fromEntries(rows.map(row=>[row[0],[row[1]]]));
    let remembered;
    try{remembered=Number(localStorage.getItem('maplebz.serverID'));}catch{}
    const preferred=rows.find(row=>Number(row[0])===remembered),native=rows.length?autoSelect.call(this):null;
    return preferred&&Number(preferred[4])!==5?preferred:native&&Number(native[4])!==5?native:rows.find(row=>Number(row[4])!==5)||rows[0];
  };
  model.reqLogSvSelection=function(){};
  view.setServer=function(row){
    if(entering||!row)return;
    state.serverID=Number(row[0]);
    const result=setServer.call(this,row),server=state.servers?.get(state.serverID);
    if(server){req('RoleBaseInfo').RoleBaseInfo.serverName=server.name;req('RoleOtherInfo').RoleOtherInfo.serverName=server.name;}
    return result;
  };
  // The native scene calls login only after its explicit Enter button.
  login.login=async function(){
    if(entering)return;
    const server=state.servers?.get(state.serverID);
    if(!server?.enabled){req('Alert').default.show('该服务器维护中，请选择其他服务器');return;}
    entering=true;
    const generation=state.sessionGeneration;
    try {
      await enter(server.id);
      if(generation!==state.sessionGeneration||state.contentBlocked)return;
      try{localStorage.setItem('maplebz.serverID',String(server.id));}
      catch(error){console.warn('选服偏好未保存',error);}
    } catch(error){if(generation===state.sessionGeneration&&!state.contentBlocked)req('Alert').default.show(error.message||'进入失败，请重试');}
    finally {entering=false;}
  };
  view.showUpdateApk=function(){};
  return function showSelection(){
    state.ready=false;
    req('UIMgr').uiMgr.hideNetworkUI();
    req('PopUpMgr').PopUpMgr.cleanupAll(true);
    login.isLoginEnter=1;
    cc.director.loadScene('scenes/svrselect');
  };
}
