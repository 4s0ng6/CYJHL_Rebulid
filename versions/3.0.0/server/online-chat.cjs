const store=require('./store.cjs'),teams=require('./teams.cjs'),security=require('./security.cjs');
const history=new Map();
const localHistory=require('./chat-history.cjs');
const channels=new Set([1,2,1000,2000,3000]);
const cross=c=>c.chatScope==='cross';
const lobbies=new Set(Object.values(require('./config/systems.json').copyconstant).map(row=>Number(row.id)));
function sceneKey(c){
 const dungeon=!lobbies.has(c.scene)&&require('./config/battle-config.json').tables.map[c.scene]?.type1===2;
 if(dungeon){const team=teams.teamOf(c.roleID);return (team?.entered?'team:'+team.id:'unentered:'+c.roleID)+':scene:'+c.scene;}
 return (c.serverID||1)+':scene:'+c.scene+(c.shengyuanHell&&c.scene===require('./shengyuan-hell.cjs').rule.lobby?':hell':'');
}
function peers(c,channel,all){
 if(channel===2000||channel===3000){const team=teams.teamOf(c.roleID);return team?[...all].filter(p=>teams.teamOf(p.roleID)===team):[];}
 if(channel===1000)return [...all].filter(p=>!cross(p)&&teams.sameScene(c,p));
 all=[...all].filter(p=>cross(c)?cross(p):!cross(p)&&(p.serverID||1)===(c.serverID||1));
 if(channel===1)return [...all];
 return [];
}
function key(c,channel){if(channel===1000)return sceneKey(c);return (channel>=2000?'team':cross(c)?'cross':c.serverID||1)+':'+channel+':'+(channel>=2000?teams.teamOf(c.roleID)?.id||'none':'world');}
function shared(c,channel){return channel>=2000||channel===1&&cross(c)||channel===1000&&sceneKey(c).startsWith('team:');}
function handle(c,name,p,all){
 switch(name){
 case 'CloseAllChatChannel':c.channel=0;return true;
 case 'OpenPrivateChatChannelReq':c.channel=2;c.send('OpenPrivateChatChannelRes',{ret:0});return true;
 case 'OpenChatChannelReq':{
  const channel=Number(p.chatChannel);if(!channels.has(channel)||cross(c)&&channel!==1){c.send('OpenChatChannelRes',{ret:1,chatChannel:channel});return true;}
  try{
   const rows=channel===1&&!cross(c)?localHistory.read(c.serverID||1):history.get(key(c,channel))||[];
   c.channel=channel;c.send('OpenChatChannelRes',{ret:0,chatChannel:channel,chatHistory:rows});
  }catch(error){c.send('OpenChatChannelRes',{ret:1,chatChannel:channel});}
  return true;
 }
 case 'ChatMessageReq':{
  const content=String(p.content||'').trim(),target=Number(p.toRoleId||0),channel=target?2:c.channel||1;
  if(cross(c)&&(target||channel!==1)){c.send('ChatMessageRes',{ret:1,chatChannel:channel});return true;}
  if(!content||!security.take('chat:'+c.roleID,60)){c.send('ChatMessageRes',{ret:1,chatChannel:channel});return true;}
  // SenderName is the original protocol's display name. TextProperty belongs
  // to native achievement styling and must not carry realm JSON.
  const r=store.withRole(c.roleID,()=>store.get()),item={SenderId:c.roleID,SenderName:shared(c,channel)?require('./realms.cjs').roleLabel(r):r.baseValueAy[1],SenderTitle:require('./chat-title.cjs')(r),SendContext:content,
   TextProperty:'',school:r.baseValueAy[23],sendTime:Math.floor(Date.now()/1000)};
  let receivers;
  if(target){
   const other=require('./online-social.cjs').find(target);
   if(!other||target===c.roleID||!r.social?.friends?.[target]){c.send('ChatMessageRes',{ret:1,chatChannel:2});return true;}
   // Persist both sides together, including offline recipients, before acknowledging.
   store.updateMany([c.roleID,target],roles=>{
    for(const [a,b]of [[c.roleID,target],[target,c.roleID]]){const role=roles[a];role.privateChats||={};const rows=role.privateChats[b]||[];rows.push(item);role.privateChats[b]=rows.slice(-100);}
    const s=roles[target].social;if(!s.red.includes(c.roleID))s.red.push(c.roleID);
   },{socialOnly:true});
   receivers=[...all].filter(p=>p.roleID===target);
  }else{
   receivers=peers(c,channel,all);
   if(!receivers.length){c.send('ChatMessageRes',{ret:1,chatChannel:channel});return true;}
   if(channel===1&&!cross(c)){
    try{localHistory.append(c.serverID||1,item);}catch(error){c.send('ChatMessageRes',{ret:1,chatChannel:channel});return true;}
   }else{
    const id=key(c,channel),rows=history.get(id)||[];rows.push(item);history.set(id,rows.slice(-100));
   }
   if(history.size>256)history.delete(history.keys().next().value);
  }
  c.send('ChatMessageRes',{ret:0,chatChannel:channel,content,sendTime:item.sendTime});
  for(const peer of receivers)if(peer!==c)peer.send('ChatMessageNotify',{chatChannel:channel,chatMessageItem:item});
  if(target)require('./websocket.cjs').sendRole(target,'ChatRedDotNotify',{});
  return true;
 }
 default:return false;
 }
}
function rpc(method,p={}){
 const team=method==='FindFriendByID'&&teams.teamOf(store.roleID());
 if(method==='FindFriendByID'&&(p.localChatScope==='cross'||team?.members.has(Number(p.otherID))))return store.withGlobal(()=>{
   const social=require('./online-social.cjs'),other=social.find(p.otherID);
   return other?social.info(other):{eRet:2};
 });
 if(method!=='changeWorldServer')return null;
 const role=store.get();
 // Paired client keeps the authenticated home role and switches only the
 // websocket chat scope. Native protobuf channels and role IDs stay intact.
 return {eRet:1,localChatScope:'cross',newID:role.roleID,newAcc:role.baseValueAy[0],roleName:role.baseValueAy[1]};
}
module.exports={handle,rpc,clear:()=>history.clear()};
