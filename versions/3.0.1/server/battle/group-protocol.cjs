// Original boss-entry and round-action socket protocols.
const teams=require('../teams.cjs'),store=require('../store.cjs'),B=require('../config/battle-config.json').tables;
const wire=value=>Buffer.from(JSON.stringify(value).replace(/[^\x00-\x7f]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0')));
const call=(id,method,p)=>store.withRole(id,()=>require('./group-engine.cjs').rpc(method,p));
const rooms=require('./group-rooms.cjs');
const groupDeadline=require('./group-deadline.cjs');
const hell=require('../shengyuan-hell.cjs');
const notify='ChallengeNpcWaitReadyNotify';
const rows=t=>[...t.members].filter(id=>t.bossReady?.has(id)).map(id=>({RoleID:id,Ready:1}));
function begin(team,roleID,npcID,confirmed=false){
 const previous=rooms.get(team,roleID,npcID),result=call(roleID,'localGroupBegin',{npcID});
 if(result.eRet!==1||result.battleData.gameOver)return false;
 const room=rooms.get(team,roleID,npcID);
 if(confirmed){
  for(const member of team.members){
   if(call(member,'localGroupReady',{npcID,localGroupBattleID:room.id}).eRet!==1)return false;
  }
  if(!room.started)return false;
  teams.broadcast(team,notify,{reason:4,npcId:npcID});
 }
 const start={JsonData:wire({eRet:1,localGroupStart:true,npcID,localGroupBattleID:room.id})};
 if(!confirmed&&room===previous)teams.sendRole(roleID,'PVEBattleDataReInit',start);
 else rooms.notify(team,room,'PVEBattleDataReInit',start);
 return true;
}
function clearReady(t){
 t.bossTimer?.cancel();
 t.bossTimer=null;
 t.bossPending=0;
 t.bossDeadline=0;
 t.bossReady.clear();
}
function cancelReady(t,roleID){
 if(!t.bossPending)return;
 teams.broadcast(t,notify,{reason:2,npcId:t.bossPending,opRoleID:roleID});
 clearReady(t);
}
function expireReady(t){
 if(!t.bossPending||Date.now()<t.bossDeadline)return false;
 teams.broadcast(t,notify,{reason:3,npcId:t.bossPending});
 clearReady(t);
 return true;
}
function resumeReady(t,c){
 if(!t.bossPending||expireReady(t))return;
 c.send(notify,{reason:0,npcId:t.bossPending,RoleReadyStatusList:rows(t)});
}
function requestReady(t,npcID){
 t.bossPending=npcID;
 t.bossReady=new Set();
 t.bossDeadline=Date.now()+15000;
 const timer=t.bossTimer=groupDeadline(t.bossDeadline,()=>store.withGlobal(()=>{
  if(t.bossTimer===timer&&teams.teamOf(t.leader)===t)expireReady(t);
 }));
 teams.broadcast(t,notify,{reason:0,npcId:npcID,RoleReadyStatusList:[]});
}
function handle(c,name,p){
 if(!['ChallengeNpcReq','ChallengeNpcReadyReq','PVEActionReq'].includes(name))return false;
 const t=teams.teamOf(c.roleID),npcID=Number(p.npcId);
 // Net.errorFunction removes the battle on a room-token mismatch (10016).
 // A duplicate challenge or a bad target must leave the active panel intact.
 const errors=require('../original.cjs').protocols().Error;
 const reject=error=>{c.send('ErrorNotify',{error});return true;};
 if(!t?.entered||!hell.sameMode(t,c))return reject(errors.TeamCopy_NoOpen);
 const failedStart=()=>t.killed?.includes(npcID)?errors.TeamCopy_NpcAlreadyKilled:errors.InvalidChallenger;
 if(name==='ChallengeNpcReq'){
  const elite=B.elite_npc[npcID];
  if(!elite||hell.naval(elite))return reject(errors.TeamCopy_InvalidNpcId);
  if(elite.fuben?Number(elite.fuben)!==Number(t.copyType):Number(elite.map)!==Number(c.scene))
   return reject(errors.TeamCopy_NpcNotBelongMap);
  const ongoing=rooms.get(t,c.roleID,npcID);
  if(t.bossPending){
   if(t.bossPending!==npcID)return reject(errors.TeamCopy_AlreadyHaveChallengeNpc);
   resumeReady(t,c);
   return true;
  }
  if(rooms.active(ongoing)&&ongoing.started&&ongoing.npcID===npcID&&ongoing.players[c.roleID]){
   if(!begin(t,c.roleID,npcID))return reject(failedStart());
   return true;
  }
  if(rooms.active(t.groupBattle)&&(t.groupBattle.npcID!==npcID||t.groupBattle.started))
   return reject(errors.TeamCopy_SomeMemberInBattle);
  if(t.shengyuanHell&&hell.challengeError(t,npcID,c.scene))return reject(failedStart());
  if(elite.need_leader&&t.leader!==c.roleID)return reject(errors.NotTeamLeader);
  if(!elite.alone&&Object.values(t.soloBattles||{}).some(rooms.active))return reject(errors.TeamCopy_SomeMemberInBattle);
  if(elite.alone||t.members.size===1)return begin(t,c.roleID,npcID)||reject(failedStart());
  requestReady(t,npcID);
  return true;
 }
 if(name==='ChallengeNpcReadyReq'){
  if(!t.bossPending||expireReady(t)||npcID!==t.bossPending||t.bossReady.has(c.roleID))return true;
  if(Number(p.ready)===2){cancelReady(t,c.roleID);return true;}
  if(Number(p.ready)!==1)return true;
  t.bossReady.add(c.roleID);
  teams.broadcast(t,notify,{reason:1,npcId:npcID,RoleReadyStatusList:rows(t)});
  if([...t.members].every(id=>t.bossReady.has(id))){
   clearReady(t);
   if(!begin(t,t.leader,npcID,true)){
    teams.broadcast(t,notify,{reason:2,npcId:npcID});
    teams.broadcast(t,'ErrorNotify',{error:failedStart()});
   }
  }
  return true;
 }
 // This protobuf has no battle-instance field. Companion clients submit
 // localGroupAction with the server-issued ID; a late legacy action is unsafe.
 c.send('PVEActionRes',{Ret:10016});
 return true;
}
module.exports={handle:(...args)=>store.withGlobal(()=>handle(...args)),wire,cancelReady,resumeReady};
