const store = require('./store.cjs');
const B = require('./config/battle-config.json').tables;
const rows = Object.values(B.exchange).filter(row => row.type === 13);
function remaining(team) {
  return team.skillExchanges ||= Object.fromEntries(rows.map(row => [row.id, row.limit]));
}
function held(role) {
  const bag=role.itemObj;
  if (!bag || typeof bag!=='object' || Array.isArray(bag)) return null;
  const result=[];
  for (const row of rows) {
    if (!Object.hasOwn(bag,row.item) || bag[row.item]===0) continue;
    if (bag[row.item]!==row.num) return null;
    result.push(row);
  }
  return result;
}
function skills(role,team,npcID) {
  const boss=B.elite_npc[npcID];
  if (!team?.entered || team.copyType!==5 || npcID!==16782 || boss?.map!==40079 ||
      boss.fuben!==5 || team.training || team.normalNPC || team.towerBattle) return [];
  const chosen=held(role);
  if (chosen?.length!==1 || team.skillExchanges?.[chosen[0].id]!==0 ||
      team.skillExchangeOwners?.[chosen[0].id]!==role.roleID) return [];
  return [B.item[chosen[0].item].Data1];
}
function remove(role) {
  const items=[];
  for (const row of held(role)||[]) {
    delete role.itemObj[row.item];
    items.push({ItemId:row.item,ItemCount:row.num});
  }
  return items;
}
function clear(team, roleID, send) {
  let items=[];
  store.withRole(roleID, () => {
    if (held(store.get())?.length) store.update(role=>{items=remove(role);});
  });
  if (send && items.length) send(items);
  return items;
}
function handle(client, name, data) {
  if (!['ExchangeInfoReq', 'ExchangeReq', 'ExchangeResetReq'].includes(name)) return false;
  const teams = require('./teams.cjs'), team = teams.teamOf(client.roleID);
  const response = name.replace('Req', 'Res');
  const rooms=require('./battle/group-rooms.cjs');
  const fighting=rooms.active(rooms.get(team,client.roleID));
  if (!team?.entered || team.copyType !== 5 || client.scene !== 40079 || fighting) {
    client.send(response, { error: 10517 });
    return true;
  }
  const counts = remaining(team);
  if (name === 'ExchangeInfoReq') {
    const row = rows.find(row => row.npc === require("./consumable-quantity.cjs").integer(data.npcId));
    client.send(response, row ? { error: 0, npcId: row.npc, exchangeId: row.id, itemId: row.item } : { error: 10517 });
  } else if (name === 'ExchangeReq') {
    const row = rows.find(row => row.id === require("./consumable-quantity.cjs").integer(data.exchangeId));
    const role = store.withRole(client.roleID, () => store.get());
    if (!row || counts[row.id]!==row.limit || held(role)?.length!==0) client.send(response, { error: 10518 });
    else {
      store.withRole(client.roleID, () => store.update(role => { role.itemObj[row.item] = row.num; }));
      counts[row.id]--;
      (team.skillExchangeOwners??={})[row.id]=role.roleID;
      client.send(response, { error: 0 });
      teams.broadcast(team, 'ExchangeNotify', { roleId: client.roleID, roleName: require('./realms.cjs').roleLabel(role), itemId: row.item, itemNum: row.num, exchangeId: row.id, exchangeNum: counts[row.id] });
    }
  } else if (team.leader !== client.roleID) client.send(response, { error: 10517 });
  else {
    const affected=[],removed={};
    for (const id of team.members) {
      const chosen=store.withRole(id,()=>held(store.get()));
      if (!chosen) {client.send(response,{error:10518});return true;}
      if (chosen.length) affected.push(id);
    }
    // Do not restore a team quota or send success before all removals commit.
    if (affected.length) store.updateMany(affected,roles=>{
      for (const id of affected) removed[id]=remove(roles[id]);
    });
    team.skillExchangeOwners={};
    Object.assign(counts, Object.fromEntries(rows.map(row => [row.id, row.limit])));
    client.send(response, { error: 0 });
    for (const id of team.members) {
      teams.sendRole(id, 'ExchangeResetNotify', { ItemInfoList: removed[id]||[], exchangeInfo: counts });
    }
  }
  return true;
}
module.exports = { remaining, skills, clear:(...args)=>store.withGlobal(()=>clear(...args)), handle:(...args)=>store.withGlobal(()=>handle(...args)) };
