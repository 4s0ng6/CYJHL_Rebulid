const store = require('./store.cjs');
const B = require('./config/battle-config.json').tables;
const rows = Object.values(B.exchange).filter(row => row.type === 13);
function remaining(team) {
  return team.skillExchanges ||= Object.fromEntries(rows.map(row => [row.id, row.limit]));
}
function skills(role) {
  return rows.filter(row => role.itemObj[row.item] > 0).map(row => B.item[row.item].Data1);
}
function clear(team, roleID, send) {
  const items = [];
  store.withRole(roleID, () => store.update(role => {
    for (const row of rows) {
      const count = role.itemObj[row.item] || 0;
      if (!count) continue;
      delete role.itemObj[row.item];
      items.push({ ItemId: row.item, ItemCount: count });
    }
  }));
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
    const row = rows.find(row => row.npc === Number(data.npcId));
    client.send(response, row ? { error: 0, npcId: row.npc, exchangeId: row.id, itemId: row.item } : { error: 10517 });
  } else if (name === 'ExchangeReq') {
    const row = rows.find(row => row.id === Number(data.exchangeId));
    const role = store.withRole(client.roleID, () => store.get());
    if (!row || !counts[row.id] || skills(role).length) client.send(response, { error: 10518 });
    else {
      store.withRole(client.roleID, () => store.update(role => { role.itemObj[row.item] = row.num; }));
      counts[row.id]--;
      client.send(response, { error: 0 });
      teams.broadcast(team, 'ExchangeNotify', { roleId: client.roleID, roleName: require('./realms.cjs').roleLabel(role), itemId: row.item, itemNum: row.num, exchangeId: row.id, exchangeNum: counts[row.id] });
    }
  } else if (team.leader !== client.roleID) client.send(response, { error: 10517 });
  else {
    Object.assign(counts, Object.fromEntries(rows.map(row => [row.id, row.limit])));
    client.send(response, { error: 0 });
    for (const id of team.members) {
      const items = clear(team, id);
      teams.sendRole(id, 'ExchangeResetNotify', { ItemInfoList: items, exchangeInfo: counts });
    }
  }
  return true;
}
module.exports = { remaining, skills, clear:(...args)=>store.withGlobal(()=>clear(...args)), handle:(...args)=>store.withGlobal(()=>handle(...args)) };
