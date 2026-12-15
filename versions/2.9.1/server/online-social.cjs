const store=require('./store.cjs'),sessions=require('./session.cjs');
function players(){return require('./accounts.cjs').list().filter(u=>u.roleID&&!u.creationPending&&u.enabled&&!u.removed).map(u=>store.withRole(u.roleID,()=>store.get()));}
function find(value){const text=String(value??'').trim();const all=players();return all.find(r=>String(r.roleID)===text||r.baseValueAy[0]===text)||all.find(r=>r.baseValueAy[1]===text);}
function relation(r){return r.social||{friends:{},requests:{},declaration:'',red:[]};}
function social(r){return r.social||=( {friends:{},requests:{},declaration:'',red:[]} );}
function row(r, extra={}){
 const b=r.baseValueAy, level=Math.max(0,...Object.values(r.skillMap).map(s=>s[0]));
 const realms=require('./realms.cjs'),name=realms.global()?realms.roleLabel(r):b[1];
 return {friendId:r.roleID,friendName:name,friendRace:b[23],friendLevel:level,loginTime:sessions.online(r.roleID)?Date.now():r.lastOnlineAt||0,online:sessions.online(r.roleID)?1:0,roleId:r.roleID,roleName:name,school:b[23],sex:b[3],name,id:r.roleID,declaration:relation(r).declaration||'',seniorSchool:r.goodAndEvilData?.type||0,...realms.roleInfo(r),...extra};
}
function info(r){return {...require('./pvp.cjs').card(r),...row(r)};}
function notify(id,name,value){require('./websocket.cjs').sendRole(id,name,value);}
function rpc(method,p){
 const r=store.get(),s=relation(r),id=r.roleID;
 switch(method){
  case 'FriendList':{
   const type=Number(p.friendType||1),all=players();
   const candidates=type===1?all.filter(o=>s.friends[o.roleID]):type===2?all.filter(o=>s.requests[o.roleID]):all.filter(o=>o.roleID!==id&&relation(o).declaration);
   return {eRet:1,friendList:candidates.map(o=>row(o,{applyTime:s.requests[o.roleID]?.at||0})),uIds:s.red||[],declaration:s.declaration,privateChats:r.privateChats||{},...(Object.keys(s.requests).length?{isApplyFriend:1}:{}),friendType:type};
  }
  case 'FindFriend':{const other=find(p.roleName);return other?info(other):{eRet:2};}
  case 'ApplyFriend':{
   const other=find(p.fName);if(!other)return {eRet:3};if(other.roleID===id)return {eRet:4};
   const target=relation(other);if(s.friends[other.roleID])return {eRet:7};if(target.requests[id])return {eRet:8};
   if(Object.keys(s.friends).length>=35)return {eRet:2};if(Object.keys(target.friends).length>=35)return {eRet:5};
   if(!sessions.online(other.roleID))return {eRet:6};
   store.updateMany([id,other.roleID],roles=>{social(roles[other.roleID]).requests[id]={at:Date.now()};social(roles[id]);},{socialOnly:true});
   notify(other.roleID,'ChatRedDotNotify',{});return {eRet:1};
  }
  case 'AnswerFriend':{
   const other=find(p.fID);if(!other||!s.requests[other.roleID]||![0,1,2].includes(Number(p.answer)))return {eRet:2};
   const agree=Number(p.answer)===1;
   if(agree&&(Object.keys(s.friends).length>=35||Object.keys(relation(other).friends).length>=35))return {eRet:2};
   store.updateMany([id,other.roleID],roles=>{const a=social(roles[id]),b=social(roles[other.roleID]);delete a.requests[other.roleID];delete b.requests[id];if(agree){a.friends[other.roleID]={at:Date.now()};b.friends[id]={at:Date.now()};}},{socialOnly:true});
   notify(other.roleID,'ChatRedDotNotify',{});return {eRet:1,friendID:other.roleID,friendId:other.roleID,answer:Number(p.answer)};
  }
  case 'FriendDelete':{
   const other=find(p.friendID);if(!other||!s.friends[other.roleID])return {eRet:2};
   store.updateMany([id,other.roleID],roles=>{for(const [a,b]of [[id,other.roleID],[other.roleID,id]]){const state=social(roles[a]);delete state.friends[b];delete state.requests[b];state.red=(state.red||[]).filter(n=>n!==b);}},{socialOnly:true});
   return {eRet:1,friendID:other.roleID,friendId:other.roleID};
  }
  case 'FriendRegister':{
   const text=String(p.declaration||'').trim();if(text.length>120)return {eRet:0,message:'结拜宣言最多120字'};
   store.update(role=>social(role).declaration=Number(p.operateType)===2?'':text);return {eRet:1};
  }
  case 'setChatRedData':{
   const target=Number(p.toId);store.update(role=>{const state=social(role);state.red=(state.red||[]).filter(n=>n!==target);});return {eRet:1,uIds:relation(store.get()).red||[]};
  }
  case 'GetOnHookFriendLis':return {eRet:1,friendList:players().filter(o=>s.friends[o.roleID]).map(o=>row(o))};
  case 'rogueFindFriendByID':{if(!p.otherID)return null;const other=find(p.otherID);return other?info(other):{eRet:2};}
  case '/web/notice':case '/web/chatnotice':return {eRet:1,data:''};
  case 'openChatPacketRed':return {eRet:1,isRed:false,packetRed:false};
  default:return null;
 }
}
module.exports={rpc,players,find,row,info};
