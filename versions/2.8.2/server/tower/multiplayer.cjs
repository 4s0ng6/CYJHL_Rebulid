const crypto=require('node:crypto');
const store=require('../store.cjs'),T=require('./state.cjs'),B=T.B;
const rooms=new Map();

function active(room){
  const battle=room?.soloBattles?.[String(room.leader)];
  return !!battle&&!battle.towerSettled&&require('../battle/group-rooms.cjs').valid(battle);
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
  const role=store.withRole(roleID,()=>store.get());
  if(!role.towerRun)return {eRet:2,message:'请先进入琅嬛福地'};
  const prepared=require('./battle.cjs').prepare(role,{npcID,lv:requestedFloor||undefined});
  if(Object.hasOwn(prepared,'eRet'))return prepared;
  const formationID=prepared.enemy.fightarray?.find(id=>B.fightarray[id]);
  if(!formationID)return {eRet:2,message:'此守关不需要多人战斗'};
  const floor=prepared.floor;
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
  return T.npcData(role,Number(id),g.towerFloor,g.towerLevel);
}
function formationRoster(g,formation){
  const roster=[],seen=new Set();
  for(const [friendly,slots] of [[false,formation.array_a],[true,formation.array_b]]){
    for(const [index,id] of slots.entries()){
      const x=index%4,y=Math.floor(index/4);
      if(friendly&&id===1){
        g.positions||={[g.towerOwner]:[x,y]};
      }else if(B.npc[id]){
        const key='npc'+id+(seen.has(id)?'#'+(friendly?'ally':'')+index:'');
        seen.add(id);
        roster.push({id,key,x,y,friendly,completionRequired:!friendly});
      }
    }
  }
  return roster;
}
function stamina(roleID){
  return store.withRole(roleID,()=>require('./stamina.cjs').read(store.get().towerRun));
}
function settle(g,state){
  if(g.towerResult)return g.towerResult;
  if(!state.gameOver)return {eRet:0,message:'塔楼守关尚未结束'};
  const owner=String(g.towerOwner),win=!g.escaped.has(owner)&&state.winID===2;
  const fight=g.towerFight||={npcID:g.npcID,floor:g.towerFloor,eventFight:g.towerEventFight,settled:false};
  const result=require('./battle.cjs').finish(store.get(),fight,win,!g.settledPlayers?.has(owner));
  if(result.eRet===1){
    g.towerSettled=true;g.towerResult=result;
    (g.settledPlayers||=new Set()).add(owner);
    (g.restoredVitals||={})[owner]=[result.hp,result.mp,result.hplimit];
  }
  return result;
}
function payRevival(role,payment){
  if((Number(role.towerRun.revives)||0)!==payment.count||role.curGold<payment.cost)
    throw Error('福地复活次数或金条已变化');
  role.curGold-=payment.cost;
  role.towerRun.revives=payment.count+1;
}
function revive(g,p,state,persistVitals){
  const owner=String(g.towerOwner),player=g.players[owner],before=Number(p.after??g.seq);
  if(!player||g.towerSettled)return {eRet:3};
  const response=()=>{
    const role=store.get(),count=role.towerRun.revives;
    return {eRet:1,towerGroupRevived:1,roleID:g.towerOwner,battleID:g.lastRevival.battleID,
      gold:20*2**count,reviveCount:count,battleData:state(g,before),
      hp:role.baseValueAy[27],hplimit:role.baseValueAy[28],mp:role.baseValueAy[29]};
  };
  // A retry can arrive after the first response or its journal write was lost.
  if(Number(p.flag)===1&&g.lastRevival?.before===before)return response();
  const status=state(g);
  if(before!==g.seq||!status.canRevive||!status.gameOver||(!player.isDead&&player.hp.remaining>0))return {eRet:3};
  if(Number(p.flag)===0){g.abandoned=true;persistVitals(g);return {eRet:3,battleData:state(g)};}
  const role=store.get(),count=Number(role.towerRun?.revives)||0,cost=status.reviveCost;
  if(Number(p.flag)!==1||!role.towerRun||count>=10)return {eRet:3};
  if(role.curGold<cost)return {eRet:2};
  const battle=g.battles[owner],battleID=Number(p.battleID)||0;
  battle.revive(owner,battleID);battle.flush();
  if(player.isDead||player.hp.remaining<=0)return {eRet:3};
  g.pendingRevival={before,battleID,count,cost};
  g.settledPlayers?.delete(owner);g.acted?.delete(owner);
  g.roundReleased=false;g.abandoned=false;g.seq++;
  const meta={r:Math.max(0,g.round-1),scene:[],dotInfos:[],eventInfos:[]};
  const vitals=[Math.max(0,player.hp.remaining),player.hp.limit,player.mp.remaining,player.sd.remaining];
  g.history.push({seq:g.seq,stage:g.stage,items:[[6,meta,[],String(player.battleID),vitals]]});
  if(g.history.length>100)g.history.shift();
  persistVitals(g);
  return response();
}
module.exports={rooms,open,resolve,current,active,close,enemyData,formationRoster,stamina,settle,revive,payRevival};
