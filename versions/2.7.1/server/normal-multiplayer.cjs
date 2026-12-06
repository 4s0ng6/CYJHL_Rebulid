// Ordinary NPC formations are private fights, including story fights inside a team copy.
const B=require('./config/battle-config.json').tables;
const rooms=new Map();
function hasActiveBattle(roleID){
  const id=Number(roleID),key=String(id),team=require('./teams.cjs').teamOf(id),active=require('./battle/group-rooms.cjs').active;
  const participates=battle=>!!battle?.players?.[key]&&!battle.escaped?.has(key)&&active(battle);
  return !!team&&(participates(team.groupBattle)||participates(team.soloBattles?.[id]));
}
function activeBattle(roleID){
  const id=Number(roleID),battle=rooms.get(id)?.soloBattles?.[id];
  return require('./battle/group-rooms.cjs').active(battle);
}
function open(roleID,npcID){
  roleID=Number(roleID);npcID=Number(npcID);
  if(!B.npc[npcID]?.fightarray.some(id=>B.fightarray[id])||B.elite_npc[npcID])return null;
  if(hasActiveBattle(roleID))return null;
  const previous=rooms.get(roleID),battle=previous?.soloBattles?.[roleID];
  if(require('./battle/group-rooms.cjs').active(battle))return battle.npcID===npcID?previous:null;
  const copy=require('./teams.cjs').teamOf(roleID);
  const room={id:-1000000000-roleID,leader:roleID,members:new Set([roleID]),entered:true,copyType:copy?.entered?copy.copyType:0,epoch:require('node:crypto').randomUUID(),killed:[],gears:[],soloBattles:{},normalNPC:true,npcID};
  rooms.set(roleID,room);return room;
}
function resolve(roleID,npcID,roomID){
  const room=rooms.get(Number(roleID));
  return room&&(Number(npcID)===room.npcID||Number(roomID)===room.id)?room:null;
}
const current=roleID=>rooms.get(Number(roleID));
module.exports={open,resolve,current,activeBattle};
