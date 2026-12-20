export function installNetwork(state) {
  const nativeFetch=window.fetch.bind(window),fetches=new Set(),requests=new Map(),sockets=new Set();
  const contentError=()=>Object.assign(new Error(state.contentBlockMessage||'配套版本校验失败，请重新进入游戏'),{code:'CONTENT_COMPATIBILITY'});
  const identityHeaders=headers=>{
    if(state.contentContract?.contentID)headers.set('X-Maple-Content',state.contentContract.contentID);
    if(state.contentContract?.clientReleaseID)headers.set('X-Maple-Release',state.contentContract.clientReleaseID);
  };
  const updateRequired=()=>{
    const error=Object.assign(new Error('客户端内容已更新，正在重新检查更新…'),{code:'CONTENT_COMPATIBILITY'});
    void state.blockContent(error).finally(()=>{
      if(window.MapleBZHost?.checkForUpdate)window.MapleBZHost.checkForUpdate();
      else location.reload();
    });
    return error;
  };
  function address(value){return new URL(typeof value?.url==='string'?value.url:String(value),location.href);}
  function sameOrigin(value){try{return address(value).origin===location.origin;}catch{return false;}}
  function socketAddress(value){const url=address(value);if(url.protocol==='http:')url.protocol='ws:';if(url.protocol==='https:')url.protocol='wss:';return url;}
  function localSocket(url){const copy=new URL(url);copy.protocol=copy.protocol==='wss:'?'https:':copy.protocol==='ws:'?'http:':copy.protocol;return copy.origin===location.origin;}
  const sessionChanged=()=>Object.assign(new Error('登录身份已变化，旧请求已取消'),{code:'SESSION_CHANGED'});
  state.sessionGeneration ||= 0;
  state.checkHeartbeat=async function(){
    const {sessionID,sessionGeneration}=state;
    if(!sessionID||state.logoutPending||state.contentBlocked)return;
    const response=await window.fetch('/local/heartbeat',{method:'POST'});
    const result=await response.json();
    // A proxy error or a late reply from an earlier role cannot revoke this login.
    if(!response.ok||sessionID!==state.sessionID||sessionGeneration!==state.sessionGeneration||
       state.contentBlocked||state.logoutPending)return;
    if(result?.online===false)state.expireSession();
    if(result?.online===true)return result;
  };
  state.resetSessionNetwork=function(){
    state.sessionGeneration++;
    state.shengyuanHell=false;
    state.cancelContentRequests?.();
    for(const controller of fetches)controller.abort(sessionChanged());
    for(const [xhr,cleanup]of requests){try{xhr.abort();}finally{cleanup();}}
    for(const socket of sockets)try{socket.close(1000,'Account changed');}catch{}
    fetches.clear();requests.clear();sockets.clear();
  };

  // Bypass blocked wrappers only to revoke the captured session, never the
  // cleared state token. A timeout also bounds transports that ignore abort.
  state.discardContentSession=function({sessionID,roleID,accountSessionID,serverID=state.serverID||1}={}){
    if(!sessionID&&!accountSessionID)return Promise.resolve(false);
    const controller=new AbortController();let timer;
    const timeout=new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(false);},3000);});
    const request=Promise.resolve().then(()=>nativeFetch('/local/logout',{
      method:'POST',headers:{'Content-Type':'application/json','X-Local-Server':String(serverID)},signal:controller.signal,
      body:JSON.stringify({sessionID,roleID,serverID,...(accountSessionID?{accountSessionID}:{})}),
    })).then(response=>response.ok,()=>false);
    return Promise.race([request,timeout]).finally(()=>{clearTimeout(timer);controller.abort();});
  };
  state.blockContent=function(error){
    if(state.contentBlocked)return state.contentBlockPromise||Promise.resolve(false);
    const previous={sessionID:state.sessionID,roleID:state.roleID,accountSessionID:state.accountSessionID};
    state.contentBlocked=true;state.contentBlockMessage=error?.message||contentError().message;
    state.ready=false;state.conflict=true;state.contentContract=null;state.sessionID=null;state.accountSessionID=null;
    state.closeEndlessPage?.();
    // Block before abort callbacks: native retry handlers cannot start writes.
    try{state.cancelContentRequests?.();}catch(error){console.warn('取消旧协议队列失败',error);}
    for(const controller of fetches)controller.abort(contentError());
    fetches.clear();
    for(const [xhr,cleanup]of requests){try{xhr.abort();}catch{}finally{cleanup();}}
    requests.clear();
    for(const socket of sockets)try{socket.close(1000,'Content compatibility failed');}catch{}
    sockets.clear();
    state.contentBlockPromise=state.discardContentSession(previous);
    return state.contentBlockPromise;
  };

  window.fetch=function(input,options={}){
    options??={};
    const local=sameOrigin(input);
    const generation=state.sessionGeneration;
    if(local&&state.contentBlocked)return Promise.reject(contentError());
    if(!local)return nativeFetch(input,options);
    let headers;
    try{headers=new Headers(options.headers===undefined?input?.headers:options.headers);}catch(error){return Promise.reject(error);}
    identityHeaders(headers);
    if(!headers.has('X-Local-Server'))headers.set('X-Local-Server',String(state.serverID||1));
    const controller=new AbortController(),incoming=options.signal===undefined?input?.signal:options.signal;
    const abort=()=>controller.abort(incoming?.reason);
    try{if(incoming?.aborted)abort();else incoming?.addEventListener('abort',abort,{once:true});}
    catch(error){return Promise.reject(error);}
    fetches.add(controller);
    if(state.roleID&&state.sessionID){
      if(!headers.has('X-Local-Role'))headers.set('X-Local-Role',String(state.roleID));
      if(!headers.has('X-Local-Session'))headers.set('X-Local-Session',state.sessionID);
    }
    let bodies=0,released=false;
    const cleanup=()=>{if(!released){released=true;fetches.delete(controller);incoming?.removeEventListener('abort',abort);}};
    function protect(response){
      if(!response.body){cleanup();return response;}
      bodies++;let done=false;
      const finishBody=()=>{if(!done){done=true;if(--bodies===0)cleanup();}};
      for(const method of ['json','text','arrayBuffer','blob','formData'])if(typeof response[method]==='function'){
        const original=response[method].bind(response);
        response[method]=function(...args){
          if(state.contentBlocked){finishBody();return Promise.reject(contentError());}
          if(generation!==state.sessionGeneration){finishBody();return Promise.reject(sessionChanged());}
          // A second reader fails natively without completing the first one.
          // Keep its active stream abortable until that reader actually ends.
          if(response.bodyUsed||response.body?.locked)return original(...args);
          return original(...args).then(value=>{if(state.contentBlocked)throw contentError();if(generation!==state.sessionGeneration)throw sessionChanged();return value;}).finally(finishBody);
        };
      }
      const clone=response.clone.bind(response);
      response.clone=()=>protect(clone());
      // Direct response.body readers remain abortable during a later block.
      return response;
    }
    try{
      return nativeFetch(input,{...options,headers,signal:controller.signal}).then(response=>{
        if(generation!==state.sessionGeneration){controller.abort(sessionChanged());cleanup();throw sessionChanged();}
        if(state.contentBlocked){controller.abort(contentError());cleanup();throw contentError();}
        if(response.status===426){cleanup();throw updateRequired();}
        if(response.status===401&&state.ready&&state.sessionID)state.expireSession();
        return protect(response);
      },error=>{cleanup();throw error;});
    }catch(error){cleanup();return Promise.reject(error);}
  };

  const NativeSocket=window.WebSocket,xhrOpen=XMLHttpRequest.prototype.open,xhrSend=XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open=function(method,url,...args){
    const cleanup=requests.get(this),result=xhrOpen.call(this,method,url,...args);
    cleanup?.();this.localRequest=sameOrigin(url);return result;
  };
  XMLHttpRequest.prototype.send=function(body){
    if(this.localRequest&&state.contentBlocked){try{this.abort();}catch{}throw contentError();}
    if(!this.localRequest)return xhrSend.call(this,body);
    // Native duplicate-send errors must not detach the first active request.
    if(requests.has(this))return xhrSend.call(this,body);
    const authenticated=!!(state.roleID&&state.sessionID);
    const generation=state.sessionGeneration;
    this.setRequestHeader('X-Local-Server',String(state.serverID||1));
    const identity=new Headers();identityHeaders(identity);identity.forEach((value,key)=>this.setRequestHeader(key,value));
    if(authenticated){
      this.setRequestHeader('X-Local-Role',String(state.roleID));this.setRequestHeader('X-Local-Session',state.sessionID);
      state.pendingRequests=(state.pendingRequests||0)+1;
    }
    let complete=false;
    const staleEvent=event=>{if(this.status===426&&!state.contentBlocked)updateRequired();if(generation!==state.sessionGeneration||state.contentBlocked)event.stopImmediatePropagation();};
    for(const name of ['readystatechange','load','error','timeout'])this.addEventListener(name,staleEvent,true);
    const cleanup=()=>{
      if(complete)return;complete=true;requests.delete(this);this.removeEventListener('loadend',finished);
      for(const name of ['readystatechange','load','error','timeout'])this.removeEventListener(name,staleEvent,true);
      if(authenticated)state.pendingRequests=Math.max(0,(state.pendingRequests||0)-1);
    };
    const finished=()=>{
      cleanup();
      if(generation!==state.sessionGeneration)return;
      if(state.contentBlocked)return;
      if(this.status===426){updateRequired();return;}
      if(this.status===401&&state.ready){state.expireSession();return;}
      if(this.status>=400&&state.ready){const http=window.__require('NetMgr').NetMgr.http;if(http._isRequesting)http.networkProblem();}
    };
    requests.set(this,cleanup);this.addEventListener('loadend',finished,{once:true});
    try{return xhrSend.call(this,body);}catch(error){cleanup();throw error;}
  };
  window.WebSocket=class extends NativeSocket{
    constructor(value,...args){
      const url=socketAddress(value),local=localSocket(url);
      if(local&&state.contentBlocked)throw contentError();
      if(local&&url.pathname==='/ws'){
        url.searchParams.set('role',String(state.roleID||1));url.searchParams.set('session',state.sessionID||'');
        url.searchParams.set('server',String(state.serverID||1));
        url.searchParams.set('content',state.contentContract?.contentID||'');
        url.searchParams.set('release',state.contentContract?.clientReleaseID||'');
        url.searchParams.set('chatScope',state.chatScope==='cross'?'cross':'local');
        url.searchParams.set('copy',String(window.__require?.('CopyFightModel')?.CopyFightModel.copyType||1));
        if(state.shengyuanHell && Number(url.searchParams.get('copy'))===globalThis.MapleShengyuanHell.copyType)
          url.searchParams.set('difficulty',globalThis.MapleShengyuanHell.calculationVersion);
      }
      super(url.href,...args);this.contentLocal=local;this.sessionGeneration=state.sessionGeneration;
      if(local){
        sockets.add(this);
        this.addEventListener('message',event=>{if(this.readyState!==1||state.contentBlocked||this.sessionGeneration!==state.sessionGeneration)event.stopImmediatePropagation();},true);
      }
      this.addEventListener('close',()=>{
        sockets.delete(this);
        if(!local||this.sessionGeneration!==state.sessionGeneration||state.contentBlocked||!state.ready||!state.sessionID||state.logoutPending)return;
        state.checkHeartbeat().catch(()=>{});
      });
    }
    send(data){if(this.contentLocal&&state.contentBlocked)throw contentError();if(this.contentLocal&&this.sessionGeneration!==state.sessionGeneration)throw sessionChanged();return super.send(data);}
  };
  window.addEventListener('pagehide',()=>{if(state.sessionID)navigator.sendBeacon('/local/logout?server='+encodeURIComponent(state.serverID||1),JSON.stringify({sessionID:state.sessionID,roleID:state.roleID}));});
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
  // Account UI and compatibility requests bypass the session transport but
  // still carry this page's verified identity. Never infer it from a new server.
  return function(input,options={}){
    if(!sameOrigin(input))return nativeFetch(input,options);
    const headers=new Headers(options.headers===undefined?input?.headers:options.headers);identityHeaders(headers);
    return nativeFetch(input,{...options,headers}).then(response=>{if(response.status===426)throw updateRequired();return response;});
  };
}
