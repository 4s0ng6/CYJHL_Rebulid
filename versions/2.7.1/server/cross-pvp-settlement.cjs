// A cross-realm score transaction also owns an outbox for its frozen replay.
// Writing the replay may fail independently; retrying cannot award points again.
const store=require('./store.cjs');
let recovered=false;
function packet(room,winner,changes,at){
  return {version:1,battleID:room.data.localPvpBattleID,data:structuredClone(room.data),
    actions:structuredClone(room.records),winner,type:room.type,
    scope:{battleID:room.data.localPvpBattleID,kind:'cross-ranked',source:room.robot?'robot':room.offline?'offline':'live',
      global:true,serverID:room.serverID,completedAt:at,changes:structuredClone(changes)}};
}
function apply(roles,room,winner,at){
  const rating=require('./cross-pvp-rating.cjs'),ids=[room.data.AttckData.roleID,room.data.EnemyData.roleID].map(Number),changes={};
  for(const id of room.robot?[ids[0]]:ids){
    const opponent=ids.find(other=>other!==id),before=room.ratings[id];
    // Both participants are reserved for this match, including an offline
    // defender. A different rating revision is never overwritten as a snapshot.
    if(JSON.stringify(rating.state(roles[id]))!==JSON.stringify(before))throw Error('跨服积分已变化，请结束当前对战后重新匹配');
    const result=rating.calculate(before,room.ratings[opponent],{result:winner===id?1:winner===opponent?-1:0,offline:room.offline&&id===ids[1],at});
    roles[id].crossPvp=result.state;changes[id]=result.change;
  }
  const owner=roles[ids[0]];
  if(owner.crossPvpPending&&owner.crossPvpPending.battleID!==room.data.localPvpBattleID)throw Error('上一场跨服录像尚未保存，请稍后重试');
  owner.crossPvpPending=packet(room,winner,changes,at);
  recovered=false;
  return changes;
}
function persist(roleID,battleID){
  return store.withGlobal(()=>store.withRole(roleID,()=>{
    const records=require('./pvp-records.cjs');
    const pending=store.get().crossPvpPending;
    if(!pending)return battleID?records.idForBattle(battleID):null;
    if(pending.version!==1||typeof pending.battleID!=='string'||pending.scope?.kind!=='cross-ranked'||
      Number(pending.data?.AttckData?.roleID)!==Number(roleID)||pending.scope.battleID!==pending.battleID)
      throw Error('跨服待存录像格式无效，已保留原数据');
    const id=records.save(pending.data,pending.actions,pending.winner,pending.type,pending.scope);
    store.update(role=>{if(role.crossPvpPending?.battleID===pending.battleID)delete role.crossPvpPending;});
    return !battleID||battleID===pending.battleID?id:records.idForBattle(battleID);
  }));
}
function recover(){
  if(recovered)return;
  store.withGlobal(()=>{for(const row of store.globalList())if(store.withRole(row.roleID,()=>!!store.get().crossPvpPending))persist(row.roleID);});
  recovered=true;
}
module.exports={apply,persist,recover,resetRecovery(){recovered=false;}};
