import {installReplayLifecycle} from './replay-lifecycle.js';
// The native clients share a class but use different identities and hosts:
// chatPkHttp / type 0 is cross-realm, chatFightHttp / type 1 is local.
export function installSubtitleTransport({req,S,fetcher=(...args)=>fetch(...args)}) {
 const net=req('NetMgr').NetMgr,http=req('ChatPkHttp').ChatPkHttp.prototype;
 const messages=req('MessageCenter').MessageCenter,ui=req('UIMgr').uiMgr;
 const replay=installReplayLifecycle({req,S});
 const scopeOf=client=>client===net.chatPkHttp?'cross':client===net.chatFightHttp?'local':client===net.wulinHttp?'tournament':Number(client.httptype)===0?'cross':Number(client.httptype)===1?'local':'tournament';
 const endpoint=client=>scopeOf(client)==='tournament'?'/online/tournament':'/online/subtitle';
 const sequences=new Map(),masks=new Map();
 const channel=action=>action==='see'?'detail':['new','hot'].includes(action)?'videos':['see_high_rank','see_low_rank','see_world_rank'].includes(action)?'ranks':action==='see_world_offline_match_battle_record'?'offline':null;
 http.initSetServerUrl=function(_url,type){this.httptype=type;this._serverUrl=location.origin+endpoint(this);};
 http.getServerUrl=function(){return location.origin+endpoint(this);};
 http.nextHttpUrl=()=>Promise.resolve();
 http.sendRequest=async function(action,params={},failure=null,mask=true){
  const generation=S.sessionGeneration,identity=[S.serverID,S.roleID,S.sessionID],key=channel(action),sequence=key?(sequences.get(key)||0)+1:0;
  if(key)sequences.set(key,sequence);
  const current=()=>generation===S.sessionGeneration&&identity.every((value,index)=>value===[S.serverID,S.roleID,S.sessionID][index])&&!S.contentBlocked&&!S.logoutPending;
  const selected=()=>current()&&(!key||sequences.get(key)===sequence);
  if(!current())return;
  if(mask){const count=masks.get(generation)||0;masks.set(generation,count+1);if(!count)ui.showNetworkUI();}
  let data,error;
  try{
   const response=await fetcher(endpoint(this),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,params,scope:scopeOf(this)})});
   if(!response.ok)throw Error('无法读取对战资料');
   data=await response.json();
  }catch(cause){error=cause;}
  finally{
   // Release the request mask before native detail dispatch starts its own
   // resource loader. An old account must never hide a new account's mask.
   if(mask){const count=Math.max(0,(masks.get(generation)||1)-1);if(count)masks.set(generation,count);else{masks.delete(generation);if(current())ui.hideNetworkUI();}}
  }
  if(!selected())return;
  if(error){
   if(['SESSION_CHANGED','CONTENT_COMPATIBILITY'].includes(error.code))return;
   failure?.();
   if(mask)S.connectionProblem(()=>selected()?this.sendRequest(action,params,failure,mask):undefined);
   return;
  }
  if(!data||typeof data.proto!=='string'||data.eRet===0||data.proto==='subtitle_error'){
   req('Alert').default.show(data?.message||'无法读取这份对战资料');return data;
  }
  if(action==='see')replay.bind(data,selected);
  messages.dispatch(data.proto,data);
  return data;
 };
 // Historical records without a frozen settlement cannot truthfully claim a
 // zero change. Keep the native date, result, target and replay click handler.
 const renderer=req('OfflineRecRender').OfflineRecRender.prototype,setData=renderer.setData;
 renderer.setData=function(data){
  const result=setData.apply(this,arguments);
  if(data?.score_known===false)this.desText.string+=' '+req('LangMgr').getText(4506)+'变化未记录';
  if(data?.tournament_point_known===false)this.desText.string+=' '+req('LangMgr').getText(5064)+'变化未记录';
  return result;
 };
 return {replay};
}
