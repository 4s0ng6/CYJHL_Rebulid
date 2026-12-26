import {state,status} from './state.js';

let transition=0;

// Keep one Cocos instance and its session. The local admin page exists only while open.
state.setManagement = open => {
  const current = document.getElementById('local-manager');
  if (open && !current) {
    const frame = document.createElement('iframe');
    frame.id = 'local-manager';
    frame.title = '服务端管理';
    frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483647;background:#faf8f2';
    frame.src = '/manage?' + new URLSearchParams({role:state.roleID || 1, server:state.serverID || 1});
    ++transition;
    state.managing=true;
    document.body.append(frame);
  } else if (!open && current) {
    if(current.contentWindow?.Admin?.canLeave?.()===false)return false;
    const ticket=++transition;
    state.managing=false;
    current.remove();
    document.getElementById('GameCanvas')?.focus();
    if (state.ready && state.sessionID) {
      const {sessionID,sessionGeneration,serverID,roleID}=state;
      const active=()=>ticket===transition && state.sessionID===sessionID &&
        state.sessionGeneration===sessionGeneration && state.roleID===roleID && state.serverID===serverID;
      fetch('/local/save-base',{cache:'no-store'}).then(async response=>{
        if(!active())return;
        if(response.status===401)return state.expireSession();
        if(!response.ok)throw Error('管理返回后无法核对角色，请重新读档');
        const role=await response.json();
        if(active() && Number(role.roleID)===Number(roleID) && Number(role.serverID)===Number(serverID)
            && role.adminRevision!==state.adminRevision)return state.reloadRole();
      }).catch(error=>{if(active())status(error.message);});
    }
  }
  return true;
};
