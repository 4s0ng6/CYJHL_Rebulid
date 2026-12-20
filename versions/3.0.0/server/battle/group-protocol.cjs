// Original boss-entry and round-action socket protocols.
const teams=require('../teams.cjs'),store=require('../store.cjs'),B=require('../config/battle-config.json').tables;
const wire=value=>Buffer.from(JSON.stringify(value).replace(/[^\x00-\x7f]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0')));
const call=(id,method,p)=>store.withRole(id,()=>require('./group-engine.cjs').rpc(method,p));
const rooms=require('./group-rooms.cjs');
const hell=require('../shengyuan-hell.cjs');
const rows=t=>[...t.members].filter(id=>t.bossReady?.has(id)).map(id=>({RoleID:id,Ready:1}));
function begin(team,roleID,npcID){
 const previous=rooms.get(team,roleID,npcID),result=call(roleID,'localGroupBegin',{npcID});
 if(result.eRet===1&&rooms.get(team,roleID,npcID)===previous&&!result.battleData.gameOver)
  teams.sendRole(roleID,'PVEBattleDataReInit',{JsonData:wire({eRet:1,localGroupStart:true,npcID})});
 return result;
}
function cancelReady(t,roleID){
 if(!t.bossPending)return;
 clearTimeout(t.bossTimer);
 teams.broadcast(t,'ChallengeNpcWaitReadyNotify',{reason:2,npcId:t.bossPending,opRoleID:roleID});
 t.bossPending=0;t.bossReady.clear();
}
function handle(c,name,p){
 if(!['ChallengeNpcReq','ChallengeNpcReadyReq','PVEActionReq'].includes(name))return false;
 const t=teams.teamOf(c.roleID),npcID=Number(p.npcId||rooms.get(t,c.roleID)?.npcID);
 if(!t?.entered||!hell.sameMode(t,c)){c.send('ErrorNotify',{error:10016});return true;}
 if(name==='ChallengeNpcReq'){
  const elite=B.elite_npc[npcID];
  if(!elite||hell.naval(elite)||(elite.fuben?Number(elite.fuben)!==Number(t.copyType):Number(elite.map)!==Number(c.scene))){c.send('ErrorNotify',{error:10016});return true;}
  const ongoing=rooms.get(t,c.roleID,npcID);
  if(rooms.active(ongoing)&&ongoing.npcID===npcID&&ongoing.players[c.roleID]){begin(t,c.roleID,npcID);return true;}
  if(t.shengyuanHell&&hell.challengeError(t,npcID,c.scene)){c.send('ErrorNotify',{error:10016});return true;}
  if(elite.need_leader&&t.leader!==c.roleID){c.send('ErrorNotify',{error:10016});return true;}
  if(!elite.alone&&Object.values(t.soloBattles||{}).some(rooms.active)){c.send('ErrorNotify',{error:10016});return true;}
  if(elite.alone||t.members.size===1){const result=begin(t,c.roleID,npcID);if(result.eRet!==1)c.send('ErrorNotify',{error:10016});return true;}
  if(t.bossPending){c.send('ChallengeNpcWaitReadyNotify',{reason:0,npcId:t.bossPending,RoleReadyStatusList:rows(t)});return true;}
  t.bossPending=npcID;t.bossReady=new Set();
  teams.broadcast(t,'ChallengeNpcWaitReadyNotify',{reason:0,npcId:npcID,RoleReadyStatusList:rows(t)});
  clearTimeout(t.bossTimer);t.bossTimer=setTimeout(()=>{if(t.bossPending){teams.broadcast(t,'ChallengeNpcWaitReadyNotify',{reason:3,npcId:t.bossPending});t.bossPending=0;t.bossReady.clear();}},15000);t.bossTimer.unref();
  return true;
 }
 if(name==='ChallengeNpcReadyReq'){
  if(!t.bossPending||Number(p.npcId)!==t.bossPending)return true;
  if(Number(p.ready)!==1){cancelReady(t,c.roleID);return true;}
  t.bossReady.add(c.roleID);teams.broadcast(t,'ChallengeNpcWaitReadyNotify',{reason:1,npcId:t.bossPending,RoleReadyStatusList:rows(t)});
  if([...t.members].every(id=>t.bossReady.has(id))){
   const id=t.bossPending;clearTimeout(t.bossTimer);t.bossPending=0;
   teams.broadcast(t,'ChallengeNpcWaitReadyNotify',{reason:4,npcId:id});
   const result=begin(t,t.leader,id);
   if(t.shengyuanHell&&result.eRet!==1)teams.broadcast(t,'ErrorNotify',{error:10016});
   if(result.eRet===1)for(const member of t.members)call(member,'localGroupReady',{npcID:id,localGroupBattleID:result.localGroupBattleID});
  }
  return true;
 }
 // This protobuf has no battle-instance field. Companion clients submit
 // localGroupAction with the server-issued ID; a late legacy action is unsafe.
 c.send('PVEActionRes',{Ret:10016});
 return true;
}
module.exports={handle:(...args)=>store.withGlobal(()=>handle(...args)),wire,cancelReady};
