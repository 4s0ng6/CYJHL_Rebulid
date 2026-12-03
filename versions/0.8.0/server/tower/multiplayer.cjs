const crypto=require('node:crypto');
const store=require('../store.cjs'),T=require('./state.cjs'),B=T.B;
const rooms=new Map();

function active(room){
  const battle=room?.soloBattles?.[String(room.leader)];
  return !!battle&&!battle.towerSettled&&!battle.abandoned;
}
function conflicts(roleID){
  const team=require('../teams.cjs').teamOf(roleID),isActive=require('../battle/group-rooms.cjs').active;
  return !!team&&(isActive(team.groupBattle)||isActive(team.soloBattles?.[roleID]));
}
function open(roleID,p){
  roleID=Number(roleID);const npcID=Number(p.npcID),requestedFloor=Number(p.lv)||0;
  const previous=rooms.get(roleID);
  if(previous&&previous.npcID===npcID&&(!requestedFloor||previous.floor===requestedFloor)&&active(previous))return previous;
  if(active(previous))return {eRet:2,message:'请先结束当前塔战'};
  const normal=require('../normal-multiplayer.cjs');
  if(normal.activeBattle(roleID)||conflicts(roleID))return {eRet:2,message:'请先结束当前战斗'};
  const role=store.withRole(roleID,()=>store.get()),prepared=require('./battle.cjs').prepare(role,{npcID,lv:requestedFloor||undefined});
  if(Object.hasOwn(prepared,'eRet'))return prepared;
  const formationID=prepared.enemy.fightarray?.find(id=>B.fightarray[id]);
  if(!formationID)return {eRet:2,message:'此守关不需要多人战斗'};
  const floor=prepared.floor;
  const stamina=require('./stamina.cjs'),available=stamina.read(prepared.run).muscle;
  if(available<1)return {eRet:2,...stamina.read(prepared.run)};
  let spent=false;
  store.withRole(roleID,()=>store.update(r=>{spent=stamina.spend(r.towerRun);}));
  if(!spent)return {eRet:2,...store.withRole(roleID,()=>stamina.read(store.get().towerRun))};
  const copy=require('../teams.cjs').teamOf(roleID),room={
    id:-1300000000-roleID,leader:roleID,members:new Set([roleID]),entered:true,
    copyType:copy?.entered?copy.copyType:0,epoch:crypto.randomUUID(),killed:[],gears:[],
    soloBattles:{},normalNPC:true,towerBattle:true,npcID,floor,level:prepared.level,
    eventFight:!!prepared.eventFight,formationId:formationID,
  };
  rooms.set(roleID,room);
  return room;
}
function resolve(roleID,npcID,roomID){
  const room=rooms.get(Number(roleID));
  const hasNpc=npcID!==undefined&&npcID!==null,hasRoom=roomID!==undefined&&roomID!==null;
  if(!room||(!hasNpc&&!hasRoom)||(hasNpc&&Number(npcID)!==room.npcID)||(hasRoom&&Number(roomID)!==room.id))return null;
  return room;
}
function current(roleID){return rooms.get(Number(roleID))||null;}
function close(roleID){
  const room=rooms.get(Number(roleID));if(!room)return false;
  const battle=room.soloBattles?.[String(Number(roleID))];if(battle&&!battle.towerSettled)battle.abandoned=true;
  rooms.delete(Number(roleID));return true;
}
function enemyData(g,id){
  const role=store.withRole(g.towerOwner,()=>store.get());
  const npcID=Number(id),data=T.npcData(role.towerRun,npcID,g.towerFloor,g.towerLevel);
  // fightarray contains NPC IDs only; each formation member keeps its native
  // attribute type. The tower node's random attribute belongs to the node's
  // selected NPC and must not overwrite every guard's HardModel multipliers.
  if(T.B.npc[npcID]?.AttributeType!==undefined)data.AttributeType=T.B.npc[npcID].AttributeType;
  return data;
}
function stamina(roleID){
  return store.withRole(roleID,()=>require('./stamina.cjs').read(store.get().towerRun));
}
module.exports={rooms,open,resolve,current,close,enemyData,stamina};
